/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  // Transpile only (no type-check inside Jest). Type errors are caught by `pnpm typecheck`
  // (tsc --noEmit). Doing both in Jest used far too much memory on small machines.
  transform: { '^.+\\.ts$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.jest.json', diagnostics: false }] },
  roots: ['<rootDir>/tests'],
  // Sets fake env variables before every test file.
  setupFiles: ['<rootDir>/tests/helpers/setupEnv.ts'],
  // Helpers are not tests.
  testPathIgnorePatterns: ['/node_modules/', '/tests/helpers/'],
  // One shared MongoDB for all test files (see tests/helpers/globalSetup.js).
  globalSetup: '<rootDir>/tests/helpers/globalSetup.js',
  globalTeardown: '<rootDir>/tests/helpers/globalTeardown.js',
  // Fewer parallel files = less memory on small machines.
  maxWorkers: 2,
  // The first run downloads a MongoDB binary, which can be slow.
  testTimeout: 60000,
};
