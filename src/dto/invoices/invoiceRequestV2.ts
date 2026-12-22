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
    readonly exchangeRate?: number;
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
