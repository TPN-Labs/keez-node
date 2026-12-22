import { PaginationParams } from '@/dto/common/paginationParams';
import { OrderBy } from '@/dto/common/orderParams';
import { ItemResponse } from './itemResponse';

export type ItemOrderProperty =
    'name' | 'code' | 'currencyCode' | 'isActive' | 'lastPrice' | 'categoryExternalId' | 'categoryName';

export interface ItemFilterParams extends PaginationParams {
    /** Matches items whose name contains this value. */
    readonly itemName?: string;
    /** Exact match. */
    readonly itemCode?: string;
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
