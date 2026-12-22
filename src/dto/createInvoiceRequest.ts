import { PaymentType } from '@/config/paymentType';

export interface Partner {
    /** Required for natural persons. */
    addressDetails?: string;
    cityName: string;
    countryCode: string;
    countryName: string;
    /** Required for partners in Romania. */
    countyCode?: string;
    countyName: string;
    /** Required for legal persons. */
    identificationNumber?: string;
    isLegalPerson: boolean;
    partnerName: string;
}

export interface InvoiceDetail {
    itemExternalId: string;
    measureUnitId: number;
    quantity: number;
    unitPrice: number;
    unitPriceCurrency: number;
    vatPercent: number;
    originalNetAmount: number;
    originalVatAmount: number;
    netAmount: number;
    vatAmount: number;
    grossAmount: number;
    exciseAmount: number;
    itemName?: string;
    itemDescription?: string;
    discountType?: 'Percent' | 'Value';
    discountPercent?: number;
    discountValueOnNet?: boolean;
    discountNetValue?: number;
    discountGrossValue?: number;
    discountVatValue?: number;
    originalNetAmountCurrency?: number;
    originalVatAmountCurrency?: number;
    discountNetValueCurrency?: number;
    discountGrossValueCurrency?: number;
    discountVatValueCurrency?: number;
    netAmountCurrency?: number;
    vatAmountCurrency?: number;
    grossAmountCurrency?: number;
    exciseAmountCurrency?: number;
}

export interface InvoiceRequest {
    currencyCode: string;
    /**
     * Currency the invoice is priced in: 'EUR' for an invoice issued in RON but priced in EUR. For an invoice with
     * EUR amounts only, set both this and `currencyCode` to 'EUR'.
     */
    referenceCurrencyCode?: string;
    /** Exchange rate to RON, or 1 for an invoice with EUR amounts only. Required on foreign currency invoices. */
    exchangeRate?: number;
    documentDate?: number;
    dueDate?: number;
    itemId: string;
    measureUnitId?: number;
    partner: Partner;
    paymentType: PaymentType;
    quantity?: number;
    series: string;
    unitPrice: number;
    unitPriceCurrency?: number;
    vatPercent: number;
    /**
     * This and the other plain amounts are in RON, also when `currencyCode` is 'EUR'. The foreign currency amounts go
     * in the `*Currency` fields. Only invoices with a single foreign currency (rate 1) have plain amounts in it.
     */
    originalNetAmount: number;
    originalVatAmount: number;
    netAmount: number;
    vatAmount: number;
    grossAmount: number;
    exciseAmount?: number;
    originalNetAmountCurrency?: number;
    originalVatAmountCurrency?: number;
    netAmountCurrency?: number;
    vatAmountCurrency?: number;
    grossAmountCurrency?: number;
    exciseAmountCurrency?: number;
    vatOnCollection?: boolean;
}
