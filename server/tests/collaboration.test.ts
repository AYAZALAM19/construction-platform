import request from 'supertest';
import { createApp } from '../src/app';
import { Project } from '../src/modules/project/project.model';
import { bearer, makeOrg, makeUser } from './helpers/factories';
import { useTestDb } from './helpers/testDb';

const app = createApp({ clientOrigin: 'http://localhost:3000' });
useTestDb();

async function setup() {
  const orgA = await makeOrg('A');
  const orgB = await makeOrg('B');
  const admin = await makeUser({ orgId: orgA._id, role: 'ORG_ADMIN' });
  const pm = await makeUser({ orgId: orgA._id, role: 'PROJECT_MANAGER' });
  const engineer = await makeUser({ orgId: orgA._id, role: 'SITE_ENGINEER' });
  const engineer2 = await makeUser({ orgId: orgA._id, role: 'SITE_ENGINEER' });
  const contractor = await makeUser({ orgId: orgA._id, role: 'CONTRACTOR' });
  const outsider = await makeUser({ orgId: orgA._id, role: 'CONTRACTOR' }); // not on the project
  const adminB = await makeUser({ orgId: orgB._id, role: 'ORG_ADMIN' });
  const pmB = await makeUser({ orgId: orgB._id, role: 'PROJECT_MANAGER' });
  const project = await Project.create({
    orgId: orgA._id, name: 'Tower', createdBy: admin._id, members: [pm._id, engineer._id, engineer2._id, contractor._id],
  });
  return { orgA, orgB, admin, pm, engineer, engineer2, contractor, outsider, adminB, pmB, project };
}
type Ctx = Awaited<ReturnType<typeof setup>>;
type Actor = Parameters<typeof bearer>[0];

const as = (user: Actor) => ({ Authorization: bearer(user) });
const makeTask = async (ctx: Ctx, data: Record<string, unknown> = {}) =>
  (await request(app).post('/api/tasks').set(as(ctx.pm)).send({ projectId: ctx.project.id, title: 'Pour slab', ...data })).body.task as { id: string };
const comment = (user: Actor, taskId: string, text = 'Looks good') =>
  request(app).post(`/api/tasks/${taskId}/comments`).set(as(user)).send({ text });
const inbox = async (user: Actor, query = '') => (await request(app).get(`/api/notifications${query}`).set(as(user))).body;
const types = (body: { items: { type: string }[] }) => body.items.map((n) => n.type);

describe('task comments', () => {
  it('a member of the project can comment, and the author is shown by name', async () => {
    const ctx = await setup();
    const task = await makeTask(ctx);
    const res = await comment(ctx.engineer, task.id, 'Concrete arrives at 9');
    expect(res.status).toBe(201);
    expect(res.body.comment).toMatchObject({ text: 'Concrete arrives at 9', taskId: task.id, orgId: String(ctx.orgA._id) });
    expect(res.body.comment.author).toMatchObject({ id: ctx.engineer.id, role: 'SITE_ENGINEER' });
  });

  it('lists comments oldest first', async () => {
    const ctx = await setup();
    const task = await makeTask(ctx);
    await comment(ctx.engineer, task.id, 'first');
    await comment(ctx.pm, task.id, 'second');
    const res = await request(app).get(`/api/tasks/${task.id}/comments`).set(as(ctx.admin));
    expect(res.status).toBe(200);
    expect(res.body.items.map((c: { text: string }) => c.text)).toEqual(['first', 'second']);
  });

  it('a contractor assigned to the project can comment', async () => {
    const ctx = await setup();
    const task = await makeTask(ctx);
    expect((await comment(ctx.contractor, task.id)).status).toBe(201);
  });

  it('a contractor who is not on the project, and another organization, get 404', async () => {
    const ctx = await setup();
    const task = await makeTask(ctx);
    expect((await comment(ctx.outsider, task.id)).status).toBe(404);
    expect((await comment(ctx.adminB, task.id)).status).toBe(404);
    expect((await request(app).get(`/api/tasks/${task.id}/comments`).set(as(ctx.outsider))).status).toBe(404);
    expect((await request(app).get(`/api/tasks/${task.id}/comments`).set(as(ctx.adminB))).status).toBe(404);
  });

  it('rejects empty and too long text, and an unknown task', async () => {
    const ctx = await setup();
    const task = await makeTask(ctx);
    expect((await comment(ctx.pm, task.id, '   ')).status).toBe(400);
    expect((await comment(ctx.pm, task.id, 'x'.repeat(2001))).status).toBe(400);
    expect((await comment(ctx.pm, '000000000000000000000000')).status).toBe(404);
  });

  it('the author comes from the token, not from the body', async () => {
    const ctx = await setup();
    const task = await makeTask(ctx);
    const res = await request(app).post(`/api/tasks/${task.id}/comments`).set(as(ctx.engineer))
      .send({ text: 'hi', authorId: ctx.admin.id, orgId: String(ctx.orgB._id) });
    expect(res.body.comment.author.id).toBe(ctx.engineer.id);
    expect(res.body.comment.orgId).toBe(String(ctx.orgA._id));
  });
});

describe('notifications: who gets told what', () => {
  it('assigning a task notifies the assignee, but not when you assign it to yourself', async () => {
    const ctx = await setup();
    await makeTask(ctx, { assigneeId: ctx.engineer.id });
    const body = await inbox(ctx.engineer);
    expect(types(body)).toEqual(['TASK_ASSIGNED']);
    expect(body.items[0].message).toContain('Pour slab');

    await request(app).post('/api/tasks').set(as(ctx.pm)).send({ projectId: ctx.project.id, title: 'Mine', assigneeId: ctx.pm.id });
    expect((await inbox(ctx.pm)).items).toHaveLength(0);
  });

  it('changing the assignee notifies the new person only', async () => {
    const ctx = await setup();
    const task = await makeTask(ctx, { assigneeId: ctx.engineer.id });
    await request(app).patch(`/api/tasks/${task.id}`).set(as(ctx.pm)).send({ version: 0, assigneeId: ctx.engineer2.id });
    expect(types(await inbox(ctx.engineer2))).toEqual(['TASK_ASSIGNED']);
    expect(types(await inbox(ctx.engineer))).toEqual(['TASK_ASSIGNED']); // still only the first one

    // Editing something else does not notify anybody again.
    await request(app).patch(`/api/tasks/${task.id}`).set(as(ctx.pm)).send({ version: 1, title: 'Renamed' });
    expect((await inbox(ctx.engineer2)).items).toHaveLength(1);
  });

  it('a comment notifies the assignee, but not the author of the comment', async () => {
    const ctx = await setup();
    const task = await makeTask(ctx, { assigneeId: ctx.engineer.id });
    await comment(ctx.pm, task.id, 'Please hurry');
    expect(types(await inbox(ctx.engineer))).toEqual(['COMMENT_ADDED', 'TASK_ASSIGNED']);

    await comment(ctx.engineer, task.id, 'On it'); // the assignee comments on their own task
    expect((await inbox(ctx.engineer)).items).toHaveLength(2);
  });

  it('a new approval request notifies admins and project managers of the org, not the requester or engineers', async () => {
    const ctx = await setup();
    await request(app).post('/api/approvals').set(as(ctx.engineer))
      .send({ projectId: ctx.project.id, type: 'MATERIAL', title: 'Cement', amount: 100 });
    expect(types(await inbox(ctx.admin))).toEqual(['APPROVAL_REQUESTED']);
    expect(types(await inbox(ctx.pm))).toEqual(['APPROVAL_REQUESTED']);
    expect((await inbox(ctx.engineer)).items).toHaveLength(0);
    expect((await inbox(ctx.engineer2)).items).toHaveLength(0);
    expect((await inbox(ctx.adminB)).items).toHaveLength(0); // another organization
    expect((await inbox(ctx.pmB)).items).toHaveLength(0);
  });

  it('a decision notifies the requester with the outcome and the reviewer comment', async () => {
    const ctx = await setup();
    const created = await request(app).post('/api/approvals').set(as(ctx.engineer))
      .send({ projectId: ctx.project.id, type: 'MATERIAL', title: 'Cement', amount: 100 });
    await request(app).post(`/api/approvals/${created.body.approval.id}/decision`).set(as(ctx.pm))
      .send({ decision: 'REJECTED', comment: 'Too expensive' });
    const body = await inbox(ctx.engineer);
    expect(types(body)).toEqual(['APPROVAL_DECIDED']);
    expect(body.items[0].message).toMatch(/rejected/i);
  });

  it('being added to a project notifies the new member', async () => {
    const ctx = await setup();
    const newcomer = await makeUser({ orgId: ctx.orgA._id, role: 'SITE_ENGINEER' });
    await request(app).post(`/api/projects/${ctx.project.id}/members`).set(as(ctx.pm)).send({ userId: newcomer.id });
    expect(types(await inbox(newcomer))).toEqual(['PROJECT_MEMBER_ADDED']);
  });
});

describe('notification inbox', () => {
  it('shows only your own notifications, newest first, with an unread count', async () => {
    const ctx = await setup();
    await makeTask(ctx, { title: 'One', assigneeId: ctx.engineer.id });
    await makeTask(ctx, { title: 'Two', assigneeId: ctx.engineer.id });
    const body = await inbox(ctx.engineer);
    expect(body.items.map((n: { message: string }) => n.message)[0]).toContain('Two');
    expect(body.unreadCount).toBe(2);
    expect((await inbox(ctx.engineer2)).items).toHaveLength(0);
    expect((await request(app).get('/api/notifications')).status).toBe(401);
  });

  it('marks one notification as read, and ?unread=true hides read ones', async () => {
    const ctx = await setup();
    await makeTask(ctx, { title: 'One', assigneeId: ctx.engineer.id });
    await makeTask(ctx, { title: 'Two', assigneeId: ctx.engineer.id });
    const first = (await inbox(ctx.engineer)).items[0];
    const res = await request(app).patch(`/api/notifications/${first.id}/read`).set(as(ctx.engineer));
    expect(res.status).toBe(200);
    expect(res.body.notification.readAt).toBeTruthy();

    const unread = await inbox(ctx.engineer, '?unread=true');
    expect(unread.items).toHaveLength(1);
    expect(unread.unreadCount).toBe(1);
  });

  it("you cannot read someone else's notification (404)", async () => {
    const ctx = await setup();
    await makeTask(ctx, { assigneeId: ctx.engineer.id });
    const mine = (await inbox(ctx.engineer)).items[0];
    expect((await request(app).patch(`/api/notifications/${mine.id}/read`).set(as(ctx.engineer2))).status).toBe(404);
    expect((await request(app).patch(`/api/notifications/${mine.id}/read`).set(as(ctx.adminB))).status).toBe(404);
    expect((await inbox(ctx.engineer)).unreadCount).toBe(1);
  });

  it('read-all clears the unread count of the caller only', async () => {
    const ctx = await setup();
    await makeTask(ctx, { title: 'One', assigneeId: ctx.engineer.id });
    await makeTask(ctx, { title: 'Two', assigneeId: ctx.engineer2.id });
    expect((await request(app).post('/api/notifications/read-all').set(as(ctx.engineer))).status).toBe(200);
    expect((await inbox(ctx.engineer)).unreadCount).toBe(0);
    expect((await inbox(ctx.engineer2)).unreadCount).toBe(1);
  });
});
