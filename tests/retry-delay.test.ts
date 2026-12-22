import { AxiosAdapter, AxiosError, AxiosResponse } from 'axios';
import { createHttpClient, CreateHttpClientOptions } from '@/http/createHttpClient';
import { noopLogger } from '@/helpers/keezLogger';

const URL = 'https://api.test/x';
const NOW = new Date('2026-01-01T00:00:00Z');

interface Failure {
    status?: number;
    code?: string;
    retryAfter?: string;
}

/** Always fails the same way, and records when each attempt was made, in ms since the start of the test. */
function failingTransport({ status, code, retryAfter }: Failure) {
    const times: number[] = [];
    const adapter: AxiosAdapter = async config => {
        times.push(Date.now() - NOW.getTime());
        const response =
            status === undefined
                ? undefined
                : ({
                      data: {},
                      status,
                      statusText: '',
                      headers: retryAfter === undefined ? {} : { 'retry-after': retryAfter },
                      config,
                  } as AxiosResponse);
        throw new AxiosError('failed', code, config, undefined, response);
    };
    return { adapter, times, delays: () => times.slice(1).map((time, i) => time - times[i]) };
}

async function runGet(failure: Failure, options: Partial<CreateHttpClientOptions> = {}) {
    const transport = failingTransport(failure);
    const client = createHttpClient({ logger: noopLogger, ...options });
    const done = client.get(URL, { adapter: transport.adapter }).catch(error => error);
    await jest.runAllTimersAsync();
    await done;
    return transport.delays();
}

const mockRandom = (value: number) => jest.spyOn(Math, 'random').mockReturnValue(value);
const ALMOST_ONE = 1 - Number.EPSILON;

describe('delay between retries', () => {
    beforeEach(() => jest.useFakeTimers({ now: NOW }));
    afterEach(() => {
        jest.restoreAllMocks();
        jest.useRealTimers();
    });

    describe('backoff', () => {
        it('doubles the longest possible delay on every retry', async () => {
            mockRandom(ALMOST_ONE);

            await expect(runGet({ status: 502 })).resolves.toEqual([1000, 2000, 4000]);
        });

        it('picks a random delay below the longest one', async () => {
            mockRandom(0.25);

            await expect(runGet({ status: 502 })).resolves.toEqual([250, 500, 1000]);
        });

        it('never waits longer than 30 seconds by default', async () => {
            mockRandom(ALMOST_ONE);

            const delays = await runGet({ status: 502 }, { maxRetries: 10 });

            expect(delays).toHaveLength(10);
            expect(Math.max(...delays)).toBe(30_000);
        });

        it('uses the configured base and maximum delay', async () => {
            mockRandom(ALMOST_ONE);

            const delays = await runGet({ status: 502 }, { retryBaseDelayMs: 100, retryMaxDelayMs: 300 });

            expect(delays).toEqual([100, 200, 300]);
        });

        it.each([NaN, -1, Infinity])('uses the default delays when the configured ones are %p', async value => {
            mockRandom(ALMOST_ONE);

            const delays = await runGet(
                { status: 502 },
                { maxRetries: 6, retryBaseDelayMs: value, retryMaxDelayMs: value }
            );

            expect(delays).toEqual([1000, 2000, 4000, 8000, 16_000, 30_000]);
        });

        it('does not make two clients retry at the same times', async () => {
            const [first, second] = await Promise.all([runGet({ status: 502 }), runGet({ status: 502 })]);

            expect(first).toHaveLength(3);
            expect(first).not.toEqual(second);
        });
    });

    describe('Retry-After', () => {
        it.each([429, 503])('waits at least the given seconds on %i', async status => {
            mockRandom(0);

            await expect(runGet({ status, retryAfter: '3' })).resolves.toEqual([3000, 3000, 3000]);
        });

        it('waits until the given HTTP date', async () => {
            mockRandom(0);

            const delays = await runGet(
                { status: 429, retryAfter: 'Thu, 01 Jan 2026 00:00:05 GMT' },
                { maxRetries: 1 }
            );

            expect(delays).toEqual([5000]);
        });

        it('adds the random backoff, so that clients told to wait equally long do not retry together', async () => {
            mockRandom(0.5);

            await expect(runGet({ status: 429, retryAfter: '3' })).resolves.toEqual([3500, 4000, 5000]);
        });

        it('is limited by the maximum delay', async () => {
            mockRandom(0);

            const delays = await runGet({ status: 429, retryAfter: '3600' }, { retryMaxDelayMs: 10_000 });

            expect(delays).toEqual([10_000, 10_000, 10_000]);
        });

        it('still spreads clients out, below the maximum delay, when it is longer than that', async () => {
            mockRandom(0.5);

            const delays = await runGet({ status: 429, retryAfter: '3600' }, { retryMaxDelayMs: 10_000 });

            expect(delays).toEqual([9500, 9000, 8000]);
        });

        it('waits at least half the maximum delay when it is longer than that', async () => {
            mockRandom(ALMOST_ONE);

            const delays = await runGet(
                { status: 429, retryAfter: '3600' },
                { retryBaseDelayMs: 10_000, retryMaxDelayMs: 10_000 }
            );

            expect(delays).toEqual([5000, 5000, 5000]);
        });

        it('uses the whole room left below the maximum delay', async () => {
            mockRandom(0.5);

            const delays = await runGet({ status: 429, retryAfter: '9' }, { retryMaxDelayMs: 10_000, maxRetries: 2 });

            expect(delays).toEqual([9500, 9500]);
        });

        it.each(['soon', '', 'Wed, 31 Dec 2025 23:59:00 GMT'])('falls back to the backoff for %p', async retryAfter => {
            mockRandom(0.5);

            await expect(runGet({ status: 429, retryAfter })).resolves.toEqual([500, 1000, 2000]);
        });

        it('is ignored on other statuses', async () => {
            mockRandom(0);

            await expect(runGet({ status: 502, retryAfter: '3' })).resolves.toEqual([0, 0, 0]);
        });
    });

    it.each([
        [{ status: 429 }, 'HTTP 429'],
        [{ code: 'ECONNRESET' }, 'ECONNRESET'],
        [{}, 'failed'],
    ])('logs why it retries: %p', async (failure, reason) => {
        const warn = jest.fn();

        await runGet(failure, { maxRetries: 1, logger: { ...noopLogger, warn } });

        expect(warn).toHaveBeenCalledTimes(1);
        expect(warn).toHaveBeenCalledWith(expect.stringContaining(`: ${reason}`));
    });

    describe('AbortSignal', () => {
        it('stops waiting for the next retry as soon as it is aborted', async () => {
            const transport = failingTransport({ status: 429, retryAfter: '20' });
            const controller = new AbortController();
            const client = createHttpClient({ logger: noopLogger });
            const settled = jest.fn();
            const done = client.get(URL, { adapter: transport.adapter, signal: controller.signal }).catch(settled);
            await jest.advanceTimersByTimeAsync(1000);
            expect(settled).not.toHaveBeenCalled();

            controller.abort();
            await jest.advanceTimersByTimeAsync(0);

            expect(settled).toHaveBeenCalledWith(expect.objectContaining({ code: 'ERR_CANCELED' }));
            expect(jest.getTimerCount()).toBe(0);
            await done;
            expect(transport.times).toHaveLength(1);
        });

        it('does not wait when the logger aborts the call on the retry warning', async () => {
            const transport = failingTransport({ status: 429, retryAfter: '20' });
            const controller = new AbortController();
            const logger = { ...noopLogger, warn: () => controller.abort() };
            const settled = jest.fn();

            const done = createHttpClient({ logger })
                .get(URL, { adapter: transport.adapter, signal: controller.signal })
                .catch(settled);
            await jest.advanceTimersByTimeAsync(0);

            expect(settled).toHaveBeenCalledWith(expect.objectContaining({ code: 'ERR_CANCELED' }));
            expect(jest.getTimerCount()).toBe(0);
            await done;
        });

        it('does not retry a request aborted while it was running', async () => {
            const warn = jest.fn();
            const controller = new AbortController();
            const adapter: AxiosAdapter = async config => {
                controller.abort();
                throw new AxiosError('canceled', AxiosError.ERR_CANCELED, config);
            };
            const client = createHttpClient({ logger: { ...noopLogger, warn } });

            const done = client.get(URL, { adapter, signal: controller.signal }).catch(error => error);
            await jest.runAllTimersAsync();

            expect((await done).code).toBe('ERR_CANCELED');
            expect(warn).not.toHaveBeenCalled();
        });

        it('leaves no listener behind on a signal shared by many calls', async () => {
            const { signal } = new AbortController();
            const add = jest.spyOn(signal, 'addEventListener');
            const remove = jest.spyOn(signal, 'removeEventListener');
            const transport = failingTransport({ status: 502 });
            const client = createHttpClient({ logger: noopLogger });

            const done = client.get(URL, { adapter: transport.adapter, signal }).catch(error => error);
            await jest.runAllTimersAsync();
            await done;

            expect(add).toHaveBeenCalledTimes(3);
            expect(remove.mock.calls.map(call => call[1])).toEqual(add.mock.calls.map(call => call[1]));
        });
    });
});
