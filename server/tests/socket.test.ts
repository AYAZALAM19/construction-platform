import type { AddressInfo } from 'net';
import { io as connect, type Socket } from 'socket.io-client';
import request from 'supertest';
import { createServer } from '../src/server';
import * as emitModule from '../src/socket/emit';
import { emitToOrg } from '../src/socket/emit';
import { signToken } from '../src/lib/jwt';
import { bearer, makeOrg, makeUser } from './helpers/factories';
import { useTestDb } from './helpers/testDb';

useTestDb();

const clientOrigin = 'http://localhost:3000';
let server: ReturnType<typeof createServer>;
let url: string;
const open: Socket[] = [];

beforeEach(async () => {
  server = createServer({ clientOrigin });
  await new Promise<void>((resolve) => server.httpServer.listen(0, resolve));
  url = `http://localhost:${(server.httpServer.address() as AddressInfo).port}`;
});

afterEach(async () => {
  open.splice(0).forEach((s) => s.close());
  await server.io.close(); // also closes the HTTP server
  jest.restoreAllMocks();
});

// Connects a client with the given token and resolves when it is connected (or rejects on error).
function connectWith(token?: string) {
  const socket = connect(url, { auth: token === undefined ? {} : { token }, transports: ['websocket'], reconnection: false });
  open.push(socket);
  return new Promise<Socket>((resolve, reject) => {
    socket.on('connect', () => resolve(socket));
    socket.on('connect_error', (err) => reject(err));
  });
}

// Resolves with the payload of the next event, or "NOTHING" after ms (used to prove an event did NOT arrive).
function nextEvent(socket: Socket, event: string, ms = 400) {
  return new Promise<unknown>((resolve) => {
    const timer = setTimeout(() => resolve('NOTHING'), ms);
    socket.once(event, (payload) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

describe('socket authentication', () => {
  it('connects with a valid token', async () => {
    const org = await makeOrg();
    const user = await makeUser({ orgId: org._id, role: 'ORG_ADMIN' });
    const socket = await connectWith(bearer(user).replace('Bearer ', ''));
    expect(socket.connected).toBe(true);
  });

  it('rejects a connection without a token', async () => {
    await expect(connectWith()).rejects.toThrow(/UNAUTHORIZED/);
  });

  it('rejects a garbage token', async () => {
    await expect(connectWith('abc.def.ghi')).rejects.toThrow(/UNAUTHORIZED/);
  });

  it('rejects a deactivated user even with a still-valid token', async () => {
    const org = await makeOrg();
    const user = await makeUser({ orgId: org._id, isActive: false });
    const token = signToken({ sub: user.id, orgId: String(org._id), role: user.role });
    await expect(connectWith(token)).rejects.toThrow(/UNAUTHORIZED/);
  });

  it('rejects a token of a user that does not exist', async () => {
    const user = await makeUser();
    const token = signToken({ sub: '64b64b64b64b64b64b64b64b', orgId: null, role: user.role });
    await expect(connectWith(token)).rejects.toThrow(/UNAUTHORIZED/);
  });
});

describe('organization rooms', () => {
  const tokenOf = (u: Awaited<ReturnType<typeof makeUser>>) => bearer(u).replace('Bearer ', '');

  it('delivers an org event to every connected user of that org', async () => {
    const org = await makeOrg();
    const a = await connectWith(tokenOf(await makeUser({ orgId: org._id, role: 'ORG_ADMIN' })));
    const b = await connectWith(tokenOf(await makeUser({ orgId: org._id, role: 'SITE_ENGINEER' })));
    const gotA = nextEvent(a, 'task:updated');
    const gotB = nextEvent(b, 'task:updated');
    emitToOrg(String(org._id), 'task:updated', { id: 't1' });
    expect(await gotA).toEqual({ id: 't1' });
    expect(await gotB).toEqual({ id: 't1' });
  });

  it('never delivers an event to another org', async () => {
    const orgA = await makeOrg('A');
    const orgB = await makeOrg('B');
    const inA = await connectWith(tokenOf(await makeUser({ orgId: orgA._id, role: 'ORG_ADMIN' })));
    const inB = await connectWith(tokenOf(await makeUser({ orgId: orgB._id, role: 'ORG_ADMIN' })));
    const gotA = nextEvent(inA, 'task:updated');
    const gotB = nextEvent(inB, 'task:updated');
    emitToOrg(String(orgA._id), 'task:updated', { id: 'secret' });
    expect(await gotA).toEqual({ id: 'secret' });
    expect(await gotB).toBe('NOTHING');
  });

  it('SUPER_ADMIN has no org, so receives no org events', async () => {
    const org = await makeOrg();
    const superAdmin = await connectWith(tokenOf(await makeUser({ role: 'SUPER_ADMIN' })));
    const got = nextEvent(superAdmin, 'task:updated');
    emitToOrg(String(org._id), 'task:updated', { id: 'x' });
    expect(await got).toBe('NOTHING');
  });

  it('a client cannot join another org room by asking', async () => {
    const orgA = await makeOrg('A');
    const orgB = await makeOrg('B');
    const inB = await connectWith(tokenOf(await makeUser({ orgId: orgB._id, role: 'ORG_ADMIN' })));
    inB.emit('join', `org:${orgA._id}`); // there is no such handler; must have no effect
    const got = nextEvent(inB, 'task:updated');
    emitToOrg(String(orgA._id), 'task:updated', { id: 'secret' });
    expect(await got).toBe('NOTHING');
  });
});

describe('services emit live events', () => {
  it('creating a project emits project:created to the org', async () => {
    const spy = jest.spyOn(emitModule, 'emitToOrg');
    const org = await makeOrg();
    const admin = await makeUser({ orgId: org._id, role: 'ORG_ADMIN' });
    const res = await request(server.httpServer).post('/api/projects').set('Authorization', bearer(admin)).send({ name: 'Live' });
    expect(res.status).toBe(201);
    expect(spy).toHaveBeenCalledWith(String(org._id), 'project:created', { id: res.body.project.id });
  });

  it('updating a project emits project:updated', async () => {
    const spy = jest.spyOn(emitModule, 'emitToOrg');
    const org = await makeOrg();
    const admin = await makeUser({ orgId: org._id, role: 'ORG_ADMIN' });
    const created = await request(server.httpServer).post('/api/projects').set('Authorization', bearer(admin)).send({ name: 'Live' });
    await request(server.httpServer).patch(`/api/projects/${created.body.project.id}`).set('Authorization', bearer(admin)).send({ status: 'ACTIVE' });
    expect(spy).toHaveBeenCalledWith(String(org._id), 'project:updated', { id: created.body.project.id });
  });

  it('adding a member emits project:updated', async () => {
    const spy = jest.spyOn(emitModule, 'emitToOrg');
    const org = await makeOrg();
    const admin = await makeUser({ orgId: org._id, role: 'ORG_ADMIN' });
    const eng = await makeUser({ orgId: org._id });
    const created = await request(server.httpServer).post('/api/projects').set('Authorization', bearer(admin)).send({ name: 'Live' });
    spy.mockClear();
    await request(server.httpServer).post(`/api/projects/${created.body.project.id}/members`).set('Authorization', bearer(admin)).send({ userId: eng.id });
    expect(spy).toHaveBeenCalledWith(String(org._id), 'project:updated', { id: created.body.project.id });
  });

  it('creating and updating a user emits user:updated', async () => {
    const spy = jest.spyOn(emitModule, 'emitToOrg');
    const org = await makeOrg();
    const admin = await makeUser({ orgId: org._id, role: 'ORG_ADMIN' });
    const res = await request(server.httpServer).post('/api/users').set('Authorization', bearer(admin))
      .send({ name: 'New', email: 'new@live.com', password: 'Password123!', role: 'SITE_ENGINEER' });
    expect(spy).toHaveBeenCalledWith(String(org._id), 'user:updated', { id: res.body.user.id });
    spy.mockClear();
    await request(server.httpServer).patch(`/api/users/${res.body.user.id}`).set('Authorization', bearer(admin)).send({ name: 'Renamed' });
    expect(spy).toHaveBeenCalledWith(String(org._id), 'user:updated', { id: res.body.user.id });
  });
});

describe('private notifications over the socket', () => {
  it('only the user a notification is for receives it, even inside the same organization', async () => {
    const org = await makeOrg();
    const target = await makeUser({ orgId: org._id, role: 'SITE_ENGINEER' });
    const colleague = await makeUser({ orgId: org._id, role: 'SITE_ENGINEER' });
    const targetSocket = await connectWith(bearer(target).replace('Bearer ', ''));
    const colleagueSocket = await connectWith(bearer(colleague).replace('Bearer ', ''));

    const mine = nextEvent(targetSocket, 'notification:created');
    const theirs = nextEvent(colleagueSocket, 'notification:created');
    emitModule.emitToUser(target.id, 'notification:created', { id: 'n1' });

    expect(await mine).toEqual({ id: 'n1' });
    expect(await theirs).toBe('NOTHING');
  });
});
