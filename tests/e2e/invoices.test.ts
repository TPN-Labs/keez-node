import { ItemCategory } from '@/config/itemCategory';
import { MeasureUnit } from '@/config/measureUnit';
import { InvoiceRequestV2 } from '@/dto/invoices';
import { KeezApiError } from '@/errors/KeezError';
import { getCurrentDateNumber } from '@/helpers/currentDate';
import { expectRecordedShape } from './support/contract';
import { readDocsExample, toInvoiceRequest } from './support/docsExample';
import { cleanUp, expectOnlyRecord, fetchRawList, fetchRawRecord, keezApi, runId } from './support/staging';

// Keez delivers this email. example.com is reserved (RFC 2606), so by default nobody receives it.
const EMAIL_TO = process.env.KEEZ_STAGING_EMAIL_TO || 'keez-node-contract@example.com';

// The invoices are those of the Keez docs examples. Nothing here may call submitInvoiceToEfactura.
describe('Invoices on Keez staging', () => {
    const itemName = `Contract test service ${runId}`;
    const itemCode = `CTS_${runId}`;
    // Invoices that a failed test left behind
    const openInvoices = new Set<string>();
    let itemId = '';

    // Each invoice has its own series: Keez only deletes the last invoice of a series. Keez allows 10 characters.
    const seriesOf = (suffix: string) => `C${runId}${suffix}`;

    function docsRequest(example: string, series: string, changes: Partial<InvoiceRequestV2> = {}) {
        const body = readDocsExample(example);
        // Keez refuses to validate an invoice in a closed fiscal month, so the date cannot be fixed
        const today = getCurrentDateNumber();
        // Keez rejects an invoice without countryCode, although some of its examples leave it out
        const partner = { ...(body.partner as object), countryCode: 'RO' };
        return toInvoiceRequest(
            {
                ...body,
                partner,
                invoiceDetails: body.invoiceDetails.map(line => ({ ...line, itemExternalId: itemId })),
            },
            { series, documentDate: today, dueDate: today, ...changes }
        );
    }

    async function createInvoice(request: InvoiceRequestV2): Promise<string> {
        const invoiceId = await keezApi.createInvoice(request);
        openInvoices.add(invoiceId);
        return invoiceId;
    }

    async function deleteInvoice(invoiceId: string): Promise<void> {
        await keezApi.deleteInvoice(invoiceId);
        openInvoices.delete(invoiceId);
    }

    /** The values this suite sent, and what to record in their place. */
    const sentValues = (invoiceId: string, series: string) =>
        new Map([
            [invoiceId, 'INVOICE_EXTERNAL_ID'],
            [itemId, 'ITEM_EXTERNAL_ID'],
            [itemName, 'Contract test service'],
            [itemCode, 'CT_SERVICE'],
            [series, 'SERIE'],
            ['DIGITAL KEEZ SRL', 'DIGITAL KEEZ SRL'],
            ['37888790', '37888790'],
        ]);

    beforeAll(async () => {
        itemId = await keezApi.createItem({
            name: itemName,
            code: itemCode,
            categoryExternalId: ItemCategory.MISCSRV,
            currencyCode: 'RON',
            measureUnitId: MeasureUnit.PIECE,
        });
    });

    afterAll(async () => {
        await cleanUp([
            // Only drafts can be deleted, and only validated invoices can be canceled
            ...[...openInvoices].map(id => () => keezApi.deleteInvoice(id).catch(() => keezApi.cancelInvoice(id))),
            ...(itemId ? [() => keezApi.patchItem(itemId, { isActive: false })] : []),
        ]);
    });

    describe('a RON invoice', () => {
        const series = seriesOf('R');
        let invoiceId = '';

        it('is created as a draft with the totals of its lines', async () => {
            invoiceId = await createInvoice(docsRequest('example_RON_RON', series));

            await expect(keezApi.getInvoiceByExternalId(invoiceId)).resolves.toMatchObject({
                series,
                number: 1,
                status: 'Draft',
                currencyCode: 'RON',
                netAmount: 100,
                vatAmount: 21,
                grossAmount: 121,
                items: [{ itemExternalId: itemId, quantity: 2, unitPrice: 50, grossAmount: 121 }],
            });
        });

        it('has the recorded fields', async () => {
            const raw = await fetchRawRecord('invoices', invoiceId);

            expectRecordedShape('invoice-ron', raw, sentValues(invoiceId, series));
        });

        it('is updated', async () => {
            const [line] = docsRequest('example_RON_RON', series).items;
            const items = [
                {
                    ...line,
                    quantity: 3,
                    originalNetAmount: 150,
                    originalVatAmount: 31.5,
                    netAmount: 150,
                    vatAmount: 31.5,
                    grossAmount: 181.5,
                },
            ];
            await keezApi.updateInvoice(
                invoiceId,
                docsRequest('example_RON_RON', series, { items, notes: 'Contract test' })
            );

            await expect(keezApi.getInvoiceByExternalId(invoiceId)).resolves.toMatchObject({
                series,
                number: 1,
                comments: 'Contract test',
                netAmount: 150,
                vatAmount: 31.5,
                grossAmount: 181.5,
                items: [{ quantity: 3, grossAmount: 181.5 }],
            });
        });

        it('is validated', async () => {
            await keezApi.validateInvoice(invoiceId);

            await expect(keezApi.getInvoiceByExternalId(invoiceId)).resolves.toMatchObject({ status: 'Valid' });
        });

        it('is the only invoice listed for its series', async () => {
            const { data } = await keezApi.getAllInvoices({ series, status: 'Valid' });

            expectOnlyRecord(data, invoiceId);
            expect(data).toMatchObject([{ externalId: invoiceId, series, grossAmount: 181.5 }]);
            const raw = await fetchRawList('invoices', `series:${series}`, invoiceId);
            expectRecordedShape('invoice-list', raw, sentValues(invoiceId, series));
        });

        it('is downloaded as a PDF', async () => {
            const { data } = await keezApi.downloadInvoicePdfFile(invoiceId);

            expect(data.subarray(0, 5).toString()).toBe('%PDF-');
        });

        it('is sent by email', async () => {
            await expect(keezApi.sendInvoice(EMAIL_TO, invoiceId)).resolves.toBe('SENT');
        });

        it('is canceled', async () => {
            await keezApi.cancelInvoice(invoiceId);
            openInvoices.delete(invoiceId);

            await expect(keezApi.getInvoiceByExternalId(invoiceId)).resolves.toMatchObject({ status: 'Canceled' });
        });
    });

    describe('a RON invoice priced in EUR', () => {
        const series = seriesOf('E');
        let invoiceId = '';

        it('keeps the amounts in both currencies', async () => {
            invoiceId = await createInvoice(docsRequest('example_EUR_RON', series));

            const amounts = {
                netAmount: 497.67,
                netAmountCurrency: 100,
                grossAmount: 602.18,
                grossAmountCurrency: 121,
            };
            await expect(keezApi.getInvoiceByExternalId(invoiceId)).resolves.toMatchObject({
                currencyCode: 'RON',
                referenceCurrencyCode: 'EUR',
                exchangeRate: 4.9767,
                ...amounts,
                items: [amounts],
            });
        });

        it('has the recorded fields', async () => {
            const raw = await fetchRawRecord('invoices', invoiceId);

            expectRecordedShape('invoice-eur', raw, sentValues(invoiceId, series));
        });

        it('is deleted while it is a draft', async () => {
            await deleteInvoice(invoiceId);

            await expect(keezApi.getInvoiceByExternalId(invoiceId)).rejects.toThrow(KeezApiError);
        });
    });

    describe('an invoice with a discount', () => {
        const series = seriesOf('D');
        let invoiceId = '';

        it('keeps the discount amounts', async () => {
            invoiceId = await createInvoice(docsRequest('example_RON_RON_w_discount_header_percent', series));

            await expect(keezApi.getInvoiceByExternalId(invoiceId)).resolves.toMatchObject({
                originalNetAmount: 70,
                discountNetValue: 7,
                discountGrossValue: 8.47,
                netAmount: 63,
                grossAmount: 76.23,
                items: [{ discountNetValue: 3 }, { discountNetValue: 4 }],
            });
        });

        it('has the recorded fields', async () => {
            const raw = await fetchRawRecord('invoices', invoiceId);

            expectRecordedShape('invoice-discount', raw, sentValues(invoiceId, series));
        });

        it('is deleted while it is a draft', async () => {
            await deleteInvoice(invoiceId);

            await expect(keezApi.getInvoiceByExternalId(invoiceId)).rejects.toThrow(KeezApiError);
        });
    });
});
