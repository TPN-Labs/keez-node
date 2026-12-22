import { ItemResponse } from '@/dto/items';

/** Item as returned by Keez, both in the list and on its own. */
export interface ApiItemResponse {
    externalId: string;
    name: string;
    code?: string;
    categoryExternalId: string;
    categoryName: string;
    currencyCode: string;
    measureUnitId: number;
    lastPrice?: number;
    isActive: boolean;
    isStockable: boolean;
    hasExcise?: boolean;
    exciseValue?: number;
}

export function mapItem(item: ApiItemResponse): ItemResponse {
    return {
        externalId: item.externalId,
        itemName: item.name,
        itemCode: item.code,
        categoryExternalId: item.categoryExternalId,
        categoryName: item.categoryName,
        currencyCode: item.currencyCode,
        measureUnitId: item.measureUnitId,
        unitPrice: item.lastPrice,
        isActive: item.isActive,
        isStockable: item.isStockable,
        hasExcise: item.hasExcise,
        exciseValue: item.exciseValue,
    };
}
