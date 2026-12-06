import mongoose from 'mongoose';
import { connectDb, disconnectDb } from '../../src/config/db';

// Call once at the top of a test file. All files share one MongoDB (started in globalSetup),
// but each file gets its own database, so files running in parallel cannot affect each other.
export function useTestDb() {
  beforeAll(async () => {
    const dbName = `test_${process.pid}_${Math.random().toString(36).slice(2, 8)}`;
    await connectDb(process.env.TEST_MONGO_URI!, dbName);
    await mongoose.syncIndexes(); // builds unique indexes of every imported model
  });

  afterEach(async () => {
    const db = mongoose.connection.db;
    if (!db) return; // a test may have disconnected on purpose (see health.test.ts)
    const collections = await db.collections();
    await Promise.all(collections.map((c) => c.deleteMany({})));
  });

  afterAll(async () => {
    // Remove this file's database so the shared MongoDB does not keep growing.
    await mongoose.connection.db?.dropDatabase();
    await disconnectDb();
  });
}
