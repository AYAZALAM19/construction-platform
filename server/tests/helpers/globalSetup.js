// Runs ONCE before all test files. Starts a single in-memory MongoDB replica set
// (a replica set, because transactions need one) that every test file shares.
const { MongoMemoryReplSet } = require('mongodb-memory-server');

module.exports = async () => {
  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1 },
    // Mongo reserves about half of the machine RAM for its cache by default and can fail to
    // start on a busy laptop. Tests need very little, so cap the cache at 256 MB.
    instanceOpts: [{ args: ['--wiredTigerCacheSizeGB', '0.25'] }],
  });
  // Worker processes are started after this, so they inherit the variable.
  process.env.TEST_MONGO_URI = replSet.getUri();
  globalThis.__REPLSET__ = replSet;
};
