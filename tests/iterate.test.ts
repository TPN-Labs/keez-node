import nock from 'nock';
import {
    InvoiceFilterParams,
    ItemCategory,
    ItemFilterParams,
    IterateParams,
    KeezApi,
    KeezApiError,
    KeezValidationError,
} from '@/index';

const stagingDomain = 'https://staging.keez.ro';
const listPath = (resource: string) => `/api/v1.0/public-api/test-client-eid/${resource}`;

async function collect<T>(rows: AsyncIterable<T>): Promise<T[]> {
    const collected: T[] = [];
    for await (const row of rows) collected.push(row);
    return collected;
}

const makeRows = (count: number) => Array.from({ length: count }, (_, index) => ({ externalId: `row-${index}` }));
const ids = (rows: ReadonlyArray<{ externalId: string }>) => rows.map(row => row.externalId);

describe('Iterating over lists', () => {
    let keezApi: KeezApi;
    let queries: Record<string, string>[];

    /** Serves pages of `rows` the way Keez does: invoices in an envelope, items as a bare array. */
    function serve(resource: 'invoices' | 'items', rows: object[]) {
        nock(stagingDomain)
            .get(listPath(resource))
            .query(true)
            // Not persisted, so that a loop that never ends fails instead of running out of memory
            .times(5)
            .reply((request: Request) => {
                const query = Object.fromEntries(new URL(request.url).searchParams);
                queries.push(query);
                const offset = Number(query.offset ?? 0);
                const data = rows.slice(offset, query.count === undefined ? undefined : offset + Number(query.count));
                const envelope = { first: offset, last: offset + data.length - 1, recordsCount: rows.length, data };
                return [200, resource === 'invoices' ? envelope : data];
            });
    }

    beforeEach(() => {
        queries = [];
        keezApi = new KeezApi({
            applicationId: 'test-app-id',
            clientEid: 'test-client-eid',
            secret: 'test-secret',
            live: false,
            maxRetries: 0,
        });
        nock(stagingDomain)
            .persist()
            .post('/idp/connect/token')
            .reply(200, { access_token: 'test-token', expires_in: 3600, token_type: 'Bearer', scope: 'public-api' });
    });

    afterEach(() => {
        nock.cleanAll();
    });

    describe.each(['invoices', 'items'] as const)('%s', resource => {
        const iterate = (params?: { pageSize?: number; offset?: number }) =>
            collect<{ externalId: string }>(keezApi[resource].iterate(params));

        it('returns every row in order and stops after a short page', async () => {
            const rows = makeRows(5);
            serve(resource, rows);

            expect(ids(await iterate({ pageSize: 2 }))).toEqual(ids(rows));
            expect(queries).toEqual([
                { offset: '0', count: '2' },
                { offset: '2', count: '2' },
                { offset: '4', count: '2' },
            ]);
        });

        it('stops on an empty page when the last page was full', async () => {
            serve(resource, makeRows(4));

            expect(await iterate({ pageSize: 2 })).toHaveLength(4);
            expect(queries.map(query => query.offset)).toEqual(['0', '2', '4']);
        });

        it('returns nothing for an empty list', async () => {
            serve(resource, []);

            expect(await iterate()).toEqual([]);
        });

        it('reads pages of 100 by default', async () => {
            serve(resource, makeRows(101));

            expect(await iterate()).toHaveLength(101);
            expect(queries).toEqual([
                { offset: '0', count: '100' },
                { offset: '100', count: '100' },
            ]);
        });

        it('starts at the given offset', async () => {
            serve(resource, makeRows(5));

            expect(ids(await iterate({ offset: 3, pageSize: 2 }))).toEqual(['row-3', 'row-4']);
        });

        it('requests a page only when its rows are needed', async () => {
            serve(resource, makeRows(6));

            for await (const row of keezApi[resource].iterate({ pageSize: 2 })) {
                if (row.externalId === 'row-1') break;
            }

            expect(queries).toHaveLength(1);
        });

        it.each([0, -1, 1.5, NaN, Infinity, '10'])('rejects a page size of %p without a request', async pageSize => {
            serve(resource, makeRows(1));

            const error = await iterate({ pageSize: pageSize as number }).catch(e => e);

            expect(error).toBeInstanceOf(KeezValidationError);
            expect(error.message).toBe(`Invalid "pageSize": expected a positive integer, got ${pageSize}`);
            expect(queries).toHaveLength(0);
        });

        it.each([-1, 1.5, NaN, Infinity, '10'])('rejects an offset of %p without a request', async offset => {
            serve(resource, makeRows(1));

            const error = await iterate({ offset: offset as number }).catch(e => e);

            expect(error).toBeInstanceOf(KeezValidationError);
            expect(error.message).toBe(`Invalid "offset": expected a non-negative integer, got ${offset}`);
            expect(queries).toHaveLength(0);
        });

        it('throws when a later page fails', async () => {
            nock(stagingDomain)
                .get(listPath(resource))
                .query({ offset: 0, count: 1 })
                .reply(200, resource === 'invoices' ? { data: makeRows(1) } : makeRows(1));
            nock(stagingDomain).get(listPath(resource)).query({ offset: 1, count: 1 }).reply(500);

            await expect(iterate({ pageSize: 1 })).rejects.toBeInstanceOf(KeezApiError);
        });

        it('refuses to continue on another environment after setLive', async () => {
            serve(resource, makeRows(4));
            const seen: string[] = [];

            const run = async () => {
                for await (const row of keezApi[resource].iterate({ pageSize: 2 })) {
                    seen.push(row.externalId);
                    keezApi.setLive(true);
                }
            };

            await expect(run()).rejects.toThrow('Cannot continue iterating: setLive switched the environment');
            expect(seen).toEqual(['row-0', 'row-1']);
        });

        it('refuses to start on another environment than it was created on', async () => {
            const rows = keezApi[resource].iterate();
            keezApi.setLive(true);

            await expect(rows.next()).rejects.toThrow('Cannot continue iterating: setLive switched the environment');
        });
    });

    it.each(['invoices', 'items'] as const)('keeps the %s filters it was called with', async resource => {
        serve(resource, makeRows(3));
        const params = { pageSize: 2, order: [{ property: 'currencyCode' as const }] };

        const rows = keezApi[resource].iterate(params);
        params.order = [];
        await collect<{ externalId: string }>(rows);

        expect(queries.map(query => query.order)).toEqual(['currencyCode ASC', 'currencyCode ASC']);
    });

    it('sends the invoice filters and order with every page', async () => {
        serve('invoices', makeRows(3));

        await collect(
            keezApi.iterateInvoices({
                pageSize: 2,
                status: 'Valid',
                order: [{ property: 'documentDate', direction: 'DESC' }],
            })
        );

        const shared = { count: '2', filter: 'status:Valid', order: 'documentDate DESC' };
        expect(queries).toEqual([
            { offset: '0', ...shared },
            { offset: '2', ...shared },
        ]);
    });

    it('sends the item filters and order with every page', async () => {
        serve('items', makeRows(3));

        await collect(keezApi.iterateItems({ pageSize: 2, isActive: true, order: [{ property: 'name' }] }));

        const shared = { count: '2', filter: 'isActive[eq]:true', order: 'name ASC' };
        expect(queries).toEqual([
            { offset: '0', ...shared },
            { offset: '2', ...shared },
        ]);
    });

    it.each(['invoices', 'items'] as const)('rejects count for %s instead of ignoring it', async resource => {
        const listParams: InvoiceFilterParams & ItemFilterParams = { count: 5 };
        // @ts-expect-error the type has to refuse `count` in a variable too, not only in an object literal
        const params: IterateParams<InvoiceFilterParams & ItemFilterParams> = listParams;
        serve(resource, makeRows(1));

        await expect(collect<{ externalId: string }>(keezApi[resource].iterate(params))).rejects.toThrow(
            'Invalid "count": use "pageSize" to set how many records each request reads'
        );
        expect(queries).toHaveLength(0);
    });

    it('applies filters that are getters of a class, as the list calls do', async () => {
        class Filters {
            get status() {
                return 'Draft' as const;
            }
            get isActive() {
                return true;
            }
        }
        serve('invoices', makeRows(1));
        serve('items', makeRows(1));

        await collect(keezApi.iterateInvoices(new Filters()));
        await collect(keezApi.iterateItems(new Filters()));

        expect(queries.map(query => query.filter)).toEqual(['status:Draft', 'isActive[eq]:true']);
    });

    it('sends every filter the list calls support', async () => {
        const invoiceFilters = {
            status: 'Valid',
            fromDate: 20260101,
            toDate: 20261231,
            series: 'INV',
            partnerName: 'Test',
        } as const;
        const itemFilters = {
            name: 'Widget',
            code: 'WDG',
            categoryExternalId: ItemCategory.MISCSRV,
            currencyCode: 'RON',
            isActive: false,
        };
        serve('invoices', []);
        serve('items', []);

        await keezApi.getAllInvoices(invoiceFilters);
        await collect(keezApi.iterateInvoices(invoiceFilters));
        await keezApi.getAllItems(itemFilters);
        await collect(keezApi.iterateItems(itemFilters));

        const [listInvoices, iterateInvoices, listItems, iterateItems] = queries.map(query => query.filter);
        expect(iterateInvoices).toBe(listInvoices);
        expect(iterateItems).toBe(listItems);
    });
});
