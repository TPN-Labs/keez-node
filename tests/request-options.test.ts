import nock from 'nock';
import { AxiosInstance } from 'axios';
import { KeezApi } from '@/keezApi';
import { KeezConstructor } from '@/config/constructorParam';
import { KeezRequestOptions } from '@/config/requestOptions';
import { noopLogger } from '@/helpers/keezLogger';
import { KeezApiError } from '@/errors/KeezError';
import { CreateItemRequest } from '@/dto/items';
import { InvoiceRequestV2 } from '@/dto/invoices';

const STAGING = 'https://staging.keez.ro';
const TOKEN_PATH = '/idp/connect/token';
const API_PATH = /^\/api\/v1\.0\/public-api\//;
const TOKEN_BODY = { access_token: 'token', expires_in: 3600, token_type: 'Bearer', scope: 'public-api' };

const createApi = (options: Partial<KeezConstructor> = {}) =>
    new KeezApi({ applicationId: 'app', clientEid: 'client', secret: 'secret', live: false, ...options });

const mockToken = () => nock(STAGING).post(TOKEN_PATH).reply(200, TOKEN_BODY);

/** Records the timeout of every request, keyed by its path. */
function recordTimeouts(api: KeezApi) {
    const timeouts: Record<string, number | undefined> = {};
    const { httpClient: client } = (api as unknown as { transport: { options: { httpClient: AxiosInstance } } })
        .transport.options;
    client.interceptors.request.use(config => {
        timeouts[config.url!.split('/').pop()!] = config.timeout;
        return config;
    });
    return timeouts;
}

const item = { name: 'Item' } as CreateItemRequest & { isActive: boolean; code: string };
const invoice = {
    series: 'INV',
    documentDate: 20260101,
    dueDate: 20260131,
    currencyCode: 'RON',
    paymentType: 3,
    partner: { externalId: 'partner-1' },
    items: [{ itemExternalId: 'item-1' }],
} as unknown as InvoiceRequestV2;

const calls: [string, (api: KeezApi, options: KeezRequestOptions) => Promise<unknown>][] = [
    ['getAllInvoices', (api, options) => api.getAllInvoices(undefined, options)],
    ['getInvoiceByExternalId', (api, options) => api.getInvoiceByExternalId('id', options)],
    ['sendInvoice', (api, options) => api.sendInvoice('a@b.ro', 'id', options)],
    ['createInvoice', (api, options) => api.createInvoice(invoice, options)],
    ['validateInvoice', (api, options) => api.validateInvoice('id', options)],
    ['updateInvoice', (api, options) => api.updateInvoice('id', invoice, options)],
    ['deleteInvoice', (api, options) => api.deleteInvoice('id', options)],
    ['submitInvoiceToEfactura', (api, options) => api.submitInvoiceToEfactura('id', options)],
    ['cancelInvoice', (api, options) => api.cancelInvoice('id', options)],
    ['downloadInvoicePdf', (api, options) => api.downloadInvoicePdf('id', options)],
    ['getAllItems', (api, options) => api.getAllItems(undefined, options)],
    ['getItemByExternalId', (api, options) => api.getItemByExternalId('id', options)],
    ['createItem', (api, options) => api.createItem(item, options)],
    ['createItemWithId', (api, options) => api.createItemWithId('id', item, options)],
    ['updateItem', (api, options) => api.updateItem('id', item, options)],
    ['patchItem', (api, options) => api.patchItem('id', { name: 'New' }, options)],
    ['invoices.getAll', (api, options) => api.invoices.getAll(undefined, options)],
    ['invoices.getById', (api, options) => api.invoices.getById('id', options)],
    ['invoices.create', (api, options) => api.invoices.create(invoice, options)],
    ['invoices.update', (api, options) => api.invoices.update('id', invoice, options)],
    ['invoices.delete', (api, options) => api.invoices.delete('id', options)],
    ['invoices.validate', (api, options) => api.invoices.validate('id', options)],
    ['invoices.cancel', (api, options) => api.invoices.cancel('id', options)],
    ['invoices.submitEfactura', (api, options) => api.invoices.submitEfactura('id', options)],
    ['invoices.sendEmail', (api, options) => api.invoices.sendEmail('a@b.ro', 'id', options)],
    ['invoices.downloadPdf', (api, options) => api.invoices.downloadPdf('id', options)],
    ['items.getAll', (api, options) => api.items.getAll(undefined, options)],
    ['items.getById', (api, options) => api.items.getById('id', options)],
    ['items.create', (api, options) => api.items.create(item, options)],
    ['items.createWithId', (api, options) => api.items.createWithId('id', item, options)],
    ['items.update', (api, options) => api.items.update('id', item, options)],
    ['items.patch', (api, options) => api.items.patch('id', { name: 'New' }, options)],
    ['downloadInvoicePdfFile', (api, options) => api.downloadInvoicePdfFile('id', options)],
    ['invoices.downloadPdfFile', (api, options) => api.invoices.downloadPdfFile('id', options)],
    ['iterateInvoices', (api, options) => api.iterateInvoices(undefined, options).next()],
    ['iterateItems', (api, options) => api.iterateItems(undefined, options).next()],
    ['invoices.iterate', (api, options) => api.invoices.iterate(undefined, options).next()],
    ['items.iterate', (api, options) => api.items.iterate(undefined, options).next()],
    ['getMeasureUnits', (api, options) => api.getMeasureUnits(options)],
    ['getPaymentTypes', (api, options) => api.getPaymentTypes(options)],
    ['nomenclature.measureUnits', (api, options) => api.nomenclature.measureUnits(options)],
    ['nomenclature.paymentTypes', (api, options) => api.nomenclature.paymentTypes(options)],
];

describe('request options', () => {
    beforeAll(() => nock.disableNetConnect());
    beforeEach(() => nock.cleanAll());
    afterAll(() => {
        nock.abortPendingRequests();
        nock.cleanAll();
        nock.enableNetConnect();
    });

    describe('timeout', () => {
        async function timeoutsWith(options: Partial<KeezConstructor>) {
            mockToken();
            nock(STAGING)
                .get(/\/items/)
                .reply(200, []);
            nock(STAGING)
                .get(/\/pdf$/)
                .reply(200, '%PDF-1.7');
            const api = createApi(options);
            const timeouts = recordTimeouts(api);
            await api.getAllItems();
            await api.downloadInvoicePdf('id');
            return timeouts;
        }

        it('is 30 seconds by default, and 60 seconds for a PDF', async () => {
            await expect(timeoutsWith({})).resolves.toEqual({ token: 30_000, items: 30_000, pdf: 60_000 });
        });

        it('applies timeoutMs to every request but the PDF, which needs longer', async () => {
            await expect(timeoutsWith({ timeoutMs: 5000 })).resolves.toEqual({ token: 5000, items: 5000, pdf: 60_000 });
        });

        it.each([90_000, 0])('applies timeoutMs %i to the PDF too when it allows more time', async timeoutMs => {
            await expect(timeoutsWith({ timeoutMs })).resolves.toEqual({
                token: timeoutMs,
                items: timeoutMs,
                pdf: timeoutMs,
            });
        });

        it('uses the default when timeoutMs is NaN', async () => {
            await expect(timeoutsWith({ timeoutMs: NaN })).resolves.toMatchObject({ items: 30_000 });
        });
    });

    it('passes the retry delays to the HTTP client', async () => {
        nock(STAGING).post(TOKEN_PATH).reply(429, {}, { 'Retry-After': '60' });
        mockToken();
        nock(STAGING).get(API_PATH).reply(200, []);
        const warn = jest.fn();
        const logger = { info: jest.fn(), debug: jest.fn(), error: jest.fn(), warn };

        await createApi({ logger, retryBaseDelayMs: 0, retryMaxDelayMs: 5 }).getAllItems();

        expect(warn).toHaveBeenCalledWith(expect.stringContaining('after 5ms'));
    });

    describe('signal', () => {
        it.each(calls)('cancels %s while it is running', async (_name, call) => {
            mockToken();
            const controller = new AbortController();
            const started = jest.fn(() => controller.abort());
            const scope = nock(STAGING).persist();
            for (const method of ['get', 'post', 'put', 'patch', 'delete'] as const) {
                scope[method](API_PATH).reply(async () => {
                    started();
                    await new Promise(resolve => setTimeout(resolve, 20));
                    return [200, {}];
                });
            }

            const error = (await call(createApi(), { signal: controller.signal }).catch(e => e)) as KeezApiError;

            expect(error).toBeInstanceOf(KeezApiError);
            expect(error.originalError).toMatchObject({ code: 'ERR_CANCELED' });
            expect(started).toHaveBeenCalledTimes(1);
        });

        it('sends nothing, not even a token request, when it is already aborted', async () => {
            const token = mockToken();

            const error = await createApi()
                .getAllItems(undefined, { signal: AbortSignal.abort() })
                .catch(e => e);

            expect(error).toBeInstanceOf(KeezApiError);
            expect(error.originalError).toMatchObject({ code: 'ERR_CANCELED' });
            expect(token.isDone()).toBe(false);
        });

        it('does not wait for the token when the logger aborts the call as the token is requested', async () => {
            let sendToken!: () => void;
            const released = new Promise<void>(resolve => (sendToken = resolve));
            const settled = jest.fn();
            nock(STAGING)
                .post(TOKEN_PATH)
                .reply(async () => {
                    await released;
                    return [200, TOKEN_BODY];
                });
            const controller = new AbortController();
            const logger = { ...noopLogger, info: () => controller.abort() };

            const done = createApi({ logger }).getAllItems(undefined, { signal: controller.signal }).catch(settled);
            await new Promise(resolve => setTimeout(resolve, 50));

            expect(settled).toHaveBeenCalledWith(expect.any(KeezApiError));
            sendToken();
            await done;
        });

        it('cancels one call waiting for the token without failing the calls that share it', async () => {
            let sendToken!: () => void;
            const released = new Promise<void>(resolve => (sendToken = resolve));
            nock(STAGING)
                .post(TOKEN_PATH)
                .reply(async () => {
                    await released;
                    return [200, TOKEN_BODY];
                });
            const items = nock(STAGING).get(API_PATH).reply(200, []);
            const api = createApi();
            const controller = new AbortController();
            const canceled = api.getAllItems(undefined, { signal: controller.signal }).catch(e => e);
            const other = api.getAllItems();

            controller.abort();

            expect((await canceled).originalError).toMatchObject({ code: 'ERR_CANCELED' });
            sendToken();
            await expect(other).resolves.toMatchObject({ data: [] });
            expect(items.isDone()).toBe(true);
        });
    });
});
