import { createServer } from 'http';
import { AddressInfo } from 'net';
import nock from 'nock';
import axios, { AxiosError } from 'axios';
import { apiCreateItem } from '@/api/items';
import { MeasureUnit } from '@/config/measureUnit';
import { InvoiceRequestV2 } from '@/dto/invoices';
import { CreateItemRequest, UpdateItemRequest } from '@/dto/items';
import { KeezApi, KeezApiError, KeezError, KeezNetworkError } from '@/index';

const BASE_DOMAIN = 'https://staging.keez.ro';
const API_PATH = '/api/v1.0/public-api/';

const UNAUTHORIZED_BODY = {
    Code: '401',
    Message: 'Nu aveti drepturi suficiente',
    Id: 'f1c6b834d26141fbad0282f165a015ae',
    Moment: '2026-01-15T10:00:00',
    statusCode: 'UNAUTHORIZED',
};

const invoice = {
    series: 'INV',
    documentDate: 20260101,
    dueDate: 20260131,
    currencyCode: 'RON',
    paymentType: 3,
    partner: { externalId: 'partner-1' },
    items: [{ itemExternalId: 'item-1' }],
} as unknown as InvoiceRequestV2;
const item = { name: 'Item', measureUnitId: MeasureUnit.PIECE } as CreateItemRequest;

const operations: [string, (api: KeezApi) => Promise<unknown>][] = [
    ['invoices.getAll', api => api.invoices.getAll()],
    ['invoices.getById', api => api.invoices.getById('id-1')],
    ['invoices.create', api => api.invoices.create(invoice)],
    ['invoices.update', api => api.invoices.update('id-1', invoice)],
    ['invoices.delete', api => api.invoices.delete('id-1')],
    ['invoices.validate', api => api.invoices.validate('id-1')],
    ['invoices.cancel', api => api.invoices.cancel('id-1')],
    ['invoices.submitEfactura', api => api.invoices.submitEfactura('id-1')],
    ['invoices.sendEmail', api => api.invoices.sendEmail('client@example.com', 'id-1')],
    ['invoices.downloadPdf', api => api.invoices.downloadPdf('id-1')],
    ['items.getAll', api => api.items.getAll()],
    ['items.getById', api => api.items.getById('id-1')],
    ['items.create', api => api.items.create(item)],
    ['items.createWithId', api => api.items.createWithId('id-1', item)],
    ['items.update', api => api.items.update('id-1', { ...item, code: 'CODE' } as UpdateItemRequest)],
    ['items.patch', api => api.items.patch('id-1', { name: 'New name' })],
    ['nomenclature.measureUnits', api => api.nomenclature.measureUnits()],
    ['nomenclature.paymentTypes', api => api.nomenclature.paymentTypes()],
];

describe('Structured error fields', () => {
    let keezApi: KeezApi;

    beforeEach(() => {
        keezApi = new KeezApi({
            applicationId: 'test-app-id',
            clientEid: 'test-client-eid',
            secret: 'test-secret',
            live: false,
            maxRetries: 0,
        });
        nock(BASE_DOMAIN)
            .persist()
            .post('/idp/connect/token')
            .reply(200, { access_token: 'test-token', expires_in: 3600, token_type: 'Bearer', scope: 'public-api' });
    });

    afterEach(() => {
        nock.cleanAll();
    });

    async function catchError(promise: Promise<unknown>): Promise<KeezApiError> {
        const error = await promise.then(
            () => undefined,
            reason => reason
        );
        expect(error).toBeInstanceOf(KeezApiError);
        return error;
    }

    function mockApi(method: string) {
        return nock(BASE_DOMAIN)
            .persist()
            .intercept(uri => uri.startsWith(API_PATH), method);
    }

    /** `items.patch` reads the item before it sends the patch, so that read has to succeed. */
    function mockEveryMethod(operation: string, answer: (request: nock.Interceptor) => void) {
        const methods = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
        for (const method of methods) {
            if (operation === 'items.patch' && method === 'GET') {
                mockApi(method).reply(200, { externalId: 'id-1', measureUnitId: MeasureUnit.PIECE });
            } else {
                answer(mockApi(method));
            }
        }
    }

    describe.each(operations)('%s', (operation, call) => {
        it('should expose the fields of the Keez error', async () => {
            mockEveryMethod(operation, request => request.reply(401, UNAUTHORIZED_BODY));

            const error = await catchError(call(keezApi));

            expect(error).not.toBeInstanceOf(KeezNetworkError);
            expect(error.name).toBe('KeezApiError');
            expect(error.operation).toBe(operation);
            expect(error.statusCode).toBe(401);
            expect(error.code).toBe('401');
            expect(error.errorId).toBe('f1c6b834d26141fbad0282f165a015ae');
            expect(error.moment).toBe('2026-01-15T10:00:00');
            expect(error.responseBody).toEqual(UNAUTHORIZED_BODY);
        });

        it('should throw a KeezNetworkError when there is no response', async () => {
            mockEveryMethod(operation, request => request.replyWithError('socket hang up'));

            const error = await catchError(call(keezApi));

            expect(error).toBeInstanceOf(KeezNetworkError);
            expect(error.name).toBe('KeezNetworkError');
            expect(error.operation).toBe(operation);
            expect(error.statusCode).toBeUndefined();
            expect(error.responseBody).toBeUndefined();
        });
    });

    it('should name the read when it is the read before a patch that fails', async () => {
        mockApi('GET').reply(404, { Code: '404' });

        const error = await catchError(keezApi.items.patch('id-1', { name: 'New name' }));

        expect(error.operation).toBe('items.getById');
    });

    async function reject(body: nock.Body) {
        mockApi('POST').reply(500, body);
        return catchError(keezApi.invoices.create(invoice));
    }

    it('should expose the entries of errors', async () => {
        const error = await reject({
            Message: 'Validare esuata',
            errors: [{ code: 'X1', message: 'dueDate' }, { code: 7 }, 'series', null, {}],
        });

        expect(error.details).toEqual([{ code: 'X1', message: 'dueDate' }, { code: '7' }, { message: 'series' }]);
    });

    it('should convert a numeric Code, which is how Keez documents it, to a string', async () => {
        expect((await reject({ Code: 500, Message: 'x' })).code).toBe('500');
    });

    it.each([
        ['text', '<h1>Bad Gateway</h1>'],
        ['fields of an unexpected type', { Code: {}, Id: null, Moment: [], errors: 'X1' }],
    ])('should leave the fields unset for a body with %s', async (_case, body) => {
        const error = await reject(body);

        expect(error.responseBody).toEqual(body);
        expect(error.code).toBeUndefined();
        expect(error.errorId).toBeUndefined();
        expect(error.moment).toBeUndefined();
        expect(error.details).toBeUndefined();
    });

    it('should not call an unexpected exception a network error', async () => {
        const post = () => Promise.reject(new TypeError('unexpected'));
        const params = { baseDomain: BASE_DOMAIN, appId: 'a', appClientId: 'c', bearerToken: 't', item };

        const error = await catchError(apiCreateItem({ ...params, httpClient: { post } as never }));

        expect(error).not.toBeInstanceOf(KeezNetworkError);
        expect(error.operation).toBe('items.create');
    });

    it('should treat a timeout as a network error', async () => {
        const post = () => Promise.reject(new AxiosError('timeout of 1ms exceeded', AxiosError.ECONNABORTED));
        const params = { baseDomain: BASE_DOMAIN, appId: 'a', appClientId: 'c', bearerToken: 't', item };

        const error = await catchError(apiCreateItem({ ...params, httpClient: { post } as never }));

        expect(error).toBeInstanceOf(KeezNetworkError);
        expect(error.originalError).toMatchObject({ code: 'ECONNABORTED' });
    });

    describe('canceled call', () => {
        it('should not be a network error, whether or not the response had started', async () => {
            for (const startResponse of [false, true]) {
                const controller = new AbortController();
                const server = createServer((request, response) => {
                    request.resume();
                    if (startResponse) {
                        response.writeHead(200, { 'Content-Length': '1000' });
                        response.write('{');
                    }
                    setTimeout(() => controller.abort(), 50);
                });
                await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
                const baseDomain = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
                const params = { baseDomain, appId: 'a', appClientId: 'c', bearerToken: 't', item };
                const httpClient = axios.create({ proxy: false });

                const error = await catchError(apiCreateItem({ ...params, httpClient, signal: controller.signal }));
                await new Promise(resolve => server.close(resolve));

                expect(error).not.toBeInstanceOf(KeezNetworkError);
                expect(error.originalError).toMatchObject({ code: 'ERR_CANCELED' });
                expect(error.operation).toBe('items.create');
            }
        });

        it('should name the token request when it was canceled before the call was sent', async () => {
            const error = await catchError(keezApi.items.create(item, { signal: AbortSignal.abort() }));

            expect(error).not.toBeInstanceOf(KeezNetworkError);
            expect(error.operation).toBe('auth.token');
        });
    });

    describe('connection lost while the response is being received', () => {
        /** Sends the status and part of the body, then drops the connection. */
        async function cutOff(status: number) {
            const server = createServer((request, response) => {
                request.resume();
                response.writeHead(status, { 'Content-Type': 'application/json', 'Content-Length': '1000' });
                response.write('{"externalId"', () => response.destroy());
            });
            await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
            try {
                const baseDomain = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
                const params = { baseDomain, appId: 'a', appClientId: 'c', bearerToken: 't', item };
                return await catchError(apiCreateItem({ ...params, httpClient: axios.create({ proxy: false }) }));
            } finally {
                await new Promise(resolve => server.close(resolve));
            }
        }

        it('should throw a KeezNetworkError after a successful status, since the write was probably applied', async () => {
            const error = await cutOff(200);

            expect(error).toBeInstanceOf(KeezNetworkError);
            expect(error.statusCode).toBe(200);
            expect(error.operation).toBe('items.create');
        });

        it('should keep the KeezApiError after an error status, since Keez rejected the request', async () => {
            const error = await cutOff(400);

            expect(error).not.toBeInstanceOf(KeezNetworkError);
            expect(error.statusCode).toBe(400);
        });
    });

    it.each([
        ['items.create', 'POST', (api: KeezApi) => api.items.create(item)],
        ['invoices.getAll', 'GET', (api: KeezApi) => api.invoices.getAll()],
        ['invoices.getById', 'GET', (api: KeezApi) => api.invoices.getById('id-1')],
        ['items.getAll', 'GET', (api: KeezApi) => api.items.getAll()],
        ['items.getById', 'GET', (api: KeezApi) => api.items.getById('id-1')],
        ['nomenclature.measureUnits', 'GET', (api: KeezApi) => api.nomenclature.measureUnits()],
        ['nomenclature.paymentTypes', 'GET', (api: KeezApi) => api.nomenclature.paymentTypes()],
    ])('should name %s when a successful response cannot be used', async (operation, method, call) => {
        mockApi(method).reply(200, 'null', { 'Content-Type': 'application/json' });

        expect((await catchError(call(keezApi))).operation).toBe(operation);
    });

    it('should still accept the constructor arguments of earlier versions', () => {
        const error = new KeezApiError('failed', 500);

        expect(error).toBeInstanceOf(KeezError);
        expect(error.statusCode).toBe(500);
        expect(error.operation).toBe('unknown');
    });
});
