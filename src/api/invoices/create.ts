import axios, { AxiosInstance } from 'axios';
import { InvoiceRequest } from '@/dto/createInvoiceRequest';
import { InvoiceRequestV2 } from '@/dto/invoices';
import { buildV2Body } from '@/api/invoices/buildV2Body';
import { KeezApiError, KeezError } from '@/errors/KeezError';
import { HTTP_REQUEST_TIMEOUT_MS, DEFAULT_INVOICE_QUANTITY } from '@/config/constants';
import { MeasureUnit } from '@/config/measureUnit';
import { KeezLogger, noopLogger } from '@/helpers/keezLogger';
import { getCurrentDateNumber } from '@/helpers/currentDate';
import { toPartnerBody } from '@/api/invoices/partnerMapper';
import { buildV1CurrencyFields } from '@/helpers/invoiceCurrency';
import { getErrorMessage, getValidationErrorMessage } from '@/helpers/errorMessage';
import { encodeClientEid, encodePathId } from '@/helpers/encodePathId';

interface CreateInvoiceParams {
    readonly baseDomain: string;
    readonly appId: string;
    readonly appClientId: string;
    readonly bearerToken: string;
    readonly invoice: InvoiceRequest | InvoiceRequestV2;
    readonly httpClient?: AxiosInstance;
    readonly logger?: KeezLogger;
}

function isV2Invoice(invoice: InvoiceRequest | InvoiceRequestV2): invoice is InvoiceRequestV2 {
    return 'items' in invoice && Array.isArray((invoice as InvoiceRequestV2).items);
}

function buildV2CreateBody(invoice: InvoiceRequestV2) {
    const { externalId } = invoice;
    if (externalId != null) {
        // The caller expects a known ID. Without one, repeating the call could create a second invoice.
        if (!String(externalId).trim()) {
            throw new KeezError('Invalid invoice: externalId must not be blank. Leave it out to let Keez generate one');
        }
        // Every other invoice method puts the ID in a URL, so reject here an ID that they could not use.
        encodePathId(externalId, 'externalId');
    }
    return { externalId: externalId ?? undefined, ...buildV2Body(invoice) };
}

function buildV1Body(inv: InvoiceRequest) {
    const currentDate = getCurrentDateNumber();
    const documentDate = inv.documentDate ?? currentDate;
    const exciseAmount = inv.exciseAmount ?? 0;
    const currencyFields = buildV1CurrencyFields(inv);

    return {
        series: inv.series,
        documentDate,
        // Keez refuses a due date before the document date.
        dueDate: inv.dueDate ?? Math.max(documentDate, currentDate),
        vatOnCollection: inv.vatOnCollection ?? false,
        currencyCode: inv.currencyCode,
        referenceCurrencyCode: inv.referenceCurrencyCode || undefined,
        exchangeRate: inv.exchangeRate,
        originalNetAmount: inv.originalNetAmount,
        originalVatAmount: inv.originalVatAmount,
        netAmount: inv.netAmount,
        vatAmount: inv.vatAmount,
        grossAmount: inv.grossAmount,
        exciseAmount: exciseAmount,
        ...currencyFields.header,
        paymentTypeId: inv.paymentType,
        partner: toPartnerBody(inv.partner),
        invoiceDetails: [
            {
                itemExternalId: inv.itemId,
                measureUnitId: inv.measureUnitId ?? MeasureUnit.PIECE,
                quantity: inv.quantity ?? DEFAULT_INVOICE_QUANTITY,
                unitPrice: inv.unitPrice,
                vatPercent: inv.vatPercent,
                originalNetAmount: inv.originalNetAmount,
                originalVatAmount: inv.originalVatAmount,
                netAmount: inv.netAmount,
                vatAmount: inv.vatAmount,
                grossAmount: inv.grossAmount,
                exciseAmount: exciseAmount,
                ...currencyFields.line,
            },
        ],
    };
}

export async function apiCreateInvoice(params: CreateInvoiceParams): Promise<string> {
    const log = params.logger ?? noopLogger;
    const client = params.httpClient ?? axios;
    const url = `${params.baseDomain}/api/v1.0/public-api/${encodeClientEid(params.appClientId)}/invoices`;

    const body = isV2Invoice(params.invoice) ? buildV2CreateBody(params.invoice) : buildV1Body(params.invoice);

    try {
        const response = await client.post(url, body, {
            headers: {
                Authorization: `Bearer ${params.bearerToken}`,
                'Content-Type': 'application/json',
            },
            timeout: HTTP_REQUEST_TIMEOUT_MS,
        });

        const { externalId } = response.data;
        const chosenId = isV2Invoice(params.invoice) ? params.invoice.externalId : undefined;
        // Not an error: the invoice exists, and the caller needs the ID that Keez gave it.
        if (chosenId != null && externalId !== chosenId) {
            log.warn(`Keez created the invoice with external ID ${externalId} instead of ${chosenId}`);
        }
        return externalId;
    } catch (error) {
        if (axios.isAxiosError(error)) {
            const errorMessage = getValidationErrorMessage(error);
            log.error(`Error creating invoice: ${errorMessage}`);
            throw new KeezApiError(`Failed to create invoice: ${errorMessage}`, error.response?.status, error);
        }
        throw new KeezApiError(`Failed to create invoice: ${getErrorMessage(error)}`, undefined, error);
    }
}
