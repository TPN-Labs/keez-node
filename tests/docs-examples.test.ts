import nock from 'nock';
import { KeezApi } from '@/keezApi';
import { DocsInvoice, readDocsExample, toInvoiceRequest } from './e2e/support/docsExample';

const DOMAIN = 'https://staging.keez.ro';
const INVOICES_PATH = '/api/v1.0/public-api/test-client/invoices';

// Request bodies copied from https://app.keez.ro/help/api/examples.html
const EXAMPLES = [
    'example_RON_RON',
    'example_RON_RON_simplified',
    'example_EUR_RON',
    'example_EUR_EUR',
    'example_RON_RON_w_discount_details_percent',
    'example_RON_RON_w_discount_details_value',
    'example_RON_RON_w_discount_header_percent',
    'example_RON_RON_w_discount_header_value_gross',
    'example_RON_RON_w_discount_header_value_net',
    'example_storno',
];

/** The documented body, plus the zero excise amounts that the library always sends. */
function expectedBody(example: DocsInvoice) {
    const isPricedInEur = 'netAmountCurrency' in example;
    const excise = { exciseAmount: 0, ...(isPricedInEur && { exciseAmountCurrency: 0 }) };
    return {
        ...example,
        ...excise,
        invoiceDetails: example.invoiceDetails.map(line => ({ ...line, ...excise })),
    };
}

describe('Invoice bodies of the Keez docs examples', () => {
    const keezApi = new KeezApi({ applicationId: 'test-app', clientEid: 'test-client', secret: 'secret', live: false });
    let sent: unknown;

    const capture = (body: unknown) => {
        sent = body;
        return true;
    };

    beforeEach(() => {
        sent = undefined;
        nock(DOMAIN).post('/idp/connect/token').reply(200, { access_token: 'token', expires_in: 3600 });
    });

    afterEach(() => {
        nock.cleanAll();
    });

    it.each(EXAMPLES)('createInvoice sends %s', async name => {
        const example = readDocsExample(name);
        nock(DOMAIN).post(INVOICES_PATH, capture).reply(200, { externalId: 'inv-1' });

        await keezApi.createInvoice(toInvoiceRequest(example));

        expect(sent).toEqual(expectedBody(example));
    });

    it.each(EXAMPLES)('updateInvoice sends %s', async name => {
        const example = readDocsExample(name);
        nock(DOMAIN).put(`${INVOICES_PATH}/inv-1`, capture).reply(200);

        await keezApi.updateInvoice('inv-1', toInvoiceRequest(example));

        expect(sent).toEqual(expectedBody(example));
    });
});
