import { ItemCategory } from '@/config/itemCategory';
import { PaginationParams } from '@/dto/common/paginationParams';
import { ItemResponse } from './itemResponse';

/** Item filters match exactly and are combined with AND */
export interface ItemFilterParams extends PaginationParams {
    readonly name?: string;
    readonly code?: string;
    readonly categoryExternalId?: ItemCategory;
    readonly currencyCode?: string;
    readonly isActive?: boolean;
}

export interface AllItemsResponse {
    readonly first: number;
    readonly last: number;
    readonly recordsCount: number;
    readonly data: ItemResponse[];
}
