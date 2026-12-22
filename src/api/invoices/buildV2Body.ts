import { InvoiceLineItem, InvoiceRequestV2 } from '@/dto/invoices';

function roundAmount(value: number): number {
    return Math.round(value * 100) / 100;
}

function sumLines(items: InvoiceLineItem[], amountOf: (item: InvoiceLineItem) => number | undefined): number {
    return roundAmount(items.reduce((total, item) => total + (amountOf(item) ?? 0), 0));
}

/** Like `sumLines`, but omits the field when no line provides it, rather than reporting a misleading 0. */
function sumLinesIfPresent(
    items: InvoiceLineItem[],
    amountOf: (item: InvoiceLineItem) => number | undefined
): number | undefined {
    return items.some(item => amountOf(item) != null) ? sumLines(items, amountOf) : undefined;
}

/**
 * Keez requires invoice-level totals that agree with the lines. Discount values are summed for line-only discounts
 * too; only `discountType` marks a discount as global.
 */
function buildHeaderTotals(items: InvoiceLineItem[]) {
    return {
        originalNetAmount: sumLines(items, item => item.originalNetAmount),
        originalVatAmount: sumLines(items, item => item.originalVatAmount),
        netAmount: sumLines(items, item => item.netAmount),
        vatAmount: sumLines(items, item => item.vatAmount),
        grossAmount: sumLines(items, item => item.grossAmount),
        exciseAmount: sumLines(items, item => item.exciseAmount),
        discountNetValue: sumLinesIfPresent(items, item => item.discountNetValue),
        discountGrossValue: sumLinesIfPresent(items, item => item.discountGrossValue),
        discountVatValue: sumLinesIfPresent(items, item => item.discountVatValue),
    };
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
        originalNetAmount: item.originalNetAmount,
        originalVatAmount: item.originalVatAmount,
        netAmount: item.netAmount,
        vatAmount: item.vatAmount,
        grossAmount: item.grossAmount,
        exciseAmount: item.exciseAmount ?? 0,
        discountType: item.discountType,
        discountPercent: item.discountPercent,
        discountValueOnNet: item.discountValueOnNet,
        discountNetValue: item.discountNetValue,
        discountGrossValue: item.discountGrossValue,
        discountVatValue: item.discountVatValue,
        description: item.description,
    }));

    return {
        series: inv.series,
        documentDate: inv.documentDate,
        dueDate: inv.dueDate,
        currencyCode: inv.currencyCode,
        paymentTypeId: inv.paymentType,
        vatOnCollection: inv.vatOnCollection ?? false,
        exchangeRate: inv.exchangeRate,
        notes: inv.notes,
        ...buildHeaderTotals(inv.items),
        discountType: inv.discountType,
        discountPercent: inv.discountPercent,
        discountValueOnNet: inv.discountValueOnNet,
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
