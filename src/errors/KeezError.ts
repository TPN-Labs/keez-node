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

/** One entry of the `errors` list in a Keez error. */
export interface KeezErrorDetail {
    readonly code?: string;
    readonly message?: string;
}

export interface KeezApiErrorFields {
    readonly operation: string;
    readonly code?: string;
    readonly errorId?: string;
    readonly moment?: string;
    readonly details?: ReadonlyArray<KeezErrorDetail>;
    readonly responseBody?: unknown;
}

export class KeezApiError extends KeezError {
    /** The request that failed, named after the method of the resource client, e.g. `invoices.create`. */
    public readonly operation: string;
    /** `Code` of the Keez error. */
    public readonly code?: string;
    /** `Id` of the Keez error. Quote it when you contact Keez support. */
    public readonly errorId?: string;
    /** `Moment` of the Keez error, as Keez sent it. */
    public readonly moment?: string;
    /** `errors` of the Keez error, without entries that have neither a code nor a message. */
    public readonly details?: ReadonlyArray<KeezErrorDetail>;
    /** The whole body of the error response, parsed if it is JSON. */
    public readonly responseBody?: unknown;

    constructor(message: string, statusCode?: number, originalError?: unknown, fields?: KeezApiErrorFields) {
        super(message, statusCode, originalError);
        this.name = 'KeezApiError';
        this.operation = fields?.operation ?? 'unknown';
        this.code = fields?.code;
        this.errorId = fields?.errorId;
        this.moment = fields?.moment;
        this.details = fields?.details;
        this.responseBody = fields?.responseBody;
    }
}

/**
 * No complete response was received, e.g. because of a timeout or a lost connection.
 * Keez may still have applied the request, so check before you repeat a write.
 * `statusCode` is only set when the connection was lost after a successful status had arrived.
 */
export class KeezNetworkError extends KeezApiError {
    constructor(message: string, statusCode?: number, originalError?: unknown, fields?: KeezApiErrorFields) {
        super(message, statusCode, originalError, fields);
        this.name = 'KeezNetworkError';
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
