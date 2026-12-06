import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { connectDb, disconnectDb } from '../../src/config/db';

// Call once at the top of a test file. Gives each file a fresh in-memory replica set
// (a replica set, because transactions need one) and empties all collections between tests.
export function useTestDb() {
  let replSet: MongoMemoryReplSet;

  beforeAll(async () => {
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    await connectDb(replSet.getUri());
    await mongoose.syncIndexes(); // builds unique indexes of every imported model
  }, 600000);

  afterEach(async () => {
    const collections = await mongoose.connection.db!.collections();
    await Promise.all(collections.map((c) => c.deleteMany({})));
  });

  afterAll(async () => {
    await disconnectDb();
    await replSet?.stop();
  });
}
