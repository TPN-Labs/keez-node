import nock from 'nock';

// Unit tests never use the network: nock answers every request. With a proxy in the environment, axios would
// send the requests to the proxy instead, past nock, and the suites that expect a mocked answer would fail.
for (const name of ['HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY']) {
    delete process.env[name];
    delete process.env[name.toLowerCase()];
}

// nock 15 is ESM-only and is loaded once per test file (Jest isolates module
// registries). Each instance patches the shared `http`/`https` modules, so a
// file that does not restore leaves a stale patch behind that the next file's
// nock instance will not override, and requests escape to the real network.
afterAll(() => {
    nock.restore();
});
