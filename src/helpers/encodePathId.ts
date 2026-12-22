import { KeezError } from '@/errors/KeezError';

/**
 * Encodes a caller-supplied ID as a single URL path segment. Empty and dot segments are
 * rejected because URL normalization would make the request target a different resource.
 */
export function encodePathId(id: string): string {
    if (!id || id === '.' || id === '..') {
        throw new KeezError(`Invalid external ID: ${JSON.stringify(id)}`);
    }
    return encodeURIComponent(id);
}
