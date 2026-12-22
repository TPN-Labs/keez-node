import { buildInvoiceBody } from '@/api/invoices/buildInvoiceBody';
import { PaymentType } from '@/config/paymentType';
import { InvoiceRequest } from '@/dto/createInvoiceRequest';
import { InvoiceRequestV2 } from '@/dto/invoices';

const amounts = {
    originalNetAmount: 482,
    originalVatAmount: 101.22,
    netAmount: 482,
    vatAmount: 101.22,
    grossAmount: 583.22,
};
const currencyAmounts = {
    originalNetAmountCurrency: 100,
    originalVatAmountCurrency: 21,
    netAmountCurrency: 100,
    vatAmountCurrency: 21,
    grossAmountCurrency: 121,
};
const header = {
    series: 'INV',
    documentDate: 20260328,
    dueDate: 20260430,
    currencyCode: 'EUR',
    exchangeRate: 4.82,
    paymentType: PaymentType.BANK_TRANSFER,
    partner: { externalId: 'partner-1' },
    vatOnCollection: true,
};
const v1: InvoiceRequest = {
    ...header,
    itemId: 'item-1',
    unitPrice: 482,
    unitPriceCurrency: 100,
    vatPercent: 21,
    ...amounts,
    ...currencyAmounts,
};
const v2: InvoiceRequestV2 = {
    ...header,
    items: [
        {
            itemExternalId: 'item-1',
            measureUnitId: 1,
            quantity: 1,
            unitPrice: 482,
            unitPriceCurrency: 100,
            vatPercent: 21,
            ...amounts,
            ...currencyAmounts,
        },
    ],
};

/** The body as Keez receives it. */
const sent = (invoice: InvoiceRequest | InvoiceRequestV2) => JSON.parse(JSON.stringify(buildInvoiceBody(invoice)));

describe('buildInvoiceBody', () => {
    it.each([
        ['v1', v1],
        ['v2', v2],
    ])('builds the whole body of a %s invoice', (_version, invoice) => {
        expect(sent(invoice)).toEqual({
            series: 'INV',
            documentDate: 20260328,
            dueDate: 20260430,
            currencyCode: 'EUR',
            exchangeRate: 4.82,
            paymentTypeId: PaymentType.BANK_TRANSFER,
            vatOnCollection: true,
            partner: { externalId: 'partner-1' },
            ...amounts,
            ...currencyAmounts,
            exciseAmount: 0,
            exciseAmountCurrency: 0,
            invoiceDetails: [
                {
                    itemExternalId: 'item-1',
                    measureUnitId: 1,
                    quantity: 1,
                    unitPrice: 482,
                    unitPriceCurrency: 100,
                    vatPercent: 21,
                    ...amounts,
                    ...currencyAmounts,
                    exciseAmount: 0,
                    exciseAmountCurrency: 0,
                },
            ],
        });
    });

    it('reads fields of a v1 invoice that spreading would skip, e.g. those of an ORM document', () => {
        const document = Object.create(v1) as InvoiceRequest;

        expect(sent(document)).toEqual(sent(v1));
    });

    it('rounds v1 amounts to the 2 decimals Keez takes, like those of v2', () => {
        const body = sent({ ...v1, netAmount: 482.004 });

        expect(body.netAmount).toBe(482);
        expect(body.invoiceDetails[0].netAmount).toBe(482);
    });
});
