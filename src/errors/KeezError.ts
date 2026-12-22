import { sanitizeError } from '@/helpers/sanitizeError';

export class KeezError extends Error {
    /**
     * What caused this error, also available as `cause`. For a failed HTTP request this is
     * `{ status, code, method, url, responseData }`, never the axios error, which holds credentials.
     */
    public readonly originalError?: unknown;

    constructor(
        message: string,
        public readonly statusCode?: number,
        originalError?: unknown
    ) {
        const cause = sanitizeError(originalError);
        super(message, cause === undefined ? undefined : { cause });
        this.name = 'KeezError';
        this.originalError = cause;
    }
}

export class KeezAuthError extends KeezError {
    constructor(message: string, statusCode?: number, originalError?: unknown) {
        super(message, statusCode, originalError);
        this.name = 'KeezAuthError';
    }
}

export class KeezApiError extends KeezError {
    constructor(message: string, statusCode?: number, originalError?: unknown) {
        super(message, statusCode, originalError);
        this.name = 'KeezApiError';
    }
}

/** Input rejected locally, before any request is sent. */
export class KeezValidationError extends KeezError {
    constructor(
        message: string,
        /** Everything wrong with the input, one entry per problem. */
        public readonly problems: readonly string[] = [message]
    ) {
        super(message);
        this.name = 'KeezValidationError';
    }
}
