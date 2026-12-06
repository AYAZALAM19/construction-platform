/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  // Sets fake env variables before every test file.
  setupFiles: ['<rootDir>/tests/helpers/setupEnv.ts'],
  // Helpers are not tests.
  testPathIgnorePatterns: ['/node_modules/', '/tests/helpers/'],
  // The first run downloads a MongoDB binary, which can be slow.
  testTimeout: 60000,
};
