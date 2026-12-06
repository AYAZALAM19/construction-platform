// Runs ONCE after all test files: stops the shared MongoDB.
module.exports = async () => {
  await globalThis.__REPLSET__?.stop();
};
