import axios from 'axios';
import { KeezApi } from '@/keezApi';

// Read-only checks against Keez staging. See list-filters.integration.test.ts for the environment variables.
const { KEEZ_STAGING_APP_ID, KEEZ_STAGING_CLIENT_EID, KEEZ_STAGING_SECRET } = process.env;

describe('Invoice responses on Keez staging', () => {
    const keezApi = new KeezApi({
        applicationId: KEEZ_STAGING_APP_ID ?? '',
        clientEid: KEEZ_STAGING_CLIENT_EID ?? '',
        secret: KEEZ_STAGING_SECRET ?? '',
        live: false,
    });

    async function fetchRaw(path: string) {
        const token = await keezApi['session'].ensureValidToken();
        const response = await axios.get(
            `${keezApi.getBaseDomain()}/api/v1.0/public-api/${KEEZ_STAGING_CLIENT_EID}/invoices${path}`,
            { headers: { Authorization: `Bearer ${token}` } }
        );
        return response.data;
    }

    it('returns the whole list, with amounts and the storno flag', async () => {
        const result = await keezApi.getAllInvoices();

        expect(result).toEqual(await fetchRaw(''));
        expect(result.data.every(row => typeof row.grossAmount === 'number')).toBe(true);
        expect(result.data.some(row => row.isStorno === true)).toBe(true);
    }, 60_000);

    it('returns the RON and EUR amounts of an invoice priced in EUR', async () => {
        const { data } = await keezApi.getAllInvoices();
        const row = data.find(({ currencyCode, referenceCurrencyCode }) => {
            return currencyCode === 'RON' && referenceCurrencyCode === 'EUR';
        });
        if (!row) {
            throw new Error('Staging data needs a RON invoice priced in EUR');
        }

        const invoice = await keezApi.getInvoiceByExternalId(row.externalId);

        const { invoiceDetails, ...header } = await fetchRaw(`/${row.externalId}`);
        expect(invoice).toEqual({ ...header, items: invoiceDetails });
        expect(invoice.grossAmount).toBe(row.grossAmount);
        expect(typeof invoice.grossAmountCurrency).toBe('number');
        expect(invoice.grossAmountCurrency).not.toBe(invoice.grossAmount);
    }, 60_000);
});
