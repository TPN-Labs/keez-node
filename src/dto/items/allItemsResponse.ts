import { PaginationParams } from '@/dto/common/paginationParams';
import { OrderBy } from '@/dto/common/orderParams';
import { ItemResponse } from './itemResponse';

export type ItemOrderProperty =
    | 'name'
    | 'code'
    | 'currencyCode'
    | 'isActive'
    | 'lastPrice'
    | 'categoryExternalId'
    | 'categoryName'
    | 'categoryVatPercent';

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
    readonly recordsCount: number;
    readonly data: ItemResponse[];
}
