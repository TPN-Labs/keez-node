import { inspect } from 'util';
import axios from 'axios';
import nock from 'nock';
import { KeezApi } from '@/keezApi';
import { apiGenerateToken } from '@/api/authorise';
import { ItemCategory } from '@/config/itemCategory';
import { MeasureUnit } from '@/config/measureUnit';
import { PaymentType } from '@/config/paymentType';
import { KeezApiError, KeezAuthError, KeezError } from '@/errors/KeezError';
import { KeezLogger, noopLogger } from '@/helpers/keezLogger';

const BASE_DOMAIN = 'https://staging.keez.ro';
const TOKEN_PATH = '/idp/connect/token';
const API_PATH = '/api/v1.0/public-api/';
const SECRET = 'SUPER_SECRET_VALUE';
const TOKEN = 'BEARER_TOKEN_VALUE';

const invoice = {
    series: 'INV',
    documentDate: 20230101,
    dueDate: 20230115,
    currencyCode: 'RON',
    paymentType: PaymentType.BANK_TRANSFER,
    partner: {
        isLegalPerson: false as const,
        partnerName: 'Test Partner',
        countryCode: 'RO',
        countryName: 'Romania',
        countyCode: 'RO-B',
        countyName: 'Bucuresti',
        cityName: 'Bucuresti',
        addressDetails: 'Test Address',
    },
    items: [
        {
            itemExternalId: 'item-1',
            measureUnitId: MeasureUnit.PIECE,
            quantity: 1,
            unitPrice: 100,
            vatPercent: 19,
            originalNetAmount: 100,
            originalVatAmount: 19,
            netAmount: 100,
            vatAmount: 19,
            grossAmount: 119,
        },
    ],
};

const item = {
    name: 'Item',
    code: 'CODE',
    currencyCode: 'RON',
    measureUnitId: MeasureUnit.PIECE,
    categoryExternalId: ItemCategory.MISC,
    isActive: true,
};

const apiCalls: [string, (api: KeezApi) => Promise<unknown>][] = [
    ['getAllInvoices', api => api.getAllInvoices()],
    ['getInvoiceByExternalId', api => api.getInvoiceByExternalId('id-1')],
    ['sendInvoice', api => api.sendInvoice('client@example.com', 'id-1')],
    ['createInvoice', api => api.createInvoice(invoice)],
    ['validateInvoice', api => api.validateInvoice('id-1')],
    ['updateInvoice', api => api.updateInvoice('id-1', invoice)],
    ['deleteInvoice', api => api.deleteInvoice('id-1')],
    ['submitInvoiceToEfactura', api => api.submitInvoiceToEfactura('id-1')],
    ['cancelInvoice', api => api.cancelInvoice('id-1')],
    ['downloadInvoicePdf', api => api.downloadInvoicePdf('id-1')],
    ['getAllItems', api => api.getAllItems()],
    ['getItemByExternalId', api => api.getItemByExternalId('id-1')],
    ['createItem', api => api.createItem(item)],
    ['createItemWithId', api => api.createItemWithId('id-1', item)],
    ['updateItem', api => api.updateItem('id-1', item)],
    ['patchItem', api => api.patchItem('id-1', { name: 'New name' })],
];

describe('Credentials in thrown errors', () => {
    let logged: unknown[];
    let keezApi: KeezApi;

    beforeEach(() => {
        logged = [];
        const record = (...args: unknown[]) => void logged.push(args);
        const logger: KeezLogger = { info: record, error: record, warn: record, debug: record };
        keezApi = new KeezApi({
            applicationId: 'test-app-id',
            clientEid: 'test-client-eid',
            secret: SECRET,
            live: false,
            maxRetries: 0,
            logger,
        });
    });

    afterEach(() => {
        nock.cleanAll();
    });

    async function catchError(promise: Promise<unknown>): Promise<KeezError> {
        const error = await promise.then(
            () => undefined,
            reason => reason
        );
        expect(error).toBeInstanceOf(KeezError);
        return error;
    }

    function expectNoCredentials(error: KeezError) {
        const outputs = [
            JSON.stringify(error),
            inspect(error, { depth: 10 }),
            // Reaches non-enumerable properties, such as `cause`, and does not stop at a depth
            inspect(error, { depth: Infinity, showHidden: true }),
            inspect(logged, { depth: Infinity }),
        ];
        for (const output of outputs) {
            expect(output).not.toContain(SECRET);
            expect(output).not.toContain(TOKEN);
        }
    }

    function mockToken() {
        nock(BASE_DOMAIN).post(TOKEN_PATH).reply(200, {
            access_token: TOKEN,
            expires_in: 3600,
            token_type: 'Bearer',
            scope: 'public-api',
        });
    }

    function mockApi() {
        return ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map(method =>
            nock(BASE_DOMAIN).intercept(uri => uri.startsWith(API_PATH), method)
        );
    }

    describe('token call', () => {
        it('should not expose the secret when the credentials are rejected', async () => {
            nock(BASE_DOMAIN).post(TOKEN_PATH).reply(400, { error: 'invalid_client' });

            const error = await catchError(keezApi.getAllInvoices());

            expect(error).toBeInstanceOf(KeezAuthError);
            expectNoCredentials(error);
            expect(logged).not.toHaveLength(0);
            expect(error.originalError).toEqual({
                status: 400,
                code: 'ERR_BAD_REQUEST',
                method: 'POST',
                url: `${BASE_DOMAIN}${TOKEN_PATH}`,
                responseData: { error: 'invalid_client' },
            });
        });

        it('should not expose the secret when the request gets no response', async () => {
            nock(BASE_DOMAIN)
                .post(TOKEN_PATH)
                .replyWithError(Object.assign(new Error('timed out'), { code: 'ETIMEDOUT' }));

            const error = await catchError(keezApi.getAllInvoices());

            expect(error).toBeInstanceOf(KeezAuthError);
            expect(error.message).toContain('timed out');
            expectNoCredentials(error);
            expect(error.originalError).toEqual({
                code: 'ETIMEDOUT',
                method: 'POST',
                url: `${BASE_DOMAIN}${TOKEN_PATH}`,
            });
        });

        it.each(['cause', 'original'])(
            'should not expose the secret when an application interceptor wraps the error as `%s`',
            async property => {
                const interceptor = axios.interceptors.response.use(undefined, reason => {
                    const wrapper = new Error('wrapped');
                    Object.defineProperty(wrapper, property, { value: reason, enumerable: property !== 'cause' });
                    throw wrapper;
                });
                try {
                    nock(BASE_DOMAIN).post(TOKEN_PATH).reply(400, { error: 'invalid_client' });

                    // The global axios instance is the one the interceptor was added to
                    const error = await catchError(
                        apiGenerateToken({
                            baseDomain: BASE_DOMAIN,
                            appId: 'test-app-id',
                            apiSecret: SECRET,
                            httpClient: axios,
                            logger: noopLogger,
                        })
                    );

                    expect(error).toBeInstanceOf(KeezAuthError);
                    expect(error.message).toContain('wrapped');
                    expectNoCredentials(error);
                    expect(error.originalError).toMatchObject({ status: 400, method: 'POST' });
                } finally {
                    axios.interceptors.response.eject(interceptor);
                }
            }
        );
    });

    describe.each(apiCalls)('%s', (_name, call) => {
        it('should not expose the token when Keez rejects the request', async () => {
            mockToken();
            mockApi().forEach(request => request.reply(400, { Message: 'Rejected' }));

            const error = await catchError(call(keezApi));

            expect(error).toBeInstanceOf(KeezApiError);
            expectNoCredentials(error);
            expect(error.statusCode).toBe(400);
            expect(error.originalError).toMatchObject({
                status: 400,
                code: 'ERR_BAD_REQUEST',
                url: expect.stringContaining(`${BASE_DOMAIN}${API_PATH}`),
            });
        });

        it('should not expose the token when the request gets no response', async () => {
            mockToken();
            mockApi().forEach(request => request.replyWithError('socket hang up'));

            const error = await catchError(call(keezApi));

            expect(error).toBeInstanceOf(KeezApiError);
            expectNoCredentials(error);
        });
    });

    describe('cause', () => {
        it('should be the same sanitised object as originalError', async () => {
            mockToken();
            mockApi().forEach(request => request.reply(400, { Message: 'Rejected' }));

            const error = await catchError(keezApi.getAllInvoices());

            expect(error.originalError).toBeDefined();
            expect(error.cause).toBe(error.originalError);
        });

        it('should keep an error that does not come from axios', () => {
            const original = new TypeError('unexpected');
            const error = new KeezApiError('failed', undefined, original);

            expect(error.originalError).toBe(original);
            expect(error.cause).toBe(original);
        });

        it('should accept an error that refers to itself', () => {
            const original = new Error('circular');
            Object.assign(original, { self: original });

            expect(new KeezApiError('failed', undefined, original).originalError).toBe(original);
        });

        it('should not be set without an original error', () => {
            expect('cause' in new KeezError('Invalid request')).toBe(false);
        });
    });
});
