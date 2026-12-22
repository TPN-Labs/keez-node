import { readFileSync } from 'fs';
import { join } from 'path';
import { InvoiceRequestV2 } from '@/dto/invoices';

export interface DocsInvoice {
    paymentTypeId: number;
    invoiceDetails: Record<string, unknown>[];
    storno?: { series: string; number: number; date: number };
    [field: string]: unknown;
}

export function readDocsExample(name: string): DocsInvoice {
    const body = JSON.parse(readFileSync(join(__dirname, '../../fixtures/keez-docs', `${name}.json`), 'utf8'));
    if (body.storno) {
        // The storno example has these as strings, but the library types them as the numbers they are elsewhere
        body.storno = { ...body.storno, number: Number(body.storno.number), date: Number(body.storno.date) };
    }
    return body;
}

/**
 * The library input for a request body of the Keez docs. The header totals are left out, so that the library has to
 * calculate them.
 */
export function toInvoiceRequest(body: DocsInvoice, changes: Partial<InvoiceRequestV2> = {}): InvoiceRequestV2 {
    const request = {
        series: body.series,
        documentDate: body.documentDate,
        dueDate: body.dueDate,
        vatOnCollection: body.vatOnCollection,
        currencyCode: body.currencyCode,
        referenceCurrencyCode: body.referenceCurrencyCode,
        exchangeRate: body.exchangeRate,
        paymentType: body.paymentTypeId,
        discountType: body.discountType,
        discountPercent: body.discountPercent,
        storno: body.storno,
        partner: body.partner,
        items: body.invoiceDetails,
        ...changes,
    };
    // The docs leave out partner fields that the types require
    return request as unknown as InvoiceRequestV2;
}
