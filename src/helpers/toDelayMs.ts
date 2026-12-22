// setTimeout fires immediately when the delay does not fit in 32 bits
const MAX_TIMER_MS = 2 ** 31 - 1;

/** A delay that is safe to give to a timer. Unusable values, such as Number(undefined), become the default. */
export function toDelayMs(value: number | undefined, defaultMs: number): number {
    const isUsable = value !== undefined && Number.isFinite(value) && value >= 0;
    return Math.min(isUsable ? value : defaultMs, MAX_TIMER_MS);
}
