import axios, { AxiosResponse } from 'axios';
import { KeezApiError } from '@/errors/KeezError';
import { decodeBody } from '@/helpers/decodeBody';
import { KeezLogger } from '@/helpers/keezLogger';
import { safeStringify } from '@/helpers/safeStringify';

const MAX_BODY_LENGTH = 200;
const EMPTY_BODIES = ['', '{}', '[]'];

/** What Keez answered, or the message of the error itself when the answer says nothing. */
export function getErrorMessage(error: unknown): string {
    if (!axios.isAxiosError(error)) {
        return safeStringify(error);
    }
    const body = safeStringify(decodeBody(error.response?.data) || '').trim();
    return EMPTY_BODIES.includes(body) ? error.message || error.code || error.name : body;
}

/** For a successful request whose body cannot be used. `problem` completes "Keez returned ...". */
export function toUnexpectedResponseError(
    action: string,
    problem: string,
    response: AxiosResponse<unknown>,
    log: KeezLogger
): KeezApiError {
    const body = safeStringify(response.data);
    const shownBody = body.length > MAX_BODY_LENGTH ? `${body.slice(0, MAX_BODY_LENGTH)}...` : body || '(empty body)';
    const message = `${action}: Keez returned ${problem} (HTTP ${response.status}): ${shownBody}`;
    log.error(message);
    return new KeezApiError(message, response.status);
}
