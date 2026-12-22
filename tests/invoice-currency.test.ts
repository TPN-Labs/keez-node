import nock from 'nock';
import { apiCreateInvoice } from '@/api/invoices/create';
import { apiUpdateInvoice } from '@/api/invoices/update';
import { PaymentType } from '@/config/paymentType';
import { InvoiceRequest, Partner } from '@/dto/createInvoiceRequest';
import { InvoiceLineItem, InvoiceRequestV2 } from '@/dto/invoices';
import { KeezError } from '@/errors/KeezError';

const baseDomain = 'https://staging.keez.ro';
const invoicesPath = '/api/v1.0/public-api/test-client-eid/invoices';
const common = { baseDomain, appId: 'app', appClientId: 'test-client-eid', bearerToken: 'token' };

type Body = Record<string, unknown> & { invoiceDetails: Record<string, unknown>[] };

const partner: Partner = {
    isLegalPerson: false,
    identificationNumber: '1930912217543',
    partnerName: 'Marian Ion',
    countryCode: 'RO',
    countryName: 'Romania',
    countyCode: 'RO-B',
    countyName: 'Bucuresti',
    cityName: 'Sector 1',
    addressDetails: 'Strada Maria Tanase nr. 1',
};

// https://app.keez.ro/help/api/invoice_create.html
const eurAmounts = {
    originalNetAmount: 482,
    originalNetAmountCurrency: 100,
    originalVatAmount: 0,
    originalVatAmountCurrency: 0,
    netAmount: 482,
    netAmountCurrency: 100,
    vatAmount: 0,
    vatAmountCurrency: 0,
    grossAmount: 482,
    grossAmountCurrency: 100,
};

// https://app.keez.ro/help/api/example_EUR_RON.html
const eurToRonHeader = { currencyCode: 'RON', referenceCurrencyCode: 'EUR', exchangeRate: 4.9767 };
const eurToRonAmounts = {
    originalNetAmount: 497.67,
    originalNetAmountCurrency: 100,
    originalVatAmount: 104.51,
    originalVatAmountCurrency: 21,
    netAmount: 497.67,
    netAmountCurrency: 100,
    vatAmount: 104.51,
    vatAmountCurrency: 21,
    grossAmount: 602.18,
    grossAmountCurrency: 121,
};
const eurToRonLine = { quantity: 2, unitPrice: 248.835, unitPriceCurrency: 50, vatPercent: 21 };

// https://app.keez.ro/help/api/example_EUR_EUR.html
const eurToEurHeader = { currencyCode: 'EUR', referenceCurrencyCode: 'EUR', exchangeRate: 1 };
const plainAmounts = {
    originalNetAmount: 100,
    originalVatAmount: 0,
    netAmount: 100,
    vatAmount: 0,
    grossAmount: 100,
};
const plainLine = { quantity: 2, unitPrice: 50, vatPercent: 0 };

const eurV1: InvoiceRequest = {
    series: 'SERIE',
    currencyCode: 'EUR',
    exchangeRate: 4.82,
    itemId: 'item-1',
    paymentType: PaymentType.BANK_TRANSFER,
    partner,
    unitPrice: 482,
    unitPriceCurrency: 100,
    vatPercent: 0,
    ...eurAmounts,
};

const eurItem: InvoiceLineItem = {
    itemExternalId: 'item-1',
    measureUnitId: 1,
    quantity: 1,
    unitPrice: 482,
    unitPriceCurrency: 100,
    vatPercent: 0,
    ...eurAmounts,
};

const eurV2: InvoiceRequestV2 = {
    series: 'SERIE',
    documentDate: 20260328,
    dueDate: 20260328,
    currencyCode: 'EUR',
    exchangeRate: 4.82,
    paymentType: PaymentType.BANK_TRANSFER,
    partner,
    items: [eurItem],
};

const plainItem: InvoiceLineItem = { itemExternalId: 'item-1', measureUnitId: 1, ...plainLine, ...plainAmounts };

function without<T extends object>(source: T, key: string): T {
    return Object.fromEntries(Object.entries(source).filter(([name]) => name !== key)) as T;
}

function currencyKeys(body: Body): string[] {
    return [body, ...body.invoiceDetails].flatMap(part => Object.keys(part).filter(key => key.endsWith('Currency')));
}

async function createdBody(invoice: InvoiceRequest | InvoiceRequestV2): Promise<Body> {
    let sent: Body | undefined;
    nock(baseDomain)
        .post(invoicesPath, body => {
            sent = body as Body;
            return true;
        })
        .reply(200, { externalId: 'inv-1' });
    await apiCreateInvoice({ ...common, invoice });
    return sent!;
}

async function updatedBody(invoice: InvoiceRequestV2): Promise<Body> {
    let sent: Body | undefined;
    nock(baseDomain)
        .put(`${invoicesPath}/inv-1`, body => {
            sent = body as Body;
            return true;
        })
        .reply(200);
    await apiUpdateInvoice({ ...common, invoiceId: 'inv-1', invoice });
    return sent!;
}

afterEach(() => {
    nock.cleanAll();
});

describe('v1 invoice currency amounts', () => {
    it('sends the EUR amounts and exchange rate given by the caller', async () => {
        const body = await createdBody(eurV1);

        expect(body).toMatchObject({ currencyCode: 'EUR', exchangeRate: 4.82, ...eurAmounts });
        expect(body.invoiceDetails[0]).toMatchObject({ unitPrice: 482, unitPriceCurrency: 100, ...eurAmounts });
    });

    it('sends the documented EUR -> RON example', async () => {
        const body = await createdBody({ ...eurV1, ...eurToRonHeader, ...eurToRonAmounts, ...eurToRonLine });

        expect(body).toMatchObject({ ...eurToRonHeader, ...eurToRonAmounts });
        expect(body.invoiceDetails[0]).toMatchObject({ ...eurToRonLine, ...eurToRonAmounts });
    });

    it('sends the documented EUR -> EUR example', async () => {
        const body = await createdBody({
            series: 'SERIE',
            itemId: 'item-1',
            paymentType: PaymentType.BANK_TRANSFER,
            partner,
            ...eurToEurHeader,
            ...plainAmounts,
            ...plainLine,
        });

        expect(body).toMatchObject({ ...eurToEurHeader, ...plainAmounts });
        expect(currencyKeys(body)).toEqual([]);
    });

    it('sends no currency amounts on RON invoices', async () => {
        const body = await createdBody({ ...eurV1, currencyCode: 'RON', exchangeRate: undefined });

        expect(currencyKeys(body)).toEqual([]);
        expect(body).not.toHaveProperty('exchangeRate');
    });

    it('requires the excise amount in currency when excise is charged', async () => {
        await expect(createdBody({ ...eurV1, exciseAmount: 48.2 })).rejects.toThrow('exciseAmountCurrency');
    });

    it('sends the excise amount in currency', async () => {
        const body = await createdBody({ ...eurV1, exciseAmount: 48.2, exciseAmountCurrency: 10 });
        expect(body.exciseAmountCurrency).toBe(10);
        expect(body.invoiceDetails[0].exciseAmountCurrency).toBe(10);
    });
});

describe.each([
    ['create', createdBody],
    ['update', updatedBody],
])('v2 invoice currency amounts on %s', (_name, send) => {
    it('sends line amounts in EUR and totals them on the header', async () => {
        const body = await send({
            ...eurV2,
            items: [
                { ...eurItem, netAmountCurrency: 0.1, grossAmountCurrency: 0.1 },
                { ...eurItem, netAmountCurrency: 0.2, grossAmountCurrency: 0.2 },
            ],
        });

        expect(body).toMatchObject({
            exchangeRate: 4.82,
            originalNetAmountCurrency: 200,
            originalVatAmountCurrency: 0,
            netAmountCurrency: 0.3,
            vatAmountCurrency: 0,
            grossAmountCurrency: 0.3,
        });
        expect(body.invoiceDetails[1]).toMatchObject({
            unitPriceCurrency: 100,
            originalNetAmountCurrency: 100,
            netAmountCurrency: 0.2,
            grossAmountCurrency: 0.2,
        });
    });

    it('prefers header currency amounts given by the caller', async () => {
        const body = await send({ ...eurV2, grossAmountCurrency: 100.01 });

        expect(body.grossAmountCurrency).toBe(100.01);
        expect(body.netAmountCurrency).toBe(100);
    });

    it('sends the documented EUR -> RON example', async () => {
        const body = await send({
            ...eurV2,
            ...eurToRonHeader,
            items: [{ ...eurItem, ...eurToRonLine, ...eurToRonAmounts }],
        });

        expect(body).toMatchObject({ ...eurToRonHeader, netAmountCurrency: 100, grossAmountCurrency: 121 });
        expect(body.invoiceDetails[0]).toMatchObject({ ...eurToRonLine, ...eurToRonAmounts });
    });

    it('sends the documented EUR -> EUR example', async () => {
        const body = await send({ ...eurV2, ...eurToEurHeader, items: [plainItem] });

        expect(body).toMatchObject(eurToEurHeader);
        expect(body.invoiceDetails[0]).toMatchObject({ ...plainLine, ...plainAmounts });
        expect(currencyKeys(body)).toEqual([]);
    });

    it('sends no currency amounts on RON invoices', async () => {
        const body = await send({ ...eurV2, currencyCode: 'RON', exchangeRate: undefined, grossAmountCurrency: 100 });

        expect(currencyKeys(body)).toEqual([]);
    });

    const discounted = { ...eurItem, discountType: 'Value' as const, discountNetValue: 48.2 };

    it('requires discount amounts in currency when a discount is applied', async () => {
        await expect(send({ ...eurV2, items: [discounted] })).rejects.toThrow('items[0].discountNetValueCurrency');
    });

    it('sends discount amounts in currency', async () => {
        const body = await send({ ...eurV2, items: [{ ...discounted, discountNetValueCurrency: 10 }] });
        expect(body.invoiceDetails[0].discountNetValueCurrency).toBe(10);
    });

    it('names the line that lacks a currency amount', async () => {
        const items = [eurItem, without(eurItem, 'grossAmountCurrency')];

        await expect(send({ ...eurV2, items })).rejects.toThrow('items[1].grossAmountCurrency');
    });
});

describe('missing currency data', () => {
    it.each([
        'exchangeRate',
        'unitPriceCurrency',
        'originalNetAmountCurrency',
        'originalVatAmountCurrency',
        'netAmountCurrency',
        'vatAmountCurrency',
        'grossAmountCurrency',
    ])('rejects a EUR invoice without %s before calling Keez', async field => {
        const scope = nock(baseDomain).post(invoicesPath).reply(200, { externalId: 'inv-1' });

        const call = apiCreateInvoice({ ...common, invoice: without(eurV1, field) });

        await expect(call).rejects.toThrow(KeezError);
        await expect(call).rejects.toThrow(field);
        expect(scope.isDone()).toBe(false);
    });

    it.each([0, -1, NaN])('rejects exchange rate %s', async exchangeRate => {
        await expect(createdBody({ ...eurV1, exchangeRate })).rejects.toThrow('exchangeRate');
    });

    it('still requires currency amounts when EUR -> EUR carries a RON rate', async () => {
        const invoice = { ...eurV2, ...eurToEurHeader, exchangeRate: 4.82, items: [plainItem] };

        await expect(createdBody(invoice)).rejects.toThrow('items[0].unitPriceCurrency');
    });
});
