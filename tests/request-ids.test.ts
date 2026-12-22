import nock from 'nock';
import { KeezApi } from '@/keezApi';
import { KeezApiError, KeezError } from '@/errors/KeezError';
import { ItemCategory } from '@/config/itemCategory';
import { MeasureUnit } from '@/config/measureUnit';
import { PaymentType } from '@/config/paymentType';
import { InvoiceRequestV2, CreateItemRequest } from '@/index';

const baseDomain = 'https://staging.keez.ro';
const publicApi = '/api/v1.0/public-api';

const item: CreateItemRequest = {
    name: 'Servicii',
    currencyCode: 'RON',
    categoryExternalId: ItemCategory.MISCSRV,
    measureUnitId: MeasureUnit.PIECE,
};

const invoice: InvoiceRequestV2 = {
    series: 'TST',
    documentDate: 20260101,
    dueDate: 20260131,
    currencyCode: 'RON',
    paymentType: PaymentType.BANK_TRANSFER,
    partner: { externalId: 'partner-1' },
    items: [
        {
            itemExternalId: 'item-1',
            measureUnitId: 1,
            quantity: 1,
            unitPrice: 100,
            vatPercent: 21,
            originalNetAmount: 100,
            originalVatAmount: 21,
            netAmount: 100,
            vatAmount: 21,
            grossAmount: 121,
        },
    ],
};

type Call = (api: KeezApi, id: string) => Promise<unknown>;

/** Methods that put the ID in the URL, with the path expected around the encoded ID. */
const pathCalls: [string, Call, string, string][] = [
    ['getInvoiceByExternalId', (api, id) => api.getInvoiceByExternalId(id), 'invoices/', ''],
    ['updateInvoice', (api, id) => api.updateInvoice(id, invoice), 'invoices/', ''],
    ['downloadInvoicePdf', (api, id) => api.downloadInvoicePdf(id), 'invoices/', '/pdf'],
    ['downloadInvoicePdfFile', (api, id) => api.downloadInvoicePdfFile(id), 'invoices/', '/pdf'],
    ['getItemByExternalId', (api, id) => api.getItemByExternalId(id), 'items/', ''],
    ['createItemWithId', (api, id) => api.createItemWithId(id, item), 'items/', ''],
    ['updateItem', (api, id) => api.updateItem(id, item as never), 'items/', ''],
    ['patchItem', (api, id) => api.patchItem(id, { name: 'x' }), 'items/', ''],
];

/** Methods that send the ID in the request body. */
const bodyCalls: [string, Call][] = [
    ['deleteInvoice', (api, id) => api.deleteInvoice(id)],
    ['cancelInvoice', (api, id) => api.cancelInvoice(id)],
    ['validateInvoice', (api, id) => api.validateInvoice(id)],
    ['submitInvoiceToEfactura', (api, id) => api.submitInvoiceToEfactura(id)],
    ['sendInvoice', (api, id) => api.sendInvoice('client@example.com', id)],
];

/** Methods that take no ID, but still have the client EID in the URL. */
const collectionCalls: [string, Call][] = [
    ['getAllInvoices', api => api.getAllInvoices()],
    ['createInvoice', api => api.createInvoice(invoice)],
    ['getAllItems', api => api.getAllItems()],
    ['createItem', api => api.createItem(item)],
];

// sendInvoice is left out: its endpoint has no client EID in the path.
const clientEidCalls: [string, Call][] = [
    ...pathCalls.map(([name, call]): [string, Call] => [name, call]),
    ...bodyCalls.filter(([name]) => name !== 'sendInvoice'),
    ...collectionCalls,
];

describe('IDs in requests', () => {
    let requestedPaths: string[];

    function createApi(clientEid = 'tenantA') {
        return new KeezApi({ applicationId: 'app', clientEid, secret: 'secret', live: false });
    }

    beforeEach(() => {
        requestedPaths = [];
        nock(baseDomain).post('/idp/connect/token').reply(200, { access_token: 'token', expires_in: 3600 });
        // Answers any API request, so a request to the wrong resource succeeds and gets recorded
        const scope = nock(baseDomain).persist();
        for (const method of ['get', 'post', 'put', 'patch', 'delete'] as const) {
            scope[method]((uri: string) => uri.startsWith('/api/')).reply(200, (request: Request) => {
                const { pathname, search } = new URL(request.url);
                requestedPaths.push(pathname + search);
                if (pathname.endsWith('/pdf')) return '%PDF-1.7';
                return { externalId: 'x', invoiceDetails: [], measureUnitId: 1 };
            });
        }
    });

    afterEach(() => {
        nock.cleanAll();
    });

    describe.each(pathCalls)('%s', (_name, call, prefix, suffix) => {
        it.each([
            ['a?b', 'a%3Fb'],
            ['a#b', 'a%23b'],
            ['%2e%2e', '%252e%252e'],
            ['..%2Fx', '..%252Fx'],
        ])('should keep the ID %j in one path segment', async (id, encoded) => {
            await call(createApi(), id);

            const expected = `${publicApi}/tenantA/${prefix}${encoded}${suffix}`;
            expect(requestedPaths.length).toBeGreaterThan(0);
            expect(new Set(requestedPaths)).toEqual(new Set([expected]));
        });

        // Keez decodes %2F and resolves the result, so an encoded slash still changes the resource
        it.each([['.'], ['..'], ['../x'], ['../../tenantB/invoices/secret'], ['a/b'], ['a/'], ['..\\x']])(
            'should reject the ID %j',
            async id => {
                const error = await call(createApi(), id).catch((e: unknown) => e);

                expect(error).toBeInstanceOf(KeezError);
                expect(error).not.toBeInstanceOf(KeezApiError);
                expect(requestedPaths).toEqual([]);
            }
        );
    });

    describe.each([...pathCalls.map(([name, call]): [string, Call] => [name, call]), ...bodyCalls])(
        '%s',
        (_name, call) => {
            // An array comes from a repeated query parameter, and ['..'] would be encoded as '..'
            it.each([[''], [undefined], [null], [123], [['..']], [{}]])('should reject the ID %j', async id => {
                const error = await call(createApi(), id as string).catch((e: unknown) => e);

                expect(error).toBeInstanceOf(KeezError);
                expect(error).not.toBeInstanceOf(KeezApiError);
                expect(requestedPaths).toEqual([]);
            });
        }
    );

    describe.each(clientEidCalls)('client EID in %s', (_name, call) => {
        it('should be encoded', async () => {
            // Some calls reject the generic reply; only the requested path matters here
            await call(createApi('a?b'), 'id-1').catch(() => undefined);

            expect(requestedPaths.length).toBeGreaterThan(0);
            for (const path of requestedPaths) {
                expect(path.startsWith(`${publicApi}/a%3Fb/`)).toBe(true);
            }
        });

        it.each([[''], ['..'], ['x/../tenantB'], [undefined]])('should be rejected when it is %j', async clientEid => {
            const api = new KeezApi({
                applicationId: 'app',
                clientEid: clientEid as string,
                secret: 'secret',
                live: false,
            });

            await expect(call(api, 'id-1')).rejects.toThrow('Invalid client EID');
            expect(requestedPaths).toEqual([]);
        });
    });
});
