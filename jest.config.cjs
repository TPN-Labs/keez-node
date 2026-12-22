const vm = require('node:vm');

// nock 15 is ESM-only, and Jest can `require` an ES module only where Node has
// `hasAsyncGraph` (24.9+, with --experimental-vm-modules). This is the check Jest
// makes itself. Without it every test file fails with an error about nock.
if (typeof vm.SourceTextModule?.prototype.hasAsyncGraph !== 'function') {
    console.error(
        `The tests need Node.js 24.9 or newer, started with --experimental-vm-modules. This is Node.js ${process.versions.node}.\n` +
            'Switch version (for example with `nvm install`) and run the tests through the npm scripts, such as `npm test`.\n' +
            'Only development needs this version. The published package supports the range in "engines" in package.json.'
    );
    process.exit(1);
}

const hasStagingCredentials = ['KEEZ_STAGING_APP_ID', 'KEEZ_STAGING_CLIENT_EID', 'KEEZ_STAGING_SECRET'].every(
    name => process.env[name]
);

module.exports = {
    transform: {
        '^.+\\.(t|j)s$': 'ts-jest',
    },
    setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
    testRegex: '(/tests/.*|(\\.|/)(test|spec))\\.(t|j)s$',
    // Left out rather than skipped inside the file: Jest does not run `afterAll`
    // when every test is skipped, so jest.setup.ts would not restore nock and the
    // stale patch would break the test files that run next in the same worker.
    // tests/e2e writes to staging and has its own config, jest.e2e.config.cjs.
    testPathIgnorePatterns: [
        '/node_modules/',
        '<rootDir>/tests/support/',
        '/tests/e2e/',
        ...(hasStagingCredentials ? [] : ['\\.integration\\.test\\.ts$']),
    ],
    modulePathIgnorePatterns: ['<rootDir>/dist/'],
    moduleFileExtensions: ['ts', 'js', 'json', 'node'],
    moduleNameMapper: {
        '^@/(.*)$': '<rootDir>/src/$1',
    },
};
