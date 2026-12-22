import { PaymentType } from '@/config/paymentType';
import { InvoiceDate } from '@/helpers/invoiceDate';

interface PartnerDetails {
    /** Identifier of a partner that already exists in Keez, which rejects an unknown one. See `PartnerReference`. */
    externalId?: string;
    /** Keez requires it for natural persons. */
    addressDetails?: string;
    /** For Bucharest, Keez only accepts a sector, e.g. 'Sector 1'. */
    cityName: string;
    countryCode: string;
    countryName: string;
    /** ISO 3166-2 code, e.g. 'RO-B'. Keez requires it for partners in Romania. */
    countyCode?: string;
    countyName: string;
    partnerName: string;
}

export interface LegalPartner extends PartnerDetails {
    isLegalPerson: true;
    /**
     * Numeric CUI only for a Romanian company, e.g. '12345678': the 'RO' prefix goes in `taxAttribute`. For a
     * foreign company, the number including its country code, e.g. 'FR12345678901', which Keez rejects without it.
     */
    identificationNumber: string;
    /**
     * Tax attribute. For a Romanian company Keez builds 'RO12345678' from 'RO' and '12345678'. Use 'RO' for a Romanian VAT payer
     * and leave it out for a Romanian non-payer. For a foreign company use 'EU' if it is registered for VAT in the
     * European Union, otherwise its country code.
     */
    taxAttribute?: string;
    /** Trade register number, e.g. 'J20/1234/2022'. */
    registrationNumber?: string;
}

export interface NaturalPartner extends PartnerDetails {
    isLegalPerson: false;
    /** Personal identification number (CNP). */
    identificationNumber?: string;
}

export type Partner = LegalPartner | NaturalPartner;

/**
 * A partner that already exists in Keez, which needs no other details. Keez rejects an unknown identifier.
 * The other partner fields are disallowed, so a `Partner` with missing details does not compile as a reference.
 */
export interface PartnerReference extends Partial<Record<Exclude<keyof LegalPartner, 'externalId'>, never>> {
    externalId: string;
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
    /** Defaults to today's date in Romania, whatever the time zone of the host. */
    documentDate?: InvoiceDate;
    /** Defaults to today's date in Romania, or to `documentDate` if that is later. */
    dueDate?: InvoiceDate;
    itemId: string;
    measureUnitId?: number;
    partner: Partner | PartnerReference;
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
