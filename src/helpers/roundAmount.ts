/** Rounds to 2 decimals, half away from zero. `toPrecision` drops float noise (1.005 * 100 is 100.49999999999999). */
export function roundAmount(value: number): number {
    const cents = Math.round(Number((Math.abs(value) * 100).toPrecision(14)));
    return (Math.sign(value) * cents) / 100;
}
