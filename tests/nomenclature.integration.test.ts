import { MeasureUnit } from '@/config/measureUnit';
import { PaymentType } from '@/config/paymentType';
import { KeezApi } from '@/keezApi';

// Read-only checks that the enums have not drifted from the Keez staging environment.
// jest.config.cjs leaves this file out unless these environment variables are set:
//   KEEZ_STAGING_APP_ID, KEEZ_STAGING_CLIENT_EID, KEEZ_STAGING_SECRET
const { KEEZ_STAGING_APP_ID, KEEZ_STAGING_CLIENT_EID, KEEZ_STAGING_SECRET } = process.env;

const sorted = (ids: number[]) => [...ids].sort((a, b) => a - b);
const enumIds = (values: object) => sorted(Object.values(values).filter(value => typeof value === 'number'));

describe('Nomenclatures on Keez staging', () => {
    const keezApi = new KeezApi({
        applicationId: KEEZ_STAGING_APP_ID ?? '',
        clientEid: KEEZ_STAGING_CLIENT_EID ?? '',
        secret: KEEZ_STAGING_SECRET ?? '',
        live: false,
    });

    it('match the MeasureUnit enum', async () => {
        const measureUnits = await keezApi.nomenclature.measureUnits();

        expect(sorted(measureUnits.map(({ id }) => id))).toEqual(enumIds(MeasureUnit));
    }, 60_000);

    it('match the PaymentType enum', async () => {
        const paymentTypes = await keezApi.nomenclature.paymentTypes();

        expect(sorted(paymentTypes.map(({ id }) => id))).toEqual(enumIds(PaymentType));
    }, 60_000);
});
