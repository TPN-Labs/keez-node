import axios from 'axios';
import { KeezApiError, KeezApiErrorFields, KeezAuthError, KeezErrorDetail, KeezNetworkError } from '@/errors/KeezError';
import { decodeBody } from '@/helpers/decodeBody';
import { getErrorMessage } from '@/helpers/errorMessage';
import { KeezLogger } from '@/helpers/keezLogger';

interface ApiErrorContext {
    /** Method of the resource client that failed, e.g. `invoices.create`. */
    readonly operation: string;
    /** Start of the error message, e.g. `Failed to create invoice`. */
    readonly failure: string;
    /** Start of the logged message, which can name the record, e.g. `Error deleting invoice (id-1)`. */
    readonly logPrefix: string;
    readonly log: KeezLogger;
    /** How to describe a failed request. */
    readonly describe?: (error: unknown) => string;
}

/** Builds the error to throw for anything caught while sending a request. */
export function toApiError(error: unknown, context: ApiErrorContext): KeezApiError {
    const { operation, failure, logPrefix, log, describe = getErrorMessage } = context;
    if (!axios.isAxiosError(error)) {
        return new KeezApiError(`${failure}: ${getErrorMessage(error)}`, undefined, error, { operation });
    }

    const errorMessage = describe(error);
    log.error(`${logPrefix}: ${errorMessage}`);
    const message = `${failure}: ${errorMessage}`;
    // The caller ended this request, so it says nothing about the network
    if (axios.isCancel(error)) {
        return new KeezApiError(message, undefined, error, { operation });
    }
    // A request with a successful status only fails when the rest of the response is lost or unreadable
    if (!error.response || isSuccessful(error.response.status)) {
        return new KeezNetworkError(message, error.response?.status, error, { operation });
    }
    const responseBody = decodeBody(error.response.data);
    return new KeezApiError(message, error.response.status, error, {
        operation,
        responseBody,
        ...parseErrorBody(responseBody),
    });
}

/** Builds the error to throw for anything caught while requesting a token. */
export function toAuthError(error: unknown, log: KeezLogger): KeezAuthError {
    const errorMessage = getErrorMessage(error);
    const message = `Authentication failed: ${errorMessage}`;
    if (!axios.isAxiosError(error)) {
        return new KeezAuthError(message, undefined, error);
    }
    log.error(`Error encountered while authenticating: ${errorMessage}`);
    return new KeezAuthError(message, error.response?.status, error);
}

function isSuccessful(status: number): boolean {
    return status >= 200 && status < 300;
}

/** Reads the Keez error model. Proxies in front of Keez answer with other bodies, so no field is certain. */
function parseErrorBody(body: unknown): Partial<KeezApiErrorFields> {
    const { Code, Id, Moment, errors } = toRecord(body);
    return {
        code: toText(Code),
        errorId: toText(Id),
        moment: toText(Moment),
        details: Array.isArray(errors) ? errors.map(toDetail).filter(hasContent) : undefined,
    };
}

function toDetail(entry: unknown): KeezErrorDetail {
    if (typeof entry === 'string') {
        return { message: entry };
    }
    const { code, message } = toRecord(entry);
    return { code: toText(code), message: toText(message) };
}

function hasContent({ code, message }: KeezErrorDetail): boolean {
    return code !== undefined || message !== undefined;
}

function toRecord(value: unknown): Record<string, unknown> {
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

/** Keez documents `Code` as a number but sends a string. */
function toText(value: unknown): string | undefined {
    return typeof value === 'string' || typeof value === 'number' ? String(value) : undefined;
}
