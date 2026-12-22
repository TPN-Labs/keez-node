import { PaymentType } from '@/config/paymentType';
import { Partner, PartnerReference } from '@/dto/createInvoiceRequest';
import { InvoiceDate } from '@/helpers/invoiceDate';
import { InvoiceStorno } from '@/dto/invoiceResponse';

export interface InvoiceLineItem {
    readonly itemExternalId: string;
    readonly measureUnitId: number;
    readonly quantity: number;
    readonly unitPrice: number;
    readonly unitPriceCurrency?: number;
    readonly vatPercent: number;
    /**
     * This and the other plain amounts are in `currencyCode`, and are the totals Keez bills. The `*Currency` fields
     * hold the same amounts in `referenceCurrencyCode`, and are only sent when the invoice has one.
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
    readonly series: string;
    /**
     * Defaults to the next number of the series, or to 1 in a new series. Set it to choose the first number of a new
     * series, or to make `createInvoice` safe to repeat: Keez rejects a number already used in the series.
     * An update without it keeps the current number.
     */
    readonly number?: number;
    readonly documentDate: InvoiceDate;
    readonly dueDate: InvoiceDate;
    readonly currencyCode: string;
    readonly paymentType: PaymentType;
    readonly partner: Partner | PartnerReference;
    readonly items: InvoiceLineItem[];
    readonly vatOnCollection?: boolean;
    /**
     * The invoice that this one reverses. The quantities and amounts of a storno invoice are negative; unit prices
     * stay positive. Leave it out, or set it to null, on any other invoice.
     * Set it again on every update: an update without it removes the reference, and a fetched invoice lacks it.
     */
    readonly storno?: InvoiceStorno | null;
    /** Whether the place of supply is in Romania. An update without it clears it. */
    readonly supplierLocation?: boolean;
    /**
     * Currency of the `*Currency` amounts: 'EUR' for an invoice issued in RON but priced in EUR. Leave it out when
     * all amounts are in `currencyCode`. Keez then drops any `exchangeRate` and `*Currency` amounts, so sending them
     * without it throws.
     */
    readonly referenceCurrencyCode?: string;
    /** Rate between `currencyCode` and `referenceCurrencyCode`. Required when the two differ, otherwise left out. */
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
