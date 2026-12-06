import request from 'supertest';
import { createApp } from '../src/app';
import * as emit from '../src/socket/emit';
import { AuditLog } from '../src/modules/audit/auditLog.model';
import { DocumentRecord } from '../src/modules/document/document.model';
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
  const contractor = await makeUser({ orgId: orgA._id, role: 'CONTRACTOR' });
  return {
    orgA,
    orgB,
    admin,
    adminB,
    contractor,
    pm: await makeUser({ orgId: orgA._id, role: 'PROJECT_MANAGER' }),
    engineer: await makeUser({ orgId: orgA._id, role: 'SITE_ENGINEER' }),
    engineer2: await makeUser({ orgId: orgA._id, role: 'SITE_ENGINEER' }),
    superAdmin: await makeUser({ role: 'SUPER_ADMIN' }),
    // the contractor is a member of "assigned" only
    assigned: await Project.create({ orgId: orgA._id, name: 'Assigned', createdBy: admin._id, members: [contractor._id] }),
    other: await Project.create({ orgId: orgA._id, name: 'Other', createdBy: admin._id }),
    foreign: await Project.create({ orgId: orgB._id, name: 'Foreign', createdBy: adminB._id }),
  };
}
type Ctx = Awaited<ReturnType<typeof setup>>;
type Actor = Parameters<typeof bearer>[0];

const body = (ctx: Ctx, over = {}) => ({
  projectId: ctx.assigned.id, name: 'Floor plan', category: 'DRAWING', url: 'https://files.example.com/plan.pdf', ...over,
});
const post = (as: Actor, data: object) => request(app).post('/api/documents').set('Authorization', bearer(as)).send(data);
const make = (ctx: Ctx, over = {}) =>
  DocumentRecord.create({
    orgId: ctx.orgA._id, projectId: ctx.assigned._id, name: 'Doc', category: 'OTHER', url: 'https://x.test/d', uploadedBy: ctx.admin._id, ...over,
  });

describe('POST /api/documents', () => {
  it.each(['admin', 'pm', 'engineer'] as const)('%s adds a document to a visible project', async (who) => {
    const ctx = await setup();
    const res = await post(ctx[who], body(ctx));
    expect(res.status).toBe(201);
    expect(res.body.document).toMatchObject({
      name: 'Floor plan', category: 'DRAWING', projectId: ctx.assigned.id, orgId: String(ctx.orgA._id),
    });
    expect(res.body.document.uploadedBy).toMatchObject({ id: ctx[who].id });
  });

  it('ignores orgId and uploadedBy sent in the body', async () => {
    const ctx = await setup();
    const res = await post(ctx.admin, body(ctx, { orgId: String(ctx.orgB._id), uploadedBy: ctx.adminB.id }));
    expect(res.body.document.orgId).toBe(String(ctx.orgA._id));
    expect(res.body.document.uploadedBy.id).toBe(ctx.admin.id);
  });

  it.each(['contractor', 'superAdmin'] as const)('403 for %s', async (who) => {
    const ctx = await setup();
    expect((await post(ctx[who], body(ctx))).status).toBe(403);
  });

  it('401 without a token', async () => {
    const ctx = await setup();
    expect((await request(app).post('/api/documents').send(body(ctx))).status).toBe(401);
  });

  it('404 when the project belongs to another org', async () => {
    const ctx = await setup();
    expect((await post(ctx.admin, body(ctx, { projectId: ctx.foreign.id }))).status).toBe(404);
    expect(await DocumentRecord.countDocuments()).toBe(0);
  });

  it.each([
    ['malformed projectId', { projectId: 'nope' }],
    ['empty name', { name: '  ' }],
    ['unknown category', { category: 'SECRET' }],
    ['javascript: url', { url: 'javascript:alert(1)' }],
    ['ftp url', { url: 'ftp://files.test/a.pdf' }],
    ['not a url', { url: 'plans/a.pdf' }],
  ])('400 for %s', async (_label, over) => {
    const ctx = await setup();
    expect((await post(ctx.admin, body(ctx, over))).status).toBe(400);
  });

  it('accepts http links too', async () => {
    const ctx = await setup();
    expect((await post(ctx.admin, body(ctx, { url: 'http://intranet.local/a.pdf' }))).status).toBe(201);
  });

  it('writes a DOCUMENT_CREATED audit entry and emits document:created', async () => {
    const ctx = await setup();
    const spy = jest.spyOn(emit, 'emitToOrg').mockImplementation(() => undefined);
    const res = await post(ctx.engineer, body(ctx));
    const log = await AuditLog.findOne({ action: 'DOCUMENT_CREATED', resourceId: res.body.document.id });
    expect(String(log!.actorId)).toBe(ctx.engineer.id);
    expect(String(log!.orgId)).toBe(String(ctx.orgA._id));
    expect(log!.resourceType).toBe('Document');
    expect(spy).toHaveBeenCalledWith(String(ctx.orgA._id), 'document:created', { id: res.body.document.id, projectId: ctx.assigned.id });
    spy.mockRestore();
  });
});

describe('GET /api/documents', () => {
  const names = (res: request.Response) => res.body.items.map((d: { name: string }) => d.name).sort();
  const list = (as: Actor, query = '') => request(app).get(`/api/documents${query}`).set('Authorization', bearer(as));

  it('lists one project documents with ?projectId=', async () => {
    const ctx = await setup();
    await make(ctx, { name: 'In assigned' });
    await make(ctx, { name: 'In other', projectId: ctx.other._id });
    const res = await list(ctx.admin, `?projectId=${ctx.assigned.id}`);
    expect(names(res)).toEqual(['In assigned']);
  });

  it('without projectId, org users see every document of their org and no other', async () => {
    const ctx = await setup();
    await make(ctx, { name: 'A1' });
    await make(ctx, { name: 'A2', projectId: ctx.other._id });
    await DocumentRecord.create({ orgId: ctx.orgB._id, projectId: ctx.foreign._id, name: 'B1', category: 'OTHER', url: 'https://x.test', uploadedBy: ctx.adminB._id });
    for (const who of ['admin', 'pm', 'engineer'] as const) expect(names(await list(ctx[who]))).toEqual(['A1', 'A2']);
  });

  it('a CONTRACTOR sees only documents of projects they are a member of', async () => {
    const ctx = await setup();
    await make(ctx, { name: 'Visible' });
    await make(ctx, { name: 'Hidden', projectId: ctx.other._id });
    expect(names(await list(ctx.contractor))).toEqual(['Visible']);
  });

  it('a CONTRACTOR asking for a project they are not in gets 404', async () => {
    const ctx = await setup();
    expect((await list(ctx.contractor, `?projectId=${ctx.other.id}`)).status).toBe(404);
  });

  it('404 when asking for the documents of another org project', async () => {
    const ctx = await setup();
    expect((await list(ctx.admin, `?projectId=${ctx.foreign.id}`)).status).toBe(404);
  });

  it('400 for a malformed projectId filter', async () => {
    const ctx = await setup();
    expect((await list(ctx.admin, '?projectId=nope')).status).toBe(400);
  });

  it('SUPER_ADMIN reads every org', async () => {
    const ctx = await setup();
    await make(ctx, { name: 'A1' });
    await DocumentRecord.create({ orgId: ctx.orgB._id, projectId: ctx.foreign._id, name: 'B1', category: 'OTHER', url: 'https://x.test', uploadedBy: ctx.adminB._id });
    expect(names(await list(ctx.superAdmin))).toEqual(['A1', 'B1']);
  });

  it('shows who uploaded each document (name only)', async () => {
    const ctx = await setup();
    await make(ctx, { uploadedBy: ctx.engineer._id });
    const res = await list(ctx.admin);
    expect(res.body.items[0].uploadedBy).toMatchObject({ id: ctx.engineer.id, name: ctx.engineer.name });
    expect(res.body.items[0].uploadedBy.email).toBeUndefined();
  });
});

describe('GET /api/documents/:id', () => {
  const get = (as: Actor, id: string) => request(app).get(`/api/documents/${id}`).set('Authorization', bearer(as));

  it('returns the document', async () => {
    const ctx = await setup();
    const d = await make(ctx);
    const res = await get(ctx.engineer, d.id);
    expect(res.status).toBe(200);
    expect(res.body.document.id).toBe(d.id);
  });

  it('404 (not 403) for a document of another org', async () => {
    const ctx = await setup();
    const foreign = await DocumentRecord.create({ orgId: ctx.orgB._id, projectId: ctx.foreign._id, name: 'B1', category: 'OTHER', url: 'https://x.test', uploadedBy: ctx.adminB._id });
    expect((await get(ctx.admin, foreign.id)).status).toBe(404);
  });

  it('404 for a contractor on an unassigned project, 200 on an assigned one', async () => {
    const ctx = await setup();
    const hidden = await make(ctx, { projectId: ctx.other._id });
    const shown = await make(ctx);
    expect((await get(ctx.contractor, hidden.id)).status).toBe(404);
    expect((await get(ctx.contractor, shown.id)).status).toBe(200);
  });

  it('404 for a malformed id', async () => {
    const ctx = await setup();
    expect((await get(ctx.admin, 'nope')).status).toBe(404);
  });
});

describe('DELETE /api/documents/:id', () => {
  const del = (as: Actor, id: string) => request(app).delete(`/api/documents/${id}`).set('Authorization', bearer(as));

  it.each(['admin', 'pm'] as const)('%s can delete any document of their org (with audit and socket event)', async (who) => {
    const ctx = await setup();
    const d = await make(ctx, { uploadedBy: ctx.engineer._id });
    const spy = jest.spyOn(emit, 'emitToOrg').mockImplementation(() => undefined);
    const res = await del(ctx[who], d.id);
    expect(res.status).toBe(200);
    expect(await DocumentRecord.countDocuments()).toBe(0);
    const log = await AuditLog.findOne({ action: 'DOCUMENT_DELETED', resourceId: d._id });
    expect(String(log!.actorId)).toBe(ctx[who].id);
    expect(spy).toHaveBeenCalledWith(String(ctx.orgA._id), 'document:deleted', { id: d.id, projectId: ctx.assigned.id });
    spy.mockRestore();
  });

  it('the uploader can delete their own document', async () => {
    const ctx = await setup();
    const d = await make(ctx, { uploadedBy: ctx.engineer._id });
    expect((await del(ctx.engineer, d.id)).status).toBe(200);
  });

  it("an engineer cannot delete somebody else's document (403)", async () => {
    const ctx = await setup();
    const d = await make(ctx, { uploadedBy: ctx.engineer._id });
    expect((await del(ctx.engineer2, d.id)).status).toBe(403);
    expect(await DocumentRecord.countDocuments()).toBe(1);
  });

  it('a contractor who can see the document still cannot delete it (403)', async () => {
    const ctx = await setup();
    const d = await make(ctx);
    expect((await del(ctx.contractor, d.id)).status).toBe(403);
  });

  it('SUPER_ADMIN is read-only (403)', async () => {
    const ctx = await setup();
    const d = await make(ctx);
    expect((await del(ctx.superAdmin, d.id)).status).toBe(403);
  });

  it('404 for another org document and for a contractor on an unassigned project', async () => {
    const ctx = await setup();
    const foreign = await DocumentRecord.create({ orgId: ctx.orgB._id, projectId: ctx.foreign._id, name: 'B1', category: 'OTHER', url: 'https://x.test', uploadedBy: ctx.adminB._id });
    const hidden = await make(ctx, { projectId: ctx.other._id });
    expect((await del(ctx.admin, foreign.id)).status).toBe(404);
    expect((await del(ctx.contractor, hidden.id)).status).toBe(404);
    expect(await DocumentRecord.countDocuments()).toBe(2);
  });
});
