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

const CURRENCY_SETUPS =
    ' Plain amounts (netAmount, ...) must be in RON and *Currency amounts in the foreign currency. ' +
    'If all amounts are in one foreign currency, set referenceCurrencyCode to the same code as ' +
    'currencyCode and exchangeRate to 1';

function throwProblems(problems: string[]): void {
    if (problems.length) {
        throw new KeezValidationError(`Invalid invoice: ${problems.join('; ')}`, problems);
    }
}

function isForeign(currencyCode?: string | null): boolean {
    return !!currencyCode && currencyCode.toUpperCase() !== LOCAL_CURRENCY;
}

/**
 * Undefined when the value is not set. Numeric strings are accepted, as for the RON amounts.
 * This and the functions below add what is wrong to `problems` and return NaN, so that every problem gets reported.
 */
function parseNumber(value: number | null | undefined, field: string, problems: string[]): number | undefined {
    if (value == null || String(value).trim() === '') {
        return undefined;
    }
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) {
        problems.push(`${field} must be a valid number`);
        return NaN;
    }
    return parsed;
}

function requireParsed(parsed: number | undefined, field: string, problems: string[]): number {
    if (parsed !== undefined) {
        return parsed;
    }
    // The explanation is long, so only the first missing field carries it
    const explanation = problems.some(problem => problem.endsWith(CURRENCY_SETUPS)) ? '' : `.${CURRENCY_SETUPS}`;
    problems.push(`${field} is required when the invoice involves a currency other than RON${explanation}`);
    return NaN;
}

function required(value: number | undefined, field: string, problems: string[]): number {
    return requireParsed(parseNumber(value, field, problems), field, problems);
}

/** Currency counterpart of an optional RON amount. When either one is not zero, the other must be given too. */
function counterpart(
    line: LineSource,
    amountField: 'exciseAmount' | (typeof DISCOUNT_AMOUNTS)[number],
    path: string,
    problems: string[],
    isRequired = false
): number | undefined {
    const field = `${amountField}Currency` as const;
    const amount = parseNumber(line[amountField], `${path}${amountField}`, problems);
    const value = parseNumber(line[field], `${path}${field}`, problems);
    if (value) {
        requireParsed(amount, `${path}${amountField}`, problems);
    }
    if (amount || isRequired) {
        return roundAmount(requireParsed(value, `${path}${field}`, problems));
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

    // Thrown before the amounts are checked, because the rate decides which amounts are needed
    const problems: string[] = [];
    const exchangeRate = required(invoice.exchangeRate, 'exchangeRate', problems);
    if (exchangeRate <= 0) {
        problems.push('exchangeRate must be greater than 0');
    }
    throwProblems(problems);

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
        throwProblems([
            'referenceCurrencyCode is required when a RON invoice has an exchangeRate and ' +
                "*Currency amounts. Set it to the currency of those amounts, e.g. 'EUR'",
        ]);
    }
}

function buildLine(line: LineSource, path: string, problems: string[]) {
    const hasDiscount = line.discountType != null;
    const requiredField = (field: 'unitPriceCurrency' | (typeof REQUIRED_AMOUNTS)[number]) =>
        required(line[field], `${path}${field}`, problems);
    return {
        unitPriceCurrency: requiredField('unitPriceCurrency'),
        originalNetAmountCurrency: roundAmount(requiredField('originalNetAmountCurrency')),
        originalVatAmountCurrency: roundAmount(requiredField('originalVatAmountCurrency')),
        netAmountCurrency: roundAmount(requiredField('netAmountCurrency')),
        vatAmountCurrency: roundAmount(requiredField('vatAmountCurrency')),
        grossAmountCurrency: roundAmount(requiredField('grossAmountCurrency')),
        exciseAmountCurrency: counterpart(line, 'exciseAmount', path, problems) ?? 0,
        discountNetValueCurrency: counterpart(line, 'discountNetValue', path, problems, hasDiscount),
        discountGrossValueCurrency: counterpart(line, 'discountGrossValue', path, problems, hasDiscount),
        discountVatValueCurrency: counterpart(line, 'discountVatValue', path, problems, hasDiscount),
    };
}

/** `*Currency` fields of a single-item (v1) invoice, whose header and line share the same amounts. */
export function buildV1CurrencyFields(invoice: InvoiceRequest) {
    if (!hasCurrencyAmounts(invoice, [invoice])) {
        return { header: {}, line: {} };
    }
    const problems: string[] = [];
    const line = buildLine(invoice, '', problems);
    throwProblems(problems);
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
    const problems: string[] = [];
    const lines = invoice.items.map((item, index) => buildLine(item, `items[${index}].`, problems));
    const header: HeaderAmounts = {};
    for (const field of HEADER_AMOUNTS) {
        const total = lines.reduce((sum, line) => sum + line[field], 0);
        header[field] = roundAmount(parseNumber(invoice[field], field, problems) ?? total);
    }
    for (const amountField of DISCOUNT_AMOUNTS) {
        const field = `${amountField}Currency` as const;
        const given = parseNumber(invoice[field], field, problems);
        if (given !== undefined || lines.some(line => line[field] !== undefined)) {
            header[field] = roundAmount(given ?? lines.reduce((sum, line) => sum + (line[field] ?? 0), 0));
        }
    }
    throwProblems(problems);
    return { header, lines };
}
