import mongoose from 'mongoose';

export async function connectDb(uri: string): Promise<void> {
  // Fail after 10s instead of the 30s default, so a wrong URI is noticed quickly.
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
}

export async function disconnectDb(): Promise<void> {
  await mongoose.disconnect();
}

export function isDbConnected(): boolean {
  return mongoose.connection.readyState === mongoose.ConnectionStates.connected;
}
