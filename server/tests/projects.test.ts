import request from 'supertest';
import { createApp } from '../src/app';
import { AuditLog } from '../src/modules/audit/auditLog.model';
import { Project } from '../src/modules/project/project.model';
import { bearer, makeOrg, makeUser } from './helpers/factories';
import { useTestDb } from './helpers/testDb';

const app = createApp({ clientOrigin: 'http://localhost:3000' });
useTestDb();

async function setup() {
  const orgA = await makeOrg('A');
  const orgB = await makeOrg('B');
  return {
    orgA,
    orgB,
    admin: await makeUser({ orgId: orgA._id, role: 'ORG_ADMIN' }),
    pm: await makeUser({ orgId: orgA._id, role: 'PROJECT_MANAGER' }),
    engineer: await makeUser({ orgId: orgA._id, role: 'SITE_ENGINEER' }),
    contractor: await makeUser({ orgId: orgA._id, role: 'CONTRACTOR' }),
    otherContractor: await makeUser({ orgId: orgA._id, role: 'CONTRACTOR' }),
    adminB: await makeUser({ orgId: orgB._id, role: 'ORG_ADMIN' }),
    superAdmin: await makeUser({ role: 'SUPER_ADMIN' }),
  };
}
type Ctx = Awaited<ReturnType<typeof setup>>;

const body = (over = {}) => ({ name: 'Tower One', location: 'Pune', ...over });
const create = (as: Parameters<typeof bearer>[0], data = body()) =>
  request(app).post('/api/projects').set('Authorization', bearer(as)).send(data);

describe('POST /api/projects', () => {
  it.each(['admin', 'pm'] as const)('%s can create a project in their own org', async (who) => {
    const ctx = await setup();
    const res = await create(ctx[who]);
    expect(res.status).toBe(201);
    expect(res.body.project).toMatchObject({ name: 'Tower One', location: 'Pune', status: 'PLANNING', orgId: String(ctx.orgA._id) });
    expect(res.body.project.createdBy).toBe(ctx[who].id);
  });

  it('ignores orgId, createdBy and members sent in the body', async () => {
    const ctx = await setup();
    const res = await create(ctx.admin, body({ orgId: String(ctx.orgB._id), createdBy: ctx.adminB.id, members: [ctx.adminB.id] }));
    expect(res.body.project.orgId).toBe(String(ctx.orgA._id));
    expect(res.body.project.createdBy).toBe(ctx.admin.id);
    expect(res.body.project.members).toEqual([]);
  });

  it.each(['engineer', 'contractor'] as const)('403 for %s', async (who) => {
    const ctx = await setup();
    expect((await create(ctx[who])).status).toBe(403);
  });

  it('403 for SUPER_ADMIN, who has no organization to create in', async () => {
    const ctx = await setup();
    expect((await create(ctx.superAdmin)).status).toBe(403);
  });

  it('400 for an empty name', async () => {
    const ctx = await setup();
    expect((await create(ctx.admin, body({ name: '  ' }))).status).toBe(400);
  });

  it('400 when the end date is before the start date', async () => {
    const ctx = await setup();
    const res = await create(ctx.admin, body({ startDate: '2026-06-10', endDate: '2026-06-01' }));
    expect(res.status).toBe(400);
  });

  it('writes a PROJECT_CREATED audit entry', async () => {
    const ctx = await setup();
    const res = await create(ctx.admin);
    const log = await AuditLog.findOne({ action: 'PROJECT_CREATED', resourceId: res.body.project.id });
    expect(String(log!.actorId)).toBe(ctx.admin.id);
    expect(String(log!.orgId)).toBe(String(ctx.orgA._id));
    expect(log!.resourceType).toBe('Project');
  });
});

describe('GET /api/projects (who sees what)', () => {
  async function withProjects(ctx: Ctx) {
    const mine = await Project.create({ orgId: ctx.orgA._id, name: 'Assigned', createdBy: ctx.admin._id, members: [ctx.contractor._id] });
    const unassigned = await Project.create({ orgId: ctx.orgA._id, name: 'Not assigned', createdBy: ctx.admin._id, status: 'ACTIVE' });
    const foreign = await Project.create({ orgId: ctx.orgB._id, name: 'Other org', createdBy: ctx.adminB._id });
    return { mine, unassigned, foreign };
  }
  const names = (res: request.Response) => res.body.items.map((p: { name: string }) => p.name).sort();

  it('ORG_ADMIN, PROJECT_MANAGER and SITE_ENGINEER see every project of their org, and no other', async () => {
    const ctx = await setup();
    await withProjects(ctx);
    for (const who of ['admin', 'pm', 'engineer'] as const) {
      const res = await request(app).get('/api/projects').set('Authorization', bearer(ctx[who]));
      expect(names(res)).toEqual(['Assigned', 'Not assigned']);
    }
  });

  it('a CONTRACTOR sees only projects they are assigned to', async () => {
    const ctx = await setup();
    await withProjects(ctx);
    const res = await request(app).get('/api/projects').set('Authorization', bearer(ctx.contractor));
    expect(names(res)).toEqual(['Assigned']);
    const none = await request(app).get('/api/projects').set('Authorization', bearer(ctx.otherContractor));
    expect(none.body.items).toEqual([]);
  });

  it('SUPER_ADMIN sees every org', async () => {
    const ctx = await setup();
    await withProjects(ctx);
    const res = await request(app).get('/api/projects').set('Authorization', bearer(ctx.superAdmin));
    expect(names(res)).toEqual(['Assigned', 'Not assigned', 'Other org']);
  });

  it('filters by status', async () => {
    const ctx = await setup();
    await withProjects(ctx);
    const res = await request(app).get('/api/projects?status=ACTIVE').set('Authorization', bearer(ctx.admin));
    expect(names(res)).toEqual(['Not assigned']);
  });

  it('400 for an unknown status filter', async () => {
    const ctx = await setup();
    expect((await request(app).get('/api/projects?status=NOPE').set('Authorization', bearer(ctx.admin))).status).toBe(400);
  });
});

describe('GET /api/projects/:id', () => {
  it('returns the project with member details', async () => {
    const ctx = await setup();
    const p = await Project.create({ orgId: ctx.orgA._id, name: 'P', createdBy: ctx.admin._id, members: [ctx.contractor._id] });
    const res = await request(app).get(`/api/projects/${p.id}`).set('Authorization', bearer(ctx.admin));
    expect(res.status).toBe(200);
    expect(res.body.project.members[0]).toMatchObject({ id: ctx.contractor.id, role: 'CONTRACTOR' });
    expect(res.body.project.members[0].passwordHash).toBeUndefined();
  });

  it('404 (not 403) for a project of another org', async () => {
    const ctx = await setup();
    const foreign = await Project.create({ orgId: ctx.orgB._id, name: 'F', createdBy: ctx.adminB._id });
    const res = await request(app).get(`/api/projects/${foreign.id}`).set('Authorization', bearer(ctx.admin));
    expect(res.status).toBe(404);
  });

  it('404 for a contractor who is not assigned, 200 once assigned', async () => {
    const ctx = await setup();
    const p = await Project.create({ orgId: ctx.orgA._id, name: 'P', createdBy: ctx.admin._id });
    const before = await request(app).get(`/api/projects/${p.id}`).set('Authorization', bearer(ctx.contractor));
    expect(before.status).toBe(404);
    await request(app).post(`/api/projects/${p.id}/members`).set('Authorization', bearer(ctx.admin)).send({ userId: ctx.contractor.id });
    const after = await request(app).get(`/api/projects/${p.id}`).set('Authorization', bearer(ctx.contractor));
    expect(after.status).toBe(200);
  });

  it('404 for a malformed id', async () => {
    const ctx = await setup();
    expect((await request(app).get('/api/projects/nope').set('Authorization', bearer(ctx.admin))).status).toBe(404);
  });
});

describe('PATCH /api/projects/:id', () => {
  it('PROJECT_MANAGER updates fields and an audit entry is written', async () => {
    const ctx = await setup();
    const p = await Project.create({ orgId: ctx.orgA._id, name: 'Old', createdBy: ctx.admin._id });
    const res = await request(app).patch(`/api/projects/${p.id}`).set('Authorization', bearer(ctx.pm)).send({ name: 'New', status: 'ACTIVE' });
    expect(res.status).toBe(200);
    expect(res.body.project).toMatchObject({ name: 'New', status: 'ACTIVE' });
    expect(await AuditLog.countDocuments({ action: 'PROJECT_UPDATED', resourceId: p._id })).toBe(1);
  });

  it('cannot change orgId, createdBy or members through PATCH', async () => {
    const ctx = await setup();
    const p = await Project.create({ orgId: ctx.orgA._id, name: 'P', createdBy: ctx.admin._id });
    await request(app).patch(`/api/projects/${p.id}`).set('Authorization', bearer(ctx.admin))
      .send({ orgId: String(ctx.orgB._id), createdBy: ctx.adminB.id, members: [ctx.contractor.id] });
    const saved = await Project.findById(p.id);
    expect(String(saved!.orgId)).toBe(String(ctx.orgA._id));
    expect(String(saved!.createdBy)).toBe(ctx.admin.id);
    expect(saved!.members).toHaveLength(0);
  });

  it('404 for another org project, and it stays unchanged', async () => {
    const ctx = await setup();
    const foreign = await Project.create({ orgId: ctx.orgB._id, name: 'F', createdBy: ctx.adminB._id });
    const res = await request(app).patch(`/api/projects/${foreign.id}`).set('Authorization', bearer(ctx.admin)).send({ name: 'Hacked' });
    expect(res.status).toBe(404);
    expect((await Project.findById(foreign.id))!.name).toBe('F');
  });

  it('400 when the new end date is before the stored start date', async () => {
    const ctx = await setup();
    const p = await Project.create({ orgId: ctx.orgA._id, name: 'P', createdBy: ctx.admin._id, startDate: new Date('2026-06-10') });
    const res = await request(app).patch(`/api/projects/${p.id}`).set('Authorization', bearer(ctx.admin)).send({ endDate: '2026-06-01' });
    expect(res.status).toBe(400);
  });

  it.each(['engineer', 'contractor'] as const)('403 for %s', async (who) => {
    const ctx = await setup();
    const p = await Project.create({ orgId: ctx.orgA._id, name: 'P', createdBy: ctx.admin._id, members: [ctx.contractor._id] });
    const res = await request(app).patch(`/api/projects/${p.id}`).set('Authorization', bearer(ctx[who])).send({ name: 'x' });
    expect(res.status).toBe(403);
  });
});

describe('project members', () => {
  async function project(ctx: Ctx) {
    return Project.create({ orgId: ctx.orgA._id, name: 'P', createdBy: ctx.admin._id });
  }
  const add = (ctx: Ctx, projectId: string, userId: string, as: Parameters<typeof bearer>[0]) =>
    request(app).post(`/api/projects/${projectId}/members`).set('Authorization', bearer(as)).send({ userId });

  it('adds a member of the same org and audits it', async () => {
    const ctx = await setup();
    const p = await project(ctx);
    const res = await add(ctx, p.id, ctx.engineer.id, ctx.pm);
    expect(res.status).toBe(200);
    expect(res.body.project.members.map((m: { id: string }) => m.id)).toEqual([ctx.engineer.id]);
    expect(await AuditLog.countDocuments({ action: 'PROJECT_MEMBER_ADDED', resourceId: p._id })).toBe(1);
  });

  it('adding the same member twice does not duplicate them', async () => {
    const ctx = await setup();
    const p = await project(ctx);
    await add(ctx, p.id, ctx.engineer.id, ctx.admin);
    const res = await add(ctx, p.id, ctx.engineer.id, ctx.admin);
    expect(res.body.project.members).toHaveLength(1);
  });

  it('404 when the user belongs to another org: members can never cross tenants', async () => {
    const ctx = await setup();
    const p = await project(ctx);
    const res = await add(ctx, p.id, ctx.adminB.id, ctx.admin);
    expect(res.status).toBe(404);
    expect((await Project.findById(p.id))!.members).toHaveLength(0);
  });

  it('400 for a malformed userId', async () => {
    const ctx = await setup();
    const p = await project(ctx);
    expect((await add(ctx, p.id, 'nope', ctx.admin)).status).toBe(400);
  });

  it('403 when an engineer or contractor tries to add a member', async () => {
    const ctx = await setup();
    const p = await project(ctx);
    expect((await add(ctx, p.id, ctx.contractor.id, ctx.engineer)).status).toBe(403);
    expect((await add(ctx, p.id, ctx.contractor.id, ctx.contractor)).status).toBe(403);
  });

  it('removes a member, and the contractor loses access', async () => {
    const ctx = await setup();
    const p = await project(ctx);
    await add(ctx, p.id, ctx.contractor.id, ctx.admin);
    const res = await request(app).delete(`/api/projects/${p.id}/members/${ctx.contractor.id}`).set('Authorization', bearer(ctx.pm));
    expect(res.status).toBe(200);
    expect(res.body.project.members).toEqual([]);
    expect(await AuditLog.countDocuments({ action: 'PROJECT_MEMBER_REMOVED' })).toBe(1);
    const view = await request(app).get(`/api/projects/${p.id}`).set('Authorization', bearer(ctx.contractor));
    expect(view.status).toBe(404);
  });

  it('404 when managing members of another org project', async () => {
    const ctx = await setup();
    const foreign = await Project.create({ orgId: ctx.orgB._id, name: 'F', createdBy: ctx.adminB._id });
    expect((await add(ctx, foreign.id, ctx.engineer.id, ctx.admin)).status).toBe(404);
  });
});
