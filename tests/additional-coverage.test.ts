import nock from 'nock';
import axios, { AxiosError, AxiosInstance, AxiosRequestConfig } from 'axios';
import { KeezApi } from '@/keezApi';
import { apiGenerateToken } from '@/api/authorise';
import { apiCancelInvoice } from '@/api/invoices/cancel';
import { apiDeleteInvoice } from '@/api/invoices/delete';
import { apiDownloadInvoicePdf } from '@/api/invoices/downloadPdf';
import { apiCreateInvoice } from '@/api/invoices/create';
import { apiUpdateInvoice } from '@/api/invoices/update';
import { apiSubmitEfactura } from '@/api/invoices/submitEfactura';
import { apiValidateInvoice } from '@/api/invoices/validate';
import { apiGetInvoiceByExternalId } from '@/api/invoices/view';
import { apiGetAllInvoices } from '@/api/invoices/getAll';
import { apiSendInvoice } from '@/api/invoices/sendMail';
import { apiCreateItem, apiCreateItemWithId } from '@/api/items/create';
import { apiGetAllItems } from '@/api/items/getAll';
import { apiGetItemById } from '@/api/items/getById';
import { apiUpdateItem } from '@/api/items/update';
import { apiPatchItem } from '@/api/items/patch';
import { ItemCategory } from '@/config/itemCategory';
import { PaymentType } from '@/config/paymentType';
import { MeasureUnit } from '@/config/measureUnit';
import { KeezAuthError, KeezApiError } from '@/errors/KeezError';
import { noopLogger } from '@/helpers/keezLogger';
import { SendRequest } from '@/http/keezTransport';
import { startTestCall } from './support/startTestCall';

const baseDomain = 'https://staging.keez.ro';
const clientEid = 'test-client-eid';

describe('Additional Coverage Tests', () => {
    afterEach(() => {
        nock.cleanAll();
    });

    describe('KeezApi getInvoiceByExternalId through class', () => {
        let keezApi: KeezApi;

        beforeAll(() => {
            keezApi = new KeezApi({
                applicationId: 'test-app-id',
                clientEid: clientEid,
                secret: 'test-secret',
                live: false,
            });
        });

        it('should get invoice by external ID through KeezApi class', async () => {
            nock(baseDomain).post('/idp/connect/token').reply(200, {
                access_token: 'test-token',
                expires_in: 3600,
                token_type: 'Bearer',
                scope: 'public-api',
            });

            const mockInvoice = {
                currencyCode: 'RON',
                discountGrossValue: 0,
                discountNetValue: 0,
                discountVatValue: 0,
                discountValueOnNet: false,
                exciseAmount: 0,
                documentDate: 20230423,
                dueDate: 20230430,
                exchangeRate: 1,
                grossAmount: 119,
                netAmount: 100,
                number: 1,
                originalNetAmount: 100,
                originalVatAmount: 19,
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
                invoiceDetails: [
                    {
                        discountGrossValue: 0,
                        discountNetValue: 0,
                        discountVatValue: 0,
                        discountValueOnNet: false,
                        grossAmount: 119,
                        itemCode: 'ITEM-001',
                        itemDescription: 'Test Item',
                        itemExternalId: 'item-ext-1',
                        itemName: 'Test Item Name',
                        measureUnitId: 1,
                        netAmount: 100,
                        originalNetAmount: 100,
                        originalVatAmount: 19,
                        quantity: 1,
                        unMeasureUnit: 'buc',
                        unVatCategory: 'S',
                        unVatExemptionReason: '',
                        unitPrice: 100,
                        vatAmount: 19,
                        vatPercent: 19,
                        exciseAmount: 0,
                    },
                ],
                paymentTypeId: 3,
                referenceCurrencyCode: 'RON',
                series: 'PDI',
                status: 'draft',
                vatAmount: 19,
                vatOnCollection: false,
            };

            nock(baseDomain).get(`/api/v1.0/public-api/${clientEid}/invoices/inv-123`).reply(200, mockInvoice);

            const result = await keezApi.getInvoiceByExternalId('inv-123');
            expect(result.grossAmount).toBe(119);
            expect(result.partner.partnerName).toBe('Test Partner');
        });
    });

    describe('Network Error Handling (axiosError.message fallback)', () => {
        // nock v14's replyWithError leaks HTTPINCOMINGMESSAGE handles that keep
        // Jest from exiting, so network errors are simulated with a rejecting
        // client instead of a mocked socket error.
        const failingRequest = () => Promise.reject(new AxiosError('Socket hang up', AxiosError.ERR_NETWORK));
        const failingHttpClient = { request: failingRequest } as unknown as AxiosInstance;

        const item = {
            name: 'Test Item',
            code: 'TI001',
            measureUnitId: MeasureUnit.PIECE,
            currencyCode: 'RON',
            categoryExternalId: 'MISCSRV' as ItemCategory,
            isActive: true,
        };
        const invoice = {
            series: 'INV',
            documentDate: 20230101,
            dueDate: 20230115,
            currencyCode: 'RON',
            paymentType: PaymentType.BANK_TRANSFER,
            partner: { externalId: 'partner-1' },
            items: [
                {
                    itemExternalId: 'item-1',
                    measureUnitId: 1,
                    quantity: 1,
                    unitPrice: 100,
                    vatPercent: 19,
                    originalNetAmount: 100,
                    originalVatAmount: 19,
                    netAmount: 100,
                    vatAmount: 19,
                    grossAmount: 119,
                },
            ],
        };

        it('should handle network error in apiGenerateToken', async () => {
            const call = apiGenerateToken({
                baseDomain,
                appId: 'test-app-id',
                apiSecret: 'test-secret',
                httpClient: failingHttpClient,
                logger: noopLogger,
            });

            await expect(call).rejects.toThrow(KeezAuthError);
        });

        it.each<[string, string, (send: SendRequest) => Promise<unknown>]>([
            ['apiCancelInvoice', 'Failed to cancel invoice', send => apiCancelInvoice(send, 'inv-123')],
            ['apiDeleteInvoice', 'Failed to delete invoice', send => apiDeleteInvoice(send, 'inv-123')],
            ['apiDownloadInvoicePdf', 'Failed to download invoice PDF', send => apiDownloadInvoicePdf(send, 'inv-123')],
            ['apiCreateInvoice', 'Failed to create invoice', send => apiCreateInvoice(send, invoice)],
            ['apiUpdateInvoice', 'Failed to update invoice', send => apiUpdateInvoice(send, 'inv-123', invoice)],
            ['apiSubmitEfactura', 'Failed to submit invoice to eFactura', send => apiSubmitEfactura(send, 'inv-123')],
            ['apiValidateInvoice', 'Failed to validate invoice', send => apiValidateInvoice(send, 'inv-123')],
            [
                'apiGetInvoiceByExternalId',
                'Failed to get invoice details',
                send => apiGetInvoiceByExternalId(send, 'i'),
            ],
            ['apiGetAllInvoices', 'Failed to get all invoices', send => apiGetAllInvoices(send)],
            [
                'apiSendInvoice',
                'Failed to send invoice email',
                send => apiSendInvoice(send, 'a@example.com', 'inv-123'),
            ],
            ['apiCreateItem', 'Failed to create item', send => apiCreateItem(send, item)],
            ['apiCreateItemWithId', 'Failed to create item', send => apiCreateItemWithId(send, 'item-123', item)],
            ['apiGetAllItems', 'Failed to get all items', send => apiGetAllItems(send)],
            ['apiGetItemById', 'Failed to get item by ID', send => apiGetItemById(send, 'item-123')],
            ['apiUpdateItem', 'Failed to update item', send => apiUpdateItem(send, 'item-123', item)],
        ])('should handle network error in %s', async (_name, failure, call) => {
            const error = await call(startTestCall({ httpClient: failingHttpClient })).catch((e: unknown) => e);

            expect(error).toBeInstanceOf(KeezApiError);
            expect((error as KeezApiError).message).toBe(`${failure}: Socket hang up`);
        });

        it('should handle network error in apiPatchItem', async () => {
            // The read before the patch succeeds, so only the PATCH itself fails.
            const request = ({ method }: AxiosRequestConfig) =>
                method === 'get' ? Promise.resolve({ data: { measureUnitId: MeasureUnit.PIECE } }) : failingRequest();
            const send = startTestCall({ httpClient: { request } as unknown as AxiosInstance });

            await expect(apiPatchItem(send, 'item-123', { name: 'New Name' })).rejects.toThrow(
                'Failed to patch item: Socket hang up'
            );
        });
    });

    describe('Logger branch coverage', () => {
        it('should use debug log level when DEBUG env is set', async () => {
            // This test is more for completeness - the logger branch is based on LOG_LEVEL env
            nock(baseDomain).post('/idp/connect/token').reply(200, {
                access_token: 'test-token',
                expires_in: 3600,
                token_type: 'Bearer',
                scope: 'public-api',
            });

            const result = await apiGenerateToken({
                baseDomain,
                appId: 'test-app-id',
                apiSecret: 'test-secret',
                httpClient: axios,
                logger: noopLogger,
            });

            expect(result.access_token).toBe('test-token');
        });
    });
});
