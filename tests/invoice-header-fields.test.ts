import nock from 'nock';
import { apiCreateInvoice } from '../src/api/invoices/create';
import { apiUpdateInvoice } from '../src/api/invoices/update';
import { InvoiceLineItem, InvoiceRequestV2 } from '../src/dto/invoices';
import { PaymentType } from '../src/config/paymentType';
import { noopLogger } from '../src/helpers/keezLogger';

const STAGING_DOMAIN = 'https://staging.keez.ro';
const INVOICES_PATH = '/api/v1.0/public-api/test-client-eid/invoices';

const params = {
    baseDomain: STAGING_DOMAIN,
    appId: 'test-app-id',
    appClientId: 'test-client-eid',
    bearerToken: 'test-token',
};

const LINE: InvoiceLineItem = {
    itemExternalId: 'item-1',
    measureUnitId: 1,
    quantity: 2,
    unitPrice: 50,
    vatPercent: 21,
    originalNetAmount: 100,
    originalVatAmount: 21,
    netAmount: 100,
    vatAmount: 21,
    grossAmount: 121,
};

function invoice(overrides: Partial<InvoiceRequestV2> = {}): InvoiceRequestV2 {
    return {
        series: 'SERIE',
        documentDate: 20260328,
        dueDate: 20260328,
        currencyCode: 'RON',
        paymentType: PaymentType.BANK_TRANSFER,
        partner: { externalId: 'partner-1' },
        items: [LINE],
        ...overrides,
    };
}

type Body = Record<string, unknown>;

async function sendCreate(request: InvoiceRequestV2): Promise<Body> {
    let sent: Body = {};
    nock(STAGING_DOMAIN)
        .post(INVOICES_PATH, (body: Body) => {
            sent = body;
            return true;
        })
        .reply(201, { externalId: 'inv-123' });
    await apiCreateInvoice({ ...params, invoice: request });
    return sent;
}

async function sendUpdate(request: InvoiceRequestV2): Promise<Body> {
    let sent: Body = {};
    nock(STAGING_DOMAIN)
        .put(`${INVOICES_PATH}/inv-123`, (body: Body) => {
            sent = body;
            return true;
        })
        .reply(200);
    await apiUpdateInvoice({ ...params, invoiceId: 'inv-123', invoice: request });
    return sent;
}

afterEach(() => {
    nock.cleanAll();
});

describe.each([
    ['create', sendCreate],
    ['update', sendUpdate],
])('v2 optional header fields on %s', (_name, send) => {
    test('should send the starting number of a new series', async () => {
        expect(await send(invoice({ series: 'NEW', number: 500 }))).toMatchObject({ series: 'NEW', number: 500 });
    });

    test.each([true, false])('should send supplierLocation %s', async supplierLocation => {
        expect(await send(invoice({ supplierLocation }))).toMatchObject({ supplierLocation });
    });

    // Figures from https://app.keez.ro/help/api/example_storno.html
    test('should send a storno invoice with negative totals', async () => {
        const body = await send(
            invoice({
                storno: { series: 'SERIE', number: 10, date: 20240215 },
                items: [
                    {
                        ...LINE,
                        quantity: -2,
                        originalNetAmount: -100,
                        originalVatAmount: -21,
                        netAmount: -100,
                        vatAmount: -21,
                        grossAmount: -121,
                    },
                ],
            })
        );

        expect(body).toMatchObject({
            storno: { series: 'SERIE', number: 10, date: 20240215 },
            originalNetAmount: -100,
            originalVatAmount: -21,
            netAmount: -100,
            vatAmount: -21,
            grossAmount: -121,
            invoiceDetails: [{ quantity: -2, unitPrice: 50, netAmount: -100, grossAmount: -121 }],
        });
    });

    test('should leave out the fields that are not set', async () => {
        const body = await send(invoice({ storno: null }));

        for (const field of ['externalId', 'number', 'storno', 'supplierLocation']) {
            expect(body).not.toHaveProperty(field);
        }
    });
});

describe('externalId of a v2 invoice', () => {
    test('should be sent on create', async () => {
        expect(await sendCreate(invoice({ externalId: 'order-42' }))).toMatchObject({ externalId: 'order-42' });
    });

    test.each([
        ['another ID', 'generated', 1],
        ['the same ID', 'order-42', 0],
    ])(
        'should return the ID from Keez and warn only when it is not the chosen one (%s)',
        async (_name, returnedId, warnings) => {
            nock(STAGING_DOMAIN).post(INVOICES_PATH).reply(201, { externalId: returnedId });
            const logger = { ...noopLogger, warn: jest.fn() };

            const result = await apiCreateInvoice({ ...params, invoice: invoice({ externalId: 'order-42' }), logger });

            expect(result).toBe(returnedId);
            expect(logger.warn).toHaveBeenCalledTimes(warnings);
        }
    );

    test('should not be sent on update, where the invoice is chosen by the ID in the URL', async () => {
        expect(await sendUpdate(invoice({ externalId: 'order-42' }))).not.toHaveProperty('externalId');
    });

    test.each(['', '  '])('should be rejected before any request when it is blank (%j)', async externalId => {
        const scope = nock(STAGING_DOMAIN).post(INVOICES_PATH).reply(201, { externalId: 'generated' });

        await expect(apiCreateInvoice({ ...params, invoice: invoice({ externalId }) })).rejects.toThrow('externalId');
        expect(scope.isDone()).toBe(false);
    });

    test.each(['ORD/42', 'ORD\\42', '.', '..', 42 as unknown as string])(
        'should be rejected on create when no other method could use it (%j)',
        async externalId => {
            const scope = nock(STAGING_DOMAIN).post(INVOICES_PATH).reply(201, { externalId });

            await expect(apiCreateInvoice({ ...params, invoice: invoice({ externalId }) })).rejects.toThrow(
                'externalId'
            );
            expect(scope.isDone()).toBe(false);
        }
    );
});
