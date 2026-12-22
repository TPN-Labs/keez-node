import { KeezError } from '@/errors/KeezError';
import { requireId } from '@/helpers/requireId';

/**
 * Encodes a caller-supplied ID as a single URL path segment. Empty and dot segments are
 * rejected because URL normalization would make the request target a different resource.
 */
export function encodePathId(id: string, label = 'external ID'): string {
    const segment = requireId(id, label);
    if (segment === '.' || segment === '..') {
        throw new KeezError(`Invalid ${label}: ${JSON.stringify(segment)}`);
    }
    return encodeURIComponent(segment);
}

/** Encodes the client EID, which selects the Keez client a request acts on. */
export function encodeClientEid(clientEid: string): string {
    return encodePathId(clientEid, 'client EID');
}
