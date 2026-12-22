import { ItemCategory } from '@/config/itemCategory';

/** Keez item model: https://app.keez.ro/help/api/data_models_item.html */
export interface ItemResponse {
    readonly externalId: string;
    readonly name: string;
    readonly code: string | undefined;
    readonly categoryExternalId: ItemCategory;
    readonly categoryName?: string;
    readonly currencyCode: string;
    readonly isActive: boolean;
    readonly measureUnitId: number;
    /** Read-only: price from the last invoice that used this item */
    readonly lastPrice?: number;
    readonly hasExcise?: boolean;
    readonly exciseValue?: number;
    readonly isStockable?: boolean;
}
