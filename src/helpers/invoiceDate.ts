import { DECIMAL_RADIX } from '@/config/constants';
import { KeezValidationError } from '@/errors/KeezError';
import { toRomanianDateNumber } from '@/helpers/currentDate';
import { safeStringify } from '@/helpers/safeStringify';

const YYYYMMDD_LENGTH = 8;

/**
 * A calendar day: a yyyyMMdd number, a 'YYYY-MM-DD' string or a `Date`. A `Date` is a moment in time, so it stands
 * for the day it falls on in Romania, whatever the time zone of the host.
 */
export type InvoiceDate = number | string | Date;

/** Converts a date to the yyyyMMdd number Keez expects, and rejects anything that is not a real day. */
export function toDateNumber(value: InvoiceDate, field: string): number {
    if (value instanceof Date && !Number.isNaN(value.getTime())) {
        const day = toRomanianDateNumber(value);
        // Years outside 1000-9999 do not fit yyyyMMdd
        if (String(day).length === YYYYMMDD_LENGTH) {
            return day;
        }
    }
    if (typeof value === 'number' || typeof value === 'string') {
        const match = /^([1-9]\d{3})(-?)(\d{2})\2(\d{2})$/.exec(String(value));
        if (match) {
            const [, year, , month, day] = match;
            // A day that does not exist, such as February 30, is either invalid or moved to the next month
            const date = new Date(`${year}-${month}-${day}T00:00:00Z`);
            if (!Number.isNaN(date.getTime()) && date.getUTCDate() === Number(day)) {
                return parseInt(`${year}${month}${day}`, DECIMAL_RADIX);
            }
        }
    }
    const problem = `${field} must be a Date, a yyyyMMdd number or a 'YYYY-MM-DD' string, got ${safeStringify(value)}`;
    throw new KeezValidationError(`Invalid invoice: ${problem}`, [problem]);
}
