import { OrderBy, PaginationParams } from '@/dto/common';
import { InvoiceFilterParams } from '@/dto/invoices';
import { ItemFilterParams } from '@/dto/items';

/** Every filter has to be listed, so that one added later cannot be forgotten here. */
type AllFilters<TParams extends PaginationParams> = {
    [TName in Exclude<keyof Required<TParams>, keyof PaginationParams>]: TParams[TName];
};

// The filters are read by name because spreading would skip getters, e.g. those of a class instance.

export function copyInvoiceFilters(
    params: Omit<InvoiceFilterParams, keyof PaginationParams>
): AllFilters<InvoiceFilterParams> {
    return {
        status: params.status,
        fromDate: params.fromDate,
        toDate: params.toDate,
        series: params.series,
        partnerName: params.partnerName,
        order: copyOrder(params.order),
    };
}

export function copyItemFilters(params: Omit<ItemFilterParams, keyof PaginationParams>): AllFilters<ItemFilterParams> {
    return {
        name: params.name,
        code: params.code,
        categoryExternalId: params.categoryExternalId,
        currencyCode: params.currencyCode,
        isActive: params.isActive,
        order: copyOrder(params.order),
    };
}

function copyOrder<TProperty extends string>(order?: ReadonlyArray<OrderBy<TProperty>>) {
    return order?.map(({ property, direction }) => ({ property, direction }));
}
