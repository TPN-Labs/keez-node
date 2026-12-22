import { Partner } from './createInvoiceRequest';

/** The invoice that a storno invoice reverses. */
export interface InvoiceStorno {
    series: string;
    number: number;
    /** As `yyyyMMdd`. */
    date: number;
}

export interface Item {
    discountGrossValue?: number;
    discountNetValue?: number;
    discountValueOnNet?: boolean;
    discountVatValue?: number;
    /** In the Keez docs, but not seen in staging responses. */
    discountType?: 'Percent' | 'Value';
    /** In the Keez docs, but not seen in staging responses. */
    discountPercent?: number;
    exciseAmount?: number;
    grossAmount: number;
    itemCode: string;
    itemDescription?: string;
    itemExternalId: string;
    itemName: string;
    measureUnitId: number;
    netAmount: number;
    originalNetAmount: number;
    originalVatAmount: number;
    quantity: number;
    unMeasureUnit: string;
    unVatCategory?: string;
    unVatExemptionReason?: string;
    unitPrice: number;
    vatAmount: number;
    vatPercent: number;
    // Amounts in `referenceCurrencyCode`, when the invoice has two currencies. `updateInvoice` needs them on such invoices.
    unitPriceCurrency?: number;
    originalNetAmountCurrency?: number;
    originalVatAmountCurrency?: number;
    netAmountCurrency?: number;
    vatAmountCurrency?: number;
    grossAmountCurrency?: number;
    exciseAmountCurrency?: number;
    discountNetValueCurrency?: number;
    discountGrossValueCurrency?: number;
    discountVatValueCurrency?: number;
}

export interface InvoiceResponse {
    /** The `notes` of the invoice request. Missing when the invoice has none. */
    comments?: string;
    currencyCode: string;
    discountGrossValue?: number;
    discountNetValue?: number;
    discountValueOnNet?: boolean;
    discountVatValue?: number;
    documentDate: number;
    dueDate: number;
    exchangeRate: number;
    exciseAmount?: number;
    grossAmount: number;
    /** The invoice lines, which Keez calls `invoiceDetails`. Named as in `InvoiceRequestV2`. */
    items: Item[];
    netAmount: number;
    number: number;
    originalNetAmount: number;
    originalVatAmount: number;
    partner: Partner;
    paymentTypeId: number;
    referenceCurrencyCode?: string;
    series: string;
    status: string;
    vatAmount: number;
    vatOnCollection: boolean;
    /** Amount still to be paid. Returned by Keez, but not in its docs. */
    remainingAmount: number;
    /** Returned by Keez, but not in its docs. */
    exciseAmountLocal?: number;
    // Amounts in `referenceCurrencyCode`. Keez leaves them out on invoices with a single currency.
    originalNetAmountCurrency?: number;
    originalVatAmountCurrency?: number;
    netAmountCurrency?: number;
    vatAmountCurrency?: number;
    grossAmountCurrency?: number;
    exciseAmountCurrency?: number;
    discountNetValueCurrency?: number;
    discountGrossValueCurrency?: number;
    discountVatValueCurrency?: number;
    /** Missing when it was not set. */
    supplierLocation?: boolean;
    /** Only on invoices with a global discount. */
    discountType?: 'Percent' | 'Value';
    /** Only on invoices with a global percentage discount. */
    discountPercent?: number;
    // In the Keez docs, but not seen in staging responses, not even for storno invoices.
    externalId?: string;
    storno?: InvoiceStorno | null;
}
