import { InvoiceRequest } from '@/dto/createInvoiceRequest';
import { InvoiceLineItem, InvoiceRequestV2 } from '@/dto/invoices';
import { toPartnerBody } from '@/api/invoices/partnerMapper';
import { toV2Invoice } from '@/api/invoices/toV2Invoice';
import { buildCurrencyFields } from '@/helpers/invoiceCurrency';
import { toDateNumber } from '@/helpers/invoiceDate';
import { isBlank } from '@/helpers/isBlank';
import { roundAmount } from '@/helpers/roundAmount';

type LineAmounts = Partial<
    Pick<
        InvoiceLineItem,
        | 'originalNetAmount'
        | 'originalVatAmount'
        | 'netAmount'
        | 'vatAmount'
        | 'grossAmount'
        | 'exciseAmount'
        | 'discountNetValue'
        | 'discountGrossValue'
        | 'discountVatValue'
    >
>;
type AmountOf = (line: LineAmounts) => number | undefined;

/**
 * Keez takes line amounts with 2 decimals. `Number` covers numeric strings, which database drivers often return,
 * but turns a blank one into 0, so that counts as missing.
 */
function lineAmount(value: number | undefined): number | undefined {
    return isBlank(value) ? undefined : roundAmount(Number(value));
}

function sumLines(lines: LineAmounts[], amountOf: AmountOf): number {
    return roundAmount(lines.reduce((total, line) => total + (amountOf(line) ?? 0), 0));
}

/** Omits the total when a line lacks the amount, since a partial sum would contradict the invoice. */
function sumLinesIfComplete(lines: LineAmounts[], amountOf: AmountOf): number | undefined {
    return lines.every(line => amountOf(line) != null) ? sumLines(lines, amountOf) : undefined;
}

/** Counts lines without the amount as 0, but omits the total when no line has it. */
function sumLinesIfPresent(lines: LineAmounts[], amountOf: AmountOf): number | undefined {
    return lines.some(line => amountOf(line) != null) ? sumLines(lines, amountOf) : undefined;
}

/**
 * Keez requires invoice-level totals that agree with the lines. Discount values are summed for line-only discounts
 * too; only `discountType` marks a discount as global.
 */
function buildHeaderTotals(lines: LineAmounts[]) {
    return {
        originalNetAmount: sumLinesIfComplete(lines, line => line.originalNetAmount),
        originalVatAmount: sumLinesIfComplete(lines, line => line.originalVatAmount),
        netAmount: sumLinesIfComplete(lines, line => line.netAmount),
        vatAmount: sumLinesIfComplete(lines, line => line.vatAmount),
        grossAmount: sumLinesIfComplete(lines, line => line.grossAmount),
        exciseAmount: sumLines(lines, line => line.exciseAmount),
        discountNetValue: sumLinesIfPresent(lines, line => line.discountNetValue),
        discountGrossValue: sumLinesIfPresent(lines, line => line.discountGrossValue),
        discountVatValue: sumLinesIfPresent(lines, line => line.discountVatValue),
    };
}

/** The `discountValueOnNet` all discounted lines share, or undefined when they differ. */
function sharedDiscountValueOnNet(items: InvoiceLineItem[]): boolean | undefined {
    const values = new Set(items.filter(item => item.discountType != null).map(item => item.discountValueOnNet));
    return values.size === 1 ? [...values][0] : undefined;
}

function isV2Invoice(invoice: InvoiceRequest | InvoiceRequestV2): invoice is InvoiceRequestV2 {
    return 'items' in invoice && Array.isArray(invoice.items);
}

/** Request body shared by invoice create and update. Keez ignores an `externalId`, so none is sent. */
export function buildInvoiceBody(invoice: InvoiceRequest | InvoiceRequestV2) {
    const inv = isV2Invoice(invoice) ? invoice : toV2Invoice(invoice);
    const currencyFields = buildCurrencyFields(inv);
    const invoiceDetails = inv.items.map((item, index) => ({
        itemExternalId: item.itemExternalId,
        measureUnitId: item.measureUnitId,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        vatPercent: item.vatPercent,
        originalNetAmount: lineAmount(item.originalNetAmount),
        originalVatAmount: lineAmount(item.originalVatAmount),
        netAmount: lineAmount(item.netAmount),
        vatAmount: lineAmount(item.vatAmount),
        grossAmount: lineAmount(item.grossAmount),
        exciseAmount: lineAmount(item.exciseAmount) ?? 0,
        discountType: item.discountType,
        discountPercent: item.discountPercent,
        discountValueOnNet: item.discountValueOnNet,
        discountNetValue: lineAmount(item.discountNetValue),
        discountGrossValue: lineAmount(item.discountGrossValue),
        discountVatValue: lineAmount(item.discountVatValue),
        itemDescription: item.description,
        ...currencyFields.lines[index],
    }));

    return {
        series: inv.series,
        number: inv.number,
        documentDate: toDateNumber(inv.documentDate, 'documentDate'),
        dueDate: toDateNumber(inv.dueDate, 'dueDate'),
        currencyCode: inv.currencyCode,
        paymentTypeId: inv.paymentType,
        vatOnCollection: inv.vatOnCollection ?? false,
        storno: inv.storno
            ? { series: inv.storno.series, number: inv.storno.number, date: inv.storno.date }
            : undefined,
        supplierLocation: inv.supplierLocation,
        referenceCurrencyCode: inv.referenceCurrencyCode || undefined,
        exchangeRate: inv.exchangeRate,
        comments: inv.notes,
        ...buildHeaderTotals(invoiceDetails),
        ...currencyFields.header,
        discountType: inv.discountType,
        discountPercent: inv.discountPercent,
        discountValueOnNet: inv.discountValueOnNet ?? sharedDiscountValueOnNet(inv.items),
        partner: toPartnerBody(inv.partner),
        invoiceDetails,
    };
}
