import request from 'supertest';
import { createApp } from '../src/app';
import { AuditLog } from '../src/modules/audit/auditLog.model';
import { Organization } from '../src/modules/organization/organization.model';
import { bearer, makeOrg, makeUser, PASSWORD } from './helpers/factories';
import { useTestDb } from './helpers/testDb';

const app = createApp({ clientOrigin: 'http://localhost:3000' });
useTestDb();

const newOrg = (email = 'admin@acme.com') => ({
  name: 'Acme Builders',
  admin: { name: 'Acme Admin', email, password: PASSWORD },
});

describe('POST /api/organizations', () => {
  it('SUPER_ADMIN creates an org together with its first ORG_ADMIN', async () => {
    const superAdmin = await makeUser({ role: 'SUPER_ADMIN' });
    const res = await request(app).post('/api/organizations').set('Authorization', bearer(superAdmin)).send(newOrg());

    expect(res.status).toBe(201);
    expect(res.body.organization.name).toBe('Acme Builders');
    expect(res.body.admin).toMatchObject({ email: 'admin@acme.com', role: 'ORG_ADMIN', orgId: res.body.organization.id });
    expect(res.body.admin.passwordHash).toBeUndefined();

    // The new admin can log in.
    const login = await request(app).post('/api/auth/login').send({ email: 'admin@acme.com', password: PASSWORD });
    expect(login.status).toBe(200);
  });

  it('writes audit entries for the org and its admin', async () => {
    const superAdmin = await makeUser({ role: 'SUPER_ADMIN' });
    const res = await request(app).post('/api/organizations').set('Authorization', bearer(superAdmin)).send(newOrg());
    const logs = await AuditLog.find({ action: { $in: ['ORGANIZATION_CREATED', 'USER_CREATED'] } });
    expect(logs.map((l) => l.action).sort()).toEqual(['ORGANIZATION_CREATED', 'USER_CREATED']);
    expect(logs.every((l) => String(l.actorId) === superAdmin.id)).toBe(true);
    expect(logs.every((l) => String(l.orgId) === res.body.organization.id)).toBe(true);
  });

  it('is all-or-nothing: a duplicate admin email leaves no organization behind (transaction)', async () => {
    const superAdmin = await makeUser({ role: 'SUPER_ADMIN' });
    await makeUser({ email: 'taken@acme.com' });
    const res = await request(app).post('/api/organizations').set('Authorization', bearer(superAdmin)).send(newOrg('taken@acme.com'));
    expect(res.status).toBe(409);
    expect(await Organization.countDocuments()).toBe(0);
    expect(await AuditLog.countDocuments()).toBe(0);
  });

  it('403 for an ORG_ADMIN', async () => {
    const org = await makeOrg();
    const admin = await makeUser({ orgId: org._id, role: 'ORG_ADMIN' });
    const res = await request(app).post('/api/organizations').set('Authorization', bearer(admin)).send(newOrg());
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('401 without a token', async () => {
    expect((await request(app).post('/api/organizations').send(newOrg())).status).toBe(401);
  });

  it('400 for a weak password', async () => {
    const superAdmin = await makeUser({ role: 'SUPER_ADMIN' });
    const body = newOrg();
    body.admin.password = 'short';
    const res = await request(app).post('/api/organizations').set('Authorization', bearer(superAdmin)).send(body);
    expect(res.status).toBe(400);
  });
});

describe('reading organizations', () => {
  it('SUPER_ADMIN lists all orgs', async () => {
    const superAdmin = await makeUser({ role: 'SUPER_ADMIN' });
    await makeOrg('A');
    await makeOrg('B');
    const res = await request(app).get('/api/organizations').set('Authorization', bearer(superAdmin));
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(2);
  });

  it('ORG_ADMIN lists only their own org', async () => {
    const a = await makeOrg('A');
    await makeOrg('B');
    const admin = await makeUser({ orgId: a._id, role: 'ORG_ADMIN' });
    const res = await request(app).get('/api/organizations').set('Authorization', bearer(admin));
    expect(res.body.items.map((o: { name: string }) => o.name)).toEqual(['A']);
  });

  it("ORG_ADMIN gets 404 for another org's id", async () => {
    const a = await makeOrg('A');
    const b = await makeOrg('B');
    const admin = await makeUser({ orgId: a._id, role: 'ORG_ADMIN' });
    const own = await request(app).get(`/api/organizations/${a.id}`).set('Authorization', bearer(admin));
    const other = await request(app).get(`/api/organizations/${b.id}`).set('Authorization', bearer(admin));
    expect(own.status).toBe(200);
    expect(other.status).toBe(404);
  });

  it('SITE_ENGINEER cannot list organizations', async () => {
    const a = await makeOrg('A');
    const eng = await makeUser({ orgId: a._id, role: 'SITE_ENGINEER' });
    expect((await request(app).get('/api/organizations').set('Authorization', bearer(eng))).status).toBe(403);
  });
});
