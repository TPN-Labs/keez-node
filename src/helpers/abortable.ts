import { CanceledError } from 'axios';

/** Waits for `ms`, or until the signal is aborted if that is sooner. */
export async function waitUnlessAborted(ms: number, signal?: AbortSignal): Promise<void> {
    // An aborted signal does not fire the event again
    if (signal?.aborted) return;
    await new Promise<void>(resolve => {
        const finish = () => {
            clearTimeout(timer);
            signal?.removeEventListener('abort', finish);
            resolve();
        };
        const timer = setTimeout(finish, ms);
        signal?.addEventListener('abort', finish);
    });
}

/** Rejects as soon as the signal is aborted. The work behind the promise goes on for others waiting for it. */
export async function rejectOnAbort<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
    if (!signal) return promise;

    let onAbort!: () => void;
    const aborted = new Promise<never>((_resolve, reject) => {
        onAbort = () => reject(new CanceledError());
        signal.addEventListener('abort', onAbort);
        // An aborted signal does not fire the event again
        if (signal.aborted) onAbort();
    });
    try {
        return await Promise.race([promise, aborted]);
    } finally {
        signal.removeEventListener('abort', onAbort);
    }
}
