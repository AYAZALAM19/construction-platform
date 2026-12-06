import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import request from 'supertest';
import { createApp } from '../src/app';
import { connectDb, disconnectDb } from '../src/config/db';

const app = createApp({ clientOrigin: 'http://localhost:3000' });
let replSet: MongoMemoryReplSet;

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await connectDb(replSet.getUri());
}, 600000);

afterAll(async () => {
  await disconnectDb();
  await replSet?.stop();
});

describe('GET /api/health', () => {
  it('returns 200 when the database is connected', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', db: 'connected' });
  });

  it('runs against a replica set, so transactions work', async () => {
    const session = await mongoose.startSession();
    await session.withTransaction(async () => {
      await mongoose.connection.collection('probe').insertOne({ ok: 1 }, { session });
    });
    await session.endSession();
    expect(await mongoose.connection.collection('probe').countDocuments()).toBe(1);
  });

  it('returns 503 when the database is disconnected', async () => {
    await disconnectDb();
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ status: 'error', db: 'disconnected' });
    await connectDb(replSet.getUri());
  });
});
