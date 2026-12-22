import axios from 'axios';
import { KeezApi } from '@/keezApi';
import { InvoiceFilterParams, InvoiceStatus } from '@/dto/invoices';
import { ItemFilterParams } from '@/dto/items';

// Read-only checks against the Keez staging environment. jest.config.cjs leaves
// this file out unless these environment variables are set:
//   KEEZ_STAGING_APP_ID, KEEZ_STAGING_CLIENT_EID, KEEZ_STAGING_SECRET
// The staging account needs varied invoices and items: a filter that matches
// every record cannot prove that Keez applied it, so the test then fails.
const { KEEZ_STAGING_APP_ID, KEEZ_STAGING_CLIENT_EID, KEEZ_STAGING_SECRET } = process.env;

type Row = Record<string, string | number | boolean>;

describe('List filters on Keez staging', () => {
    const keezApi = new KeezApi({
        applicationId: KEEZ_STAGING_APP_ID ?? '',
        clientEid: KEEZ_STAGING_CLIENT_EID ?? '',
        secret: KEEZ_STAGING_SECRET ?? '',
        live: false,
    });
    let invoices: Row[];
    let items: Row[];

    // Reads the raw rows, so the expected result does not depend on the library's own mapping.
    async function fetchAll(resource: string): Promise<Row[]> {
        const token = await keezApi.ensureValidToken();
        const response = await axios.get(
            `${keezApi.getBaseDomain()}/api/v1.0/public-api/${KEEZ_STAGING_CLIENT_EID}/${resource}`,
            { headers: { Authorization: `Bearer ${token}` } }
        );
        // Invoices come wrapped in `data`, items as a bare array.
        return Array.isArray(response.data) ? response.data : response.data.data;
    }

    // Picks a value that some rows match and others do not.
    function pickNarrowingValue<T>(rows: Row[], property: string, matches: (row: Row, value: T) => boolean): T {
        const value = rows
            .map(row => row[property] as T)
            .find(
                candidate =>
                    candidate !== undefined &&
                    candidate !== '' &&
                    // The library rejects values containing the word "and".
                    !/\band\b/i.test(String(candidate)) &&
                    !rows.every(row => matches(row, candidate))
            );
        if (value === undefined) {
            throw new Error(`Staging data has no "${property}" value that would narrow the list`);
        }
        return value;
    }

    const ids = (rows: ReadonlyArray<{ externalId?: unknown }>) => rows.map(row => String(row.externalId)).sort();

    beforeAll(async () => {
        [invoices, items] = await Promise.all([fetchAll('invoices'), fetchAll('items')]);
    }, 60_000);

    const contains = (property: string) => (row: Row, value: string) =>
        String(row[property] ?? '')
            .toLowerCase()
            .includes(value.toLowerCase());
    const equals = (property: string) => (row: Row, value: unknown) => row[property] === value;

    it.each<[keyof InvoiceFilterParams, string, (row: Row, value: never) => boolean]>([
        ['status', 'status', equals('status')],
        ['fromDate', 'documentDate', (row, value) => Number(row.documentDate) >= Number(value)],
        ['toDate', 'documentDate', (row, value) => Number(row.documentDate) <= Number(value)],
        ['series', 'series', equals('series')],
        ['partnerName', 'partnerName', contains('partnerName')],
    ])(
        'narrows invoices by %s',
        async (option, property, matches) => {
            const value = pickNarrowingValue(invoices, property, matches);

            const result = await keezApi.getAllInvoices({ [option]: value });

            expect(ids(result.data)).toEqual(ids(invoices.filter(row => matches(row, value))));
        },
        60_000
    );

    it.each<[keyof ItemFilterParams, string, (row: Row, value: never) => boolean]>([
        ['name', 'name', equals('name')],
        ['code', 'code', equals('code')],
        ['isActive', 'isActive', equals('isActive')],
    ])(
        'narrows items by %s',
        async (option, property, matches) => {
            const value = pickNarrowingValue(items, property, matches);

            const result = await keezApi.getAllItems({ [option]: value });

            expect(ids(result.data)).toEqual(ids(items.filter(row => matches(row, value))));
        },
        60_000
    );

    it('applies a date range and a status together', async () => {
        const dates = invoices.map(row => Number(row.documentDate)).sort((a, b) => a - b);
        // Cutting off both ends shows whether Keez applies both bounds on the same property.
        const fromDate = dates.find(date => date > dates[0]);
        const toDate = [...dates].reverse().find(date => date < dates[dates.length - 1]);
        if (fromDate === undefined || toDate === undefined || fromDate > toDate) {
            throw new Error('Staging data needs invoices on at least three different dates');
        }
        const inRange = invoices.filter(
            row => Number(row.documentDate) >= fromDate && Number(row.documentDate) <= toDate
        );
        const status = inRange[0].status as InvoiceStatus;

        const result = await keezApi.getAllInvoices({ fromDate, toDate, status });

        expect(ids(result.data)).toEqual(ids(inRange.filter(row => row.status === status)));
    }, 60_000);

    it('applies order and count together', async () => {
        const newest = invoices
            .map(row => Number(row.documentDate))
            .sort((a, b) => b - a)
            .slice(0, 2);

        const result = await keezApi.getAllInvoices({
            order: [{ property: 'documentDate', direction: 'DESC' }],
            count: 2,
        });

        expect(result.data.map(invoice => invoice.documentDate)).toEqual(newest);
    }, 60_000);

    it.each(['invoices', 'items'] as const)(
        'iterates over the same %s as one unbounded call',
        async resource => {
            const expected = resource === 'invoices' ? invoices : items;
            // Small enough for several pages, but at most about ten requests
            const pageSize = Math.max(1, Math.ceil(expected.length / 10));

            const iterated: { externalId?: string }[] = [];
            for await (const row of keezApi[resource].iterate({ pageSize })) iterated.push(row);

            expect(expected.length).toBeGreaterThan(1);
            expect(ids(iterated)).toEqual(ids(expected));
        },
        60_000
    );
});
