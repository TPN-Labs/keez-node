import nock from 'nock';
import { apiCreateInvoice } from '../src/api/invoices/create';
import { apiUpdateInvoice } from '../src/api/invoices/update';
import { InvoiceLineItem, InvoiceRequestV2 } from '../src/dto/invoices';
import { PaymentType } from '../src/config/paymentType';

const STAGING_DOMAIN = 'https://staging.keez.ro';
const INVOICES_PATH = '/api/v1.0/public-api/test-client-eid/invoices';

const params = {
    baseDomain: STAGING_DOMAIN,
    appId: 'test-app-id',
    appClientId: 'test-client-eid',
    bearerToken: 'test-token',
};

function line(overrides: Partial<InvoiceLineItem> = {}): InvoiceLineItem {
    return {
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
        ...overrides,
    };
}

function invoice(items: InvoiceLineItem[], overrides: Partial<InvoiceRequestV2> = {}): InvoiceRequestV2 {
    return {
        series: 'INV',
        documentDate: 20250101,
        dueDate: 20250115,
        currencyCode: 'RON',
        paymentType: PaymentType.BANK_TRANSFER,
        partner: {
            isLegalPerson: false,
            partnerName: 'John Doe',
            identificationNumber: '1234',
            countryCode: 'RO',
            countryName: 'Romania',
            countyCode: 'RO.B',
            countyName: 'Bucuresti',
            cityName: 'Bucharest',
            addressDetails: 'Street 1',
        },
        items,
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

describe.each([
    ['create', sendCreate],
    ['update', sendUpdate],
])('v2 invoice header totals on %s', (_name, send) => {
    afterEach(() => {
        nock.cleanAll();
    });

    test('should send header totals equal to the sum of the lines', async () => {
        const body = await send(
            invoice([
                line({ exciseAmount: 5 }),
                line({
                    originalNetAmount: 50,
                    originalVatAmount: 10.5,
                    netAmount: 40,
                    vatAmount: 8.4,
                    grossAmount: 48.4,
                    exciseAmount: 2.5,
                }),
            ])
        );

        expect(body).toMatchObject({
            originalNetAmount: 150,
            originalVatAmount: 31.5,
            netAmount: 140,
            vatAmount: 29.4,
            grossAmount: 169.4,
            exciseAmount: 7.5,
        });
        expect(body.invoiceDetails).toHaveLength(2);
    });

    test('should round totals to 2 decimals and default excise to 0', async () => {
        const body = await send(
            invoice([
                line({ netAmount: 0.1, vatAmount: 1.1, grossAmount: 1.2 }),
                line({ netAmount: 0.2, vatAmount: 2.2, grossAmount: 2.4 }),
            ])
        );

        expect(body).toMatchObject({ netAmount: 0.3, vatAmount: 3.3, grossAmount: 3.6, exciseAmount: 0 });
    });

    test('should not send header discount fields when nothing is discounted', async () => {
        const body = await send(invoice([line()]));

        expect(Object.keys(body).filter(key => key.startsWith('discount'))).toEqual([]);
    });

    // Figures from https://app.keez.ro/help/api/example_RON_RON_w_discount_header_percent.html
    test('should send a global discount with values summed from the lines', async () => {
        const discount = { discountType: 'Percent', discountPercent: 10, discountValueOnNet: true } as const;
        const body = await send(
            invoice(
                [
                    line({ ...discount, discountNetValue: 3, discountVatValue: 0.63, discountGrossValue: 3.63 }),
                    line({ ...discount, discountNetValue: 4, discountVatValue: 0.84, discountGrossValue: 4.84 }),
                ],
                discount
            )
        );

        expect(body).toMatchObject({
            ...discount,
            discountNetValue: 7,
            discountVatValue: 1.47,
            discountGrossValue: 8.47,
        });
    });

    // Mirrors https://app.keez.ro/help/api/example_RON_RON_w_discount_details_percent.html
    test('should sum line-only discounts without declaring a global discount type', async () => {
        const body = await send(
            invoice([
                line({
                    discountType: 'Percent',
                    discountPercent: 25,
                    discountNetValue: 28.75,
                    discountVatValue: 6.04,
                    discountGrossValue: 34.79,
                }),
                line(),
            ])
        );

        expect(body).toMatchObject({ discountNetValue: 28.75, discountVatValue: 6.04, discountGrossValue: 34.79 });
        expect(body).not.toHaveProperty('discountType');
        expect(body).not.toHaveProperty('discountPercent');
    });
});
