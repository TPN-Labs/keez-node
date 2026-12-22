import { buildInvoiceBody } from '@/api/invoices/buildInvoiceBody';
import { PaymentType } from '@/config/paymentType';
import { InvoiceRequest, Partner } from '@/dto/createInvoiceRequest';
import { InvoiceLineItem, InvoiceRequestV2 } from '@/dto/invoices';
import { KeezValidationError } from '@/errors/KeezError';
import { validateInvoice } from '@/helpers/validateInvoice';

// What Keez staging does with an invoice in a foreign currency, checked on the stored invoice and on its PDF:
// - the plain amounts are in `currencyCode` and are the totals of the invoice;
// - the `*Currency` amounts are in `referenceCurrencyCode`;
// - without a `referenceCurrencyCode`, Keez drops `exchangeRate` and the `*Currency` amounts and bills the plain
//   amounts in `currencyCode`: 482 RON sent next to 100 EUR became an invoice of 482 EUR.

const partner: Partner = {
    isLegalPerson: false,
    partnerName: 'Hans Muster',
    countryCode: 'DE',
    countryName: 'Germania',
    countyName: 'Berlin',
    cityName: 'Berlin',
    addressDetails: 'Beispielstr. 1',
};

const eurLine: InvoiceLineItem = {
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
};

const ronCounterpart = {
    unitPriceCurrency: 482,
    originalNetAmountCurrency: 482,
    originalVatAmountCurrency: 101.22,
    netAmountCurrency: 482,
    vatAmountCurrency: 101.22,
    grossAmountCurrency: 583.22,
};

const eurInvoice: InvoiceRequestV2 = {
    series: 'SERIE',
    documentDate: 20260328,
    dueDate: 20260328,
    currencyCode: 'EUR',
    paymentType: PaymentType.BANK_TRANSFER,
    partner,
    items: [eurLine],
};

const eurV1: InvoiceRequest = {
    series: 'SERIE',
    documentDate: 20260328,
    dueDate: 20260328,
    currencyCode: 'EUR',
    itemId: 'item-1',
    paymentType: PaymentType.BANK_TRANSFER,
    partner,
    unitPrice: 100,
    vatPercent: 21,
    originalNetAmount: 100,
    originalVatAmount: 21,
    netAmount: 100,
    vatAmount: 21,
    grossAmount: 121,
};

function currencyKeys(body: object): string[] {
    const { invoiceDetails } = body as { invoiceDetails: object[] };
    return [body, ...invoiceDetails].flatMap(part =>
        Object.entries(part)
            .filter(([key, value]) => key.endsWith('Currency') && value !== undefined)
            .map(([key]) => key)
    );
}

function problemsOf(invoice: InvoiceRequest | InvoiceRequestV2): readonly string[] {
    try {
        validateInvoice(invoice);
    } catch (error) {
        expect(error).toBeInstanceOf(KeezValidationError);
        return (error as KeezValidationError).problems;
    }
    return [];
}

describe('a foreign currency invoice without a referenceCurrencyCode', () => {
    it('is sent with its plain amounts only, which Keez bills in that currency', () => {
        expect(problemsOf(eurInvoice)).toEqual([]);

        const body = buildInvoiceBody(eurInvoice);

        expect(body).toMatchObject({ currencyCode: 'EUR', netAmount: 100, vatAmount: 21, grossAmount: 121 });
        expect(body.exchangeRate).toBeUndefined();
        expect(body.referenceCurrencyCode).toBeUndefined();
        expect(currencyKeys(body)).toEqual([]);
    });

    it('accepts an exchange rate of 1', () => {
        const invoice = { ...eurInvoice, exchangeRate: 1 };

        expect(problemsOf(invoice)).toEqual([]);
        expect(currencyKeys(buildInvoiceBody(invoice))).toEqual([]);
    });

    it.each<[string, Partial<InvoiceRequestV2>]>([
        ['an exchange rate to RON', { exchangeRate: 4.82 }],
        ['a unit price in another currency', { items: [{ ...eurLine, unitPriceCurrency: 482 }] }],
        ['line amounts in another currency', { items: [{ ...eurLine, ...ronCounterpart }] }],
        ['a header amount in another currency', { grossAmountCurrency: 583.22 }],
        ['a rate and amounts in another currency', { exchangeRate: 4.82, items: [{ ...eurLine, ...ronCounterpart }] }],
    ])('is rejected with %s, which Keez would drop', (_name, fields) => {
        const invoice = { ...eurInvoice, ...fields };

        const problems = problemsOf(invoice);

        expect(problems).toHaveLength(1);
        expect(problems[0]).toMatch(/^referenceCurrencyCode is required /);
        expect(problems[0]).toContain('EUR');
        expect(() => buildInvoiceBody(invoice)).toThrow(KeezValidationError);
    });

    it.each<[string, Partial<InvoiceRequest>]>([
        ['an exchange rate to RON', { exchangeRate: 4.82 }],
        ['a unit price in another currency', { unitPriceCurrency: 482 }],
        ['amounts in another currency', ronCounterpart],
    ])('is rejected in the v1 format with %s', (_name, fields) => {
        const problems = problemsOf({ ...eurV1, ...fields });

        expect(problems).toHaveLength(1);
        expect(problems[0]).toMatch(/^referenceCurrencyCode is required /);
    });

    it('is accepted in the v1 format with plain amounts only', () => {
        expect(problemsOf(eurV1)).toEqual([]);
        expect(currencyKeys(buildInvoiceBody(eurV1))).toEqual([]);
    });
});

describe('a foreign currency invoice with a referenceCurrencyCode', () => {
    it('sends both sets of amounts, with the plain ones in currencyCode', () => {
        const invoice: InvoiceRequestV2 = {
            ...eurInvoice,
            referenceCurrencyCode: 'RON',
            exchangeRate: 4.82,
            items: [{ ...eurLine, ...ronCounterpart }],
        };

        expect(problemsOf(invoice)).toEqual([]);

        expect(buildInvoiceBody(invoice)).toMatchObject({
            currencyCode: 'EUR',
            referenceCurrencyCode: 'RON',
            exchangeRate: 4.82,
            netAmount: 100,
            grossAmount: 121,
            netAmountCurrency: 482,
            grossAmountCurrency: 583.22,
            invoiceDetails: [{ unitPrice: 100, unitPriceCurrency: 482, grossAmount: 121, grossAmountCurrency: 583.22 }],
        });
    });

    it('still requires the exchange rate and the amounts in the reference currency', () => {
        const problems = problemsOf({ ...eurInvoice, referenceCurrencyCode: 'RON' });

        expect(problems).toEqual([expect.stringMatching(/^exchangeRate is required /)]);
    });
});
