// Time unit conversions
export const SECONDS_IN_MINUTE = 60;
export const MINUTES_IN_HOUR = 60;
export const MILLISECONDS_IN_SECOND = 1000;

// Derived time constants
export const SECONDS_IN_HOUR = MINUTES_IN_HOUR * SECONDS_IN_MINUTE; // 3600
export const MILLISECONDS_IN_MINUTE = SECONDS_IN_MINUTE * MILLISECONDS_IN_SECOND; // 60000

// HTTP request timeouts
export const HTTP_REQUEST_TIMEOUT_MS = 30 * MILLISECONDS_IN_SECOND; // 30 seconds
export const DOWNLOAD_REQUEST_TIMEOUT_MS = 60 * MILLISECONDS_IN_SECOND; // 60 seconds

// Delay before retrying a failed request
export const RETRY_BASE_DELAY_MS = MILLISECONDS_IN_SECOND; // 1 second
export const RETRY_MAX_DELAY_MS = 30 * MILLISECONDS_IN_SECOND; // 30 seconds

// Token expiry buffer (refresh token before it actually expires): the smaller of the two applies,
// so that a short-lived token is not already expired when it arrives
export const TOKEN_EXPIRY_BUFFER_MS = 5 * MILLISECONDS_IN_MINUTE; // 5 minutes
export const TOKEN_EXPIRY_BUFFER_RATIO = 0.1; // 10% of the token lifetime

// Date formatting constants
export const DATE_PAD_LENGTH = 2;
export const MONTH_INDEX_OFFSET = 1; // JavaScript months are 0-indexed
export const DECIMAL_RADIX = 10;

// Invoice defaults
export const DEFAULT_INVOICE_QUANTITY = 1;
