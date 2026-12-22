import { CanceledError } from 'axios';
import { apiGenerateToken } from '@/api/authorise';
import { AuthResponse } from '@/dto/authResponse';
import { KeezApiError } from '@/errors/KeezError';
import { rejectOnAbort } from '@/helpers/abortable';
import { KeezLogger } from '@/helpers/keezLogger';
import { TokenSource } from '@/http/keezTransport';
import { HttpClient } from '@/http/sendRequest';

interface KeezSessionOptions {
    readonly appId: string;
    readonly apiSecret: string;
    readonly isLive: boolean;
    readonly httpClient: HttpClient;
    readonly logger: KeezLogger;
}

/** The environment in use, and the token for it. */
export class KeezSession implements TokenSource {
    private isLive: boolean;
    /** Incremented on every mode change, so that a token refresh can tell it is outdated. */
    private modeVersion = 0;
    // These hold the API secret or a token. As `#private` fields they never show up when a client is logged or
    // inspected, not even with `util.inspect(client, { showHidden: true })`, which lists non-enumerable properties.
    readonly #options: KeezSessionOptions;
    #authResponse: AuthResponse | null = null;
    #refreshPromise: Promise<string> | null = null;

    constructor(options: KeezSessionOptions) {
        this.#options = options;
        this.isLive = options.isLive;
    }

    getBaseDomain(): string {
        return this.isLive ? 'https://app.keez.ro' : 'https://staging.keez.ro';
    }

    setLive(mode: boolean): void {
        if (this.isLive !== mode) {
            this.isLive = mode;
            this.modeVersion += 1;
            this.#authResponse = null;
            this.#refreshPromise = null;
        }
    }

    /** Concurrent calls share a token request, so aborting one of them only ends its own wait. */
    async getToken(signal?: AbortSignal): Promise<string> {
        try {
            if (signal?.aborted) throw new CanceledError();
            return await rejectOnAbort(this.ensureValidToken(), signal);
        } catch (error) {
            if (!(error instanceof CanceledError)) throw error;
            throw new KeezApiError('Request canceled', undefined, error, { operation: 'auth.token' });
        }
    }

    discardToken(token: string): void {
        // Another call may have replaced the rejected token already
        if (this.#authResponse?.access_token === token) {
            this.#authResponse = null;
        }
    }

    async ensureValidToken(): Promise<string> {
        const { access_token, expires_at } = this.#authResponse ?? {};
        // An expiry that is not a finite number counts as expired, otherwise the token would never be refreshed
        if (access_token && Number.isFinite(expires_at) && Number(expires_at) > Date.now()) {
            return access_token;
        }
        this.#options.logger.info('Token is invalid or expired, refreshing');
        // If a refresh is already in progress, wait for it instead of firing another
        this.#refreshPromise ??= this.refreshToken();
        return this.#refreshPromise;
    }

    private async refreshToken(): Promise<string> {
        const { appId, apiSecret, httpClient, logger } = this.#options;
        const startedAt = this.modeVersion;
        try {
            const authResponse = await apiGenerateToken({
                baseDomain: this.getBaseDomain(),
                appId,
                apiSecret,
                httpClient,
                logger,
            });
            // After a mode change the token is only for the calls that were already waiting for it
            if (startedAt === this.modeVersion) {
                this.#authResponse = authResponse;
            }
            return authResponse.access_token;
        } finally {
            // After a mode change, refreshPromise may already belong to a newer refresh
            if (startedAt === this.modeVersion) this.#refreshPromise = null;
        }
    }
}
