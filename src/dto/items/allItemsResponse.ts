import { ItemCategory } from '@/config/itemCategory';
import { PaginationParams } from '@/dto/common/paginationParams';
import { OrderBy } from '@/dto/common/orderParams';
import { ItemResponse } from './itemResponse';

export type ItemOrderProperty =
    'name' | 'code' | 'currencyCode' | 'isActive' | 'lastPrice' | 'categoryExternalId' | 'categoryName';

/**
 * Item filters match exactly and are combined with AND. Values cannot contain the
 * separate word "and" in any letter case: Keez splits on it, so such a call throws.
 */
export interface ItemFilterParams extends PaginationParams {
    /** Keez stores names without Romanian accents, so filter by the stored form, e.g. `curatenie` */
    readonly name?: string;
    readonly code?: string;
    readonly categoryExternalId?: ItemCategory;
    readonly currencyCode?: string;
    readonly isActive?: boolean;
    readonly order?: ReadonlyArray<OrderBy<ItemOrderProperty>>;
}

export interface AllItemsResponse {
    readonly first: number;
    readonly last: number;
    /**
     * Total number of matching items. Set only when neither `offset` nor `count`
     * is used: Keez does not report a total for items, so a page cannot tell.
     */
    readonly recordsCount?: number;
    readonly data: ItemResponse[];
}
