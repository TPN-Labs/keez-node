import { readFileSync } from 'fs';
import { join } from 'path';
import nock from 'nock';
import { KeezApi } from '@/keezApi';
import { KeezApiError } from '@/errors/KeezError';

// The fixtures have the fields of real staging responses, with invented values.
const fixture = (name: string) => JSON.parse(readFileSync(join(__dirname, 'fixtures', `${name}.json`), 'utf8'));

describe('Invoice responses', () => {
    const baseDomain = 'https://staging.keez.ro';
    const invoicesPath = '/api/v1.0/public-api/test-client/invoices';
    const keezApi = new KeezApi({ applicationId: 'test-app', clientEid: 'test-client', secret: 'secret', live: false });

    beforeEach(() => {
        nock(baseDomain).post('/idp/connect/token').reply(200, { access_token: 'token', expires_in: 3600 });
    });

    afterEach(() => {
        nock.cleanAll();
    });

    const getInvoice = (body: nock.Body) => {
        nock(baseDomain).get(`${invoicesPath}/inv-1`).reply(200, body);
        return keezApi.getInvoiceByExternalId('inv-1');
    };
    const getInvoices = (body: nock.Body) => {
        nock(baseDomain).get(invoicesPath).reply(200, body);
        return keezApi.getAllInvoices();
    };

    it.each(['invoice-ron', 'invoice-eur-only', 'invoice-ron-eur-storno'])('returns every field of %s', async name => {
        const { invoiceDetails, ...header } = fixture(name);

        await expect(getInvoice(fixture(name))).resolves.toEqual({ ...header, items: invoiceDetails });
    });

    it('returns both the RON and the EUR amounts', async () => {
        const invoice = await getInvoice(fixture('invoice-ron-eur-storno'));

        expect(invoice).toMatchObject({ grossAmount: -6050, grossAmountCurrency: -1210 });
        expect(invoice.items[0]).toMatchObject({ grossAmount: -6050, grossAmountCurrency: -1210 });
    });

    it('keeps fields the types do not declare', async () => {
        const invoice = await getInvoice({ ...fixture('invoice-ron'), newField: 'x' });
        const list = await getInvoices({ first: 0, last: 0, recordsCount: 1, data: [{ newField: 'x' }] });

        expect(invoice).toHaveProperty('newField', 'x');
        expect(list.data[0]).toHaveProperty('newField', 'x');
    });

    it('returns every field of the invoice list and marks storno invoices', async () => {
        const result = await getInvoices(fixture('invoice-list'));

        expect(result).toEqual(fixture('invoice-list'));
        expect(result.data.map(invoice => invoice.isStorno === true)).toEqual([false, false, true]);
    });

    it.each([{}, 'unexpected text'])('rejects the malformed response %j', async body => {
        await expect(getInvoice(body)).rejects.toThrow(KeezApiError);
        await expect(getInvoices(body)).rejects.toThrow(KeezApiError);
    });
});
