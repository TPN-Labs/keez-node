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

    // The documented line-discount bodies send discountValueOnNet on the header, without a discountType.
    test('should send the discountValueOnNet shared by the discounted lines', async () => {
        const discounted = { discountType: 'Percent', discountPercent: 25, discountNetValue: 28.75 } as const;
        const shared = await send(invoice([line({ ...discounted, discountValueOnNet: true }), line()]));
        const mixed = await send(
            invoice([
                line({ ...discounted, discountValueOnNet: true }),
                line({ ...discounted, discountValueOnNet: false }),
            ])
        );

        expect(shared.discountValueOnNet).toBe(true);
        expect(shared).not.toHaveProperty('discountType');
        expect(mixed).not.toHaveProperty('discountValueOnNet');
    });

    test('should round line amounts and sum the rounded lines', async () => {
        const unrounded = line({ netAmount: 9.99, vatAmount: 9.99 * 0.21, grossAmount: 9.99 * 1.21 });
        const body = await send(invoice([unrounded, unrounded, unrounded]));

        expect(body).toMatchObject({ netAmount: 29.97, vatAmount: 6.3, grossAmount: 36.27 });
        expect((body.invoiceDetails as Body[])[0]).toMatchObject({
            netAmount: 9.99,
            vatAmount: 2.1,
            grossAmount: 12.09,
        });
    });

    test.each([1, -1])('should round half cents away from zero (sign %i)', async sign => {
        const body = await send(
            invoice([line({ netAmount: sign * 7.5, vatAmount: sign * 1.575, grossAmount: sign * 9.075 })])
        );

        expect(body).toMatchObject({ netAmount: sign * 7.5, vatAmount: sign * 1.58, grossAmount: sign * 9.08 });
    });

    test('should leave out totals of amounts that a line lacks', async () => {
        const simplified = { itemExternalId: 'item-1', quantity: 2, unitPrice: 50 } as InvoiceLineItem;

        for (const items of [[simplified], [line(), simplified]]) {
            const body = await send(invoice(items));
            for (const total of ['originalNetAmount', 'originalVatAmount', 'netAmount', 'vatAmount', 'grossAmount']) {
                expect(body).not.toHaveProperty(total);
            }
        }
    });

    test('should add up amounts that arrive as numeric strings', async () => {
        const row = (netAmount: string) => line({ netAmount: netAmount as unknown as number });

        expect((await send(invoice([row('100'), row('50')]))).netAmount).toBe(150);
        expect((await send(invoice([row('100.10'), row('50.20')]))).netAmount).toBe(150.3);
    });

    test('should send every field under its Keez name', async () => {
        const discount = { discountType: 'Percent', discountPercent: 10, discountValueOnNet: true } as const;
        const amounts = {
            originalNetAmount: 30,
            originalVatAmount: 6.3,
            netAmount: 27,
            vatAmount: 5.67,
            grossAmount: 32.67,
            exciseAmount: 1.25,
            discountNetValue: 3,
            discountVatValue: 0.63,
            discountGrossValue: 3.63,
        };
        const currencyAmounts = {
            originalNetAmountCurrency: 6,
            originalVatAmountCurrency: 1.26,
            netAmountCurrency: 5.4,
            vatAmountCurrency: 1.13,
            grossAmountCurrency: 6.53,
            exciseAmountCurrency: 0.25,
            discountNetValueCurrency: 0.6,
            discountVatValueCurrency: 0.13,
            discountGrossValueCurrency: 0.73,
        };
        const item = line({
            ...discount,
            ...amounts,
            ...currencyAmounts,
            quantity: 2,
            unitPrice: 15,
            unitPriceCurrency: 3,
            description: 'Sprint 12',
        });
        const request = invoice([item], {
            ...discount,
            notes: 'PO 4711',
            vatOnCollection: true,
            referenceCurrencyCode: 'EUR',
            exchangeRate: 5,
        });

        expect(await send(request)).toEqual({
            series: 'INV',
            documentDate: 20250101,
            dueDate: 20250115,
            currencyCode: 'RON',
            paymentTypeId: PaymentType.BANK_TRANSFER,
            vatOnCollection: true,
            referenceCurrencyCode: 'EUR',
            exchangeRate: 5,
            comments: 'PO 4711',
            ...discount,
            ...amounts,
            ...currencyAmounts,
            partner: request.partner,
            invoiceDetails: [
                {
                    itemExternalId: 'item-1',
                    measureUnitId: 1,
                    quantity: 2,
                    unitPrice: 15,
                    unitPriceCurrency: 3,
                    vatPercent: 21,
                    ...discount,
                    ...amounts,
                    ...currencyAmounts,
                    itemDescription: 'Sprint 12',
                },
            ],
        });
    });
});
