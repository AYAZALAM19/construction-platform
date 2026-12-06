import type { Types } from 'mongoose';
import request from 'supertest';
import { createApp } from '../src/app';
import { Approval } from '../src/modules/approval/approval.model';
import { AuditLog } from '../src/modules/audit/auditLog.model';
import { Project } from '../src/modules/project/project.model';
import { bearer, makeOrg, makeUser } from './helpers/factories';
import { useTestDb } from './helpers/testDb';

const app = createApp({ clientOrigin: 'http://localhost:3000' });
useTestDb();

type Who = Parameters<typeof bearer>[0];

async function setup() {
  const orgA = await makeOrg('A');
  const orgB = await makeOrg('B');
  const admin = await makeUser({ orgId: orgA._id, role: 'ORG_ADMIN' });
  const pm = await makeUser({ orgId: orgA._id, role: 'PROJECT_MANAGER' });
  const engineer = await makeUser({ orgId: orgA._id, role: 'SITE_ENGINEER' });
  const contractor = await makeUser({ orgId: orgA._id, role: 'CONTRACTOR' });
  const otherContractor = await makeUser({ orgId: orgA._id, role: 'CONTRACTOR' });
  const adminB = await makeUser({ orgId: orgB._id, role: 'ORG_ADMIN' });
  const superAdmin = await makeUser({ role: 'SUPER_ADMIN' });
  const project = await Project.create({
    orgId: orgA._id, name: 'Tower', createdBy: admin._id, members: [contractor._id],
  });
  const foreignProject = await Project.create({ orgId: orgB._id, name: 'Foreign', createdBy: adminB._id });
  return { orgA, orgB, admin, pm, engineer, contractor, otherContractor, adminB, superAdmin, project, foreignProject };
}
type Ctx = Awaited<ReturnType<typeof setup>>;

const body = (ctx: Ctx, over = {}) => ({ projectId: ctx.project.id, type: 'MATERIAL', title: '50 bags cement', amount: 25000, ...over });
const create = (ctx: Ctx, as: Who, over = {}) =>
  request(app).post('/api/approvals').set('Authorization', bearer(as)).send(body(ctx, over));
const decide = (id: string, as: Who, data: object = { decision: 'APPROVED', comment: 'Looks fine' }) =>
  request(app).post(`/api/approvals/${id}/decision`).set('Authorization', bearer(as)).send(data);

// Creates a PENDING approval straight in the database, requested by `by`.
async function pending(
  ctx: Ctx,
  by: { _id: Types.ObjectId },
  over: { status?: 'PENDING' | 'APPROVED' | 'REJECTED'; projectId?: Types.ObjectId } = {},
) {
  return Approval.create({
    orgId: ctx.orgA._id, projectId: ctx.project._id, type: 'MATERIAL', title: 'Cement', requestedBy: by._id, ...over,
  });
}

describe('POST /api/approvals (request)', () => {
  it.each(['admin', 'pm', 'engineer', 'contractor'] as const)('%s can request an approval -> PENDING', async (who) => {
    const ctx = await setup();
    const res = await create(ctx, ctx[who]);
    expect(res.status).toBe(201);
    expect(res.body.approval).toMatchObject({
      title: '50 bags cement', type: 'MATERIAL', amount: 25000, status: 'PENDING', orgId: String(ctx.orgA._id),
    });
    expect(res.body.approval.history).toEqual([]);
    expect(res.body.approval.requestedBy).toMatchObject({ id: ctx[who].id, role: ctx[who].role });
  });

  it('ignores orgId, status, requestedBy and history sent in the body', async () => {
    const ctx = await setup();
    const res = await create(ctx, ctx.engineer, {
      orgId: String(ctx.orgB._id), status: 'APPROVED', requestedBy: ctx.adminB.id,
      history: [{ reviewer: ctx.admin.id, decision: 'APPROVED', comment: 'fake' }],
    });
    expect(res.status).toBe(201);
    expect(res.body.approval.orgId).toBe(String(ctx.orgA._id));
    expect(res.body.approval.status).toBe('PENDING');
    expect(res.body.approval.requestedBy).toMatchObject({ id: ctx.engineer.id });
    expect(res.body.approval.history).toEqual([]);
  });

  it('404 when the project belongs to another org', async () => {
    const ctx = await setup();
    expect((await create(ctx, ctx.admin, { projectId: ctx.foreignProject.id })).status).toBe(404);
  });

  it('404 when a contractor is not assigned to the project', async () => {
    const ctx = await setup();
    expect((await create(ctx, ctx.otherContractor)).status).toBe(404);
  });

  it('403 for SUPER_ADMIN, who has no organization', async () => {
    const ctx = await setup();
    expect((await create(ctx, ctx.superAdmin)).status).toBe(403);
  });

  it('401 without a token', async () => {
    const ctx = await setup();
    expect((await request(app).post('/api/approvals').send(body(ctx))).status).toBe(401);
  });

  it.each([
    ['empty title', { title: '  ' }],
    ['unknown type', { type: 'BRIBE' }],
    ['negative amount', { amount: -5 }],
    ['malformed project id', { projectId: 'nope' }],
  ])('400 for %s', async (_name, over) => {
    const ctx = await setup();
    const res = await create(ctx, ctx.admin, over);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('writes an APPROVAL_REQUESTED audit entry', async () => {
    const ctx = await setup();
    const res = await create(ctx, ctx.engineer);
    const log = await AuditLog.findOne({ action: 'APPROVAL_REQUESTED', resourceId: res.body.approval.id });
    expect(String(log!.actorId)).toBe(ctx.engineer.id);
    expect(String(log!.orgId)).toBe(String(ctx.orgA._id));
    expect(log!.resourceType).toBe('Approval');
  });
});

describe('reading approvals', () => {
  const ids = (res: request.Response) => res.body.items.map((a: { id: string }) => a.id).sort();

  it('ORG_ADMIN, PROJECT_MANAGER and SITE_ENGINEER see every approval of their org and none of another', async () => {
    const ctx = await setup();
    const a = await pending(ctx, ctx.engineer);
    const b = await pending(ctx, ctx.contractor);
    const foreign = await Approval.create({
      orgId: ctx.orgB._id, projectId: ctx.foreignProject._id, type: 'OTHER', title: 'F', requestedBy: ctx.adminB._id,
    });
    for (const who of ['admin', 'pm', 'engineer'] as const) {
      const res = await request(app).get('/api/approvals').set('Authorization', bearer(ctx[who]));
      expect(ids(res)).toEqual([a.id, b.id].sort());
      expect(ids(res)).not.toContain(foreign.id);
    }
  });

  it('a CONTRACTOR sees only the approvals they requested', async () => {
    const ctx = await setup();
    await pending(ctx, ctx.engineer);
    const mine = await pending(ctx, ctx.contractor);
    const res = await request(app).get('/api/approvals').set('Authorization', bearer(ctx.contractor));
    expect(ids(res)).toEqual([mine.id]);
    const none = await request(app).get('/api/approvals').set('Authorization', bearer(ctx.otherContractor));
    expect(none.body.items).toEqual([]);
  });

  it('SUPER_ADMIN sees every org', async () => {
    const ctx = await setup();
    await pending(ctx, ctx.engineer);
    await Approval.create({ orgId: ctx.orgB._id, projectId: ctx.foreignProject._id, type: 'OTHER', title: 'F', requestedBy: ctx.adminB._id });
    const res = await request(app).get('/api/approvals').set('Authorization', bearer(ctx.superAdmin));
    expect(res.body.items).toHaveLength(2);
  });

  it('filters by status and by project', async () => {
    const ctx = await setup();
    const open = await pending(ctx, ctx.engineer);
    await pending(ctx, ctx.engineer, { status: 'APPROVED' });
    const otherProject = await Project.create({ orgId: ctx.orgA._id, name: 'Other', createdBy: ctx.admin._id });
    const elsewhere = await pending(ctx, ctx.engineer, { projectId: otherProject._id });

    const byStatus = await request(app).get('/api/approvals?status=PENDING').set('Authorization', bearer(ctx.admin));
    expect(ids(byStatus)).toEqual([open.id, elsewhere.id].sort());
    const byProject = await request(app).get(`/api/approvals?projectId=${otherProject.id}`).set('Authorization', bearer(ctx.admin));
    expect(ids(byProject)).toEqual([elsewhere.id]);
  });

  it('400 for an unknown status filter', async () => {
    const ctx = await setup();
    expect((await request(app).get('/api/approvals?status=NOPE').set('Authorization', bearer(ctx.admin))).status).toBe(400);
  });

  it('includes readable names for requester, project and reviewers (no password hash)', async () => {
    const ctx = await setup();
    const a = await pending(ctx, ctx.engineer);
    await decide(a.id, ctx.pm);
    const res = await request(app).get(`/api/approvals/${a.id}`).set('Authorization', bearer(ctx.admin));
    expect(res.status).toBe(200);
    expect(res.body.approval.requestedBy).toMatchObject({ id: ctx.engineer.id, name: ctx.engineer.name });
    expect(res.body.approval.projectId).toMatchObject({ id: ctx.project.id, name: 'Tower' });
    expect(res.body.approval.history[0].reviewer).toMatchObject({ id: ctx.pm.id, name: ctx.pm.name, role: 'PROJECT_MANAGER' });
    expect(JSON.stringify(res.body)).not.toContain('passwordHash');
    expect(res.body.approval.history[0].id).toBeUndefined(); // sub-documents carry no stray ids
  });

  it('404 (not 403) for an approval of another org', async () => {
    const ctx = await setup();
    const foreign = await Approval.create({ orgId: ctx.orgB._id, projectId: ctx.foreignProject._id, type: 'OTHER', title: 'F', requestedBy: ctx.adminB._id });
    expect((await request(app).get(`/api/approvals/${foreign.id}`).set('Authorization', bearer(ctx.admin))).status).toBe(404);
  });

  it("404 for a contractor opening somebody else's approval, 200 for their own", async () => {
    const ctx = await setup();
    const others = await pending(ctx, ctx.engineer);
    const mine = await pending(ctx, ctx.contractor);
    expect((await request(app).get(`/api/approvals/${others.id}`).set('Authorization', bearer(ctx.contractor))).status).toBe(404);
    expect((await request(app).get(`/api/approvals/${mine.id}`).set('Authorization', bearer(ctx.contractor))).status).toBe(200);
  });

  it('404 for a malformed id', async () => {
    const ctx = await setup();
    expect((await request(app).get('/api/approvals/nope').set('Authorization', bearer(ctx.admin))).status).toBe(404);
  });
});

describe('POST /api/approvals/:id/decision', () => {
  it('PROJECT_MANAGER approves: status changes and the history stores reviewer, comment and time', async () => {
    const ctx = await setup();
    const a = await pending(ctx, ctx.engineer);
    const before = Date.now();
    const res = await decide(a.id, ctx.pm, { decision: 'APPROVED', comment: 'Within budget' });
    expect(res.status).toBe(200);
    expect(res.body.approval.status).toBe('APPROVED');
    expect(res.body.approval.decidedAt).toBeTruthy();
    expect(res.body.approval.history).toHaveLength(1);
    const entry = res.body.approval.history[0];
    expect(entry).toMatchObject({ decision: 'APPROVED', comment: 'Within budget' });
    expect(entry.reviewer.id).toBe(ctx.pm.id);
    expect(new Date(entry.at).getTime()).toBeGreaterThanOrEqual(before - 1000);
    const saved = await Approval.findById(a.id);
    expect(String(saved!.history[0].reviewer)).toBe(ctx.pm.id);
  });

  it('ORG_ADMIN rejects', async () => {
    const ctx = await setup();
    const a = await pending(ctx, ctx.engineer);
    const res = await decide(a.id, ctx.admin, { decision: 'REJECTED', comment: 'Too expensive' });
    expect(res.status).toBe(200);
    expect(res.body.approval.status).toBe('REJECTED');
  });

  it.each([
    ['APPROVED', 'APPROVAL_APPROVED'],
    ['REJECTED', 'APPROVAL_REJECTED'],
  ] as const)('%s writes a %s audit entry', async (decision, action) => {
    const ctx = await setup();
    const a = await pending(ctx, ctx.engineer);
    await decide(a.id, ctx.admin, { decision, comment: 'ok' });
    const log = await AuditLog.findOne({ action, resourceId: a._id });
    expect(String(log!.actorId)).toBe(ctx.admin.id);
    expect(String(log!.orgId)).toBe(String(ctx.orgA._id));
    expect(log!.resourceType).toBe('Approval');
  });

  it.each([
    ['admin', 'ORG_ADMIN'],
    ['pm', 'PROJECT_MANAGER'],
  ] as const)('the requester can NEVER decide their own request, not even an %s (%s)', async (who, _role) => {
    const ctx = await setup();
    const own = await pending(ctx, ctx[who]);
    const res = await decide(own.id, ctx[who]);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('CANNOT_APPROVE_OWN');
    const saved = await Approval.findById(own.id);
    expect(saved!.status).toBe('PENDING');
    expect(saved!.history).toHaveLength(0);
    expect(await AuditLog.countDocuments({ action: { $in: ['APPROVAL_APPROVED', 'APPROVAL_REJECTED'] } })).toBe(0);
  });

  it('a requester is told CANNOT_APPROVE_OWN even if the request was already decided by someone else', async () => {
    const ctx = await setup();
    const own = await pending(ctx, ctx.admin);
    await decide(own.id, ctx.pm);
    const res = await decide(own.id, ctx.admin);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('CANNOT_APPROVE_OWN');
  });

  it.each(['engineer', 'contractor'] as const)('403 FORBIDDEN for %s, who may not review at all', async (who) => {
    const ctx = await setup();
    const a = await pending(ctx, ctx.admin);
    const res = await decide(a.id, ctx[who]);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    expect((await Approval.findById(a.id))!.status).toBe('PENDING');
  });

  it('403 for SUPER_ADMIN (no organization)', async () => {
    const ctx = await setup();
    const a = await pending(ctx, ctx.engineer);
    expect((await decide(a.id, ctx.superAdmin)).status).toBe(403);
  });

  it('400 when the comment is missing or blank, or the decision is unknown', async () => {
    const ctx = await setup();
    const a = await pending(ctx, ctx.engineer);
    expect((await decide(a.id, ctx.pm, { decision: 'APPROVED' })).status).toBe(400);
    expect((await decide(a.id, ctx.pm, { decision: 'APPROVED', comment: '   ' })).status).toBe(400);
    expect((await decide(a.id, ctx.pm, { decision: 'PENDING', comment: 'x' })).status).toBe(400);
    expect((await decide(a.id, ctx.pm, { decision: 'MAYBE', comment: 'x' })).status).toBe(400);
    expect((await Approval.findById(a.id))!.status).toBe('PENDING');
  });

  it('409 ALREADY_DECIDED when deciding twice; the history keeps only the first decision', async () => {
    const ctx = await setup();
    const a = await pending(ctx, ctx.engineer);
    await decide(a.id, ctx.pm, { decision: 'APPROVED', comment: 'first' });
    const res = await decide(a.id, ctx.admin, { decision: 'REJECTED', comment: 'second' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('ALREADY_DECIDED');
    const saved = await Approval.findById(a.id);
    expect(saved!.status).toBe('APPROVED');
    expect(saved!.history).toHaveLength(1);
    expect(saved!.history[0].comment).toBe('first');
  });

  it('race: two reviewers decide at the same moment -> exactly one 200 and one 409', async () => {
    const ctx = await setup();
    const a = await pending(ctx, ctx.engineer);
    const results = await Promise.all([
      decide(a.id, ctx.admin, { decision: 'APPROVED', comment: 'yes' }),
      decide(a.id, ctx.pm, { decision: 'REJECTED', comment: 'no' }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    const saved = await Approval.findById(a.id);
    expect(saved!.history).toHaveLength(1);
    expect(await AuditLog.countDocuments({ action: { $in: ['APPROVAL_APPROVED', 'APPROVAL_REJECTED'] } })).toBe(1);
  });

  it('404 for an approval of another org, and it stays untouched', async () => {
    const ctx = await setup();
    const a = await pending(ctx, ctx.engineer);
    const res = await decide(a.id, ctx.adminB);
    expect(res.status).toBe(404);
    expect((await Approval.findById(a.id))!.status).toBe('PENDING');
  });

  it('404 for a malformed or unknown id', async () => {
    const ctx = await setup();
    expect((await decide('nope', ctx.admin)).status).toBe(404);
    expect((await decide(String(ctx.orgA._id), ctx.admin)).status).toBe(404);
  });

  it('ignores unknown fields such as status or requestedBy in the decision body', async () => {
    const ctx = await setup();
    const a = await pending(ctx, ctx.engineer);
    const res = await decide(a.id, ctx.pm, { decision: 'REJECTED', comment: 'no', status: 'APPROVED', requestedBy: ctx.pm.id });
    expect(res.status).toBe(200);
    expect(res.body.approval.status).toBe('REJECTED');
    expect(String((await Approval.findById(a.id))!.requestedBy)).toBe(ctx.engineer.id);
  });
});

describe('contractor invoices and milestone sign-off use the same approval flow', () => {
  it.each(['INVOICE', 'MILESTONE'])('a %s request can be created, is PENDING and cannot be approved by its requester', async (type) => {
    const ctx = await setup();
    const created = await create(ctx, ctx.engineer, { type, title: `A ${type}`, amount: 1000 });
    expect(created.status).toBe(201);
    expect(created.body.approval).toMatchObject({ type, status: 'PENDING' });
    expect((await decide(created.body.approval.id, ctx.engineer)).status).toBe(403); // cannot decide your own
  });

  it('a manager can approve an invoice, and it is kept in the history', async () => {
    const ctx = await setup();
    const created = await create(ctx, ctx.engineer, { type: 'INVOICE', title: 'Invoice 17', amount: 5000 });
    const res = await decide(created.body.approval.id, ctx.pm, { decision: 'APPROVED', comment: 'Checked against the work done' });
    expect(res.status).toBe(200);
    expect(res.body.approval.status).toBe('APPROVED');
    expect(res.body.approval.history[0].comment).toBe('Checked against the work done');
  });

  it('an unknown type is still rejected', async () => {
    const ctx = await setup();
    expect((await create(ctx, ctx.engineer, { type: 'LUNCH' })).status).toBe(400);
  });
});
