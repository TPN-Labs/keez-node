import axios from 'axios';
import { PaymentType } from '@/config/paymentType';
import { KeezApi } from '@/keezApi';

// Read-only check against the Keez staging environment. jest.config.cjs leaves
// this file out unless these environment variables are set:
//   KEEZ_STAGING_APP_ID, KEEZ_STAGING_CLIENT_EID, KEEZ_STAGING_SECRET
const { KEEZ_STAGING_APP_ID, KEEZ_STAGING_CLIENT_EID, KEEZ_STAGING_SECRET } = process.env;

describe('Payment types on Keez staging', () => {
    it('match the PaymentType enum', async () => {
        const keezApi = new KeezApi({
            applicationId: KEEZ_STAGING_APP_ID ?? '',
            clientEid: KEEZ_STAGING_CLIENT_EID ?? '',
            secret: KEEZ_STAGING_SECRET ?? '',
            live: false,
        });
        const token = await keezApi.ensureValidToken();

        // Unlike the other endpoints, nomenclatures have no client EID in the path.
        const response = await axios.get<Array<{ id: number }>>(
            `${keezApi.getBaseDomain()}/api/v1.0/public-api/invoices/payment-type`,
            { headers: { Authorization: `Bearer ${token}` } }
        );

        const enumIds = Object.values(PaymentType).filter(value => typeof value === 'number');
        expect(response.data.map(({ id }) => id).sort((a, b) => a - b)).toEqual(enumIds);
    }, 60_000);
});
