import nock from 'nock';
import { KeezApi } from '@/keezApi';
import { ItemCategory } from '@/config/itemCategory';
import { MeasureUnit } from '@/config/measureUnit';
import { KeezApiError, KeezAuthError } from '@/errors/KeezError';

const STAGING = 'https://staging.keez.ro';
const PRODUCTION = 'https://app.keez.ro';
const TOKEN_PATH = '/idp/connect/token';
const API_PATH = /^\/api\/v1\.0\/public-api\//;

const createApi = () =>
    new KeezApi({ applicationId: 'app', clientEid: 'client', secret: 'secret', live: false, maxRetries: 0 });

/** Answers once, so a test fails if more tokens are requested than it mocks. */
const mockToken = (token: string, domain = STAGING) =>
    nock(domain)
        .post(TOKEN_PATH)
        .reply(200, { access_token: token, expires_in: 3600, token_type: 'Bearer', scope: 'public-api' });

/** Accepts only the given tokens, and records the method and token of every API request. */
function mockApi(validTokens: string[], beforeReply?: (token: string) => void | Promise<void>) {
    const calls: string[] = [];
    const reply = async (request: Request): Promise<[number, object]> => {
        const token = request.headers.get('authorization')!.replace('Bearer ', '');
        calls.push(`${request.method} ${token}`);
        await beforeReply?.(token);
        if (!validTokens.includes(token)) return [401, { Message: 'Unauthorized' }];
        return [200, request.method === 'GET' ? [] : { externalId: 'new-id' }];
    };
    const scope = nock(STAGING).persist();
    scope.get(API_PATH).reply(reply);
    scope.post(API_PATH).reply(reply);
    return calls;
}

const item = {
    name: 'Item',
    code: 'I1',
    measureUnitId: MeasureUnit.PIECE,
    currencyCode: 'RON',
    categoryExternalId: 'MISCSRV' as ItemCategory,
    isActive: true,
};

describe('re-authentication when Keez rejects the token', () => {
    beforeAll(() => nock.disableNetConnect());
    beforeEach(() => nock.cleanAll());
    afterAll(() => {
        nock.cleanAll();
        nock.enableNetConnect();
    });

    it('repeats the call once with a new token and keeps that token for later calls', async () => {
        const calls = mockApi(['new']);
        mockToken('old');
        mockToken('new');
        const api = createApi();

        await expect(api.getAllItems()).resolves.toMatchObject({ data: [] });
        await api.getAllItems();

        expect(calls).toEqual(['GET old', 'GET new', 'GET new']);
    });

    it('repeats a POST, since an unauthorized request was never processed', async () => {
        const calls = mockApi(['new']);
        mockToken('old');
        mockToken('new');

        await expect(createApi().createItem(item)).resolves.toBe('new-id');

        expect(calls).toEqual(['POST old', 'POST new']);
    });

    it('throws a second 401 without another attempt', async () => {
        const calls = mockApi([]);
        mockToken('old');
        mockToken('new');

        const error = await createApi()
            .getAllItems()
            .catch(e => e);

        expect(error).toBeInstanceOf(KeezApiError);
        expect(error.statusCode).toBe(401);
        expect(calls).toEqual(['GET old', 'GET new']);
    });

    it('throws the authentication error when no new token can be obtained', async () => {
        const calls = mockApi([]);
        mockToken('old');
        nock(STAGING).post(TOKEN_PATH).reply(400, { error: 'invalid_client' });

        await expect(createApi().getAllItems()).rejects.toThrow(KeezAuthError);

        expect(calls).toEqual(['GET old']);
    });

    it('does not re-authenticate on other errors', async () => {
        mockToken('old');
        nock(STAGING).get(API_PATH).reply(403, { Message: 'Forbidden' });

        await expect(createApi().getAllItems()).rejects.toMatchObject({ statusCode: 403 });
    });

    it('requests one new token for concurrent calls, even if a 401 arrives after the refresh', async () => {
        let releaseLate!: () => void;
        const late = new Promise<void>(resolve => (releaseLate = resolve));
        let oldCalls = 0;
        const calls = mockApi(['new'], token => {
            // Hold back the last 401 until the other calls have finished with the new token
            return token === 'old' && ++oldCalls === 3 ? late : undefined;
        });
        mockToken('old');
        mockToken('new');
        const api = createApi();

        let finished = 0;
        const all = [1, 2, 3].map(() =>
            api.getAllItems().then(() => {
                if (++finished === 2) releaseLate();
            })
        );
        await Promise.all(all);

        expect(calls.filter(call => call === 'GET old')).toHaveLength(3);
        expect(calls.filter(call => call === 'GET new')).toHaveLength(3);
    });

    it('throws the 401 instead of using a token of the other environment after setLive', async () => {
        const api = createApi();
        const calls = mockApi([], () => api.setLive(true));
        mockToken('staging');
        const productionToken = mockToken('production', PRODUCTION);

        await expect(api.getAllItems()).rejects.toMatchObject({ statusCode: 401 });

        expect(calls).toEqual(['GET staging']);
        expect(productionToken.isDone()).toBe(false);
    });
});
