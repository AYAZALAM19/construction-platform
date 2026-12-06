import request from 'supertest';
import { createApp } from '../src/app';
import * as emit from '../src/socket/emit';
import { AuditLog } from '../src/modules/audit/auditLog.model';
import { Contractor } from '../src/modules/contractor/contractor.model';
import { Project } from '../src/modules/project/project.model';
import { bearer, makeOrg, makeUser } from './helpers/factories';
import { useTestDb } from './helpers/testDb';

const app = createApp({ clientOrigin: 'http://localhost:3000' });
useTestDb();

async function setup() {
  const orgA = await makeOrg('A');
  const orgB = await makeOrg('B');
  const admin = await makeUser({ orgId: orgA._id, role: 'ORG_ADMIN' });
  const adminB = await makeUser({ orgId: orgB._id, role: 'ORG_ADMIN' });
  return {
    orgA,
    orgB,
    admin,
    adminB,
    pm: await makeUser({ orgId: orgA._id, role: 'PROJECT_MANAGER' }),
    engineer: await makeUser({ orgId: orgA._id, role: 'SITE_ENGINEER' }),
    cUser: await makeUser({ orgId: orgA._id, role: 'CONTRACTOR' }),
    cUser2: await makeUser({ orgId: orgA._id, role: 'CONTRACTOR' }),
    cUserB: await makeUser({ orgId: orgB._id, role: 'CONTRACTOR' }),
    superAdmin: await makeUser({ role: 'SUPER_ADMIN' }),
    projA: await Project.create({ orgId: orgA._id, name: 'PA', createdBy: admin._id }),
    projB: await Project.create({ orgId: orgB._id, name: 'PB', createdBy: adminB._id }),
  };
}
type Ctx = Awaited<ReturnType<typeof setup>>;
type Actor = Parameters<typeof bearer>[0];

const body = (over = {}) => ({ name: 'Volt Electricals', trade: 'Electrical', ...over });
const post = (as: Actor, data = body()) => request(app).post('/api/contractors').set('Authorization', bearer(as)).send(data);
const make = (ctx: Ctx, over = {}) => Contractor.create({ orgId: ctx.orgA._id, name: 'C', trade: 'Plumbing', createdBy: ctx.admin._id, ...over });

describe('POST /api/contractors', () => {
  it.each(['admin', 'pm'] as const)('%s creates a contractor in their own org', async (who) => {
    const ctx = await setup();
    const res = await post(ctx[who]);
    expect(res.status).toBe(201);
    expect(res.body.contractor).toMatchObject({
      name: 'Volt Electricals', trade: 'Electrical', isActive: true, orgId: String(ctx.orgA._id), userId: null, projectIds: [],
    });
  });

  it('ignores orgId, projectIds and createdBy sent in the body', async () => {
    const ctx = await setup();
    const res = await post(ctx.admin, body({ orgId: String(ctx.orgB._id), projectIds: [String(ctx.projA._id)], createdBy: ctx.adminB.id }));
    expect(res.body.contractor.orgId).toBe(String(ctx.orgA._id));
    expect(res.body.contractor.projectIds).toEqual([]);
    expect((await Contractor.findById(res.body.contractor.id))!.createdBy.toString()).toBe(ctx.admin.id);
  });

  it.each(['engineer', 'cUser', 'superAdmin'] as const)('403 for %s', async (who) => {
    const ctx = await setup();
    expect((await post(ctx[who])).status).toBe(403);
  });

  it('401 without a token', async () => {
    expect((await request(app).post('/api/contractors').send(body())).status).toBe(401);
  });

  it.each([
    ['empty name', { name: '  ' }],
    ['missing trade', { trade: '' }],
    ['bad email', { email: 'nope' }],
    ['bad userId', { userId: 'nope' }],
  ])('400 for %s', async (_label, over) => {
    const ctx = await setup();
    expect((await post(ctx.admin, body(over))).status).toBe(400);
  });

  it('links a CONTRACTOR user of the same org', async () => {
    const ctx = await setup();
    const res = await post(ctx.admin, body({ userId: ctx.cUser.id }));
    expect(res.status).toBe(201);
    expect(res.body.contractor.userId).toBe(ctx.cUser.id);
  });

  it('404 when the linked user belongs to another org (tenants never cross)', async () => {
    const ctx = await setup();
    expect((await post(ctx.admin, body({ userId: ctx.cUserB.id }))).status).toBe(404);
    expect(await Contractor.countDocuments()).toBe(0);
  });

  it('400 when the linked user is not a CONTRACTOR', async () => {
    const ctx = await setup();
    const res = await post(ctx.admin, body({ userId: ctx.engineer.id }));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_USER');
  });

  it('writes a CONTRACTOR_CREATED audit entry and emits a socket event', async () => {
    const ctx = await setup();
    const spy = jest.spyOn(emit, 'emitToOrg').mockImplementation(() => undefined);
    const res = await post(ctx.admin);
    const log = await AuditLog.findOne({ action: 'CONTRACTOR_CREATED', resourceId: res.body.contractor.id });
    expect(String(log!.actorId)).toBe(ctx.admin.id);
    expect(String(log!.orgId)).toBe(String(ctx.orgA._id));
    expect(log!.resourceType).toBe('Contractor');
    expect(spy).toHaveBeenCalledWith(String(ctx.orgA._id), 'contractor:updated', { id: res.body.contractor.id });
    spy.mockRestore();
  });
});

describe('reading contractors', () => {
  const names = (res: request.Response) => res.body.items.map((c: { name: string }) => c.name).sort();

  it('ORG_ADMIN, PROJECT_MANAGER and SITE_ENGINEER see every contractor of their org, and no other', async () => {
    const ctx = await setup();
    await make(ctx, { name: 'One' });
    await make(ctx, { name: 'Two' });
    await Contractor.create({ orgId: ctx.orgB._id, name: 'Foreign', trade: 'x', createdBy: ctx.adminB._id });
    for (const who of ['admin', 'pm', 'engineer'] as const) {
      const res = await request(app).get('/api/contractors').set('Authorization', bearer(ctx[who]));
      expect(names(res)).toEqual(['One', 'Two']);
    }
  });

  it('a CONTRACTOR user sees only the contractor record linked to them', async () => {
    const ctx = await setup();
    await make(ctx, { name: 'Mine', userId: ctx.cUser._id });
    await make(ctx, { name: 'Other company', userId: ctx.cUser2._id });
    await make(ctx, { name: 'Unlinked' });
    const res = await request(app).get('/api/contractors').set('Authorization', bearer(ctx.cUser));
    expect(names(res)).toEqual(['Mine']);
  });

  it('SUPER_ADMIN reads every org', async () => {
    const ctx = await setup();
    await make(ctx, { name: 'One' });
    await Contractor.create({ orgId: ctx.orgB._id, name: 'Foreign', trade: 'x', createdBy: ctx.adminB._id });
    const res = await request(app).get('/api/contractors').set('Authorization', bearer(ctx.superAdmin));
    expect(names(res)).toEqual(['Foreign', 'One']);
  });

  it('GET /:id returns the contractor', async () => {
    const ctx = await setup();
    const c = await make(ctx);
    const res = await request(app).get(`/api/contractors/${c.id}`).set('Authorization', bearer(ctx.engineer));
    expect(res.status).toBe(200);
    expect(res.body.contractor.id).toBe(c.id);
  });

  it('404 (not 403) for a contractor of another org', async () => {
    const ctx = await setup();
    const foreign = await Contractor.create({ orgId: ctx.orgB._id, name: 'F', trade: 'x', createdBy: ctx.adminB._id });
    expect((await request(app).get(`/api/contractors/${foreign.id}`).set('Authorization', bearer(ctx.admin))).status).toBe(404);
  });

  it('404 for a contractor user opening a record that is not theirs, 200 for their own', async () => {
    const ctx = await setup();
    const mine = await make(ctx, { userId: ctx.cUser._id });
    const other = await make(ctx, { userId: ctx.cUser2._id });
    expect((await request(app).get(`/api/contractors/${other.id}`).set('Authorization', bearer(ctx.cUser))).status).toBe(404);
    expect((await request(app).get(`/api/contractors/${mine.id}`).set('Authorization', bearer(ctx.cUser))).status).toBe(200);
  });

  it('404 for a malformed id', async () => {
    const ctx = await setup();
    expect((await request(app).get('/api/contractors/nope').set('Authorization', bearer(ctx.admin))).status).toBe(404);
  });
});

describe('PATCH /api/contractors/:id', () => {
  const patch = (as: Actor, id: string, data: object) => request(app).patch(`/api/contractors/${id}`).set('Authorization', bearer(as)).send(data);

  it('PROJECT_MANAGER updates fields and an audit entry is written', async () => {
    const ctx = await setup();
    const c = await make(ctx);
    const spy = jest.spyOn(emit, 'emitToOrg').mockImplementation(() => undefined);
    const res = await patch(ctx.pm, c.id, { name: 'Renamed', trade: 'Masonry', isActive: false });
    expect(res.status).toBe(200);
    expect(res.body.contractor).toMatchObject({ name: 'Renamed', trade: 'Masonry', isActive: false });
    expect(await AuditLog.countDocuments({ action: 'CONTRACTOR_UPDATED', resourceId: c._id })).toBe(1);
    expect(spy).toHaveBeenCalledWith(String(ctx.orgA._id), 'contractor:updated', { id: c.id });
    spy.mockRestore();
  });

  it('links and then unlinks a user (null)', async () => {
    const ctx = await setup();
    const c = await make(ctx);
    expect((await patch(ctx.admin, c.id, { userId: ctx.cUser.id })).body.contractor.userId).toBe(ctx.cUser.id);
    expect((await patch(ctx.admin, c.id, { userId: null })).body.contractor.userId).toBeNull();
  });

  it('404 when linking a user of another org, 400 for a non-contractor user', async () => {
    const ctx = await setup();
    const c = await make(ctx);
    expect((await patch(ctx.admin, c.id, { userId: ctx.cUserB.id })).status).toBe(404);
    expect((await patch(ctx.admin, c.id, { userId: ctx.engineer.id })).status).toBe(400);
  });

  it('cannot change orgId, createdBy or projectIds through PATCH', async () => {
    const ctx = await setup();
    const c = await make(ctx);
    await patch(ctx.admin, c.id, { orgId: String(ctx.orgB._id), createdBy: ctx.adminB.id, projectIds: [String(ctx.projA._id)] });
    const saved = await Contractor.findById(c.id);
    expect(String(saved!.orgId)).toBe(String(ctx.orgA._id));
    expect(String(saved!.createdBy)).toBe(ctx.admin.id);
    expect(saved!.projectIds).toHaveLength(0);
  });

  it('404 for another org record, and it stays unchanged', async () => {
    const ctx = await setup();
    const foreign = await Contractor.create({ orgId: ctx.orgB._id, name: 'F', trade: 'x', createdBy: ctx.adminB._id });
    expect((await patch(ctx.admin, foreign.id, { name: 'Hacked' })).status).toBe(404);
    expect((await Contractor.findById(foreign.id))!.name).toBe('F');
  });

  it.each(['engineer', 'cUser', 'superAdmin'] as const)('403 for %s', async (who) => {
    const ctx = await setup();
    const c = await make(ctx, { userId: ctx.cUser._id });
    expect((await patch(ctx[who], c.id, { name: 'x' })).status).toBe(403);
  });

  it('400 for an invalid body', async () => {
    const ctx = await setup();
    const c = await make(ctx);
    expect((await patch(ctx.admin, c.id, { email: 'nope' })).status).toBe(400);
  });
});

describe('assigning projects', () => {
  const assign = (as: Actor, id: string, projectId: string) =>
    request(app).post(`/api/contractors/${id}/projects`).set('Authorization', bearer(as)).send({ projectId });
  const unassign = (as: Actor, id: string, projectId: string) =>
    request(app).delete(`/api/contractors/${id}/projects/${projectId}`).set('Authorization', bearer(as));

  it('assigns a project of the same org and audits it', async () => {
    const ctx = await setup();
    const c = await make(ctx);
    const res = await assign(ctx.pm, c.id, ctx.projA.id);
    expect(res.status).toBe(200);
    expect(res.body.contractor.projectIds).toEqual([ctx.projA.id]);
    expect(await AuditLog.countDocuments({ action: 'CONTRACTOR_UPDATED', resourceId: c._id })).toBe(1);
  });

  it('assigning the same project twice does not duplicate it', async () => {
    const ctx = await setup();
    const c = await make(ctx);
    await assign(ctx.admin, c.id, ctx.projA.id);
    const res = await assign(ctx.admin, c.id, ctx.projA.id);
    expect(res.body.contractor.projectIds).toHaveLength(1);
  });

  it('404 for a project of another org: assignments never cross tenants', async () => {
    const ctx = await setup();
    const c = await make(ctx);
    expect((await assign(ctx.admin, c.id, ctx.projB.id)).status).toBe(404);
    expect((await Contractor.findById(c.id))!.projectIds).toHaveLength(0);
  });

  it('404 when the contractor belongs to another org', async () => {
    const ctx = await setup();
    const foreign = await Contractor.create({ orgId: ctx.orgB._id, name: 'F', trade: 'x', createdBy: ctx.adminB._id });
    expect((await assign(ctx.admin, foreign.id, ctx.projA.id)).status).toBe(404);
  });

  it('400 for a malformed projectId', async () => {
    const ctx = await setup();
    const c = await make(ctx);
    expect((await assign(ctx.admin, c.id, 'nope')).status).toBe(400);
  });

  it('403 for an engineer or the contractor themselves', async () => {
    const ctx = await setup();
    const c = await make(ctx, { userId: ctx.cUser._id });
    expect((await assign(ctx.engineer, c.id, ctx.projA.id)).status).toBe(403);
    expect((await assign(ctx.cUser, c.id, ctx.projA.id)).status).toBe(403);
  });

  it('removes a project, and removing one that is not assigned is harmless', async () => {
    const ctx = await setup();
    const c = await make(ctx, { projectIds: [ctx.projA._id] });
    const res = await unassign(ctx.pm, c.id, ctx.projA.id);
    expect(res.status).toBe(200);
    expect(res.body.contractor.projectIds).toEqual([]);
    expect((await unassign(ctx.pm, c.id, ctx.projA.id)).status).toBe(200);
  });
});
