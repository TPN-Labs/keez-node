import { IterateParams, PaginationParams } from '@/dto/common';
import { KeezError } from '@/errors/KeezError';

const DEFAULT_PAGE_SIZE = 100;

/**
 * Yields the rows of a list one by one, requesting the next page only once its rows are needed.
 * The end is a page with fewer than `pageSize` rows, because Keez reports no total for items.
 */
export async function* iteratePages<TParams extends PaginationParams, TRow>(
    params: IterateParams<TParams>,
    fetchPage: (page: Required<PaginationParams>) => Promise<{ readonly data: ReadonlyArray<TRow> }>
): AsyncGenerator<TRow, void, undefined> {
    const pageSize = params.pageSize ?? DEFAULT_PAGE_SIZE;
    // Any other value could never be recognized as the last page, so the loop would not end
    if (!Number.isInteger(pageSize) || pageSize < 1) {
        throw new KeezError(`Invalid "pageSize": expected a positive integer, got ${pageSize}`);
    }

    let offset = params.offset ?? 0;
    let rowsInPage: number;
    do {
        const { data } = await fetchPage({ offset, count: pageSize });
        yield* data;
        rowsInPage = data.length;
        offset += rowsInPage;
    } while (rowsInPage >= pageSize);
}
