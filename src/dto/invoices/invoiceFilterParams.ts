import { PaginationParams } from '@/dto/common/paginationParams';
import { OrderBy } from '@/dto/common/orderParams';

/** Keez documents `Cancelled`, but the API returns and matches only `Canceled`. */
export type InvoiceStatus = 'Valid' | 'Draft' | 'Canceled';

export type InvoiceOrderProperty =
    'series' | 'number' | 'documentDate' | 'dueDate' | 'currencyCode' | 'status' | 'clientName' | 'partnerName';

export interface InvoiceFilterParams extends PaginationParams {
    readonly status?: InvoiceStatus;
    /** Earliest document date, inclusive, as `yyyyMMdd`. */
    readonly fromDate?: number;
    /** Latest document date, inclusive, as `yyyyMMdd`. */
    readonly toDate?: number;
    /** Exact match. */
    readonly series?: string;
    /** Matches partners whose name contains this value. */
    readonly partnerName?: string;
    readonly order?: ReadonlyArray<OrderBy<InvoiceOrderProperty>>;
}
