// Runs ONCE before all test files. Starts a single in-memory MongoDB replica set
// (a replica set, because transactions need one) that every test file shares.
const { MongoMemoryReplSet } = require('mongodb-memory-server');

module.exports = async () => {
  const replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  // Worker processes are started after this, so they inherit the variable.
  process.env.TEST_MONGO_URI = replSet.getUri();
  globalThis.__REPLSET__ = replSet;
};
