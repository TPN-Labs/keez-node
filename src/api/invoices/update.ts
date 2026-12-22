import axios, { AxiosInstance } from 'axios';
import { InvoiceRequestV2 } from '@/dto/invoices';
import { KeezApiError } from '@/errors/KeezError';
import { HTTP_REQUEST_TIMEOUT_MS } from '@/config/constants';
import { KeezLogger, noopLogger } from '@/helpers/keezLogger';
import { buildV2CurrencyFields } from '@/helpers/invoiceCurrency';
import { safeStringify } from '@/helpers/safeStringify';

interface UpdateInvoiceParams {
    readonly baseDomain: string;
    readonly appId: string;
    readonly appClientId: string;
    readonly bearerToken: string;
    readonly invoiceId: string;
    readonly invoice: InvoiceRequestV2;
    readonly httpClient?: AxiosInstance;
    readonly logger?: KeezLogger;
}

export async function apiUpdateInvoice(params: UpdateInvoiceParams): Promise<void> {
    const log = params.logger ?? noopLogger;
    const client = params.httpClient ?? axios;
    const url = `${params.baseDomain}/api/v1.0/public-api/${params.appClientId}/invoices/${params.invoiceId}`;

    const currencyFields = buildV2CurrencyFields(params.invoice);
    const invoiceDetails = params.invoice.items.map((item, index) => ({
        itemExternalId: item.itemExternalId,
        measureUnitId: item.measureUnitId,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        vatPercent: item.vatPercent,
        originalNetAmount: item.originalNetAmount,
        originalVatAmount: item.originalVatAmount,
        netAmount: item.netAmount,
        vatAmount: item.vatAmount,
        grossAmount: item.grossAmount,
        exciseAmount: item.exciseAmount ?? 0,
        discountType: item.discountType,
        discountPercent: item.discountPercent,
        discountValueOnNet: item.discountValueOnNet,
        discountNetValue: item.discountNetValue,
        discountGrossValue: item.discountGrossValue,
        discountVatValue: item.discountVatValue,
        description: item.description,
        ...currencyFields.lines[index],
    }));

    const body = {
        series: params.invoice.series,
        documentDate: params.invoice.documentDate,
        dueDate: params.invoice.dueDate,
        currencyCode: params.invoice.currencyCode,
        paymentTypeId: params.invoice.paymentType,
        vatOnCollection: params.invoice.vatOnCollection ?? false,
        referenceCurrencyCode: params.invoice.referenceCurrencyCode,
        exchangeRate: params.invoice.exchangeRate,
        ...currencyFields.header,
        notes: params.invoice.notes,
        partner: {
            isLegalPerson: params.invoice.partner.isLegalPerson,
            partnerName: params.invoice.partner.partnerName,
            identificationNumber: params.invoice.partner.identificationNumber,
            countryCode: params.invoice.partner.countryCode,
            countryName: params.invoice.partner.countryName,
            countyCode: params.invoice.partner.countyCode,
            countyName: params.invoice.partner.countyName,
            cityName: params.invoice.partner.cityName,
            addressDetails: params.invoice.partner.addressDetails,
        },
        invoiceDetails,
    };

    try {
        await client.put(url, body, {
            headers: {
                Authorization: `Bearer ${params.bearerToken}`,
                'Content-Type': 'application/json',
            },
            timeout: HTTP_REQUEST_TIMEOUT_MS,
        });
    } catch (error) {
        if (axios.isAxiosError(error)) {
            const errorMessage = error.response?.data || error.message;
            log.error(`Error updating invoice (${params.invoiceId}): ${safeStringify(errorMessage)}`);
            throw new KeezApiError(
                `Failed to update invoice: ${safeStringify(errorMessage)}`,
                error.response?.status,
                error
            );
        }
        throw new KeezApiError(`Failed to update invoice: ${safeStringify(error)}`, undefined, error);
    }
}
