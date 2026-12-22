import { KeezValidationError } from '@/errors/KeezError';
import { isBlank } from '@/helpers/isBlank';
import { safeStringify } from '@/helpers/safeStringify';

/**
 * Rejects empty and non-string IDs before a request is sent. Untyped callers can pass
 * anything, such as an array that a query string parser made from a repeated parameter.
 */
export function requireId(id: unknown, label = 'external ID'): string {
    if (typeof id !== 'string' || isBlank(id)) {
        throw new KeezValidationError(
            `Invalid ${label}: ${typeof id === 'string' ? JSON.stringify(id) : safeStringify(id)}`
        );
    }
    return id;
}
