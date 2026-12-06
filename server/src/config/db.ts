import mongoose from 'mongoose';

// dbName is optional: tests use it to give every test file its own database.
export async function connectDb(uri: string, dbName?: string): Promise<void> {
  // Fail after 10s instead of the 30s default, so a wrong URI is noticed quickly.
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000, dbName });
}

export async function disconnectDb(): Promise<void> {
  await mongoose.disconnect();
}

export function isDbConnected(): boolean {
  return mongoose.connection.readyState === mongoose.ConnectionStates.connected;
}
