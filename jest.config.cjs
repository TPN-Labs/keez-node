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
        '/tests/e2e/',
        ...(hasStagingCredentials ? [] : ['\\.integration\\.test\\.ts$']),
    ],
    modulePathIgnorePatterns: ['<rootDir>/dist/'],
    moduleFileExtensions: ['ts', 'js', 'json', 'node'],
    moduleNameMapper: {
        '^@/(.*)$': '<rootDir>/src/$1',
    },
};
