import { DEFAULT_INVOICE_QUANTITY } from '@/config/constants';
import { MeasureUnit } from '@/config/measureUnit';
import { InvoiceRequest } from '@/dto/createInvoiceRequest';
import { InvoiceRequestV2 } from '@/dto/invoices';
import { getCurrentDateNumber } from '@/helpers/currentDate';
import { toDateNumber } from '@/helpers/invoiceDate';

/**
 * Converts a single-item (v1) invoice, filling in its defaults.
 * Each field is read by name because spreading would skip getters, e.g. those of an ORM document.
 */
export function toV2Invoice(invoice: InvoiceRequest): InvoiceRequestV2 {
    const currentDate = getCurrentDateNumber();
    const documentDate = toDateNumber(invoice.documentDate ?? currentDate, 'documentDate');

    return {
        series: invoice.series,
        documentDate,
        // Keez refuses a due date before the document date.
        dueDate: invoice.dueDate ?? Math.max(documentDate, currentDate),
        currencyCode: invoice.currencyCode,
        referenceCurrencyCode: invoice.referenceCurrencyCode,
        exchangeRate: invoice.exchangeRate,
        paymentType: invoice.paymentType,
        vatOnCollection: invoice.vatOnCollection,
        partner: invoice.partner,
        items: [
            {
                itemExternalId: invoice.itemId,
                measureUnitId: invoice.measureUnitId ?? MeasureUnit.PIECE,
                quantity: invoice.quantity ?? DEFAULT_INVOICE_QUANTITY,
                unitPrice: invoice.unitPrice,
                unitPriceCurrency: invoice.unitPriceCurrency,
                vatPercent: invoice.vatPercent,
                originalNetAmount: invoice.originalNetAmount,
                originalVatAmount: invoice.originalVatAmount,
                netAmount: invoice.netAmount,
                vatAmount: invoice.vatAmount,
                grossAmount: invoice.grossAmount,
                exciseAmount: invoice.exciseAmount,
                originalNetAmountCurrency: invoice.originalNetAmountCurrency,
                originalVatAmountCurrency: invoice.originalVatAmountCurrency,
                netAmountCurrency: invoice.netAmountCurrency,
                vatAmountCurrency: invoice.vatAmountCurrency,
                grossAmountCurrency: invoice.grossAmountCurrency,
                exciseAmountCurrency: invoice.exciseAmountCurrency,
            },
        ],
    };
}
