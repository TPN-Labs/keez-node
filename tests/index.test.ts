import nock from 'nock';
import recordedList from './fixtures/invoice-list.json';
import recordedInvoice from './fixtures/invoice-ron-eur-storno.json';
import { KeezApi } from '@/keezApi';
import { apiGenerateToken } from '@/api/authorise';
import { apiGetAllInvoices } from '@/api/invoices/getAll';
import { apiGetInvoiceByExternalId } from '@/api/invoices/view';
import { apiCreateInvoice } from '@/api/invoices/create';
import { apiSendInvoice } from '@/api/invoices/sendMail';
import { apiValidateInvoice } from '@/api/invoices/validate';
import { PaymentType } from '@/config/paymentType';
import { KeezAuthError, KeezApiError } from '@/errors/KeezError';

const STAGING_DOMAIN = 'https://staging.keez.ro';
const LIVE_DOMAIN = 'https://app.keez.ro';

describe('KeezApi class', () => {
    let keezApi: KeezApi;

    beforeAll(() => {
        keezApi = new KeezApi({
            applicationId: 'test-app-id',
            clientEid: 'test-client-eid',
            secret: 'test-secret',
            live: true,
        });
    });

    afterEach(() => {
        nock.cleanAll();
    });

    test('should return live domain when live mode is true', () => {
        keezApi.setLive(true);
        expect(keezApi.getBaseDomain()).toBe(LIVE_DOMAIN);
    });

    test('should return staging domain when live mode is false', () => {
        keezApi.setLive(false);
        expect(keezApi.getBaseDomain()).toBe(STAGING_DOMAIN);
    });
});

describe('apiGenerateToken', () => {
    afterEach(() => {
        nock.cleanAll();
    });

    test('should generate token successfully', async () => {
        const mockResponse = {
            access_token: 'test-access-token',
            expires_in: 3600,
            token_type: 'Bearer',
            scope: 'public-api',
        };

        nock(STAGING_DOMAIN)
            .post('/idp/connect/token')
            .reply(200, mockResponse);

        const result = await apiGenerateToken({
            baseDomain: STAGING_DOMAIN,
            appId: 'test-app-id',
            apiSecret: 'test-secret',
        });

        expect(result.access_token).toBe('test-access-token');
        expect(result.expires_in).toBe(3600);
        expect(result.token_type).toBe('Bearer');
        expect(result.scope).toBe('public-api');
        // expires_at = now + (expires_in * 1000) - buffer
        // With expires_in=3600, buffer=300000: ~3300000ms in the future
        expect(result.expires_at).toBeGreaterThan(Date.now());
        expect(result.expires_at).toBeLessThanOrEqual(Date.now() + 3600 * 1000);
    });

    test('should throw KeezAuthError on authentication failure', async () => {
        nock(STAGING_DOMAIN)
            .post('/idp/connect/token')
            .reply(401, { error: 'invalid_client' });

        await expect(apiGenerateToken({
            baseDomain: STAGING_DOMAIN,
            appId: 'test-app-id',
            apiSecret: 'wrong-secret',
        })).rejects.toThrow(KeezAuthError);
    });
});

describe('apiGetAllInvoices', () => {
    afterEach(() => {
        nock.cleanAll();
    });

    test('should get all invoices successfully', async () => {
        nock(STAGING_DOMAIN)
            .get('/api/v1.0/public-api/test-client-eid/invoices')
            .reply(200, recordedList);

        const result = await apiGetAllInvoices({
            baseDomain: STAGING_DOMAIN,
            appId: 'test-app-id',
            appClientId: 'test-client-eid',
            bearerToken: 'test-token',
        });

        expect(result.recordsCount).toBe(3);
        expect(result.data.map(({ externalId }) => externalId)).toEqual([
            '00000000000000000000000000000001',
            '00000000000000000000000000000002',
            '00000000000000000000000000000003',
        ]);
    });

    test('should return empty array when no invoices exist', async () => {
        const mockResponse = {
            first: 0,
            last: 0,
            recordsCount: 0,
            data: [],
        };

        nock(STAGING_DOMAIN)
            .get('/api/v1.0/public-api/test-client-eid/invoices')
            .reply(200, mockResponse);

        const result = await apiGetAllInvoices({
            baseDomain: STAGING_DOMAIN,
            appId: 'test-app-id',
            appClientId: 'test-client-eid',
            bearerToken: 'test-token',
        });

        expect(result.recordsCount).toBe(0);
        expect(result.data).toHaveLength(0);
    });

    test('should throw KeezApiError on failure', async () => {
        nock(STAGING_DOMAIN)
            .get('/api/v1.0/public-api/test-client-eid/invoices')
            .reply(500, { error: 'Internal Server Error' });

        await expect(apiGetAllInvoices({
            baseDomain: STAGING_DOMAIN,
            appId: 'test-app-id',
            appClientId: 'test-client-eid',
            bearerToken: 'test-token',
        })).rejects.toThrow(KeezApiError);
    });
});

describe('apiGetInvoiceByExternalId', () => {
    afterEach(() => {
        nock.cleanAll();
    });

    test('should get invoice by external ID successfully', async () => {
        nock(STAGING_DOMAIN)
            .get('/api/v1.0/public-api/test-client-eid/invoices/invoice-ext-1')
            .reply(200, recordedInvoice);

        const result = await apiGetInvoiceByExternalId({
            baseDomain: STAGING_DOMAIN,
            appId: 'test-app-id',
            appClientId: 'test-client-eid',
            bearerToken: 'test-token',
            invoiceId: 'invoice-ext-1',
        });

        expect(result.grossAmount).toBe(-6050);
        expect(result.partner.partnerName).toBe('TEST PARTNER SRL');
        expect(result.items).toHaveLength(1);
        expect(result.items[0].itemName).toBe('Test item');
        expect(result.items[0].itemDescription).toBe('Test item description');
        expect(result.comments).toBe('Test comment');
    });

    test('should throw KeezApiError when invoice not found', async () => {
        nock(STAGING_DOMAIN)
            .get('/api/v1.0/public-api/test-client-eid/invoices/non-existent')
            .reply(404, { error: 'Invoice not found' });

        await expect(apiGetInvoiceByExternalId({
            baseDomain: STAGING_DOMAIN,
            appId: 'test-app-id',
            appClientId: 'test-client-eid',
            bearerToken: 'test-token',
            invoiceId: 'non-existent',
        })).rejects.toThrow(KeezApiError);
    });
});

describe('apiCreateInvoice', () => {
    afterEach(() => {
        nock.cleanAll();
    });

    test('should create invoice successfully', async () => {
        const mockResponse = {
            externalId: 'new-invoice-ext-id',
        };

        nock(STAGING_DOMAIN)
            .post('/api/v1.0/public-api/test-client-eid/invoices')
            .reply(201, mockResponse);

        const result = await apiCreateInvoice({
            baseDomain: STAGING_DOMAIN,
            appId: 'test-app-id',
            appClientId: 'test-client-eid',
            bearerToken: 'test-token',
            invoice: {
                series: 'PDI',
                currencyCode: 'RON',
                unitPrice: 100,
                vatPercent: 19,
                originalNetAmount: 100,
                originalVatAmount: 19,
                netAmount: 100,
                vatAmount: 19,
                grossAmount: 119,
                paymentType: PaymentType.BANK_TRANSFER,
                partner: {
                    addressDetails: 'Test Address',
                    cityName: 'Bucharest',
                    countryCode: 'RO',
                    countryName: 'Romania',
                    countyCode: 'RO.B',
                    countyName: 'Bucharest',
                    identificationNumber: '12345678',
                    isLegalPerson: false,
                    partnerName: 'Test Partner',
                },
                itemId: 'item-ext-1',
            },
        });

        expect(result).toBe('new-invoice-ext-id');
    });

    test('should send every partner field for v1 (single-item) invoices', async () => {
        const partner = {
            addressDetails: 'Test Address',
            cityName: 'Bucharest',
            countryCode: 'RO',
            countryName: 'Romania',
            countyCode: 'RO.B',
            countyName: 'Bucharest',
            identificationNumber: '12345678',
            isLegalPerson: true,
            partnerName: 'Test Partner',
        };
        let sentBody: { partner?: unknown } = {};

        nock(STAGING_DOMAIN)
            .post('/api/v1.0/public-api/test-client-eid/invoices', (body: { partner?: unknown }) => {
                sentBody = body;
                return true;
            })
            .reply(201, { externalId: 'new-invoice-ext-id' });

        await apiCreateInvoice({
            baseDomain: STAGING_DOMAIN,
            appId: 'test-app-id',
            appClientId: 'test-client-eid',
            bearerToken: 'test-token',
            invoice: {
                series: 'PDI',
                currencyCode: 'RON',
                unitPrice: 100,
                vatPercent: 19,
                originalNetAmount: 100,
                originalVatAmount: 19,
                netAmount: 100,
                vatAmount: 19,
                grossAmount: 119,
                paymentType: PaymentType.BANK_TRANSFER,
                partner,
                itemId: 'item-ext-1',
            },
        });

        expect(sentBody.partner).toEqual(partner);
    });

    test('should create invoice with custom date and quantity', async () => {
        const mockResponse = {
            externalId: 'new-invoice-ext-id-2',
        };

        nock(STAGING_DOMAIN)
            .post('/api/v1.0/public-api/test-client-eid/invoices', (body: { documentDate: number; invoiceDetails: { quantity: number }[] }) => body.documentDate === 20240115 && body.invoiceDetails[0].quantity === 5)
            .reply(201, mockResponse);

        const result = await apiCreateInvoice({
            baseDomain: STAGING_DOMAIN,
            appId: 'test-app-id',
            appClientId: 'test-client-eid',
            bearerToken: 'test-token',
            invoice: {
                series: 'PDI',
                currencyCode: 'RON',
                unitPrice: 500,
                vatPercent: 19,
                originalNetAmount: 2500,
                originalVatAmount: 475,
                netAmount: 2500,
                vatAmount: 475,
                grossAmount: 2975,
                paymentType: PaymentType.CARD_ONLINE,
                partner: {
                    addressDetails: 'Test Address',
                    cityName: 'Bucharest',
                    countryCode: 'RO',
                    countryName: 'Romania',
                    countyCode: 'RO.B',
                    countyName: 'Bucharest',
                    identificationNumber: '12345678',
                    isLegalPerson: false,
                    partnerName: 'Test Partner',
                },
                itemId: 'item-ext-1',
                documentDate: 20240115,
                dueDate: 20240130,
                quantity: 5,
            },
        });

        expect(result).toBe('new-invoice-ext-id-2');
    });

    test('should throw KeezApiError on validation error', async () => {
        nock(STAGING_DOMAIN)
            .post('/api/v1.0/public-api/test-client-eid/invoices')
            .reply(400, { Message: 'Validation failed' });

        await expect(apiCreateInvoice({
            baseDomain: STAGING_DOMAIN,
            appId: 'test-app-id',
            appClientId: 'test-client-eid',
            bearerToken: 'test-token',
            invoice: {
                series: 'PDI',
                currencyCode: 'RON',
                unitPrice: -100,
                vatPercent: 19,
                originalNetAmount: -100,
                originalVatAmount: -19,
                netAmount: -100,
                vatAmount: -19,
                grossAmount: -119,
                paymentType: PaymentType.BANK_TRANSFER,
                partner: {
                    addressDetails: 'Test Address',
                    cityName: 'Bucharest',
                    countryCode: 'RO',
                    countryName: 'Romania',
                    countyCode: 'RO.B',
                    countyName: 'Bucharest',
                    identificationNumber: '',
                    isLegalPerson: false,
                    partnerName: '',
                },
                itemId: '',
            },
        })).rejects.toThrow(KeezApiError);
    });
});

describe('apiSendInvoice', () => {
    afterEach(() => {
        nock.cleanAll();
    });

    test('should send invoice email successfully', async () => {
        nock(STAGING_DOMAIN)
            .post('/api/v1.0/public-api/invoices/delivery')
            .reply(200);

        const result = await apiSendInvoice({
            baseDomain: STAGING_DOMAIN,
            appId: 'test-app-id',
            bearerToken: 'test-token',
            clientMail: 'test@example.com',
            invoiceId: 'invoice-ext-1',
        });

        expect(result).toBe('SENT');
    });

    test('should throw KeezApiError on send failure', async () => {
        nock(STAGING_DOMAIN)
            .post('/api/v1.0/public-api/invoices/delivery')
            .reply(500, { error: 'Email service unavailable' });

        await expect(apiSendInvoice({
            baseDomain: STAGING_DOMAIN,
            appId: 'test-app-id',
            bearerToken: 'test-token',
            clientMail: 'test@example.com',
            invoiceId: 'invoice-ext-1',
        })).rejects.toThrow(KeezApiError);
    });
});

describe('apiValidateInvoice', () => {
    afterEach(() => {
        nock.cleanAll();
    });

    test('should validate invoice successfully', async () => {
        nock(STAGING_DOMAIN)
            .post('/api/v1.0/public-api/test-client-eid/invoices/valid')
            .reply(200);

        const result = await apiValidateInvoice({
            baseDomain: STAGING_DOMAIN,
            appId: 'test-app-id',
            appClientId: 'test-client-eid',
            bearerToken: 'test-token',
            invoiceId: 'invoice-ext-1',
        });

        expect(result).toBe('VALIDATED');
    });

    test('should throw KeezApiError on validation failure', async () => {
        nock(STAGING_DOMAIN)
            .post('/api/v1.0/public-api/test-client-eid/invoices/valid')
            .reply(400, { Message: 'Invoice cannot be validated' });

        await expect(apiValidateInvoice({
            baseDomain: STAGING_DOMAIN,
            appId: 'test-app-id',
            appClientId: 'test-client-eid',
            bearerToken: 'test-token',
            invoiceId: 'invalid-invoice',
        })).rejects.toThrow(KeezApiError);
    });
});

describe('KeezApi integration tests', () => {
    let keezApi: KeezApi;

    beforeEach(() => {
        keezApi = new KeezApi({
            applicationId: 'test-app-id',
            clientEid: 'test-client-eid',
            secret: 'test-secret',
            live: false,
        });
    });

    afterEach(() => {
        nock.cleanAll();
    });

    test('should auto-refresh token when expired', async () => {
        // Mock token generation
        nock(STAGING_DOMAIN)
            .post('/idp/connect/token')
            .reply(200, {
                access_token: 'fresh-token',
                expires_in: 3600,
                token_type: 'Bearer',
                scope: 'public-api',
            });

        // Mock get all invoices
        nock(STAGING_DOMAIN)
            .get('/api/v1.0/public-api/test-client-eid/invoices')
            .reply(200, {
                first: 0,
                last: 0,
                recordsCount: 0,
                data: [],
            });

        const result = await keezApi.getAllInvoices();
        expect(result.recordsCount).toBe(0);
    });

    test('should create and validate invoice flow', async () => {
        // Mock token generation
        nock(STAGING_DOMAIN)
            .post('/idp/connect/token')
            .reply(200, {
                access_token: 'test-token',
                expires_in: 3600,
                token_type: 'Bearer',
                scope: 'public-api',
            });

        // Mock create invoice
        nock(STAGING_DOMAIN)
            .post('/api/v1.0/public-api/test-client-eid/invoices')
            .reply(201, { externalId: 'created-invoice-id' });

        const invoiceId = await keezApi.createInvoice({
            series: 'PDI',
            currencyCode: 'RON',
            unitPrice: 100,
            vatPercent: 19,
            originalNetAmount: 100,
            originalVatAmount: 19,
            netAmount: 100,
            vatAmount: 19,
            grossAmount: 119,
            paymentType: PaymentType.HOLIDAY_VOUCHER_TICKET,
            partner: {
                addressDetails: 'Test Address',
                cityName: 'Bucharest',
                countryCode: 'RO',
                countryName: 'Romania',
                countyCode: 'RO.B',
                countyName: 'Bucharest',
                identificationNumber: '12345678',
                isLegalPerson: false,
                partnerName: 'Test Partner',
            },
            itemId: 'item-ext-1',
        });

        expect(invoiceId).toBe('created-invoice-id');

        // Mock validate invoice (reuse token)
        nock(STAGING_DOMAIN)
            .post('/api/v1.0/public-api/test-client-eid/invoices/valid')
            .reply(200);

        const validateResult = await keezApi.validateInvoice('created-invoice-id');
        expect(validateResult).toBe('VALIDATED');
    });
});
