import type { AddressInfo } from 'net';
import request from 'supertest';
import { createApp } from '../src/app';
import { createServer } from '../src/server';

const clientOrigin = 'http://localhost:3000';

describe('CORS', () => {
  const app = createApp({ clientOrigin });

  it('allows the client origin', async () => {
    const res = await request(app).options('/api/health').set('Origin', clientOrigin);
    expect(res.headers['access-control-allow-origin']).toBe(clientOrigin);
  });

  it('never echoes a different origin', async () => {
    const res = await request(app).options('/api/health').set('Origin', 'http://evil.test');
    expect(res.headers['access-control-allow-origin']).not.toBe('http://evil.test');
  });
});

describe('Socket.IO', () => {
  it('is attached to the same HTTP server as Express', async () => {
    const { httpServer, io } = createServer({ clientOrigin });
    await new Promise<void>((resolve) => httpServer.listen(0, resolve));
    const { port } = httpServer.address() as AddressInfo;

    const res = await request(`http://localhost:${port}`).get('/socket.io/?EIO=4&transport=polling');
    expect(res.status).toBe(200);
    expect(res.text).toContain('"sid"');

    await io.close(); // also closes the HTTP server
  });
});
