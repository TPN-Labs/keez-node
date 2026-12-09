import nock from 'nock';

// nock 15 is ESM-only and is loaded once per test file (Jest isolates module
// registries). Each instance patches the shared `http`/`https` modules, so a
// file that does not restore leaves a stale patch behind that the next file's
// nock instance will not override, and requests escape to the real network.
afterAll(() => {
    nock.restore();
});
