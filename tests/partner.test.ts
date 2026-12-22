import nock from 'nock';
import { KeezApi, InvoiceRequest, InvoiceRequestV2, Partner, PartnerReference, PaymentType } from '@/index';

const DOMAIN = 'https://staging.keez.ro';
const INVOICES_PATH = '/api/v1.0/public-api/test-client-eid/invoices';

const address = {
    countryCode: 'RO',
    countryName: 'România',
    countyCode: 'RO-B',
    countyName: 'Bucuresti',
    cityName: 'Sectorul 1',
    addressDetails: 'str. Ion Ionescu 60',
};
const vatPayer: Partner = {
    externalId: '2eeba2d170d049f691b4b145edaac94a',
    isLegalPerson: true,
    partnerName: 'COMPANIE TEST',
    registrationNumber: 'J20/1234/2022',
    identificationNumber: '12345678',
    taxAttribute: 'RO',
    ...address,
};
const naturalPerson: Partner = { isLegalPerson: false, partnerName: 'Ion Mihailescu', ...address };
const reference: PartnerReference = { externalId: '2eeba2d170d049f691b4b145edaac94a' };

const amounts = {
    unitPrice: 100,
    vatPercent: 21,
    originalNetAmount: 100,
    originalVatAmount: 21,
    netAmount: 100,
    vatAmount: 21,
    grossAmount: 121,
};
const v1Invoice = (partner: Partner | PartnerReference): InvoiceRequest => ({
    series: 'INV',
    currencyCode: 'RON',
    paymentType: PaymentType.BANK_TRANSFER,
    itemId: 'item-1',
    partner,
    ...amounts,
});
const v2Invoice = (partner: Partner | PartnerReference): InvoiceRequestV2 => ({
    series: 'INV',
    documentDate: 20250101,
    dueDate: 20250115,
    currencyCode: 'RON',
    paymentType: PaymentType.BANK_TRANSFER,
    partner,
    items: [{ itemExternalId: 'item-1', measureUnitId: 1, quantity: 1, ...amounts }],
});

describe('Invoice partner', () => {
    let keezApi: KeezApi;

    beforeEach(() => {
        keezApi = new KeezApi({
            applicationId: 'test-app-id',
            clientEid: 'test-client-eid',
            secret: 'test-secret',
            live: false,
        });
        nock(DOMAIN).post('/idp/connect/token').reply(200, { access_token: 'token', expires_in: 3600 });
    });

    afterEach(() => nock.cleanAll());

    const partners: [string, Partner | PartnerReference][] = [
        ['a VAT payer', vatPayer],
        ['a natural person without a CNP', naturalPerson],
        ['a partner referenced by externalId only', reference],
    ];

    // `toEqual` on the parsed JSON body also proves that no other partner key is sent.
    describe.each(partners)('%s', (_name, partner) => {
        let sentPartner: unknown;
        const capture = (body: { partner?: unknown }) => {
            sentPartner = body.partner;
            return true;
        };

        it('is sent in full on v1 create', async () => {
            nock(DOMAIN).post(INVOICES_PATH, capture).reply(201, { externalId: 'inv-1' });
            await keezApi.createInvoice(v1Invoice(partner));
            expect(sentPartner).toEqual(partner);
        });

        it('is sent in full on v2 create', async () => {
            nock(DOMAIN).post(INVOICES_PATH, capture).reply(201, { externalId: 'inv-1' });
            await keezApi.createInvoice(v2Invoice(partner));
            expect(sentPartner).toEqual(partner);
        });

        it('is sent in full on update', async () => {
            nock(DOMAIN).put(`${INVOICES_PATH}/inv-1`, capture).reply(200);
            await keezApi.updateInvoice('inv-1', v2Invoice(partner));
            expect(sentPartner).toEqual(partner);
        });
    });

    it.each([
        ['a VAT payer', vatPayer],
        ['a natural person', naturalPerson],
    ])('returns every field of %s on view', async (_name, partner) => {
        nock(DOMAIN).get(`${INVOICES_PATH}/inv-1`).reply(200, { partner, invoiceDetails: [] });
        const invoice = await keezApi.getInvoiceByExternalId('inv-1');
        expect(invoice.partner).toEqual(partner);
    });
});
