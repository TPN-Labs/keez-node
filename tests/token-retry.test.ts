import nock from 'nock';
import { KeezApi } from '@/keezApi';
import { KeezAuthError } from '@/errors/KeezError';

const STAGING = 'https://staging.keez.ro';
const TOKEN_PATH = '/idp/connect/token';
const ITEMS_PATH = /^\/api\/v1\.0\/public-api\/.*\/items/;
const TOKEN_BODY = { access_token: 'token', expires_in: 3600, token_type: 'Bearer', scope: 'public-api' };

type Reply = number | 'network';

const createApi = (options: { maxRetries?: number; retryNonIdempotentRequests?: boolean } = {}) =>
    new KeezApi({ applicationId: 'app', clientEid: 'client', secret: 'secret', live: false, ...options });

/** Queues one token response per reply and records the body of every token request. */
function mockToken(...replies: Reply[]) {
    const bodies: unknown[] = [];
    for (const reply of replies) {
        const request = nock(STAGING).post(TOKEN_PATH, body => {
            bodies.push(body);
            return true;
        });
        if (reply === 'network') {
            request.replyWithError(Object.assign(new Error('socket hang up'), { code: 'ECONNRESET' }));
        } else {
            request.reply(reply, reply === 200 ? TOKEN_BODY : { error: 'failed' });
        }
    }
    return bodies;
}

const mockItems = (times = 1) =>
    nock(STAGING).get(ITEMS_PATH).matchHeader('authorization', 'Bearer token').times(times).reply(200, []);

describe('token request retries', () => {
    beforeAll(() => nock.disableNetConnect());
    beforeEach(() => {
        nock.cleanAll();
        // Skip the backoff; every other timer keeps its delay
        const realSetTimeout = global.setTimeout;
        jest.spyOn(global, 'setTimeout').mockImplementation(((fn: () => void, ms?: number, ...args: []) =>
            realSetTimeout(fn, ms !== undefined && ms >= 1000 && ms <= 8000 ? 0 : ms, ...args)) as typeof setTimeout);
    });
    afterEach(() => jest.restoreAllMocks());
    afterAll(() => {
        nock.cleanAll();
        nock.enableNetConnect();
    });

    it.each<Reply>([429, 502, 503, 504, 'network'])('retries after %s and the API call succeeds', async reply => {
        const bodies = mockToken(reply, 200);
        const items = mockItems();

        await createApi().getAllItems();

        expect(bodies).toHaveLength(2);
        expect(bodies[0]).toMatchObject({ client_id: 'appapp', client_secret: 'secret' });
        expect(bodies[1]).toEqual(bodies[0]);
        expect(items.isDone()).toBe(true);
    });

    it('keeps retrying until maxRetries, then throws KeezAuthError', async () => {
        const bodies = mockToken(502, 502, 502, 200);

        await expect(createApi({ maxRetries: 2 }).getAllItems()).rejects.toMatchObject({
            name: 'KeezAuthError',
            statusCode: 502,
        });

        expect(bodies).toHaveLength(3);
    });

    it('does not retry when maxRetries is 0', async () => {
        const bodies = mockToken(502, 200);

        await expect(createApi({ maxRetries: 0 }).getAllItems()).rejects.toThrow(KeezAuthError);

        expect(bodies).toHaveLength(1);
    });

    it.each([400, 401])('does not retry rejected credentials (%i)', async status => {
        const bodies = mockToken(status, 200);

        await expect(createApi({ retryNonIdempotentRequests: true }).getAllItems()).rejects.toThrow(KeezAuthError);

        expect(bodies).toHaveLength(1);
    });

    it('shares the retried request between concurrent calls', async () => {
        const bodies = mockToken(502, 200);
        const items = mockItems(3);
        const api = createApi();

        await Promise.all([api.getAllItems(), api.getAllItems(), api.getAllItems()]);

        expect(bodies).toHaveLength(2);
        expect(items.isDone()).toBe(true);
    });

    it('does not make other POST requests retryable', async () => {
        mockToken(200);
        const attempts = jest.fn();
        nock(STAGING)
            .persist()
            .post(/\/invoices\/valid$/)
            .reply(() => {
                attempts();
                return [502, {}];
            });

        await expect(createApi().validateInvoice('id-1')).rejects.toMatchObject({ statusCode: 502 });

        expect(attempts).toHaveBeenCalledTimes(1);
    });
});
