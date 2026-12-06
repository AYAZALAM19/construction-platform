import express from 'express';
import request from 'supertest';
import { z } from 'zod';
import { createApp } from '../src/app';
import { AppError } from '../src/lib/AppError';
import { errorHandler } from '../src/middleware/errorHandler';

const app = createApp({ clientOrigin: 'http://localhost:3000' });

// A tiny app whose routes throw on purpose, to exercise the error handler.
function throwingApp(error: () => unknown) {
  const test = express();
  test.get('/boom', async () => {
    throw error();
  });
  test.use(errorHandler);
  return test;
}

describe('error format', () => {
  it('unknown route -> 404 NOT_FOUND', async () => {
    const res = await request(app).get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
  });

  it('malformed JSON -> 400 INVALID_JSON', async () => {
    const res = await request(app)
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{bad');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });

  it('AppError keeps its status and code', async () => {
    const res = await request(throwingApp(() => new AppError(409, 'CONFLICT', 'Stale version'))).get('/boom');
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: { code: 'CONFLICT', message: 'Stale version' } });
  });

  it('ZodError -> 400 VALIDATION_ERROR naming the field', async () => {
    const res = await request(throwingApp(() => z.object({ name: z.string() }).safeParse({}).error)).get('/boom');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.message).toContain('name');
  });

  it('unexpected error -> 500 without leaking details', async () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const res = await request(throwingApp(() => new Error('db password is hunter2'))).get('/boom');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong' } });
    spy.mockRestore();
  });
});

describe('duplicate keys', () => {
  it('Mongo duplicate key error (11000) -> 409 DUPLICATE', async () => {
    const dup = Object.assign(new Error('E11000 duplicate key'), { code: 11000 });
    const res = await request(throwingApp(() => dup)).get('/boom');
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DUPLICATE');
  });
});
