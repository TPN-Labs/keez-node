const baseConfig = require('./jest.config.cjs');

// The staging contract suite writes to Keez staging, so it only runs through this config (`npm run test:e2e`).
// Without credentials it has to fail: a skipped suite would look like a passed one in CI.
const missing = ['KEEZ_STAGING_APP_ID', 'KEEZ_STAGING_CLIENT_EID', 'KEEZ_STAGING_SECRET'].filter(
    name => !process.env[name]
);
if (missing.length) {
    throw new Error(`The staging contract suite needs these environment variables: ${missing.join(', ')}`);
}

module.exports = {
    ...baseConfig,
    // jest.setup.ts loads nock, which must not intercept these requests
    setupFilesAfterEnv: [],
    testRegex: '/tests/e2e/[^/]+\\.test\\.ts$',
    testPathIgnorePatterns: ['/node_modules/'],
    testTimeout: 60_000,
    maxWorkers: 1,
};
