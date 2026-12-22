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

    it('discards a token issued by the previous environment and requests a new one', async () => {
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

        expect(calls).toEqual([`${PRODUCTION} Bearer production-token`, `${PRODUCTION} Bearer production-token`]);
    });

    it('does not make a call started after the switch wait for the previous refresh', async () => {
        const calls = recordItemCalls();
        const staging = holdToken(STAGING, 200, tokenBody('staging-token'));
        // Answers once: call A has to reuse the token call B obtained.
        mockToken(PRODUCTION, 'production-token');
        const api = createApi();

        const callA = api.getAllItems();
        await staging.requested;
        api.setLive(true);
        await api.getAllItems();
        staging.release();
        await callA;

        expect(calls).toEqual([`${PRODUCTION} Bearer production-token`, `${PRODUCTION} Bearer production-token`]);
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

        expect(calls).toEqual(Array(3).fill(`${PRODUCTION} Bearer production-token`));
    });

    it('ignores an authentication failure from the previous environment', async () => {
        const calls = recordItemCalls();
        const staging = holdToken(STAGING, 400, { error: 'invalid_client' });
        mockToken(PRODUCTION, 'production-token');
        const api = createApi();

        const callA = api.getAllItems();
        await staging.requested;
        api.setLive(true);
        staging.release();
        await callA;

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
