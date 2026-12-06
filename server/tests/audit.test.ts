import request from 'supertest';
import { createApp } from '../src/app';
import { AuditLog } from '../src/modules/audit/auditLog.model';
import { bearer, makeOrg, makeUser } from './helpers/factories';
import { useTestDb } from './helpers/testDb';

const app = createApp({ clientOrigin: 'http://localhost:3000' });
useTestDb();

async function seedLogs() {
  const orgA = await makeOrg('A');
  const orgB = await makeOrg('B');
  const adminA = await makeUser({ orgId: orgA._id, role: 'ORG_ADMIN' });
  const adminB = await makeUser({ orgId: orgB._id, role: 'ORG_ADMIN' });
  const entry = (actor: typeof adminA, orgId: typeof orgA._id) => ({
    actorId: actor._id, orgId, action: 'USER_CREATED', resourceType: 'User', resourceId: actor._id,
  });
  await AuditLog.create([entry(adminA, orgA._id), entry(adminA, orgA._id), entry(adminB, orgB._id)]);
  return { adminA, adminB };
}

describe('GET /api/audit-logs', () => {
  it('ORG_ADMIN sees only the logs of their org, newest first', async () => {
    const { adminA } = await seedLogs();
    const res = await request(app).get('/api/audit-logs').set('Authorization', bearer(adminA));
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(2);
    expect(res.body.items).toHaveLength(2);
    const times = res.body.items.map((l: { createdAt: string }) => l.createdAt);
    expect(times[0] >= times[1]).toBe(true);
  });

  it('SUPER_ADMIN sees every org', async () => {
    await seedLogs();
    const superAdmin = await makeUser({ role: 'SUPER_ADMIN' });
    const res = await request(app).get('/api/audit-logs').set('Authorization', bearer(superAdmin));
    expect(res.body.total).toBe(3);
  });

  it('paginates', async () => {
    const { adminA } = await seedLogs();
    const res = await request(app).get('/api/audit-logs?page=2&limit=1').set('Authorization', bearer(adminA));
    expect(res.body).toMatchObject({ page: 2, limit: 1, total: 2 });
    expect(res.body.items).toHaveLength(1);
  });

  it('403 for roles that are not admins', async () => {
    const orgA = await makeOrg();
    const pm = await makeUser({ orgId: orgA._id, role: 'PROJECT_MANAGER' });
    expect((await request(app).get('/api/audit-logs').set('Authorization', bearer(pm))).status).toBe(403);
  });

  it('is read-only: no way to edit or delete entries', async () => {
    const { adminA } = await seedLogs();
    const log = await AuditLog.findOne();
    const del = await request(app).delete(`/api/audit-logs/${log!.id}`).set('Authorization', bearer(adminA));
    const put = await request(app).put(`/api/audit-logs/${log!.id}`).set('Authorization', bearer(adminA)).send({});
    expect(del.status).toBe(404);
    expect(put.status).toBe(404);
  });
});

describe('GET /api/audit-logs filters', () => {
  async function mixed() {
    const orgA = await makeOrg('A');
    const orgB = await makeOrg('B');
    const adminA = await makeUser({ orgId: orgA._id, role: 'ORG_ADMIN' });
    const adminB = await makeUser({ orgId: orgB._id, role: 'ORG_ADMIN' });
    const row = (actor: typeof adminA, orgId: typeof orgA._id, action: string, resourceType: string) => ({
      actorId: actor._id, orgId, action, resourceType, resourceId: actor._id,
    });
    await AuditLog.create([
      row(adminA, orgA._id, 'USER_CREATED', 'User'),
      row(adminA, orgA._id, 'PROJECT_CREATED', 'Project'),
      row(adminA, orgA._id, 'PROJECT_UPDATED', 'Project'),
      row(adminB, orgB._id, 'PROJECT_CREATED', 'Project'),
    ]);
    return { adminA, adminB };
  }

  it('filters by action', async () => {
    const { adminA } = await mixed();
    const res = await request(app).get('/api/audit-logs?action=PROJECT_CREATED').set('Authorization', bearer(adminA));
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(1);
    expect(res.body.items[0].action).toBe('PROJECT_CREATED');
  });

  it('filters by resourceType', async () => {
    const { adminA } = await mixed();
    const res = await request(app).get('/api/audit-logs?resourceType=Project').set('Authorization', bearer(adminA));
    expect(res.body.total).toBe(2);
  });

  it('combines filters with the tenant filter: another org rows never appear', async () => {
    const { adminB } = await mixed();
    const res = await request(app).get('/api/audit-logs?action=PROJECT_CREATED').set('Authorization', bearer(adminB));
    expect(res.body.total).toBe(1);
    const own = await request(app).get('/api/audit-logs?action=USER_CREATED').set('Authorization', bearer(adminB));
    expect(own.body.total).toBe(0);
  });

  it('400 for an unknown action', async () => {
    const { adminA } = await mixed();
    const res = await request(app).get('/api/audit-logs?action=HACKED').set('Authorization', bearer(adminA));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});
