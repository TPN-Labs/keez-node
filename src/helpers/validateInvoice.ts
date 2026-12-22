import { InvoiceRequest, Partner, PartnerReference } from '@/dto/createInvoiceRequest';
import { InvoiceLineItem, InvoiceRequestV2 } from '@/dto/invoices';
import { KeezValidationError } from '@/errors/KeezError';
import { getCurrentDateNumber } from '@/helpers/currentDate';
import { buildCurrencyFields, checkV1CurrencyFields } from '@/helpers/invoiceCurrency';
import { InvoiceDate, toDateNumber } from '@/helpers/invoiceDate';
import { isBlank } from '@/helpers/isBlank';
import { roundAmount } from '@/helpers/roundAmount';

// Keez documents 100% as the limit, but also rejects a discount of the whole line, as observed on staging
const FULL_DISCOUNT_PERCENT = 100;

const V1_AMOUNTS = [
    'originalNetAmount',
    'originalVatAmount',
    'netAmount',
    'vatAmount',
    'grossAmount',
    'exciseAmount',
] as const;

type Discount = Pick<InvoiceLineItem, 'discountType' | 'discountPercent'>;

/** Runs a check that throws, and adds what it finds to `problems` instead. */
function collect<T>(problems: string[], check: () => T): T | undefined {
    try {
        return check();
    } catch (error) {
        if (!(error instanceof KeezValidationError)) throw error;
        problems.push(...error.problems);
        return undefined;
    }
}

function checkHeader(problems: string[], invoice: InvoiceRequest | InvoiceRequestV2): void {
    for (const field of ['series', 'currencyCode', 'paymentType'] as const) {
        if (isBlank(invoice[field])) {
            problems.push(`${field} is required`);
        }
    }
    if (!isBlank(invoice.series) && /\s/.test(invoice.series)) {
        problems.push('series cannot contain spaces');
    }
}

function checkDates(problems: string[], documentDate: InvoiceDate, dueDate: InvoiceDate): void {
    const documentDay = collect(problems, () => toDateNumber(documentDate, 'documentDate'));
    const dueDay = collect(problems, () => toDateNumber(dueDate, 'dueDate'));
    if (documentDay !== undefined && dueDay !== undefined && dueDay < documentDay) {
        problems.push(`dueDate (${dueDay}) cannot be before documentDate (${documentDay})`);
    }
}

function checkPartner(problems: string[], partner: Partner | PartnerReference | null | undefined): void {
    if (partner == null) {
        problems.push('partner is required');
        return;
    }
    // A partner that already exists in Keez needs no other details
    if (!isBlank(partner.externalId)) {
        return;
    }
    if (isBlank(partner.isLegalPerson)) {
        problems.push('partner needs isLegalPerson, or the externalId of a partner that already exists in Keez');
    } else if (!partner.isLegalPerson && isBlank(partner.addressDetails)) {
        // Keez documents a CNP as an alternative, but rejects a natural person without an address, as observed on staging
        problems.push('partner.addressDetails is required for a natural person');
    }
}

/** Keez ignores the percentage of any other discount type. */
function checkDiscountPercent(problems: string[], discount: Discount, path: string): void {
    if (discount.discountType !== 'Percent') {
        return;
    }
    const field = `${path}discountPercent`;
    const percent = Number(discount.discountPercent);
    if (isBlank(discount.discountPercent)) {
        problems.push(`${field} is required when discountType is 'Percent'`);
    } else if (Number.isNaN(percent)) {
        problems.push(`${field} must be a valid number`);
    } else if (percent >= FULL_DISCOUNT_PERCENT) {
        problems.push(`${field} must be below ${FULL_DISCOUNT_PERCENT}`);
    }
}

function checkLine(problems: string[], line: InvoiceLineItem, path: string): void {
    if (isBlank(line.itemExternalId)) {
        problems.push(`${path}itemExternalId is required`);
    }
    checkDiscountPercent(problems, line, path);
    // `netAmount` is what is left after the discount. Storno lines have negative amounts.
    const discountValue = Math.abs(roundAmount(Number(line.discountNetValue ?? 0)));
    const netAmount = Math.abs(roundAmount(Number(line.originalNetAmount ?? NaN)));
    if (discountValue > 0 && discountValue >= netAmount) {
        problems.push(`${path}discountNetValue must be below the net amount before discount (originalNetAmount)`);
    }
}

function hasSameDiscount(line: Discount, invoice: Discount): boolean {
    return (
        line.discountType === invoice.discountType &&
        (invoice.discountType !== 'Percent' ||
            Number(line.discountPercent ?? 0) === Number(invoice.discountPercent ?? 0))
    );
}

function checkV2(problems: string[], invoice: InvoiceRequestV2): void {
    checkDates(problems, invoice.documentDate, invoice.dueDate);
    checkPartner(problems, invoice.partner);
    checkDiscountPercent(problems, invoice, '');

    if (!Array.isArray(invoice.items) || invoice.items.length === 0) {
        problems.push('items must contain at least one line');
        return;
    }
    let hasEveryLine = true;
    // Not forEach, which skips the holes of a sparse array
    for (const [index, line] of invoice.items.entries()) {
        if (line == null) {
            problems.push(`items[${index}] is required`);
            hasEveryLine = false;
            continue;
        }
        checkLine(problems, line, `items[${index}].`);
        if (invoice.discountType != null && !hasSameDiscount(line, invoice)) {
            problems.push(`items[${index}] must have the same discountType and discountPercent as the invoice`);
        }
    }
    if (hasEveryLine) {
        collect(problems, () => buildCurrencyFields(invoice));
    }
}

/** An amount that is not a number would reach Keez as null. A missing one is left for Keez to judge. */
function checkV1Amounts(problems: string[], invoice: InvoiceRequest): void {
    for (const field of V1_AMOUNTS) {
        const problem = `${field} must be a valid number`;
        const isUnreadable = !isBlank(invoice[field]) && !Number.isFinite(Number(invoice[field]));
        // The currency check may have reported the excise amount already
        if (isUnreadable && !problems.includes(problem)) {
            problems.push(problem);
        }
    }
}

function checkV1(problems: string[], invoice: InvoiceRequest): void {
    const documentDate = invoice.documentDate ?? getCurrentDateNumber();
    if (invoice.dueDate == null) {
        // The default due date is never before the document date
        collect(problems, () => toDateNumber(documentDate, 'documentDate'));
    } else {
        checkDates(problems, documentDate, invoice.dueDate);
    }
    checkPartner(problems, invoice.partner);
    if (isBlank(invoice.itemId)) {
        problems.push('itemId is required');
    }
    collect(problems, () => checkV1CurrencyFields(invoice));
    checkV1Amounts(problems, invoice);
}

function validate<T extends InvoiceRequest | InvoiceRequestV2>(
    invoice: T,
    check: (problems: string[], invoice: T) => void
): void {
    const problems: string[] = [];
    if (typeof invoice !== 'object' || invoice === null) {
        problems.push('expected an object');
    } else {
        checkHeader(problems, invoice);
        check(problems, invoice);
    }
    if (problems.length) {
        throw new KeezValidationError(`Invalid invoice: ${problems.join('; ')}`, problems);
    }
}

/**
 * Checks a multi-item invoice against the rules Keez documents, and throws one error that lists every problem.
 * Missing line amounts are left for Keez to judge.
 * @see https://app.keez.ro/help/api/invoice_create.html ("Validări")
 */
export function validateInvoiceV2(invoice: InvoiceRequestV2): void {
    validate(invoice, checkV2);
}

/** A request with neither `items` nor an `itemId` counts as v1, unless its `items` is present but not set. */
function isV1(invoice: Partial<InvoiceRequest & InvoiceRequestV2>): boolean {
    return !Array.isArray(invoice.items) && (!('items' in invoice) || invoice.itemId != null);
}

/** Like `validateInvoiceV2`, but also takes a single-item (v1) invoice, which has an `itemId` instead of `items`. */
export function validateInvoice(invoice: InvoiceRequest | InvoiceRequestV2): void {
    if (typeof invoice === 'object' && invoice !== null && isV1(invoice)) {
        validate(invoice as InvoiceRequest, checkV1);
    } else {
        validateInvoiceV2(invoice as InvoiceRequestV2);
    }
}
