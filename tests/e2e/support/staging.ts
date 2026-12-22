import { KeezApi } from '@/keezApi';

const { KEEZ_STAGING_APP_ID = '', KEEZ_STAGING_CLIENT_EID = '', KEEZ_STAGING_SECRET = '' } = process.env;

/** `live` is fixed to false: this suite creates, validates and cancels invoices. */
export const keezApi = new KeezApi({
    applicationId: KEEZ_STAGING_APP_ID,
    clientEid: KEEZ_STAGING_CLIENT_EID,
    secret: KEEZ_STAGING_SECRET,
    live: false,
});

/** Unique per run, since staging keeps the data of earlier runs until Keez wipes it. No spaces: Keez rejects them. */
export const runId = Date.now().toString(36).toUpperCase();

/** Reads a response as Keez sends it, because the library renames or drops some fields. */
export async function fetchRaw(path: string): Promise<unknown> {
    const token = await keezApi.ensureValidToken();
    const url = `${keezApi.getBaseDomain()}/api/v1.0/public-api/${KEEZ_STAGING_CLIENT_EID}/${path}`;
    const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (!response.ok) {
        throw new Error(`Reading the raw response failed with HTTP ${response.status}`);
    }
    return response.json();
}
