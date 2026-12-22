import nock from 'nock';
import { KeezApi } from '@/keezApi';
import { KeezAuthError } from '@/errors/KeezError';

const STAGING = 'https://staging.keez.ro';
const PRODUCTION = 'https://app.keez.ro';
const TOKEN_PATH = '/idp/connect/token';
const ITEMS_PATH = /^\/api\/v1\.0\/public-api\/.*\/items/;

const createApi = () =>
    new KeezApi({ applicationId: 'app', clientEid: 'client', secret: 'secret', live: false, maxRetries: 0 });

/** Token endpoint whose response is held back until `release` is called. */
function holdToken(domain: string, status: number, body: object) {
    let release!: () => void;
    let markRequested!: () => void;
    const released = new Promise<void>(resolve => (release = resolve));
    const requested = new Promise<void>(resolve => (markRequested = resolve));
    nock(domain)
        .post(TOKEN_PATH)
        .reply(async () => {
            markRequested();
            await released;
            return [status, body];
        });
    return { release, requested };
}

const tokenBody = (token: string, expiresIn = 3600) => ({
    access_token: token,
    expires_in: expiresIn,
    token_type: 'Bearer',
    scope: 'public-api',
});

const mockToken = (domain: string, token: string, expiresIn?: number) =>
    nock(domain).post(TOKEN_PATH).reply(200, tokenBody(token, expiresIn));

/** Records the domain and Authorization header of every items request. */
function recordItemCalls() {
    const calls: string[] = [];
    for (const domain of [STAGING, PRODUCTION]) {
        nock(domain)
            .persist()
            .get(ITEMS_PATH)
            .reply((request: Request) => {
                calls.push(`${domain} ${request.headers.get('authorization')}`);
                return [200, []];
            });
    }
    return calls;
}

describe('setLive while calls are in progress', () => {
    beforeAll(() => nock.disableNetConnect());
    beforeEach(() => nock.cleanAll());
    afterAll(() => {
        nock.cleanAll();
        nock.enableNetConnect();
    });

    it('finishes a waiting call where it started and does not reuse its token for the new environment', async () => {
        const calls = recordItemCalls();
        const staging = holdToken(STAGING, 200, tokenBody('staging-token'));
        mockToken(PRODUCTION, 'production-token');
        const api = createApi();

        const callA = api.getAllItems();
        await staging.requested;
        api.setLive(true);
        staging.release();
        await callA;
        await api.getAllItems();

        expect(calls).toEqual([`${STAGING} Bearer staging-token`, `${PRODUCTION} Bearer production-token`]);
    });

    it('does not make a call started after the switch wait for the previous refresh', async () => {
        const calls = recordItemCalls();
        const staging = holdToken(STAGING, 200, tokenBody('staging-token'));
        // Answers once: the late staging token must not replace the production one.
        mockToken(PRODUCTION, 'production-token');
        const api = createApi();

        const callA = api.getAllItems();
        await staging.requested;
        api.setLive(true);
        await api.getAllItems();
        staging.release();
        await callA;
        await api.getAllItems();

        expect(calls).toEqual([
            `${PRODUCTION} Bearer production-token`,
            `${STAGING} Bearer staging-token`,
            `${PRODUCTION} Bearer production-token`,
        ]);
    });

    it('keeps the new refresh shared when the previous one finishes first', async () => {
        const calls = recordItemCalls();
        const staging = holdToken(STAGING, 200, tokenBody('staging-token'));
        const production = holdToken(PRODUCTION, 200, tokenBody('production-token'));
        const api = createApi();

        const callA = api.getAllItems();
        await staging.requested;
        api.setLive(true);
        const callB = api.getAllItems();
        await production.requested;
        staging.release();
        await new Promise(resolve => setTimeout(resolve, 50));
        const callC = api.getAllItems();
        production.release();
        await Promise.all([callA, callB, callC]);

        expect(calls).toEqual([
            `${STAGING} Bearer staging-token`,
            `${PRODUCTION} Bearer production-token`,
            `${PRODUCTION} Bearer production-token`,
        ]);
    });

    it('reports a failure of the previous environment only to the call that started there', async () => {
        const calls = recordItemCalls();
        const staging = holdToken(STAGING, 400, { error: 'invalid_client' });
        mockToken(PRODUCTION, 'production-token');
        const api = createApi();

        const callA = api.getAllItems();
        await staging.requested;
        api.setLive(true);
        staging.release();
        await expect(callA).rejects.toThrow(KeezAuthError);
        await api.getAllItems();

        expect(calls).toEqual([`${PRODUCTION} Bearer production-token`]);
    });

    it('sends a matching domain and token when switched right after a call with a cached token', async () => {
        const calls = recordItemCalls();
        mockToken(STAGING, 'staging-token');
        mockToken(PRODUCTION, 'production-token');
        const api = createApi();
        await api.getAllItems();

        const callA = api.getAllItems();
        api.setLive(true);
        await callA;
        await api.getAllItems();

        expect(calls).toEqual([
            `${STAGING} Bearer staging-token`,
            `${STAGING} Bearer staging-token`,
            `${PRODUCTION} Bearer production-token`,
        ]);
    });

    it('does not send a write started on staging to production', async () => {
        const paths: string[] = [];
        for (const domain of [STAGING, PRODUCTION]) {
            nock(domain)
                .delete(/.*/)
                .reply((request: Request) => {
                    paths.push(new URL(request.url).origin);
                    return [200, {}];
                });
        }
        const staging = holdToken(STAGING, 200, tokenBody('staging-token'));
        mockToken(PRODUCTION, 'production-token');
        const api = createApi();

        const deletion = api.deleteInvoice('invoice-1');
        await staging.requested;
        api.setLive(true);
        staging.release();
        await deletion;

        expect(paths).toEqual([STAGING]);
    });

    it('still reports an authentication failure of the current environment and recovers on the next call', async () => {
        const calls = recordItemCalls();
        nock(STAGING).post(TOKEN_PATH).reply(400, { error: 'invalid_client' });
        const api = createApi();

        await expect(api.getAllItems()).rejects.toThrow(KeezAuthError);
        mockToken(STAGING, 'staging-token');
        await api.getAllItems();

        expect(calls).toEqual([`${STAGING} Bearer staging-token`]);
    });

    it('requests a token only once per call when its lifetime is shorter than the expiry buffer', async () => {
        const calls = recordItemCalls();
        mockToken(STAGING, 'short-token', 1);
        const api = createApi();

        await api.getAllItems();

        expect(calls).toEqual([`${STAGING} Bearer short-token`]);
    });
});
