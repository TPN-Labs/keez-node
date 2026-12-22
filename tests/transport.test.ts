import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import axios from 'axios';
import nock from 'nock';
import { KeezApi } from '@/keezApi';
import { KeezApiError, KeezValidationError } from '@/errors/KeezError';
import { noopLogger } from '@/helpers/keezLogger';
import { ApiRequest, KeezTransport, TokenSource } from '@/http/keezTransport';

const STAGING = 'https://staging.keez.ro';
const API = '/api/v1.0/public-api';

const getItem: ApiRequest<unknown> = {
    method: 'get',
    path: ['items', 'id-1'],
    operation: 'items.getById',
    failure: 'Failed to get item',
    logPrefix: 'Error getting item (id-1)',
};

/** Hands out `token-1`, and the next number after each discarded token. */
function createTokens() {
    let number = 1;
    return {
        getBaseDomain: jest.fn(() => STAGING),
        getToken: jest.fn(async () => `token-${number}`),
        discardToken: jest.fn(() => {
            number += 1;
        }),
    } satisfies TokenSource;
}

function createTransport(tokens: TokenSource = createTokens(), logger = noopLogger, timeout = 0) {
    return new KeezTransport({ clientEid: 'my client', httpClient: axios.create({ timeout }), logger, tokens });
}

const withToken = (number: number) => nock(STAGING, { reqheaders: { authorization: `Bearer token-${number}` } });

describe('KeezTransport', () => {
    beforeAll(() => nock.disableNetConnect());
    afterEach(() => nock.cleanAll());
    afterAll(() => nock.enableNetConnect());

    it('encodes the path below the client EID and sends the token', async () => {
        withToken(1).get(`${API}/my%20client/items/a%3Fb`).query({ offset: '1' }).reply(200, { ok: true });

        const { data } = await createTransport().startCall()({
            ...getItem,
            path: ['items', 'a?b'],
            query: '?offset=1',
        });

        expect(data).toEqual({ ok: true });
    });

    it('leaves the client EID out of a shared path', async () => {
        withToken(1).get(`${API}/items/measure-unit`).reply(200, []);

        const request = { ...getItem, path: ['items', 'measure-unit'], isShared: true };

        await expect(createTransport().startCall()(request)).resolves.toMatchObject({ data: [] });
    });

    it.each(['post', 'put', 'patch', 'delete'] as const)('sends the body of a %s as JSON', async method => {
        const scope = nock(STAGING, { reqheaders: { 'content-type': 'application/json' } });
        scope[method](`${API}/my%20client/items/id-1`, { name: 'x' }).reply(200, {});

        await expect(createTransport().startCall()({ ...getItem, method, body: { name: 'x' } })).resolves.toMatchObject(
            { status: 200 }
        );
    });

    it('rejects an invalid path before asking for a token', async () => {
        const tokens = createTokens();

        const call = createTransport(tokens).startCall()({ ...getItem, path: ['items', '../x'] });

        await expect(call).rejects.toThrow(KeezValidationError);
        expect(tokens.getToken).not.toHaveBeenCalled();
    });

    it('describes and logs a failed request', async () => {
        withToken(1).get(/.*/).reply(400, { Message: 'No' });
        const error = jest.fn();

        const thrown = await createTransport(createTokens(), { ...noopLogger, error })
            .startCall()({ ...getItem, describeError: () => 'described' })
            .catch((e: unknown) => e);

        expect(thrown).toBeInstanceOf(KeezApiError);
        expect(thrown).toMatchObject({
            message: 'Failed to get item: described',
            statusCode: 400,
            operation: 'items.getById',
        });
        expect(error).toHaveBeenCalledWith('Error getting item (id-1): described');
    });

    it('rejects a successful response that the request finds a problem in', async () => {
        withToken(1).get(/.*/).reply(200, '[]');

        const call = createTransport().startCall()({ ...getItem, findProblem: () => 'a list' });

        await expect(call).rejects.toMatchObject({
            message: 'Failed to get item: Keez returned a list (HTTP 200): []',
            statusCode: 200,
            operation: 'items.getById',
        });
    });

    it.each([
        [5, 60],
        [90, 90],
        [0, 0],
    ])('with a client timeout of %i and a minimum of 60 waits %i', async (timeout, expected) => {
        const httpClient = axios.create({ timeout, adapter: async config => ({ config }) as never });
        const send = new KeezTransport({
            clientEid: 'c',
            httpClient,
            logger: noopLogger,
            tokens: createTokens(),
        }).startCall();

        const response = await send({ ...getItem, minTimeoutMs: 60 });

        expect((response as unknown as { config: object }).config).toMatchObject({ timeout: expected });
    });

    it('repeats only the request whose token was rejected, once per call', async () => {
        const tokens = createTokens();
        withToken(1).get(/.*/).reply(200, {});
        withToken(1).patch(/.*/).reply(401);
        withToken(2).patch(/.*/).reply(200, {});
        withToken(2).delete(/.*/).reply(401);
        const send = createTransport(tokens).startCall();

        await send(getItem);
        await send({ ...getItem, method: 'patch', body: {} });
        await expect(send({ ...getItem, method: 'delete' })).rejects.toMatchObject({ statusCode: 401 });

        expect(tokens.discardToken.mock.calls).toEqual([['token-1']]);
    });

    it('stays on the environment and token it started with', async () => {
        const tokens = createTokens();
        withToken(1).get(/.*/).twice().reply(200, {});
        const send = createTransport(tokens).startCall();

        await send(getItem);
        tokens.getBaseDomain.mockReturnValue('https://app.keez.ro');
        await send(getItem);

        expect(tokens.getToken).toHaveBeenCalledTimes(1);
    });
});

describe('invalid input', () => {
    it.each<[string, (api: KeezApi) => Promise<unknown>]>([
        ['an ID', api => api.items.getById('a/b')],
        ['a filter', api => api.items.getAll({ name: 'a and b' })],
        ['a patch', api => api.items.patch('id-1', {})],
    ])('is rejected without a token request: %s', async (_name, call) => {
        const token = nock(STAGING).post('/idp/connect/token').reply(400);
        const api = new KeezApi({ applicationId: 'a', clientEid: 'c', secret: 's', live: false });

        await expect(call(api)).rejects.toThrow(KeezValidationError);

        expect(token.isDone()).toBe(false);
        nock.cleanAll();
    });
});

describe('src/api', () => {
    const directory = join(__dirname, '../src/api');
    const files = readdirSync(directory, { recursive: true, encoding: 'utf8' }).filter(file => file.endsWith('.ts'));

    it.each(files)('%s leaves axios and error handling to src/http', file => {
        const source = readFileSync(join(directory, file), 'utf8');

        expect(source).not.toMatch(/from 'axios'/);
        expect(source).not.toMatch(/\b(try|catch)\b\s*[({]/);
    });
});
