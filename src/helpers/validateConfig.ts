import { KeezConstructor } from '@/config/constructorParam';
import { KeezValidationError } from '@/errors/KeezError';
import { encodeClientEid } from '@/helpers/encodePathId';
import { isBlank } from '@/helpers/isBlank';
import { safeStringify } from '@/helpers/safeStringify';

function isRetryCount(value: unknown): boolean {
    // Numeric strings are accepted because the value often comes from an environment variable
    const isNumeric = typeof value === 'number' || (typeof value === 'string' && !isBlank(value));
    return isNumeric && Number.isInteger(Number(value)) && Number(value) >= 0;
}

/** Rejects unusable constructor options, which would otherwise only fail on the first API call. */
export function validateConfig(params: KeezConstructor): void {
    const problems: string[] = [];
    for (const field of ['applicationId', 'clientEid', 'secret'] as const) {
        // The value is left out of the message because it can be a secret
        if (typeof params[field] !== 'string' || isBlank(params[field])) {
            problems.push(`${field} must be a non-empty string`);
        } else if (field === 'clientEid') {
            try {
                encodeClientEid(params.clientEid);
            } catch {
                problems.push(`clientEid cannot contain slashes or be a dot segment, got ${params.clientEid}`);
            }
        }
    }
    if (params.maxRetries != null && !isRetryCount(params.maxRetries)) {
        problems.push(`maxRetries must be a whole number of at least 0, got ${safeStringify(params.maxRetries)}`);
    }
    if (problems.length) {
        throw new KeezValidationError(`Invalid KeezApi options: ${problems.join('; ')}`, problems);
    }
}
