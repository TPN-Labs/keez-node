import { InvoiceLineItem, InvoiceRequestV2 } from '@/dto/invoices';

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

/** Rounds to 2 decimals, half away from zero. `toPrecision` drops float noise (1.005 * 100 is 100.49999999999999). */
function roundAmount(value: number): number {
    const cents = Math.round(Number((Math.abs(value) * 100).toPrecision(14)));
    return (Math.sign(value) * cents) / 100;
}

/** Keez takes line amounts with 2 decimals. `Number` covers numeric strings, which database drivers often return. */
function lineAmount(value: number | undefined): number | undefined {
    return value == null ? value : roundAmount(Number(value));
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

/** Request body shared by invoice create and update. */
export function buildV2Body(inv: InvoiceRequestV2) {
    const invoiceDetails = inv.items.map(item => ({
        itemExternalId: item.itemExternalId,
        measureUnitId: item.measureUnitId,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        unitPriceCurrency: item.unitPriceCurrency ?? item.unitPrice,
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
    }));

    return {
        series: inv.series,
        documentDate: inv.documentDate,
        dueDate: inv.dueDate,
        currencyCode: inv.currencyCode,
        paymentTypeId: inv.paymentType,
        vatOnCollection: inv.vatOnCollection ?? false,
        exchangeRate: inv.exchangeRate,
        comments: inv.notes,
        ...buildHeaderTotals(invoiceDetails),
        discountType: inv.discountType,
        discountPercent: inv.discountPercent,
        discountValueOnNet: inv.discountValueOnNet ?? sharedDiscountValueOnNet(inv.items),
        partner: {
            isLegalPerson: inv.partner.isLegalPerson,
            partnerName: inv.partner.partnerName,
            identificationNumber: inv.partner.identificationNumber,
            countryCode: inv.partner.countryCode,
            countryName: inv.partner.countryName,
            countyCode: inv.partner.countyCode,
            countyName: inv.partner.countyName,
            cityName: inv.partner.cityName,
            addressDetails: inv.partner.addressDetails,
        },
        invoiceDetails,
    };
}
