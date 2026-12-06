import request from 'supertest';
import { createApp } from '../src/app';
import { AuditLog } from '../src/modules/audit/auditLog.model';
import { User } from '../src/modules/user/user.model';
import { bearer, makeOrg, makeUser, PASSWORD } from './helpers/factories';
import { useTestDb } from './helpers/testDb';

const app = createApp({ clientOrigin: 'http://localhost:3000' });
useTestDb();

async function setup() {
  const orgA = await makeOrg('A');
  const orgB = await makeOrg('B');
  const adminA = await makeUser({ orgId: orgA._id, role: 'ORG_ADMIN' });
  const adminB = await makeUser({ orgId: orgB._id, role: 'ORG_ADMIN' });
  return { orgA, orgB, adminA, adminB };
}

const body = (over = {}) => ({ name: 'New Person', email: 'new@test.com', password: PASSWORD, role: 'SITE_ENGINEER', ...over });

describe('POST /api/users', () => {
  it('ORG_ADMIN creates a user in their own org', async () => {
    const { orgA, adminA } = await setup();
    const res = await request(app).post('/api/users').set('Authorization', bearer(adminA)).send(body());
    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ email: 'new@test.com', role: 'SITE_ENGINEER', orgId: String(orgA._id) });
    expect(res.body.user.passwordHash).toBeUndefined();
  });

  it('ignores an orgId sent in the body: orgId always comes from the token', async () => {
    const { orgA, orgB, adminA } = await setup();
    const res = await request(app).post('/api/users').set('Authorization', bearer(adminA)).send(body({ orgId: String(orgB._id) }));
    expect(res.status).toBe(201);
    expect(res.body.user.orgId).toBe(String(orgA._id));
  });

  it('stores a hash, not the password', async () => {
    const { adminA } = await setup();
    await request(app).post('/api/users').set('Authorization', bearer(adminA)).send(body());
    const saved = await User.findOne({ email: 'new@test.com' }).select('+passwordHash');
    expect(saved!.passwordHash).not.toBe(PASSWORD);
    expect(saved!.passwordHash).toMatch(/^\$2[aby]\$/);
  });

  it('cannot create a SUPER_ADMIN', async () => {
    const { adminA } = await setup();
    const res = await request(app).post('/api/users').set('Authorization', bearer(adminA)).send(body({ role: 'SUPER_ADMIN' }));
    expect(res.status).toBe(400);
  });

  it('409 for a duplicate email', async () => {
    const { adminA } = await setup();
    await request(app).post('/api/users').set('Authorization', bearer(adminA)).send(body());
    const res = await request(app).post('/api/users').set('Authorization', bearer(adminA)).send(body());
    expect(res.status).toBe(409);
  });

  it.each(['PROJECT_MANAGER', 'SITE_ENGINEER', 'CONTRACTOR'] as const)('403 for %s', async (role) => {
    const { orgA } = await setup();
    const user = await makeUser({ orgId: orgA._id, role });
    const res = await request(app).post('/api/users').set('Authorization', bearer(user)).send(body());
    expect(res.status).toBe(403);
  });

  it('writes a USER_CREATED audit entry with the actor and org', async () => {
    const { orgA, adminA } = await setup();
    const res = await request(app).post('/api/users').set('Authorization', bearer(adminA)).send(body());
    const log = await AuditLog.findOne({ action: 'USER_CREATED', resourceId: res.body.user.id });
    expect(log).not.toBeNull();
    expect(String(log!.actorId)).toBe(adminA.id);
    expect(String(log!.orgId)).toBe(String(orgA._id));
    expect(log!.resourceType).toBe('User');
  });
});

describe('reading users', () => {
  it('lists only users of the caller org', async () => {
    const { orgA, adminA, adminB } = await setup();
    await makeUser({ orgId: orgA._id, role: 'SITE_ENGINEER' });
    const res = await request(app).get('/api/users').set('Authorization', bearer(adminA));
    expect(res.status).toBe(200);
    const ids = res.body.items.map((u: { id: string }) => u.id);
    expect(ids).toHaveLength(2);
    expect(ids).not.toContain(adminB.id);
  });

  it('SUPER_ADMIN lists users of every org', async () => {
    const { adminA } = await setup();
    const superAdmin = await makeUser({ role: 'SUPER_ADMIN' });
    const res = await request(app).get('/api/users').set('Authorization', bearer(superAdmin));
    expect(res.body.items.length).toBeGreaterThanOrEqual(3);
    expect(res.body.items.map((u: { id: string }) => u.id)).toContain(adminA.id);
  });

  it("returns 404 (not 403) for a user of another org", async () => {
    const { adminA, adminB } = await setup();
    const res = await request(app).get(`/api/users/${adminB.id}`).set('Authorization', bearer(adminA));
    expect(res.status).toBe(404);
  });

  it('403 for a SITE_ENGINEER', async () => {
    const { orgA } = await setup();
    const eng = await makeUser({ orgId: orgA._id, role: 'SITE_ENGINEER' });
    expect((await request(app).get('/api/users').set('Authorization', bearer(eng))).status).toBe(403);
  });
});

describe('PATCH /api/users/:id', () => {
  it('ORG_ADMIN changes role and deactivates; deactivated token stops working', async () => {
    const { orgA, adminA } = await setup();
    const eng = await makeUser({ orgId: orgA._id, role: 'SITE_ENGINEER' });

    const res = await request(app).patch(`/api/users/${eng.id}`).set('Authorization', bearer(adminA)).send({ role: 'PROJECT_MANAGER', isActive: false });
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ role: 'PROJECT_MANAGER', isActive: false });

    const me = await request(app).get('/api/auth/me').set('Authorization', bearer(eng));
    expect(me.status).toBe(401);
    expect(await AuditLog.countDocuments({ action: 'USER_UPDATED' })).toBe(1);
  });

  it('404 when updating a user of another org', async () => {
    const { adminA, adminB } = await setup();
    const res = await request(app).patch(`/api/users/${adminB.id}`).set('Authorization', bearer(adminA)).send({ isActive: false });
    expect(res.status).toBe(404);
    expect((await User.findById(adminB.id))!.isActive).toBe(true);
  });

  it('an admin cannot deactivate or demote themselves', async () => {
    const { adminA } = await setup();
    const res = await request(app).patch(`/api/users/${adminA.id}`).set('Authorization', bearer(adminA)).send({ isActive: false });
    expect(res.status).toBe(400);
  });

  it('ignores unknown fields such as orgId', async () => {
    const { orgA, orgB, adminA } = await setup();
    const eng = await makeUser({ orgId: orgA._id });
    await request(app).patch(`/api/users/${eng.id}`).set('Authorization', bearer(adminA)).send({ name: 'Renamed', orgId: String(orgB._id) });
    const saved = await User.findById(eng.id);
    expect(saved!.name).toBe('Renamed');
    expect(String(saved!.orgId)).toBe(String(orgA._id));
  });
});
