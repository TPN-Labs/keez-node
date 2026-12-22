import { PaymentType } from '@/config/paymentType';
import { Partner, PartnerReference } from '@/dto/createInvoiceRequest';
import { InvoiceStorno } from '@/dto/invoiceResponse';

export interface InvoiceLineItem {
    readonly itemExternalId: string;
    readonly measureUnitId: number;
    readonly quantity: number;
    readonly unitPrice: number;
    readonly unitPriceCurrency?: number;
    readonly vatPercent: number;
    /**
     * This and the other plain amounts are in RON, also when `currencyCode` is 'EUR'. The foreign currency amounts go
     * in the `*Currency` fields. Only invoices with a single foreign currency (rate 1) have plain amounts in it.
     */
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
    /** Printed under the item name. Sent to Keez as `itemDescription`. */
    readonly description?: string;
}

export interface InvoiceRequestV2 {
    /**
     * Your own identifier for the new invoice, unique per invoice. Keez generates one when it is left out.
     * Slashes and backslashes are not allowed, because the other methods could not use such an identifier.
     * Only used by `createInvoice`: `updateInvoice` takes the identifier as its first argument.
     */
    readonly externalId?: string;
    readonly series: string;
    /**
     * Number of the first invoice in a new series, which otherwise starts at 1. Leave it out once the series has an
     * invoice: Keez then assigns the next number.
     */
    readonly number?: number;
    readonly documentDate: number;
    readonly dueDate: number;
    readonly currencyCode: string;
    readonly paymentType: PaymentType;
    readonly partner: Partner | PartnerReference;
    readonly items: InvoiceLineItem[];
    readonly vatOnCollection?: boolean;
    /**
     * The invoice that this one reverses. The quantities and amounts of a storno invoice are negative; unit prices
     * stay positive. Leave it out, or set it to null, on any other invoice.
     * Set it again on every update: Keez has not been seen to return it, so a fetched invoice lacks it.
     */
    readonly storno?: InvoiceStorno | null;
    /** Whether the place of supply is in Romania. Set it again on every update, as for `storno`. */
    readonly supplierLocation?: boolean;
    /**
     * Currency the invoice is priced in: 'EUR' for an invoice issued in RON but priced in EUR. For an invoice with
     * EUR amounts only, set both this and `currencyCode` to 'EUR'.
     */
    readonly referenceCurrencyCode?: string;
    /** Exchange rate to RON, or 1 for an invoice with EUR amounts only. Required on foreign currency invoices. */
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
    /** Defaults to the total of the lines. */
    readonly discountNetValueCurrency?: number;
    /** Defaults to the total of the lines. */
    readonly discountGrossValueCurrency?: number;
    /** Defaults to the total of the lines. */
    readonly discountVatValueCurrency?: number;
    /** Printed at the bottom of the invoice. Sent to Keez as `comments`. */
    readonly notes?: string;
    /**
     * Set only for a global (whole-invoice) discount. Keez then requires every line to carry the same discount
     * settings and its own discount values. The header discount values are summed from the lines.
     */
    readonly discountType?: 'Percent' | 'Value';
    /** Required when `discountType` is 'Percent'. Leave it out for 'Value'. */
    readonly discountPercent?: number;
    /** Defaults to the value the discounted lines share. */
    readonly discountValueOnNet?: boolean;
}
