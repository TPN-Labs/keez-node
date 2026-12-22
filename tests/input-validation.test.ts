import nock from 'nock';
import { InvoiceLineItem, InvoiceRequest, InvoiceRequestV2, KeezApi, KeezApiError, KeezConstructor } from '@/index';
import { KeezError, KeezValidationError, PaymentType } from '@/index';

const baseDomain = 'https://staging.keez.ro';
const credentials: KeezConstructor = { applicationId: 'app', clientEid: 'client', secret: 'top-secret', live: false };

const line: InvoiceLineItem = {
    itemExternalId: 'item-1',
    measureUnitId: 1,
    quantity: 1,
    unitPrice: 100,
    vatPercent: 21,
    originalNetAmount: 100,
    originalVatAmount: 21,
    netAmount: 100,
    vatAmount: 21,
    grossAmount: 121,
};

const invoice: InvoiceRequestV2 = {
    series: 'INV',
    documentDate: 20260110,
    dueDate: 20260131,
    currencyCode: 'RON',
    paymentType: PaymentType.BANK_TRANSFER,
    partner: { externalId: 'partner-1' },
    items: [line],
};

const invoiceV1: InvoiceRequest = {
    series: 'INV',
    currencyCode: 'RON',
    paymentType: PaymentType.BANK_TRANSFER,
    partner: { externalId: 'partner-1' },
    itemId: 'item-1',
    unitPrice: 100,
    vatPercent: 21,
    originalNetAmount: 100,
    originalVatAmount: 21,
    netAmount: 100,
    vatAmount: 21,
    grossAmount: 121,
};

const naturalPerson = {
    isLegalPerson: false as const,
    partnerName: 'Ion Mihailescu',
    countryCode: 'RO',
    countryName: 'Romania',
    countyCode: 'RO-B',
    countyName: 'Bucuresti',
    cityName: 'Sector 1',
};

const discounted = {
    ...line,
    discountType: 'Percent',
    discountPercent: 60,
    discountNetValue: 60,
    discountVatValue: 12.6,
    discountGrossValue: 72.6,
    netAmount: 40,
    vatAmount: 8.4,
    grossAmount: 48.4,
} as const;

/** Untyped callers can pass anything, so the overrides are not checked against the types. */
const withFields = (fields: object) => ({ ...invoice, ...fields }) as InvoiceRequestV2;
const withLine = (fields: object, header: object = {}) => withFields({ ...header, items: [{ ...line, ...fields }] });

describe('input validation', () => {
    let requests: string[];
    let sentBody: Record<string, unknown>;

    beforeEach(() => {
        requests = [];
        nock(baseDomain)
            .persist()
            .post('/idp/connect/token')
            .reply(200, () => {
                requests.push('token');
                return { access_token: 'token', expires_in: 3600 };
            });
        const scope = nock(baseDomain).persist();
        for (const method of ['get', 'post', 'put', 'patch', 'delete'] as const) {
            scope[method](
                (uri: string) => uri.startsWith('/api/'),
                body => {
                    sentBody = body as Record<string, unknown>;
                    return true;
                }
            ).reply(200, () => {
                requests.push(method);
                return { externalId: 'x' };
            });
        }
    });

    afterEach(() => {
        nock.cleanAll();
    });

    async function rejection(call: () => Promise<unknown>): Promise<KeezValidationError> {
        const error = await call().catch((e: unknown) => e);
        expect(error).toBeInstanceOf(KeezValidationError);
        expect(requests).toEqual([]);
        return error as KeezValidationError;
    }

    describe('constructor', () => {
        it.each(['applicationId', 'clientEid', 'secret'])('should reject a missing or blank %s', field => {
            for (const value of [undefined, null, '', '  ', 123]) {
                const create = () => new KeezApi({ ...credentials, [field]: value } as KeezConstructor);
                expect(create).toThrow(KeezValidationError);
                expect(create).toThrow(field);
            }
        });

        it.each(['..', 'x/../tenantB'])('should reject the clientEid %j, which would change the URL', clientEid => {
            expect(() => new KeezApi({ ...credentials, clientEid })).toThrow('clientEid');
        });

        it.each([[-1], [NaN], [1.5], [Infinity], ['many'], [''], [true]])('should reject maxRetries %p', maxRetries => {
            expect(() => new KeezApi({ ...credentials, maxRetries: maxRetries as number })).toThrow(
                /maxRetries must be a whole number/
            );
        });

        it.each([[undefined], [null], [0], [5], ['5']])('should accept maxRetries %p', maxRetries => {
            expect(() => new KeezApi({ ...credentials, maxRetries: maxRetries as number })).not.toThrow();
        });

        it('should list every problem without revealing the secret', () => {
            let error: unknown;
            try {
                new KeezApi({ ...credentials, applicationId: '', maxRetries: -1 });
            } catch (e) {
                error = e;
            }
            expect((error as KeezValidationError).problems).toHaveLength(2);
            expect((error as Error).message).not.toContain('top-secret');
        });
    });

    it('should throw an error that callers can tell apart from an API error', async () => {
        const error = await rejection(() => new KeezApi(credentials).createInvoice(withFields({ series: '' })));

        expect(error).toBeInstanceOf(KeezError);
        expect(error).not.toBeInstanceOf(KeezApiError);
        expect(error.name).toBe('KeezValidationError');
        expect(error.statusCode).toBeUndefined();
    });

    const idCalls: [string, (api: KeezApi, id: string) => Promise<unknown>][] = [
        ['getInvoiceByExternalId', (api, id) => api.getInvoiceByExternalId(id)],
        ['updateInvoice', (api, id) => api.updateInvoice(id, invoice)],
        ['deleteInvoice', (api, id) => api.deleteInvoice(id)],
        ['cancelInvoice', (api, id) => api.cancelInvoice(id)],
        ['validateInvoice', (api, id) => api.validateInvoice(id)],
        ['submitInvoiceToEfactura', (api, id) => api.submitInvoiceToEfactura(id)],
        ['downloadInvoicePdf', (api, id) => api.downloadInvoicePdf(id)],
        ['downloadInvoicePdfFile', (api, id) => api.downloadInvoicePdfFile(id)],
        ['sendInvoice', (api, id) => api.sendInvoice('client@example.com', id)],
        ['getItemByExternalId', (api, id) => api.getItemByExternalId(id)],
        ['createItemWithId', (api, id) => api.createItemWithId(id, {} as never)],
        ['updateItem', (api, id) => api.updateItem(id, {} as never)],
        ['patchItem', (api, id) => api.patchItem(id, { name: 'x' })],
    ];

    it.each(idCalls)('%s should reject an empty ID before requesting a token', async (_name, call) => {
        for (const id of ['', '  ', undefined]) {
            const error = await rejection(() => call(new KeezApi(credentials), id as string));
            expect(error.message).toContain('external ID');
        }
    });

    it.each([[''], [{ to: '' }]])('should reject the email recipient %j', async email => {
        const error = await rejection(() => new KeezApi(credentials).sendInvoice(email as string, 'i1'));
        expect(error.message).toContain('"to" recipient');
    });

    describe.each([
        ['createInvoice', (request: InvoiceRequestV2) => new KeezApi(credentials).createInvoice(request)],
        ['updateInvoice', (request: InvoiceRequestV2) => new KeezApi(credentials).updateInvoice('i1', request)],
    ])('%s', (_name, send) => {
        it.each<[string, InvoiceRequestV2, string]>([
            ['no lines', withFields({ items: [] }), 'items must contain at least one line'],
            ['missing lines', withFields({ items: undefined }), 'items must contain at least one line'],
            ['an empty line', withFields({ items: [null] }), 'items[0] is required'],
            ['a line without an item ID', withLine({ itemExternalId: '' }), 'items[0].itemExternalId is required'],
            ['a due date before the document date', withFields({ dueDate: 20260109 }), 'dueDate (20260109) cannot be'],
            ['a missing document date', withFields({ documentDate: undefined }), 'documentDate must be'],
            ['a missing due date', withFields({ dueDate: undefined }), 'dueDate must be'],
            ['a date with a digit missing', withFields({ documentDate: 2025011 }), 'documentDate must be'],
            ['a day that does not exist', withFields({ documentDate: 20250230 }), 'documentDate must be'],
            ['an invalid Date object', withFields({ documentDate: new Date('x') }), 'documentDate must be'],
            ['a year below 1000', withFields({ documentDate: '0001-01-01' }), 'documentDate must be'],
            ['a Date below year 1000', withFields({ documentDate: new Date('0001-01-02') }), 'documentDate must be'],
            ['a Date above year 9999', withFields({ dueDate: new Date(Date.UTC(12026, 0)) }), 'dueDate must be'],
            ['a date in another format', withFields({ documentDate: '10.01.2026' }), 'documentDate must be'],
            ['a missing series', withFields({ series: undefined }), 'series is required'],
            ['a series with spaces', withFields({ series: 'INV 1' }), 'series cannot contain spaces'],
            ['a missing currency', withFields({ currencyCode: '' }), 'currencyCode is required'],
            ['a missing payment type', withFields({ paymentType: undefined }), 'paymentType is required'],
            ['a missing partner', withFields({ partner: undefined }), 'partner is required'],
            ['an empty partner', withFields({ partner: {} }), 'partner needs isLegalPerson'],
            ['a blank partner reference', withFields({ partner: { externalId: ' ' } }), 'partner needs isLegalPerson'],
            [
                'a partner that is neither a company nor a natural person',
                withFields({ partner: { ...naturalPerson, isLegalPerson: undefined } }),
                'partner needs isLegalPerson',
            ],
            [
                'a natural person without address and CNP',
                withFields({ partner: naturalPerson }),
                'partner.addressDetails is required',
            ],
            [
                'a natural person with a CNP but a blank address',
                withFields({
                    partner: { ...naturalPerson, addressDetails: ' ', identificationNumber: '1920312418251' },
                }),
                'partner.addressDetails is required',
            ],
            [
                'a line discount of 100%',
                withLine({ ...discounted, discountPercent: 100 }),
                'items[0].discountPercent must be below 100',
            ],
            [
                'a percent discount without a percentage',
                withLine({ ...discounted, discountPercent: undefined }),
                'items[0].discountPercent is required',
            ],
            [
                'a percentage that is not a number',
                withLine({ ...discounted, discountPercent: 'ten' }),
                'items[0].discountPercent must be a valid number',
            ],
            [
                'a discount equal to the net amount once rounded',
                withLine({ ...discounted, discountNetValue: 100.001 }),
                'items[0].discountNetValue must be below',
            ],
            [
                'a storno discount above the net amount',
                withLine({ ...discounted, originalNetAmount: -100, discountNetValue: -100.01 }),
                'items[0].discountNetValue must be below',
            ],
            [
                'a global discount above 100%',
                withLine({ ...discounted, discountPercent: 101 }, { discountType: 'Percent', discountPercent: 101 }),
                'Invalid invoice: discountPercent must be below 100',
            ],
            [
                'a global discount that a line lacks',
                withFields({ discountType: 'Percent', discountPercent: 60, items: [discounted, line] }),
                'items[1] must have the same discountType and discountPercent as the invoice',
            ],
            [
                'a global discount with another percentage on a line',
                withFields({ discountType: 'Percent', discountPercent: 50, items: [discounted] }),
                'items[0] must have the same discountType and discountPercent as the invoice',
            ],
            [
                'a reference currency without a rate',
                withFields({ referenceCurrencyCode: 'EUR' }),
                'exchangeRate is required',
            ],
            [
                'a foreign currency with a rate that Keez would drop',
                withFields({ currencyCode: 'EUR', exchangeRate: 5 }),
                'referenceCurrencyCode is required when an invoice in EUR has an exchangeRate',
            ],
        ])('should reject %s', async (_case, request, message) => {
            const error = await rejection(() => send(request));

            expect(error.message).toMatch(/^Invalid invoice: /);
            expect(error.message).toContain(message);
        });

        it.each([[undefined], [null], ['invoice']])('should reject the invoice %j', async request => {
            const error = await rejection(() => send(request as unknown as InvoiceRequestV2));
            expect(error.message).toBe('Invalid invoice: expected an object');
        });

        it('should list every problem', async () => {
            const error = await rejection(() =>
                send(
                    withLine({ itemExternalId: '' }, { series: 'A B', dueDate: 20260101, referenceCurrencyCode: 'EUR' })
                )
            );

            expect(error.problems).toEqual([
                'series cannot contain spaces',
                'dueDate (20260101) cannot be before documentDate (20260110)',
                'items[0].itemExternalId is required',
                expect.stringContaining('exchangeRate is required'),
            ]);
            expect(error.message).toBe(`Invalid invoice: ${error.problems.join('; ')}`);
        });

        it('should list every currency problem, and explain the setups once', async () => {
            const items = [
                { ...line, unitPriceCurrency: 20, grossAmountCurrency: 'x' },
                { ...line, exciseAmount: 5, exciseAmountCurrency: 'y' },
            ];
            const error = await rejection(() =>
                send(withFields({ referenceCurrencyCode: 'EUR', exchangeRate: 5, netAmountCurrency: 'z', items }))
            );

            expect(error.problems.map(problem => problem.split(' when ')[0])).toEqual([
                'items[0].originalNetAmountCurrency is required',
                'items[0].originalVatAmountCurrency is required',
                'items[0].netAmountCurrency is required',
                'items[0].vatAmountCurrency is required',
                'items[0].grossAmountCurrency must be a valid number',
                'items[1].unitPriceCurrency is required',
                'items[1].originalNetAmountCurrency is required',
                'items[1].originalVatAmountCurrency is required',
                'items[1].netAmountCurrency is required',
                'items[1].vatAmountCurrency is required',
                'items[1].grossAmountCurrency is required',
                'items[1].exciseAmountCurrency must be a valid number',
                'netAmountCurrency must be a valid number',
            ]);
            expect(error.message.split('Plain amounts')).toHaveLength(2);
        });

        it.each<[string, InvoiceRequestV2]>([
            ['equal dates', withFields({ dueDate: 20260110 })],
            ['a natural person with an address', withFields({ partner: { ...naturalPerson, addressDetails: 'A 1' } })],
            ['a discount larger than the net amount left after it', withLine(discounted)],
            [
                'a value discount with a percentage, which Keez ignores',
                withLine({ ...discounted, discountType: 'Value' }),
            ],
            ['a line without value and discount', withLine({ originalNetAmount: 0, discountNetValue: 0 })],
            [
                'a discount just below the net amount',
                withLine({ ...discounted, discountPercent: 99.99, discountNetValue: 99.99 }),
            ],
            [
                'a storno discount',
                withLine({ ...discounted, quantity: -1, originalNetAmount: -100, discountNetValue: -60 }),
            ],
            [
                'numeric strings, which database drivers return',
                withFields({
                    discountType: 'Percent',
                    discountPercent: 60,
                    items: [
                        { ...discounted, discountPercent: '60.00', discountNetValue: '9', originalNetAmount: '10' },
                    ],
                }),
            ],
        ])('should accept %s', async (_case, request) => {
            await send(request);
            expect(requests).toHaveLength(2);
        });

        it.each([
            ['a yyyyMMdd number', 20260110],
            ['a yyyyMMdd string', '20260110'],
            ['a yyyy-MM-dd string', '2026-01-10'],
            ['a Date', new Date('2026-01-10T12:00:00Z')],
            // 22:30 UTC is already the next day in Romania
            ['a Date late in the evening UTC', new Date('2026-01-09T22:30:00Z')],
        ])('should send %s as yyyyMMdd', async (_case, date) => {
            await send(withFields({ documentDate: date, dueDate: date }));
            expect(sentBody).toMatchObject({ documentDate: 20260110, dueDate: 20260110 });
        });
    });

    describe('createInvoice with a single-item invoice', () => {
        const create = (fields: object) =>
            new KeezApi(credentials).createInvoice({ ...invoiceV1, ...fields } as InvoiceRequest);

        it.each<[string, object, string]>([
            ['an empty item ID', { itemId: '' }, 'itemId is required'],
            ['a series with spaces', { series: 'A B' }, 'series cannot contain spaces'],
            ['a malformed date', { documentDate: 2025011 }, 'documentDate must be'],
            ['a due date before today, the default document date', { dueDate: 20200101 }, 'cannot be before'],
            [
                'a natural person without address and CNP',
                { partner: naturalPerson },
                'partner.addressDetails is required',
            ],
            ['a reference currency without a rate', { referenceCurrencyCode: 'EUR' }, 'exchangeRate is required'],
            [
                'a foreign currency with a rate that Keez would drop',
                { currencyCode: 'EUR', exchangeRate: 5 },
                'referenceCurrencyCode is required when an invoice in EUR has an exchangeRate',
            ],
        ])('should reject %s', async (_case, fields, message) => {
            const error = await rejection(() => create(fields));
            expect(error.message).toContain(message);
        });

        it('should not blame a missing due date for a malformed document date', async () => {
            const error = await rejection(() => create({ documentDate: 2025011 }));
            expect(error.problems).toEqual([expect.stringContaining('documentDate must be')]);
        });

        it('should list every missing currency amount', async () => {
            const error = await rejection(() => create({ referenceCurrencyCode: 'EUR', exchangeRate: 5 }));
            expect(error.problems).toHaveLength(6);
        });

        it('should accept an itemId next to an items field that is not set', async () => {
            await create({ items: undefined });
            expect(requests).toEqual(['token', 'post']);
        });

        it('should accept missing dates and convert given ones', async () => {
            await create({});
            await create({ documentDate: '2026-01-10', dueDate: new Date('2026-01-31T12:00:00Z') });
            expect(sentBody).toMatchObject({ documentDate: 20260110, dueDate: 20260131 });
        });
    });
});
