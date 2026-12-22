import { MeasureUnit } from '@/config/measureUnit';
import { PaymentType } from '@/config/paymentType';
import { keezApi } from './support/staging';

const sorted = (ids: number[]) => [...ids].sort((a, b) => a - b);
const enumIds = (values: object) => sorted(Object.values(values).filter(value => typeof value === 'number'));

describe('Nomenclatures on Keez staging', () => {
    it('match the MeasureUnit enum', async () => {
        const measureUnits = await keezApi.nomenclature.measureUnits();

        expect(sorted(measureUnits.map(({ id }) => id))).toEqual(enumIds(MeasureUnit));
    });

    it('match the PaymentType enum', async () => {
        const paymentTypes = await keezApi.nomenclature.paymentTypes();

        expect(sorted(paymentTypes.map(({ id }) => id))).toEqual(enumIds(PaymentType));
    });
});
