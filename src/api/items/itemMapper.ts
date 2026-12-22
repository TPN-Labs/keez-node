import { ItemResponse, PatchItemRequest, UpdateItemRequest } from '@/dto/items';

/**
 * Picks the writable Keez item fields, so read-only ones (e.g. from a fetched item) are never sent.
 * Each field is read by name because spreading would skip getters, e.g. those of an ORM document.
 * Fields left undefined are dropped when the body is serialized to JSON.
 */
export function toItemBody(item: PatchItemRequest & Partial<UpdateItemRequest>): Partial<UpdateItemRequest> {
    return {
        name: item.name,
        code: item.code,
        categoryExternalId: item.categoryExternalId,
        currencyCode: item.currencyCode,
        isActive: item.isActive,
        measureUnitId: item.measureUnitId,
        hasExcise: item.hasExcise,
        exciseValue: item.exciseValue,
        isStockable: item.isStockable,
    };
}

export function toItemResponse(item: ItemResponse): ItemResponse {
    return {
        externalId: item.externalId,
        name: item.name,
        code: item.code,
        categoryExternalId: item.categoryExternalId,
        categoryName: item.categoryName,
        currencyCode: item.currencyCode,
        isActive: item.isActive,
        measureUnitId: item.measureUnitId,
        lastPrice: item.lastPrice,
        hasExcise: item.hasExcise,
        exciseValue: item.exciseValue,
        isStockable: item.isStockable,
    };
}
