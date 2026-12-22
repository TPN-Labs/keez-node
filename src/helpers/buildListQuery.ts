import { PaginationParams } from '@/dto/common/paginationParams';
import { OrderBy } from '@/dto/common/orderParams';
import { KeezValidationError } from '@/errors/KeezError';

const FILTER_SEPARATOR = ' AND ';
// The Keez docs say " AND " here too, but with it Keez sorts by the first property only, always
// ascending. A comma is not documented, but sorts correctly on staging, for invoices and items.
const ORDER_SEPARATOR = ',';

export interface FilterCondition {
    /** Name of the option the caller set, used in error messages. */
    readonly option: string;
    /** Keez property, with its operator if it is not the default `eq`, e.g. `documentDate[gte]`. */
    readonly target: string;
    readonly value: string | number | boolean | null | undefined;
}

interface ListParams extends PaginationParams {
    readonly order?: ReadonlyArray<OrderBy<string>>;
}

/**
 * Builds the query string of a Keez list endpoint, including the leading `?`.
 * Keez ignores parameters other than `offset`, `count`, `order` and `filter`,
 * so every condition has to go into the single `filter` expression.
 */
export function buildListQuery(params: ListParams, conditions: ReadonlyArray<FilterCondition>): string {
    const query = new URLSearchParams();
    if (params.offset != null) {
        query.append('offset', params.offset.toString());
    }
    if (params.count != null) {
        query.append('count', params.count.toString());
    }

    const filter = conditions
        .filter(({ value }) => value != null && value !== '')
        .map(formatCondition)
        .join(FILTER_SEPARATOR);
    if (filter) {
        query.append('filter', filter);
    }

    const order = (params.order ?? [])
        .map(({ property, direction }) => `${property} ${direction ?? 'ASC'}`)
        .join(ORDER_SEPARATOR);
    if (order) {
        query.append('order', order);
    }

    const queryString = query.toString();
    return queryString ? `?${queryString}` : '';
}

function formatCondition({ option, target, value }: FilterCondition): string {
    // Whole words are matched with Unicode lookarounds because \b treats letters such as "ș" as boundaries.
    // Keez splits on "and" in any letter case, documents no way to escape it, and
    // silently drops the part after it, so the call would return wrong records.
    if (/(?<![\p{L}\p{N}_])and(?![\p{L}\p{N}_])/iu.test(String(value))) {
        throw new KeezValidationError(`Invalid "${option}" filter: Keez filter values cannot contain the word "and"`);
    }
    return `${target}:${value}`;
}
