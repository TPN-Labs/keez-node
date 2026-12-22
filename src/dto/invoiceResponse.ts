import { Partner } from './createInvoiceRequest';

export interface Item {
    discountGrossValue: number;
    discountNetValue: number;
    discountValueOnNet: boolean;
    discountVatValue: number;
    exciseAmount: number;
    grossAmount: number;
    itemCode: string;
    itemDescription: string;
    itemExternalId: string;
    itemName: string;
    measureUnitId: number;
    netAmount: number;
    originalNetAmount: number;
    originalVatAmount: number;
    quantity: number;
    unMeasureUnit: string;
    unVatCategory: string;
    unVatExemptionReason: string;
    unitPrice: number;
    vatAmount: number;
    vatPercent: number;
    // Amounts in the foreign currency, when Keez returns them. `updateInvoice` needs them on foreign currency invoices.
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
    discountGrossValue: number;
    discountNetValue: number;
    discountValueOnNet: boolean;
    discountVatValue: number;
    documentDate: number;
    dueDate: number;
    exchangeRate: number;
    exciseAmount: number;
    grossAmount: number;
    items: Item[];
    netAmount: number;
    number: number;
    originalNetAmount: number;
    originalVatAmount: number;
    partner: Partner;
    paymentTypeId: number;
    referenceCurrencyCode: string;
    series: string;
    status: string;
    vatAmount: number;
    vatOnCollection: boolean;
}
