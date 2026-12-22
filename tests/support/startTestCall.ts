import axios from 'axios';
import { noopLogger } from '@/helpers/keezLogger';
import { HttpClient } from '@/http/sendRequest';
import { KeezTransport, SendRequest, TokenSource } from '@/http/keezTransport';

interface TestCallOptions {
    readonly baseDomain?: string;
    readonly httpClient?: HttpClient;
    readonly signal?: AbortSignal;
}

/** Starts a call as `KeezApi` does, but with a fixed token, so that a test needs no token request. */
export function startTestCall(options: TestCallOptions = {}): SendRequest {
    const tokens: TokenSource = {
        getBaseDomain: () => options.baseDomain ?? 'https://staging.keez.ro',
        getToken: async () => 'test-token',
        discardToken: () => undefined,
    };
    const httpClient = options.httpClient ?? axios.create();
    return new KeezTransport({ clientEid: 'test-client-eid', httpClient, logger: noopLogger, tokens }).startCall(
        options.signal
    );
}
