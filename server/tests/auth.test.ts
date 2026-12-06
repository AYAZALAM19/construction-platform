import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../src/app';
import { AuditLog } from '../src/modules/audit/auditLog.model';
import { bearer, makeOrg, makeUser, PASSWORD } from './helpers/factories';
import { useTestDb } from './helpers/testDb';

const app = createApp({ clientOrigin: 'http://localhost:3000' });
useTestDb();

describe('POST /api/auth/login', () => {
  it('returns a token and the user, never the password hash', async () => {
    const org = await makeOrg();
    const user = await makeUser({ orgId: org._id, role: 'ORG_ADMIN', email: 'boss@test.com' });

    const res = await request(app).post('/api/auth/login').send({ email: 'boss@test.com', password: PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ id: user.id, email: 'boss@test.com', role: 'ORG_ADMIN', orgId: String(org._id) });
    expect(res.body.user.passwordHash).toBeUndefined();
    const decoded = jwt.decode(res.body.token) as Record<string, unknown>;
    expect(decoded).toMatchObject({ sub: user.id, orgId: String(org._id), role: 'ORG_ADMIN' });
  });

  it('is case-insensitive for the email', async () => {
    await makeUser({ email: 'mixed@test.com' });
    const res = await request(app).post('/api/auth/login').send({ email: 'MIXED@Test.com', password: PASSWORD });
    expect(res.status).toBe(200);
  });

  it('wrong password and unknown email give the same 401 (no user probing)', async () => {
    await makeUser({ email: 'real@test.com' });
    const wrongPassword = await request(app).post('/api/auth/login').send({ email: 'real@test.com', password: 'nope-nope-nope' });
    const unknownEmail = await request(app).post('/api/auth/login').send({ email: 'ghost@test.com', password: PASSWORD });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body).toEqual(unknownEmail.body);
    expect(wrongPassword.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('rejects a deactivated user', async () => {
    await makeUser({ email: 'off@test.com', isActive: false });
    const res = await request(app).post('/api/auth/login').send({ email: 'off@test.com', password: PASSWORD });
    expect(res.status).toBe(401);
  });

  it('validates the body with Zod', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'not-an-email' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('writes a LOGIN audit entry', async () => {
    const user = await makeUser({ email: 'audit@test.com' });
    await request(app).post('/api/auth/login').send({ email: 'audit@test.com', password: PASSWORD });
    const logs = await AuditLog.find({ action: 'LOGIN' });
    expect(logs).toHaveLength(1);
    expect(String(logs[0].actorId)).toBe(user.id);
  });
});

describe('authenticate middleware (GET /api/auth/me)', () => {
  it('401 without a token', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('401 for a garbage token', async () => {
    const res = await request(app).get('/api/auth/me').set('Authorization', 'Bearer abc.def.ghi');
    expect(res.status).toBe(401);
  });

  it('401 for a token signed with another secret', async () => {
    const user = await makeUser();
    const forged = jwt.sign({ sub: user.id, orgId: null, role: 'SUPER_ADMIN' }, 'some-other-secret-some-other-secret-1');
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${forged}`);
    expect(res.status).toBe(401);
  });

  it('401 for an expired token', async () => {
    const user = await makeUser();
    const expired = jwt.sign({ sub: user.id, orgId: null, role: user.role }, process.env.JWT_SECRET!, { expiresIn: -10 });
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${expired}`);
    expect(res.status).toBe(401);
  });

  it('returns the current user for a valid token', async () => {
    const user = await makeUser({ email: 'me@test.com' });
    const res = await request(app).get('/api/auth/me').set('Authorization', bearer(user));
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe('me@test.com');
  });

  it('401 once the user is deactivated, even with a still-valid token', async () => {
    const user = await makeUser();
    const header = bearer(user);
    user.isActive = false;
    await user.save();
    const res = await request(app).get('/api/auth/me').set('Authorization', header);
    expect(res.status).toBe(401);
  });

  it('uses the role stored in the database, not the one inside an old token', async () => {
    const org = await makeOrg();
    const admin = await makeUser({ orgId: org._id, role: 'ORG_ADMIN' });
    const header = bearer(admin); // token says ORG_ADMIN
    admin.role = 'SITE_ENGINEER'; // demoted afterwards
    await admin.save();
    const res = await request(app).get('/api/users').set('Authorization', header);
    expect(res.status).toBe(403);
  });
});
