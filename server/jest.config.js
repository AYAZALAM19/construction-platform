/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  // Sets fake env variables before every test file.
  setupFiles: ['<rootDir>/tests/helpers/setupEnv.ts'],
  // Helpers are not tests.
  testPathIgnorePatterns: ['/node_modules/', '/tests/helpers/'],
  // One shared MongoDB for all test files (see tests/helpers/globalSetup.js).
  globalSetup: '<rootDir>/tests/helpers/globalSetup.js',
  globalTeardown: '<rootDir>/tests/helpers/globalTeardown.js',
  // Fewer parallel files = less memory on small machines.
  maxWorkers: 4,
  // The first run downloads a MongoDB binary, which can be slow.
  testTimeout: 60000,
};
