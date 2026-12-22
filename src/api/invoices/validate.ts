import axios, { AxiosInstance } from 'axios';
import { KeezApiError } from '@/errors/KeezError';
import { KeezLogger, noopLogger } from '@/helpers/keezLogger';
import { getErrorMessage, getValidationErrorMessage } from '@/helpers/errorMessage';
import { encodeClientEid } from '@/helpers/encodePathId';
import { requireId } from '@/helpers/requireId';

interface ValidateInvoiceParams {
    readonly appId: string;
    readonly appClientId: string;
    readonly baseDomain: string;
    readonly bearerToken: string;
    readonly invoiceId: string;
    readonly httpClient?: AxiosInstance;
    readonly signal?: AbortSignal;
    readonly logger?: KeezLogger;
}

export async function apiValidateInvoice(params: ValidateInvoiceParams): Promise<string> {
    const log = params.logger ?? noopLogger;
    const client = params.httpClient ?? axios;
    const url = `${params.baseDomain}/api/v1.0/public-api/${encodeClientEid(params.appClientId)}/invoices/valid`;
    const body = {
        externalId: requireId(params.invoiceId),
    };

    try {
        await client.post(url, body, {
            headers: {
                Authorization: `Bearer ${params.bearerToken}`,
                'Content-Type': 'application/json',
            },
            signal: params.signal,
        });

        return 'VALIDATED';
    } catch (error) {
        if (axios.isAxiosError(error)) {
            const errorMessage = getValidationErrorMessage(error);
            log.error(`Error validating invoice (id: ${params.invoiceId}): ${errorMessage}`);
            throw new KeezApiError(`Failed to validate invoice: ${errorMessage}`, error.response?.status, error);
        }
        throw new KeezApiError(`Failed to validate invoice: ${getErrorMessage(error)}`, undefined, error);
    }
}
