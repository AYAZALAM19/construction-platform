import request from 'supertest';
import { createApp } from '../src/app';
import { AuditLog } from '../src/modules/audit/auditLog.model';
import { Project } from '../src/modules/project/project.model';
import { Task } from '../src/modules/task/task.model';
import { bearer, makeOrg, makeUser } from './helpers/factories';
import { useTestDb } from './helpers/testDb';

const app = createApp({ clientOrigin: 'http://localhost:3000' });
useTestDb();

type Actor = Parameters<typeof bearer>[0];

async function setup() {
  const orgA = await makeOrg('A');
  const orgB = await makeOrg('B');
  const admin = await makeUser({ orgId: orgA._id, role: 'ORG_ADMIN' });
  const pm = await makeUser({ orgId: orgA._id, role: 'PROJECT_MANAGER' });
  const engineer = await makeUser({ orgId: orgA._id, role: 'SITE_ENGINEER' });
  const contractor = await makeUser({ orgId: orgA._id, role: 'CONTRACTOR' });
  const otherContractor = await makeUser({ orgId: orgA._id, role: 'CONTRACTOR' }); // not in the project
  const outsider = await makeUser({ orgId: orgA._id, role: 'SITE_ENGINEER' }); // not in the project
  const adminB = await makeUser({ orgId: orgB._id, role: 'ORG_ADMIN' });
  const superAdmin = await makeUser({ role: 'SUPER_ADMIN' });

  const project = await Project.create({
    orgId: orgA._id, name: 'P', createdBy: admin._id, members: [engineer._id, contractor._id],
  });
  const otherProject = await Project.create({ orgId: orgA._id, name: 'Other', createdBy: admin._id, members: [engineer._id] });
  const projectB = await Project.create({ orgId: orgB._id, name: 'PB', createdBy: adminB._id, members: [] });
  return { orgA, orgB, admin, pm, engineer, contractor, otherContractor, outsider, adminB, superAdmin, project, otherProject, projectB };
}
type Ctx = Awaited<ReturnType<typeof setup>>;

function mkTask(ctx: Ctx, over: Record<string, unknown> = {}) {
  return Task.create({
    orgId: ctx.orgA._id, projectId: ctx.project._id, title: 'T', createdBy: ctx.admin._id, position: 1000, ...over,
  });
}

const post = (as: Actor, data: Record<string, unknown>) => request(app).post('/api/tasks').set('Authorization', bearer(as)).send(data);
const patch = (as: Actor, id: string, data: Record<string, unknown>) =>
  request(app).patch(`/api/tasks/${id}`).set('Authorization', bearer(as)).send(data);
const get = (as: Actor, url: string) => request(app).get(url).set('Authorization', bearer(as));

describe('POST /api/tasks', () => {
  it.each(['admin', 'pm', 'engineer'] as const)('%s can create a task with sensible defaults', async (who) => {
    const ctx = await setup();
    const res = await post(ctx[who], { projectId: ctx.project.id, title: 'Pour concrete' });
    expect(res.status).toBe(201);
    expect(res.body.task).toMatchObject({
      title: 'Pour concrete', status: 'TODO', priority: 'MEDIUM', version: 0, position: 1000,
      assigneeId: null, dependencies: [], projectId: ctx.project.id, orgId: String(ctx.orgA._id), createdBy: ctx[who].id,
    });
    expect(res.body.task.id).toBeDefined();
  });

  it('puts a new task at the end of the TODO column', async () => {
    const ctx = await setup();
    await mkTask(ctx, { position: 5000 });
    await mkTask(ctx, { status: 'DONE', position: 99000 }); // other column, must not count
    const res = await post(ctx.admin, { projectId: ctx.project.id, title: 'Next' });
    expect(res.body.task.position).toBe(6000);
  });

  it('ignores orgId, createdBy, status, version and position sent in the body', async () => {
    const ctx = await setup();
    const res = await post(ctx.admin, {
      projectId: ctx.project.id, title: 'x', orgId: String(ctx.orgB._id), createdBy: ctx.adminB.id,
      status: 'DONE', version: 50, position: 1,
    });
    expect(res.status).toBe(201);
    expect(res.body.task).toMatchObject({ orgId: String(ctx.orgA._id), createdBy: ctx.admin.id, status: 'TODO', version: 0, position: 1000 });
  });

  it.each(['contractor', 'superAdmin'] as const)('403 for %s', async (who) => {
    const ctx = await setup();
    expect((await post(ctx[who], { projectId: ctx.project.id, title: 'x' })).status).toBe(403);
  });

  it('401 without a token', async () => {
    const ctx = await setup();
    const res = await request(app).post('/api/tasks').send({ projectId: ctx.project.id, title: 'x' });
    expect(res.status).toBe(401);
  });

  it('404 when the project belongs to another org', async () => {
    const ctx = await setup();
    expect((await post(ctx.admin, { projectId: ctx.projectB.id, title: 'x' })).status).toBe(404);
    expect(await Task.countDocuments()).toBe(0);
  });

  it('400 for a malformed projectId (ids are validated by Zod)', async () => {
    const ctx = await setup();
    expect((await post(ctx.admin, { projectId: 'nope', title: 'x' })).status).toBe(400);
  });

  it.each([{ title: '  ' }, { title: undefined }, { priority: 'URGENT' }, { dueDate: 'not-a-date' }])('400 for invalid body %j', async (bad) => {
    const ctx = await setup();
    const res = await post(ctx.admin, { projectId: ctx.project.id, title: 'ok', ...bad });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('400 when projectId is missing', async () => {
    const ctx = await setup();
    expect((await post(ctx.admin, { title: 'x' })).status).toBe(400);
  });

  it('accepts a project member as assignee, rejects a non-member', async () => {
    const ctx = await setup();
    const ok = await post(ctx.admin, { projectId: ctx.project.id, title: 'x', assigneeId: ctx.contractor.id });
    expect(ok.status).toBe(201);
    expect(ok.body.task.assigneeId).toBe(ctx.contractor.id);
    const bad = await post(ctx.admin, { projectId: ctx.project.id, title: 'x', assigneeId: ctx.outsider.id });
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('INVALID_ASSIGNEE');
  });

  it('rejects an assignee from another org', async () => {
    const ctx = await setup();
    const res = await post(ctx.admin, { projectId: ctx.project.id, title: 'x', assigneeId: ctx.adminB.id });
    expect(res.status).toBe(400);
  });

  it('accepts dependencies from the same project', async () => {
    const ctx = await setup();
    const dep = await mkTask(ctx);
    const res = await post(ctx.admin, { projectId: ctx.project.id, title: 'x', dependencies: [dep.id, dep.id] });
    expect(res.status).toBe(201);
    expect(res.body.task.dependencies).toEqual([dep.id]); // duplicates collapsed
  });

  it('rejects a dependency from another project or another org', async () => {
    const ctx = await setup();
    const inOtherProject = await mkTask(ctx, { projectId: ctx.otherProject._id });
    const inOtherOrg = await Task.create({ orgId: ctx.orgB._id, projectId: ctx.projectB._id, title: 'B', createdBy: ctx.adminB._id });
    for (const dep of [inOtherProject, inOtherOrg]) {
      const res = await post(ctx.admin, { projectId: ctx.project.id, title: 'x', dependencies: [dep.id] });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('INVALID_DEPENDENCY');
    }
  });

  it('writes a TASK_CREATED audit entry', async () => {
    const ctx = await setup();
    const res = await post(ctx.engineer, { projectId: ctx.project.id, title: 'x' });
    const log = await AuditLog.findOne({ action: 'TASK_CREATED', resourceId: res.body.task.id });
    expect(String(log!.actorId)).toBe(ctx.engineer.id);
    expect(String(log!.orgId)).toBe(String(ctx.orgA._id));
    expect(log!.resourceType).toBe('Task');
  });
});

describe('GET /api/tasks', () => {
  it('lists the tasks of a project, grouped by status and ordered by position', async () => {
    const ctx = await setup();
    await mkTask(ctx, { title: 'b', position: 2000 });
    await mkTask(ctx, { title: 'a', position: 1000 });
    await mkTask(ctx, { title: 'other project', projectId: ctx.otherProject._id });
    const res = await get(ctx.engineer, `/api/tasks?projectId=${ctx.project.id}`);
    expect(res.status).toBe(200);
    expect(res.body.items.map((t: { title: string }) => t.title)).toEqual(['a', 'b']);
  });

  it('400 without projectId', async () => {
    const ctx = await setup();
    expect((await get(ctx.admin, '/api/tasks')).status).toBe(400);
  });

  it('404 for a project of another org', async () => {
    const ctx = await setup();
    expect((await get(ctx.admin, `/api/tasks?projectId=${ctx.projectB.id}`)).status).toBe(404);
  });

  it('a contractor sees the tasks of a project they are in, and 404 for others', async () => {
    const ctx = await setup();
    await mkTask(ctx);
    const inside = await get(ctx.contractor, `/api/tasks?projectId=${ctx.project.id}`);
    expect(inside.status).toBe(200);
    expect(inside.body.items).toHaveLength(1);
    const outside = await get(ctx.otherContractor, `/api/tasks?projectId=${ctx.project.id}`);
    expect(outside.status).toBe(404);
  });

  it('SUPER_ADMIN can read tasks of any org', async () => {
    const ctx = await setup();
    await mkTask(ctx);
    const res = await get(ctx.superAdmin, `/api/tasks?projectId=${ctx.project.id}`);
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(1);
  });
});

describe('GET /api/tasks/:id', () => {
  it('returns the task', async () => {
    const ctx = await setup();
    const t = await mkTask(ctx);
    const res = await get(ctx.pm, `/api/tasks/${t.id}`);
    expect(res.status).toBe(200);
    expect(res.body.task.id).toBe(t.id);
  });

  it('404 for a task of another org, a malformed id, and an unassigned contractor project', async () => {
    const ctx = await setup();
    const foreign = await Task.create({ orgId: ctx.orgB._id, projectId: ctx.projectB._id, title: 'B', createdBy: ctx.adminB._id });
    const t = await mkTask(ctx);
    expect((await get(ctx.admin, `/api/tasks/${foreign.id}`)).status).toBe(404);
    expect((await get(ctx.admin, '/api/tasks/nope')).status).toBe(404);
    expect((await get(ctx.otherContractor, `/api/tasks/${t.id}`)).status).toBe(404);
  });
});

describe('PATCH /api/tasks/:id (optimistic concurrency)', () => {
  it('updates fields and bumps the version', async () => {
    const ctx = await setup();
    const t = await mkTask(ctx);
    const res = await patch(ctx.engineer, t.id, { version: 0, title: 'New', priority: 'HIGH', dueDate: '2026-07-01' });
    expect(res.status).toBe(200);
    expect(res.body.task).toMatchObject({ title: 'New', priority: 'HIGH', version: 1 });
    expect(res.body.task.dueDate).toMatch(/^2026-07-01/);
  });

  it('400 when version is missing or not a number', async () => {
    const ctx = await setup();
    const t = await mkTask(ctx);
    expect((await patch(ctx.admin, t.id, { title: 'x' })).status).toBe(400);
    expect((await patch(ctx.admin, t.id, { version: 'zero', title: 'x' })).status).toBe(400);
  });

  it('400 when nothing is changed', async () => {
    const ctx = await setup();
    const t = await mkTask(ctx);
    expect((await patch(ctx.admin, t.id, { version: 0 })).status).toBe(400);
  });

  it('409 VERSION_CONFLICT for a stale version, and nothing changes', async () => {
    const ctx = await setup();
    const t = await mkTask(ctx);
    await patch(ctx.admin, t.id, { version: 0, title: 'first' }); // version is now 1
    const res = await patch(ctx.engineer, t.id, { version: 0, title: 'second' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('VERSION_CONFLICT');
    const saved = await Task.findById(t.id);
    expect(saved).toMatchObject({ title: 'first', version: 1 });
  });

  it('two simultaneous PATCHes with the same version: exactly one wins (atomic)', async () => {
    const ctx = await setup();
    const t = await mkTask(ctx);
    const [a, b] = await Promise.all([
      patch(ctx.admin, t.id, { version: 0, title: 'from A' }),
      patch(ctx.engineer, t.id, { version: 0, title: 'from B' }),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    const saved = await Task.findById(t.id);
    expect(saved!.version).toBe(1);
    expect(['from A', 'from B']).toContain(saved!.title);
  });

  it('many simultaneous PATCHes: only one succeeds, version rises by exactly 1', async () => {
    const ctx = await setup();
    const t = await mkTask(ctx);
    const results = await Promise.all(
      Array.from({ length: 8 }, (_, i) => patch(ctx.admin, t.id, { version: 0, title: `try ${i}` })),
    );
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409)).toHaveLength(7);
    expect((await Task.findById(t.id))!.version).toBe(1);
  });

  it('sequential updates with the returned version all succeed', async () => {
    const ctx = await setup();
    const t = await mkTask(ctx);
    const first = await patch(ctx.admin, t.id, { version: 0, title: 'one' });
    const second = await patch(ctx.admin, t.id, { version: first.body.task.version, title: 'two' });
    expect(second.status).toBe(200);
    expect(second.body.task.version).toBe(2);
  });

  it('404 for a task of another org, and it stays unchanged', async () => {
    const ctx = await setup();
    const foreign = await Task.create({ orgId: ctx.orgB._id, projectId: ctx.projectB._id, title: 'B', createdBy: ctx.adminB._id });
    const res = await patch(ctx.admin, foreign.id, { version: 0, title: 'hacked' });
    expect(res.status).toBe(404);
    expect(await Task.findById(foreign.id)).toMatchObject({ title: 'B', version: 0 });
  });

  it('404 for a malformed id and for a project the contractor is not in', async () => {
    const ctx = await setup();
    const t = await mkTask(ctx);
    expect((await patch(ctx.admin, 'nope', { version: 0, title: 'x' })).status).toBe(404);
    expect((await patch(ctx.otherContractor, t.id, { version: 0, status: 'DONE' })).status).toBe(404);
  });

  it('ignores orgId, projectId, createdBy and a forged new version in the body', async () => {
    const ctx = await setup();
    const t = await mkTask(ctx);
    const res = await patch(ctx.admin, t.id, {
      version: 0, title: 'ok', orgId: String(ctx.orgB._id), projectId: ctx.otherProject.id, createdBy: ctx.adminB.id, newVersion: 99,
    });
    expect(res.status).toBe(200);
    const saved = await Task.findById(t.id);
    expect(String(saved!.orgId)).toBe(String(ctx.orgA._id));
    expect(String(saved!.projectId)).toBe(ctx.project.id);
    expect(String(saved!.createdBy)).toBe(ctx.admin.id);
    expect(saved!.version).toBe(1);
  });

  it('can assign, then clear the assignee and the due date with null', async () => {
    const ctx = await setup();
    const t = await mkTask(ctx, { dueDate: new Date('2026-07-01') });
    const assigned = await patch(ctx.admin, t.id, { version: 0, assigneeId: ctx.contractor.id });
    expect(assigned.body.task.assigneeId).toBe(ctx.contractor.id);
    const cleared = await patch(ctx.admin, t.id, { version: 1, assigneeId: null, dueDate: null });
    expect(cleared.status).toBe(200);
    expect(cleared.body.task.assigneeId).toBeNull();
    expect(cleared.body.task.dueDate).toBeUndefined();
  });

  it('400 when the new assignee is not a project member', async () => {
    const ctx = await setup();
    const t = await mkTask(ctx);
    const res = await patch(ctx.admin, t.id, { version: 0, assigneeId: ctx.outsider.id });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_ASSIGNEE');
  });

  it('a failed validation does not bump the version', async () => {
    const ctx = await setup();
    const t = await mkTask(ctx);
    await patch(ctx.admin, t.id, { version: 0, assigneeId: ctx.outsider.id });
    expect((await Task.findById(t.id))!.version).toBe(0);
  });

  it('moves a card: status and position change together', async () => {
    const ctx = await setup();
    const t = await mkTask(ctx);
    const res = await patch(ctx.engineer, t.id, { version: 0, status: 'IN_PROGRESS', position: 1500.5 });
    expect(res.body.task).toMatchObject({ status: 'IN_PROGRESS', position: 1500.5 });
  });

  it('400 for an unknown status', async () => {
    const ctx = await setup();
    const t = await mkTask(ctx);
    expect((await patch(ctx.admin, t.id, { version: 0, status: 'FINISHED' })).status).toBe(400);
  });

  it('writes TASK_STATUS_CHANGED when the status changes, TASK_UPDATED otherwise', async () => {
    const ctx = await setup();
    const t = await mkTask(ctx);
    await patch(ctx.admin, t.id, { version: 0, title: 'renamed' });
    await patch(ctx.admin, t.id, { version: 1, status: 'IN_PROGRESS' });
    const logs = await AuditLog.find({ resourceId: t._id }).sort({ createdAt: 1 });
    expect(logs.map((l) => l.action)).toEqual(['TASK_UPDATED', 'TASK_STATUS_CHANGED']);
    expect(String(logs[0].actorId)).toBe(ctx.admin.id);
    expect(String(logs[0].orgId)).toBe(String(ctx.orgA._id));
  });

  it('writes no audit entry when the update is rejected', async () => {
    const ctx = await setup();
    const t = await mkTask(ctx);
    await patch(ctx.admin, t.id, { version: 7, title: 'stale' });
    expect(await AuditLog.countDocuments({ resourceId: t._id })).toBe(0);
  });

  it('401 without a token and 403 for SUPER_ADMIN', async () => {
    const ctx = await setup();
    const t = await mkTask(ctx);
    expect((await request(app).patch(`/api/tasks/${t.id}`).send({ version: 0, title: 'x' })).status).toBe(401);
    expect((await patch(ctx.superAdmin, t.id, { version: 0, title: 'x' })).status).toBe(403);
  });
});

describe('contractor permissions on PATCH', () => {
  it('can move the status and position of a task assigned to them', async () => {
    const ctx = await setup();
    const t = await mkTask(ctx, { assigneeId: ctx.contractor._id });
    const res = await patch(ctx.contractor, t.id, { version: 0, status: 'IN_PROGRESS', position: 10 });
    expect(res.status).toBe(200);
    expect(res.body.task).toMatchObject({ status: 'IN_PROGRESS', position: 10 });
  });

  it.each([{ title: 'renamed' }, { priority: 'HIGH' }, { assigneeId: null }, { dependencies: [] }, { dueDate: '2026-07-01' }])(
    '403 when a contractor tries to change %j',
    async (change) => {
      const ctx = await setup();
      const t = await mkTask(ctx, { assigneeId: ctx.contractor._id });
      const res = await patch(ctx.contractor, t.id, { version: 0, ...change });
      expect(res.status).toBe(403);
      expect((await Task.findById(t.id))!.version).toBe(0);
    },
  );

  it('403 for a task assigned to someone else or to nobody, even in their own project', async () => {
    const ctx = await setup();
    const someoneElses = await mkTask(ctx, { assigneeId: ctx.engineer._id });
    const unassigned = await mkTask(ctx);
    expect((await patch(ctx.contractor, someoneElses.id, { version: 0, status: 'DONE' })).status).toBe(403);
    expect((await patch(ctx.contractor, unassigned.id, { version: 0, status: 'DONE' })).status).toBe(403);
  });

  it('still obeys the DONE rule', async () => {
    const ctx = await setup();
    const dep = await mkTask(ctx, { title: 'Dig' });
    const t = await mkTask(ctx, { assigneeId: ctx.contractor._id, dependencies: [dep._id] });
    const res = await patch(ctx.contractor, t.id, { version: 0, status: 'DONE' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DEPENDENCIES_NOT_DONE');
  });
});

describe('DONE needs every dependency to be DONE (checked on the server)', () => {
  it('409 DEPENDENCIES_NOT_DONE lists the unfinished dependencies', async () => {
    const ctx = await setup();
    const plumbing = await mkTask(ctx, { title: 'Plumbing', status: 'IN_PROGRESS' });
    const wiring = await mkTask(ctx, { title: 'Wiring', status: 'DONE' });
    const painting = await mkTask(ctx, { title: 'Painting', dependencies: [plumbing._id, wiring._id] });

    const res = await patch(ctx.admin, painting.id, { version: 0, status: 'DONE' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DEPENDENCIES_NOT_DONE');
    expect(res.body.error.message).toContain('Plumbing');
    expect(res.body.error.message).not.toContain('Wiring');
    expect(await Task.findById(painting.id)).toMatchObject({ status: 'TODO', version: 0 });
  });

  it('succeeds once every dependency is DONE', async () => {
    const ctx = await setup();
    const plumbing = await mkTask(ctx, { title: 'Plumbing' });
    const painting = await mkTask(ctx, { title: 'Painting', dependencies: [plumbing._id] });
    await patch(ctx.admin, plumbing.id, { version: 0, status: 'DONE' });
    const res = await patch(ctx.admin, painting.id, { version: 0, status: 'DONE' });
    expect(res.status).toBe(200);
    expect(res.body.task.status).toBe('DONE');
  });

  it('a task without dependencies can go straight to DONE', async () => {
    const ctx = await setup();
    const t = await mkTask(ctx);
    expect((await patch(ctx.admin, t.id, { version: 0, status: 'DONE' })).status).toBe(200);
  });

  it('other statuses are not blocked by unfinished dependencies', async () => {
    const ctx = await setup();
    const dep = await mkTask(ctx);
    const t = await mkTask(ctx, { dependencies: [dep._id] });
    expect((await patch(ctx.admin, t.id, { version: 0, status: 'IN_PROGRESS' })).status).toBe(200);
  });

  it('sets dependencies and DONE in one request: the new dependencies count', async () => {
    const ctx = await setup();
    const dep = await mkTask(ctx, { title: 'Open' });
    const t = await mkTask(ctx);
    const res = await patch(ctx.admin, t.id, { version: 0, status: 'DONE', dependencies: [dep.id] });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DEPENDENCIES_NOT_DONE');
  });

  it('a DONE task cannot get an unfinished dependency', async () => {
    const ctx = await setup();
    const dep = await mkTask(ctx);
    const t = await mkTask(ctx, { status: 'DONE' });
    const res = await patch(ctx.admin, t.id, { version: 0, dependencies: [dep.id] });
    expect(res.status).toBe(409);
  });

  it('moving a DONE task within its column is allowed even if a dependency was reopened later', async () => {
    const ctx = await setup();
    const dep = await mkTask(ctx, { status: 'TODO' });
    const t = await mkTask(ctx, { status: 'DONE', dependencies: [dep._id] });
    expect((await patch(ctx.admin, t.id, { version: 0, position: 5 })).status).toBe(200);
  });
});

describe('dependencies: circular, self and cross-project are rejected', () => {
  it('400 CIRCULAR_DEPENDENCY when a task depends on itself', async () => {
    const ctx = await setup();
    const t = await mkTask(ctx);
    const res = await patch(ctx.admin, t.id, { version: 0, dependencies: [t.id] });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('CIRCULAR_DEPENDENCY');
  });

  it('400 for a two task loop (A -> B, then B -> A)', async () => {
    const ctx = await setup();
    const a = await mkTask(ctx, { title: 'A' });
    const b = await mkTask(ctx, { title: 'B' });
    expect((await patch(ctx.admin, a.id, { version: 0, dependencies: [b.id] })).status).toBe(200);
    const res = await patch(ctx.admin, b.id, { version: 0, dependencies: [a.id] });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('CIRCULAR_DEPENDENCY');
    expect((await Task.findById(b.id))!.dependencies).toHaveLength(0);
  });

  it('400 for a longer loop (A -> B -> C, then C -> A)', async () => {
    const ctx = await setup();
    const a = await mkTask(ctx, { title: 'A' });
    const b = await mkTask(ctx, { title: 'B' });
    const c = await mkTask(ctx, { title: 'C' });
    await patch(ctx.admin, a.id, { version: 0, dependencies: [b.id] });
    await patch(ctx.admin, b.id, { version: 0, dependencies: [c.id] });
    const res = await patch(ctx.admin, c.id, { version: 0, dependencies: [a.id] });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('CIRCULAR_DEPENDENCY');
  });

  it('allows a diamond (D needs B and C, both need A): shared dependencies are not loops', async () => {
    const ctx = await setup();
    const [a, b, c, d] = [await mkTask(ctx), await mkTask(ctx), await mkTask(ctx), await mkTask(ctx)];
    expect((await patch(ctx.admin, b.id, { version: 0, dependencies: [a.id] })).status).toBe(200);
    expect((await patch(ctx.admin, c.id, { version: 0, dependencies: [a.id] })).status).toBe(200);
    expect((await patch(ctx.admin, d.id, { version: 0, dependencies: [b.id, c.id] })).status).toBe(200);
  });

  it('400 INVALID_DEPENDENCY for a task of another project or org', async () => {
    const ctx = await setup();
    const t = await mkTask(ctx);
    const inOtherProject = await mkTask(ctx, { projectId: ctx.otherProject._id });
    const inOtherOrg = await Task.create({ orgId: ctx.orgB._id, projectId: ctx.projectB._id, title: 'B', createdBy: ctx.adminB._id });
    for (const dep of [inOtherProject, inOtherOrg]) {
      const res = await patch(ctx.admin, t.id, { version: 0, dependencies: [dep.id] });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('INVALID_DEPENDENCY');
    }
  });

  it('400 INVALID_DEPENDENCY for an id that does not exist', async () => {
    const ctx = await setup();
    const t = await mkTask(ctx);
    const res = await patch(ctx.admin, t.id, { version: 0, dependencies: ['64b7f0f0f0f0f0f0f0f0f0f0'] });
    expect(res.status).toBe(400);
  });

  it('can clear all dependencies', async () => {
    const ctx = await setup();
    const dep = await mkTask(ctx);
    const t = await mkTask(ctx, { dependencies: [dep._id] });
    const res = await patch(ctx.admin, t.id, { version: 0, dependencies: [] });
    expect(res.status).toBe(200);
    expect(res.body.task.dependencies).toEqual([]);
  });
});
