import { InvoiceRequest } from '@/dto/createInvoiceRequest';
import { InvoiceLineItem, InvoiceRequestV2 } from '@/dto/invoices';
import { KeezError } from '@/errors/KeezError';

const LOCAL_CURRENCY = 'RON';
const AMOUNT_DECIMALS = 2;

const REQUIRED_AMOUNTS = [
    'originalNetAmountCurrency',
    'originalVatAmountCurrency',
    'netAmountCurrency',
    'vatAmountCurrency',
    'grossAmountCurrency',
] as const;
const HEADER_AMOUNTS = [...REQUIRED_AMOUNTS, 'exciseAmountCurrency'] as const;

type HeaderAmounts = Partial<Record<(typeof HEADER_AMOUNTS)[number], number>>;

type LineSource = Pick<
    InvoiceLineItem,
    | 'unitPriceCurrency'
    | 'exciseAmount'
    | 'exciseAmountCurrency'
    | 'discountNetValue'
    | 'discountNetValueCurrency'
    | 'discountGrossValue'
    | 'discountGrossValueCurrency'
    | 'discountVatValue'
    | 'discountVatValueCurrency'
    | (typeof REQUIRED_AMOUNTS)[number]
>;

type CurrencyHeader = Pick<InvoiceRequestV2, 'currencyCode' | 'referenceCurrencyCode' | 'exchangeRate'>;

function isForeign(currencyCode?: string): boolean {
    return currencyCode !== undefined && currencyCode.toUpperCase() !== LOCAL_CURRENCY;
}

function required(value: number | undefined, field: string): number {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
        throw new KeezError(
            `Invalid invoice: ${field} is required when the invoice involves a currency other than RON`
        );
    }
    return value;
}

/** Currency counterpart of an optional RON amount: only required when that amount is not zero. */
function counterpart(amount: number | undefined, value: number | undefined, field: string): number | undefined {
    return amount ? required(value, field) : value;
}

/**
 * Whether the invoice carries a second set of amounts, in the foreign currency, next to the main one.
 * Keez documents three foreign setups: EUR with RON equivalents, RON computed from EUR
 * (`referenceCurrencyCode: 'EUR'`), and EUR only (both codes EUR, rate 1), which has a single set.
 */
function hasCurrencyAmounts(invoice: CurrencyHeader): boolean {
    const { currencyCode, referenceCurrencyCode } = invoice;
    if (!isForeign(currencyCode) && !isForeign(referenceCurrencyCode)) {
        return false;
    }

    const exchangeRate = required(invoice.exchangeRate, 'exchangeRate');
    if (exchangeRate <= 0) {
        throw new KeezError('Invalid invoice: exchangeRate must be greater than 0');
    }

    const isSingleCurrency = currencyCode.toUpperCase() === referenceCurrencyCode?.toUpperCase();
    return !(isSingleCurrency && exchangeRate === 1);
}

function buildLine(line: LineSource, path: string) {
    return {
        unitPriceCurrency: required(line.unitPriceCurrency, `${path}unitPriceCurrency`),
        originalNetAmountCurrency: required(line.originalNetAmountCurrency, `${path}originalNetAmountCurrency`),
        originalVatAmountCurrency: required(line.originalVatAmountCurrency, `${path}originalVatAmountCurrency`),
        netAmountCurrency: required(line.netAmountCurrency, `${path}netAmountCurrency`),
        vatAmountCurrency: required(line.vatAmountCurrency, `${path}vatAmountCurrency`),
        grossAmountCurrency: required(line.grossAmountCurrency, `${path}grossAmountCurrency`),
        exciseAmountCurrency:
            counterpart(line.exciseAmount, line.exciseAmountCurrency, `${path}exciseAmountCurrency`) ?? 0,
        discountNetValueCurrency: counterpart(
            line.discountNetValue,
            line.discountNetValueCurrency,
            `${path}discountNetValueCurrency`
        ),
        discountGrossValueCurrency: counterpart(
            line.discountGrossValue,
            line.discountGrossValueCurrency,
            `${path}discountGrossValueCurrency`
        ),
        discountVatValueCurrency: counterpart(
            line.discountVatValue,
            line.discountVatValueCurrency,
            `${path}discountVatValueCurrency`
        ),
    };
}

/** `*Currency` fields of a single-item (v1) invoice, whose header and line share the same amounts. */
export function buildV1CurrencyFields(invoice: InvoiceRequest) {
    if (!hasCurrencyAmounts(invoice)) {
        return { header: {}, line: {} };
    }
    const line = buildLine(invoice, '');
    const header: HeaderAmounts = {};
    for (const field of HEADER_AMOUNTS) {
        header[field] = line[field];
    }
    return { header, line };
}

/** `*Currency` fields of a v2 invoice. Header amounts default to the total of the lines. */
export function buildV2CurrencyFields(invoice: InvoiceRequestV2) {
    if (!hasCurrencyAmounts(invoice)) {
        return { header: {}, lines: invoice.items.map(() => ({})) };
    }
    const lines = invoice.items.map((item, index) => buildLine(item, `items[${index}].`));
    const header: HeaderAmounts = {};
    for (const field of HEADER_AMOUNTS) {
        const total = lines.reduce((sum, line) => sum + line[field], 0);
        header[field] = invoice[field] ?? Number(total.toFixed(AMOUNT_DECIMALS));
    }
    return { header, lines };
}
