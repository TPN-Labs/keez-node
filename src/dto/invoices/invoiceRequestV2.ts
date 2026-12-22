import { PaymentType } from '@/config/paymentType';
import { Partner } from '@/dto/createInvoiceRequest';

export interface InvoiceLineItem {
    readonly itemExternalId: string;
    readonly measureUnitId: number;
    readonly quantity: number;
    readonly unitPrice: number;
    readonly unitPriceCurrency?: number;
    readonly vatPercent: number;
    readonly originalNetAmount: number;
    readonly originalVatAmount: number;
    readonly netAmount: number;
    readonly vatAmount: number;
    readonly grossAmount: number;
    readonly exciseAmount?: number;
    readonly discountType?: 'Percent' | 'Value';
    readonly discountPercent?: number;
    readonly discountValueOnNet?: boolean;
    readonly discountNetValue?: number;
    readonly discountGrossValue?: number;
    readonly discountVatValue?: number;
    readonly originalNetAmountCurrency?: number;
    readonly originalVatAmountCurrency?: number;
    readonly netAmountCurrency?: number;
    readonly vatAmountCurrency?: number;
    readonly grossAmountCurrency?: number;
    readonly exciseAmountCurrency?: number;
    readonly discountNetValueCurrency?: number;
    readonly discountGrossValueCurrency?: number;
    readonly discountVatValueCurrency?: number;
    readonly description?: string;
}

export interface InvoiceRequestV2 {
    readonly series: string;
    readonly documentDate: number;
    readonly dueDate: number;
    readonly currencyCode: string;
    readonly paymentType: PaymentType;
    readonly partner: Partner;
    readonly items: InvoiceLineItem[];
    readonly vatOnCollection?: boolean;
    /** Reference currency, e.g. 'EUR' for an invoice issued in RON but priced in EUR. */
    readonly referenceCurrencyCode?: string;
    /** Exchange rate to RON. Required when a currency other than RON is involved. */
    readonly exchangeRate?: number;
    /** Defaults to the total of the lines. */
    readonly originalNetAmountCurrency?: number;
    /** Defaults to the total of the lines. */
    readonly originalVatAmountCurrency?: number;
    /** Defaults to the total of the lines. */
    readonly netAmountCurrency?: number;
    /** Defaults to the total of the lines. */
    readonly vatAmountCurrency?: number;
    /** Defaults to the total of the lines. */
    readonly grossAmountCurrency?: number;
    /** Defaults to the total of the lines. */
    readonly exciseAmountCurrency?: number;
    readonly notes?: string;
}
