// Runs before each test file. Fake values: nothing real is needed to run tests.
process.env.NODE_ENV = 'test';
process.env.MONGO_URI = 'mongodb://localhost:27017/test';
process.env.CLIENT_ORIGIN = 'http://localhost:3000';
process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-123';
