import axios, { AxiosResponse } from 'axios';
import { KeezApiError } from '@/errors/KeezError';
import { decodeBody } from '@/helpers/decodeBody';
import { KeezLogger } from '@/helpers/keezLogger';
import { safeStringify } from '@/helpers/safeStringify';

const MAX_BODY_LENGTH = 200;
const EMPTY_BODIES = ['', '{}', '[]'];

/** Keez does not document `errors` in its error model, only in its sample code, so nothing here is certain. */
interface KeezErrorBody {
    readonly Message?: unknown;
    readonly errors?: unknown;
}

/** What Keez answered, or the message of the error itself when the answer says nothing. */
export function getErrorMessage(error: unknown): string {
    if (!axios.isAxiosError(error)) {
        return safeStringify(error);
    }
    const body = safeStringify(decodeBody(error.response?.data) || '').trim();
    return EMPTY_BODIES.includes(body) ? error.message || error.code || error.name : body;
}

/**
 * `Message` followed by the message of each entry in `errors`, which say what is wrong with the request.
 * Keez usually repeats them in `Message` ("Erori de validare;<reason>"), so only the missing ones are added.
 * Whole reasons are compared: "Linia 1" is not in "Erori de validare;Linia 10".
 * Any answer without a `Message` is shown the way `getErrorMessage` shows it.
 */
export function getValidationErrorMessage(error: unknown): string {
    const body = axios.isAxiosError(error) ? (error.response?.data as KeezErrorBody | null | undefined) : undefined;
    if (!body || typeof body.Message !== 'string' || !body.Message.trim()) {
        return getErrorMessage(error);
    }
    const message = body.Message;
    const details = Array.isArray(body.errors) ? body.errors.map(toDetail) : [];
    const missing = details.filter(detail => detail && !`;${message};`.includes(`;${detail};`));
    return missing.length ? `${message}: ${missing.join('; ')}` : message;
}

/** An entry without a message is shown whole, so that no detail is lost. */
function toDetail(entry: unknown): string {
    const message = (entry as { message?: unknown } | null)?.message;
    return typeof message === 'string' && message.trim() ? message : safeStringify(entry ?? '');
}

/** For a successful request whose body cannot be used. `problem` completes "Keez returned ...". */
export function toUnexpectedResponseError(
    operation: string,
    action: string,
    problem: string,
    response: AxiosResponse<unknown>,
    log: KeezLogger
): KeezApiError {
    const body = safeStringify(decodeBody(response.data));
    const shownBody = body.length > MAX_BODY_LENGTH ? `${body.slice(0, MAX_BODY_LENGTH)}...` : body || '(empty body)';
    const message = `${action}: Keez returned ${problem} (HTTP ${response.status}): ${shownBody}`;
    log.error(message);
    return new KeezApiError(message, response.status, undefined, { operation });
}
