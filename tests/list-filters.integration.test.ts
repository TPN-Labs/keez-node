import axios from 'axios';
import { KeezApi } from '@/keezApi';
import { InvoiceFilterParams } from '@/dto/invoices';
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
                candidate => candidate !== undefined && candidate !== '' && !rows.every(row => matches(row, candidate))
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
        ['itemName', 'name', contains('name')],
        ['itemCode', 'code', equals('code')],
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
});
