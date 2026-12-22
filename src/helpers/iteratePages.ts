import { PaginationParams } from '@/dto/common/paginationParams';
import { KeezValidationError } from '@/errors/KeezError';

const DEFAULT_PAGE_SIZE = 100;

export interface PageOptions extends PaginationParams {
    readonly pageSize?: number;
}

/**
 * Yields the rows of a list one by one, requesting the next page only once its rows are needed.
 * The end is a page with fewer than `pageSize` rows, because Keez reports no total for items.
 */
export async function* iteratePages<TRow>(
    options: PageOptions,
    fetchPage: (page: Required<PaginationParams>) => Promise<{ readonly data: ReadonlyArray<TRow> }>
): AsyncGenerator<TRow, void, undefined> {
    const pageSize = options.pageSize ?? DEFAULT_PAGE_SIZE;
    let offset = options.offset ?? 0;
    if (options.count != null) {
        throw new KeezValidationError('Invalid "count": use "pageSize" to set how many records each request reads');
    }
    // Any other value could never be recognized as the last page, so the loop would not end
    if (!Number.isInteger(pageSize) || pageSize < 1) {
        throw new KeezValidationError(`Invalid "pageSize": expected a positive integer, got ${pageSize}`);
    }
    // Adding the page size to a string would append to it and skip records
    if (!Number.isInteger(offset) || offset < 0) {
        throw new KeezValidationError(`Invalid "offset": expected a non-negative integer, got ${offset}`);
    }

    let rowsInPage: number;
    do {
        const { data } = await fetchPage({ offset, count: pageSize });
        yield* data;
        rowsInPage = data.length;
        offset += rowsInPage;
    } while (rowsInPage >= pageSize);
}
