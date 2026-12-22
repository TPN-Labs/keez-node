import { InvoiceRequest } from '@/dto/createInvoiceRequest';
import { InvoiceLineItem, InvoiceRequestV2 } from '@/dto/invoices';
import { KeezValidationError } from '@/errors/KeezError';
import { roundAmount } from '@/helpers/roundAmount';

const LOCAL_CURRENCY = 'RON';

const REQUIRED_AMOUNTS = [
    'originalNetAmountCurrency',
    'originalVatAmountCurrency',
    'netAmountCurrency',
    'vatAmountCurrency',
    'grossAmountCurrency',
] as const;
const HEADER_AMOUNTS = [...REQUIRED_AMOUNTS, 'exciseAmountCurrency'] as const;
const DISCOUNT_AMOUNTS = ['discountNetValue', 'discountGrossValue', 'discountVatValue'] as const;

type HeaderAmounts = Partial<
    Record<(typeof HEADER_AMOUNTS)[number] | `${(typeof DISCOUNT_AMOUNTS)[number]}Currency`, number>
>;

type LineSource = Pick<
    InvoiceLineItem,
    | 'unitPriceCurrency'
    | 'exciseAmount'
    | 'exciseAmountCurrency'
    | 'discountType'
    | (typeof DISCOUNT_AMOUNTS)[number]
    | `${(typeof DISCOUNT_AMOUNTS)[number]}Currency`
    | (typeof REQUIRED_AMOUNTS)[number]
>;

type CurrencyHeader = Pick<InvoiceRequestV2, 'currencyCode' | 'referenceCurrencyCode' | 'exchangeRate'>;

function invalidInvoice(problem: string): KeezValidationError {
    return new KeezValidationError(`Invalid invoice: ${problem}`, [problem]);
}

function isForeign(currencyCode?: string | null): boolean {
    return !!currencyCode && currencyCode.toUpperCase() !== LOCAL_CURRENCY;
}

/** Undefined when the value is not set. Numeric strings are accepted, as for the RON amounts. */
function parseNumber(value: number | null | undefined, field: string): number | undefined {
    if (value == null || String(value).trim() === '') {
        return undefined;
    }
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) {
        throw invalidInvoice(`${field} must be a valid number`);
    }
    return parsed;
}

function required(value: number | undefined, field: string): number {
    const parsed = parseNumber(value, field);
    if (parsed === undefined) {
        throw invalidInvoice(
            `${field} is required when the invoice involves a currency other than RON. ` +
                'Plain amounts (netAmount, ...) must be in RON and *Currency amounts in the foreign currency. ' +
                'If all amounts are in one foreign currency, set referenceCurrencyCode to the same code as ' +
                'currencyCode and exchangeRate to 1'
        );
    }
    return parsed;
}

function requiredAmount(value: number | undefined, field: string): number {
    return roundAmount(required(value, field));
}

/** Currency counterpart of an optional RON amount. When either one is not zero, the other must be given too. */
function counterpart(
    line: LineSource,
    amountField: 'exciseAmount' | (typeof DISCOUNT_AMOUNTS)[number],
    path: string,
    isRequired = false
): number | undefined {
    const field = `${amountField}Currency` as const;
    const amount = parseNumber(line[amountField], `${path}${amountField}`);
    const value = parseNumber(line[field], `${path}${field}`);
    if (value) {
        required(amount, `${path}${amountField}`);
    }
    if (amount || isRequired) {
        return requiredAmount(value, `${path}${field}`);
    }
    return value === undefined ? undefined : roundAmount(value);
}

/**
 * Whether the invoice carries a second set of amounts, in the foreign currency, next to the main one.
 * Keez documents three foreign setups: EUR with RON equivalents, RON computed from EUR
 * (`referenceCurrencyCode: 'EUR'`), and EUR only (both codes EUR, rate 1), which has a single set.
 */
function hasCurrencyAmounts(invoice: CurrencyHeader, lines: LineSource[]): boolean {
    const { currencyCode, referenceCurrencyCode } = invoice;
    if (!isForeign(currencyCode) && !isForeign(referenceCurrencyCode)) {
        rejectUnnamedCurrency(invoice, lines);
        return false;
    }

    const exchangeRate = required(invoice.exchangeRate, 'exchangeRate');
    if (exchangeRate <= 0) {
        throw invalidInvoice('exchangeRate must be greater than 0');
    }

    const isSingleCurrency = currencyCode?.toUpperCase() === referenceCurrencyCode?.toUpperCase();
    return !(isSingleCurrency && exchangeRate === 1);
}

/** A rate next to currency amounts means a foreign price, which would be lost without the name of its currency. */
function rejectUnnamedCurrency(invoice: CurrencyHeader, lines: LineSource[]): void {
    const exchangeRate = Number(invoice.exchangeRate ?? 1);
    const hasForeignPrice = lines.some(line =>
        (['unitPriceCurrency', ...REQUIRED_AMOUNTS] as const).some(field => line[field] != null)
    );
    if (exchangeRate && exchangeRate !== 1 && hasForeignPrice) {
        throw invalidInvoice(
            'referenceCurrencyCode is required when a RON invoice has an exchangeRate and ' +
                "*Currency amounts. Set it to the currency of those amounts, e.g. 'EUR'"
        );
    }
}

function buildLine(line: LineSource, path: string) {
    const hasDiscount = line.discountType != null;
    return {
        unitPriceCurrency: required(line.unitPriceCurrency, `${path}unitPriceCurrency`),
        originalNetAmountCurrency: requiredAmount(line.originalNetAmountCurrency, `${path}originalNetAmountCurrency`),
        originalVatAmountCurrency: requiredAmount(line.originalVatAmountCurrency, `${path}originalVatAmountCurrency`),
        netAmountCurrency: requiredAmount(line.netAmountCurrency, `${path}netAmountCurrency`),
        vatAmountCurrency: requiredAmount(line.vatAmountCurrency, `${path}vatAmountCurrency`),
        grossAmountCurrency: requiredAmount(line.grossAmountCurrency, `${path}grossAmountCurrency`),
        exciseAmountCurrency: counterpart(line, 'exciseAmount', path) ?? 0,
        discountNetValueCurrency: counterpart(line, 'discountNetValue', path, hasDiscount),
        discountGrossValueCurrency: counterpart(line, 'discountGrossValue', path, hasDiscount),
        discountVatValueCurrency: counterpart(line, 'discountVatValue', path, hasDiscount),
    };
}

/** `*Currency` fields of a single-item (v1) invoice, whose header and line share the same amounts. */
export function buildV1CurrencyFields(invoice: InvoiceRequest) {
    if (!hasCurrencyAmounts(invoice, [invoice])) {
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
    if (!hasCurrencyAmounts(invoice, invoice.items)) {
        return { header: {}, lines: invoice.items.map(() => ({})) };
    }
    const lines = invoice.items.map((item, index) => buildLine(item, `items[${index}].`));
    const header: HeaderAmounts = {};
    for (const field of HEADER_AMOUNTS) {
        const total = lines.reduce((sum, line) => sum + line[field], 0);
        header[field] = roundAmount(parseNumber(invoice[field], field) ?? total);
    }
    for (const amountField of DISCOUNT_AMOUNTS) {
        const field = `${amountField}Currency` as const;
        const given = parseNumber(invoice[field], field);
        if (given !== undefined || lines.some(line => line[field] !== undefined)) {
            header[field] = roundAmount(given ?? lines.reduce((sum, line) => sum + (line[field] ?? 0), 0));
        }
    }
    return { header, lines };
}
