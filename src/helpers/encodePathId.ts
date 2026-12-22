import { KeezValidationError } from '@/errors/KeezError';
import { requireId } from '@/helpers/requireId';

/**
 * Encodes a caller-supplied ID as a single URL path segment. Dot segments and slashes are
 * rejected because they would make the request target a different resource. Encoding a slash
 * is not enough: Keez decodes `%2F` and resolves `..` before routing, as observed on staging.
 */
export function encodePathId(id: string, label = 'external ID'): string {
    const segment = requireId(id, label);
    if (segment === '.' || segment === '..' || /[/\\]/.test(segment)) {
        throw new KeezValidationError(`Invalid ${label}: ${JSON.stringify(segment)}`);
    }
    return encodeURIComponent(segment);
}

/** Encodes the client EID, which selects the Keez client a request acts on. */
export function encodeClientEid(clientEid: string): string {
    return encodePathId(clientEid, 'client EID');
}
