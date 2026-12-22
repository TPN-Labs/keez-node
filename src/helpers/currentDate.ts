import { DECIMAL_RADIX } from '@/config/constants';

const ROMANIAN_DATE = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Bucharest',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
});

/** The date in Romania at a moment in time as YYYYMMDD, whatever the time zone of the host. */
export function toRomanianDateNumber(date: Date): number {
    const parts = ROMANIAN_DATE.formatToParts(date);
    const valueOf = (type: string) => parts.find(part => part.type === type)?.value ?? '';
    return parseInt(`${valueOf('year')}${valueOf('month')}${valueOf('day')}`, DECIMAL_RADIX);
}

/** Today's date in Romania as YYYYMMDD, whatever the time zone of the host. */
export function getCurrentDateNumber(): number {
    return toRomanianDateNumber(new Date());
}
