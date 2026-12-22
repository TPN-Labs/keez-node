import axios from 'axios';
import { noopLogger } from '@/helpers/keezLogger';
import { createHttpClient } from '@/http/createHttpClient';
import { KeezSession } from '@/http/keezSession';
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

type Resource = 'invoices' | 'items';

// The client of the library, so that these reads survive the same transient errors as its own
const httpClient = createHttpClient({ logger: noopLogger });
const session = new KeezSession({
    appId: KEEZ_STAGING_APP_ID,
    apiSecret: KEEZ_STAGING_SECRET,
    isLive: false,
    httpClient,
    logger: noopLogger,
});

/** Reads one record as Keez sends it, because the library renames or drops some fields. */
export async function fetchRawRecord(resource: Resource, externalId: string): Promise<unknown> {
    // Without an ID, this URL is the list of every record in the account
    if (!externalId) {
        throw new Error(`No ID to read from ${resource}: creating the record failed`);
    }
    return fetchRaw(`${resource}/${encodeURIComponent(externalId)}`);
}

/** Reads a filtered list as Keez sends it, and fails unless it has only the given record. */
export async function fetchRawList(resource: Resource, filter: string, externalId: string): Promise<unknown> {
    const response = await fetchRaw(`${resource}?filter=${encodeURIComponent(filter)}`);
    // Invoices come wrapped in `data`, items as a bare array
    const rows = Array.isArray(response) ? response : (response as { data?: unknown } | null)?.data;
    expectOnlyRecord(Array.isArray(rows) ? rows : [], externalId);
    return response;
}

/**
 * Checks that a filtered list has the given record and no other. A Jest matcher would print the other rows, which are
 * data of the staging account, in the public CI log.
 */
export function expectOnlyRecord(rows: ReadonlyArray<{ externalId?: unknown }>, externalId: string): void {
    const own = rows.filter(row => row.externalId === externalId).length;
    if (own !== 1 || rows.length !== 1) {
        throw new Error(`Expected only the record of this run, got it ${own} times among ${rows.length} rows`);
    }
}

/** Runs every step, also after one fails, so that a single error does not leave the rest behind on staging. */
export async function cleanUp(steps: ReadonlyArray<() => Promise<void>>): Promise<void> {
    const problems: string[] = [];
    for (const step of steps) {
        try {
            await step();
        } catch (error) {
            problems.push(error instanceof Error ? error.message : String(error));
        }
    }
    if (problems.length) {
        throw new Error(`Cleaning up staging failed: ${problems.join('; ')}`);
    }
}

/**
 * Creates a record from a body as it is, and returns its ID. For bodies the library refuses to send, to notice when
 * Keez stops doing what the library guards against.
 */
export async function createRawRecord(resource: Resource, body: unknown): Promise<string> {
    const token = await session.getToken();
    const url = `${session.getBaseDomain()}/api/v1.0/public-api/${KEEZ_STAGING_CLIENT_EID}/${resource}`;
    try {
        const response = await httpClient.post<{ externalId?: string }>(url, body, {
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        });
        if (!response.data?.externalId) {
            throw new Error('no external ID in the response');
        }
        return response.data.externalId;
    } catch (error) {
        // The axios error is left out on purpose: it holds the token
        const reason = axios.isAxiosError(error) ? (error.response?.status ?? error.code) : (error as Error).message;
        // eslint-disable-next-line preserve-caught-error
        throw new Error(`Creating the raw record failed: ${reason}`);
    }
}

async function fetchRaw(path: string): Promise<unknown> {
    const token = await session.getToken();
    const url = `${session.getBaseDomain()}/api/v1.0/public-api/${KEEZ_STAGING_CLIENT_EID}/${path}`;
    try {
        const response = await httpClient.get<unknown>(url, { headers: { Authorization: `Bearer ${token}` } });
        return response.data;
    } catch (error) {
        // The axios error is left out on purpose: it holds the token
        const reason = axios.isAxiosError(error) ? (error.response?.status ?? error.code) : 'unexpected error';
        // eslint-disable-next-line preserve-caught-error
        throw new Error(`Reading the raw response failed: ${reason}`);
    }
}
