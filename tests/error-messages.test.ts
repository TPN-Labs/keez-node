import nock from 'nock';
import { KeezApi } from '@/keezApi';
import { InvoiceRequestV2 } from '@/dto/invoices';
import { KeezApiError } from '@/errors/KeezError';
import { decodeBody } from '@/helpers/decodeBody';
import { getErrorMessage } from '@/helpers/errorMessage';
import { KeezLogger } from '@/helpers/keezLogger';
import { safeStringify } from '@/helpers/safeStringify';

const BASE_DOMAIN = 'https://staging.keez.ro';
const API_PATH = '/api/v1.0/public-api/test-client-eid';

describe('Error messages', () => {
    let logged: string[];
    let keezApi: KeezApi;

    beforeEach(() => {
        logged = [];
        const ignore = () => {};
        const logger: KeezLogger = { info: ignore, warn: ignore, debug: ignore, error: text => void logged.push(text) };
        keezApi = new KeezApi({
            applicationId: 'test-app-id',
            clientEid: 'test-client-eid',
            secret: 'test-secret',
            live: false,
            maxRetries: 0,
            logger,
        });
        nock(BASE_DOMAIN).post('/idp/connect/token').reply(200, {
            access_token: 'test-token',
            expires_in: 3600,
            token_type: 'Bearer',
            scope: 'public-api',
        });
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

    describe('failed PDF download', () => {
        async function failDownload(status: number, body: nock.Body) {
            nock(BASE_DOMAIN).get(`${API_PATH}/invoices/inv-123/pdf`).reply(status, body);
            return catchError(keezApi.downloadInvoicePdf('inv-123'));
        }

        it('should show a JSON body', async () => {
            const body = { Code: '404', Message: 'Factura nu există' };

            const error = await failDownload(404, body);

            expect(error.message).toBe(`Failed to download invoice PDF: ${JSON.stringify(body)}`);
            expect(error.statusCode).toBe(404);
            expect(error.originalError).toMatchObject({ status: 404, responseData: body });
            expect(logged).toEqual([`Error downloading invoice PDF (inv-123): ${JSON.stringify(body)}`]);
        });

        it('should show a body that is not JSON', async () => {
            const error = await failDownload(502, '<h1>Bad Gateway</h1>');

            expect(error.message).toBe('Failed to download invoice PDF: <h1>Bad Gateway</h1>');
            expect(error.originalError).toMatchObject({ responseData: '<h1>Bad Gateway</h1>' });
        });

        it('should show the status when the body is empty', async () => {
            const error = await failDownload(404, '');

            expect(error.message).toBe('Failed to download invoice PDF: Request failed with status code 404');
        });
    });

    it.each(['{}', '[]', 'null', ' ', ''])('should show the status when the error body is %j', async body => {
        nock(BASE_DOMAIN).get(`${API_PATH}/invoices`).reply(400, body, { 'Content-Type': 'application/json' });

        const error = await catchError(keezApi.getAllInvoices());

        expect(error.message).toBe('Failed to get all invoices: Request failed with status code 400');
    });

    describe('rejected invoice', () => {
        const invoice = {
            series: 'PDI',
            documentDate: 20260101,
            dueDate: 20260131,
            currencyCode: 'RON',
            paymentType: 3,
            partner: { isLegalPerson: true, partnerName: 'Test', countryCode: 'RO' },
            items: [{ itemExternalId: 'item-1' }],
        } as unknown as InvoiceRequestV2;
        const calls: [string, string, string, string, (api: KeezApi) => Promise<unknown>][] = [
            [
                'createInvoice',
                '/invoices',
                'Failed to create invoice',
                'Error creating invoice',
                api => api.createInvoice(invoice),
            ],
            [
                'validateInvoice',
                '/invoices/valid',
                'Failed to validate invoice',
                'Error validating invoice (id: inv-123)',
                api => api.validateInvoice('inv-123'),
            ],
        ];

        describe.each(calls)('%s', (_name, path, thrownPrefix, loggedPrefix, call) => {
            async function reject(body: nock.Body) {
                nock(BASE_DOMAIN).post(`${API_PATH}${path}`).reply(500, body);
                return catchError(call(keezApi));
            }

            it('should show the message of each error', async () => {
                const body = {
                    Code: '500',
                    Message: 'Validare esuata',
                    errors: [
                        { code: 'X1', message: 'dueDate < documentDate' },
                        { code: 'X2', message: 'series is unknown' },
                    ],
                };

                const error = await reject(body);

                const shown = 'Validare esuata: dueDate < documentDate; series is unknown';
                expect(error.message).toBe(`${thrownPrefix}: ${shown}`);
                expect(error.statusCode).toBe(500);
                expect(error.originalError).toMatchObject({ responseData: body });
                expect(logged).toEqual([`${loggedPrefix}: ${shown}`]);
            });

            it.each([
                ['no errors', { Message: 'Validare esuata' }, 'Validare esuata'],
                [
                    'errors already in Message',
                    {
                        Message: 'Erori de validare;Factura nu exista!',
                        errors: [{ message: 'Factura nu exista!' }, { message: 'Alta eroare' }],
                    },
                    'Erori de validare;Factura nu exista!: Alta eroare',
                ],
                [
                    'an error that is only part of another one in Message',
                    {
                        Message: 'Erori de validare;Cota TVA invalida la linia 10',
                        errors: [
                            { message: 'Cota TVA invalida la linia 10' },
                            { message: 'Cota TVA invalida la linia 1' },
                        ],
                    },
                    'Erori de validare;Cota TVA invalida la linia 10: Cota TVA invalida la linia 1',
                ],
                ['an empty errors list', { Message: 'Validare esuata', errors: [] }, 'Validare esuata'],
                ['errors that is not a list', { Message: 'Validare esuata', errors: 'X1' }, 'Validare esuata'],
                [
                    'errors without a message',
                    { Message: 'Validare esuata', errors: [null, { code: 'X1' }, 'dueDate'] },
                    'Validare esuata: {"code":"X1"}; dueDate',
                ],
                ['no Message', { errors: [{ message: 'dueDate' }] }, '{"errors":[{"message":"dueDate"}]}'],
                ['an empty Message', { Code: '500', Message: '' }, '{"Code":"500","Message":""}'],
                ['text instead of JSON', '<h1>Bad Gateway</h1>', '<h1>Bad Gateway</h1>'],
                ['nothing', '', 'Request failed with status code 500'],
            ])('should handle a body with %s', async (_case, body, shown) => {
                const error = await reject(body);

                expect(error.message).toBe(`${thrownPrefix}: ${shown}`);
            });
        });
    });

    describe('successful response with an unexpected body', () => {
        const reads: [string, string, string, (api: KeezApi) => Promise<unknown>][] = [
            [
                'getAllInvoices',
                '/invoices',
                'Failed to get all invoices: Keez returned an invoice list without data',
                api => api.getAllInvoices(),
            ],
            [
                'getInvoiceByExternalId',
                '/invoices/id-1',
                'Failed to get invoice details: Keez returned an invoice without invoiceDetails',
                api => api.getInvoiceByExternalId('id-1'),
            ],
            [
                'getAllItems',
                '/items',
                'Failed to get all items: Keez returned an item list that is not an array',
                api => api.getAllItems(),
            ],
            [
                'getItemByExternalId',
                '/items/id-1',
                'Failed to get item by ID: Keez returned an item that is not an object',
                api => api.getItemByExternalId('id-1'),
            ],
        ];

        describe.each(reads)('%s', (_name, path, message, call) => {
            it.each([
                ['null', 'null'],
                ['', '(empty body)'],
                ['maintenance', 'maintenance'],
                ['x'.repeat(201), `${'x'.repeat(200)}...`],
            ])('should report the status and the body %j', async (body, shownBody) => {
                nock(BASE_DOMAIN).get(`${API_PATH}${path}`).reply(200, body, { 'Content-Type': 'application/json' });

                const error = await catchError(call(keezApi));

                expect(error.message).toBe(`${message} (HTTP 200): ${shownBody}`);
                expect(error.statusCode).toBe(200);
                expect(logged).toEqual([error.message]);
            });
        });

        it('should show the fields of a list without data', async () => {
            nock(BASE_DOMAIN).get(`${API_PATH}/invoices`).reply(200, { recordsCount: 0 });

            const error = await catchError(keezApi.getAllInvoices());

            expect(error.message).toContain('(HTTP 200): {"recordsCount":0}');
        });

        it('should reject an item list with an entry that is not an object', async () => {
            nock(BASE_DOMAIN).get(`${API_PATH}/items`).reply(200, [null]);

            const error = await catchError(keezApi.getAllItems());

            expect(error.message).toBe(
                'Failed to get all items: Keez returned an item list with an entry that is not an object (HTTP 200): [null]'
            );
            expect(error.statusCode).toBe(200);
        });

        it('should reject an array where a single item is expected', async () => {
            nock(BASE_DOMAIN).get(`${API_PATH}/items/id-1`).reply(200, []);

            const error = await catchError(keezApi.getItemByExternalId('id-1'));

            expect(error.message).toContain('an item that is not an object (HTTP 200): []');
        });
    });

    describe('helpers', () => {
        it('should show the message of an error that does not come from axios', () => {
            expect(getErrorMessage(new TypeError('unexpected'))).toBe('unexpected');
            expect(getErrorMessage(new TypeError())).toBe('TypeError');
        });

        it('should stringify any value', () => {
            const circular: Record<string, unknown> = {};
            circular.self = circular;

            expect(safeStringify('text')).toBe('text');
            expect(safeStringify({ a: 1 })).toBe('{"a":1}');
            expect(safeStringify(undefined)).toBe('undefined');
            expect(safeStringify(circular)).toBe('[object Object]');
        });

        it('should decode an ArrayBuffer and leave other bodies unchanged', () => {
            const body = { Message: 'text' };

            expect(decodeBody(new TextEncoder().encode('{"a":1}').buffer)).toEqual({ a: 1 });
            expect(decodeBody(body)).toBe(body);
        });
    });
});
