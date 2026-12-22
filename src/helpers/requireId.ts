import { KeezError } from '@/errors/KeezError';
import { safeStringify } from '@/helpers/safeStringify';

/**
 * Rejects empty and non-string IDs before a request is sent. Untyped callers can pass
 * anything, such as an array that a query string parser made from a repeated parameter.
 */
export function requireId(id: unknown, label = 'external ID'): string {
    if (typeof id !== 'string' || id === '') {
        throw new KeezError(`Invalid ${label}: ${id === '' ? '""' : safeStringify(id)}`);
    }
    return id;
}
