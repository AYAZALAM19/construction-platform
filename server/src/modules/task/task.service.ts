import { isValidObjectId } from 'mongoose';
import { AppError } from '../../lib/AppError';
import { listPage, searchFilter, sortSpec } from '../../lib/listing';
import type { AuthContext } from '../../lib/roles';
import { createScoped, tenantFilter } from '../../lib/tenant';
import { emitToOrg } from '../../socket/emit';
import { notifyUsers } from '../notification/notification.service';
import { recordAudit } from '../audit/audit.service';
import { findVisibleProject } from '../project/project.service';
import type { CreateTaskInput, ListTasksQuery, UpdateTaskInput } from './task.schema';
import { Task } from './task.model';

const NOT_FOUND = () => new AppError(404, 'NOT_FOUND', 'Not found');

// A contractor may only move cards (status/position) of tasks assigned to them.
const CONTRACTOR_FIELDS = ['status', 'position'];

type ProjectDoc = Awaited<ReturnType<typeof findVisibleProject>>;

function isMember(project: ProjectDoc, userId: string) {
  return project.members.some((memberId) => String(memberId) === userId);
}

// The assignee must work on the project (members are already limited to the same org).
function assertAssignee(project: ProjectDoc, assigneeId: string | null | undefined) {
  if (assigneeId && !isMember(project, assigneeId)) {
    throw new AppError(400, 'INVALID_ASSIGNEE', 'The assignee must be a member of the project');
  }
}

// Dependencies must exist, in the caller's org, in the SAME project.
async function assertDependenciesExist(auth: AuthContext, projectId: string, ids: string[]) {
  if (ids.length === 0) return;
  const found = await Task.countDocuments(tenantFilter(auth, { _id: { $in: ids }, projectId }));
  if (found !== ids.length) {
    throw new AppError(400, 'INVALID_DEPENDENCY', 'Every dependency must be an existing task of the same project');
  }
}

// True if `taskId` can be reached by following dependencies starting from `newDeps`.
// Example: A needs B, B needs C. Making C need A gives C -> A -> B -> C: a loop.
async function createsCycle(auth: AuthContext, projectId: string, taskId: string, newDeps: string[]) {
  const tasks = await Task.find(tenantFilter(auth, { projectId })).select('dependencies');
  const graph = new Map(tasks.map((t) => [String(t._id), t.dependencies.map(String)]));

  const seen = new Set<string>();
  const stack = [...newDeps]; // depth-first search
  while (stack.length > 0) {
    const current = stack.pop()!;
    if (current === taskId) return true; // also catches "depends on itself"
    if (seen.has(current)) continue; // diamonds are fine, we just do not walk them twice
    seen.add(current);
    stack.push(...(graph.get(current) ?? []));
  }
  return false;
}

async function assertDependenciesDone(auth: AuthContext, dependencyIds: string[]) {
  if (dependencyIds.length === 0) return;
  const open = await Task.find(tenantFilter(auth, { _id: { $in: dependencyIds }, status: { $ne: 'DONE' } })).select('title');
  if (open.length > 0) {
    const titles = open.map((t) => t.title).join(', ');
    throw new AppError(409, 'DEPENDENCIES_NOT_DONE', `Finish these tasks first: ${titles}`);
  }
}

// Loads a task and checks the caller may see its project. 404 for anything else.
export async function findVisibleTask(auth: AuthContext, id: string) {
  const task = isValidObjectId(id) ? await Task.findOne(tenantFilter(auth, { _id: id })) : null;
  if (!task) throw NOT_FOUND();
  const project = await findVisibleProject(auth, String(task.projectId)); // contractors: must be a member
  return { task, project };
}

export async function createTask(auth: AuthContext, input: CreateTaskInput) {
  const project = await findVisibleProject(auth, input.projectId);
  assertAssignee(project, input.assigneeId);
  await assertDependenciesExist(auth, input.projectId, input.dependencies ?? []);

  // New cards go to the bottom of the TODO column.
  const last = await Task.findOne(tenantFilter(auth, { projectId: input.projectId, status: 'TODO' })).sort({ position: -1 });
  const position = (last?.position ?? 0) + 1000;

  // createScoped stamps orgId from the token (never from the body).
  const task = await createScoped(Task, auth, {
    ...input,
    status: 'TODO',
    position,
    version: 0,
    createdBy: auth.userId,
  });
  await recordAudit({
    actorId: auth.userId, orgId: auth.orgId, action: 'TASK_CREATED', resourceType: 'Task', resourceId: task._id,
  });
  emitToOrg(auth.orgId, 'task:created', { id: task.id, projectId: input.projectId });
  await notifyUsers(auth.orgId, [input.assigneeId], auth.userId, {
    type: 'TASK_ASSIGNED', message: `You were assigned "${task.title}"`, link: `/projects/${input.projectId}/board`,
  });
  return task;
}

export async function listTasks(auth: AuthContext, query: ListTasksQuery) {
  await findVisibleProject(auth, query.projectId); // 404 if another org, or a contractor not on the project
  const filter = tenantFilter(auth, {
    projectId: query.projectId,
    ...(query.status && { status: query.status }),
    ...(query.priority && { priority: query.priority }),
    ...(query.assigneeId && { assigneeId: query.assigneeId }),
    ...searchFilter(['title'], query.search),
  });
  // Without a sort the Kanban board order is kept: by column, then by position inside the column.
  return listPage(Task, filter, sortSpec(query.sort, query.order, { status: 1, position: 1 }), query);
}

export async function getTask(auth: AuthContext, id: string) {
  return (await findVisibleTask(auth, id)).task;
}

export async function updateTask(auth: AuthContext, id: string, input: UpdateTaskInput) {
  const { version, ...changes } = input;
  const { task, project } = await findVisibleTask(auth, id);
  const projectId = String(task.projectId);

  if (auth.role === 'CONTRACTOR') {
    const onlyAllowed = Object.keys(changes).every((key) => CONTRACTOR_FIELDS.includes(key));
    if (!onlyAllowed || String(task.assigneeId) !== auth.userId) {
      throw new AppError(403, 'FORBIDDEN', 'Contractors can only move tasks assigned to them');
    }
  }

  // A stale client is told right away, before we spend time validating its changes.
  if (task.version !== version) throw staleVersion();

  assertAssignee(project, changes.assigneeId);

  const nextDependencies = changes.dependencies ?? task.dependencies.map(String);
  if (changes.dependencies) {
    await assertDependenciesExist(auth, projectId, changes.dependencies);
    if (await createsCycle(auth, projectId, id, changes.dependencies)) {
      throw new AppError(400, 'CIRCULAR_DEPENDENCY', 'Tasks cannot depend on each other in a loop');
    }
  }

  // The DONE rule: checked when a task becomes DONE, or when a DONE task gets new dependencies.
  const nextStatus = changes.status ?? task.status;
  if (nextStatus === 'DONE' && (changes.status === 'DONE' || changes.dependencies)) {
    await assertDependenciesDone(auth, nextDependencies);
  }

  // ONE atomic step: "update only if the version is still the one the client saw, and add 1".
  // If another request got there first, nothing matches and we know there was a conflict.
  // A null dueDate means "clear it": the field is removed ($unset), so it is simply absent,
  // exactly like on a brand new task. Everything else is a normal $set.
  const { dueDate, ...otherChanges } = changes;
  const update =
    dueDate === null
      ? { $set: otherChanges, $unset: { dueDate: '' as const }, $inc: { version: 1 } }
      : { $set: changes, $inc: { version: 1 } };
  const updated = await Task.findOneAndUpdate(
    tenantFilter(auth, { _id: id, version }),
    update,
    { returnDocument: 'after', runValidators: true },
  );
  if (!updated) {
    // Nothing matched: either the task vanished (404) or somebody changed it meanwhile (409).
    const stillThere = await Task.exists(tenantFilter(auth, { _id: id }));
    throw stillThere ? staleVersion() : NOT_FOUND();
  }

  await recordAudit({
    actorId: auth.userId,
    orgId: auth.orgId,
    action: changes.status && changes.status !== task.status ? 'TASK_STATUS_CHANGED' : 'TASK_UPDATED',
    resourceType: 'Task',
    resourceId: updated._id,
  });
  emitToOrg(auth.orgId, 'task:updated', { id, projectId });
  // Tell the new assignee, but only when the assignee really changed.
  if (changes.assigneeId && changes.assigneeId !== String(task.assigneeId)) {
    await notifyUsers(auth.orgId, [changes.assigneeId], auth.userId, {
      type: 'TASK_ASSIGNED', message: `You were assigned "${updated.title}"`, link: `/projects/${projectId}/board`,
    });
  }
  return updated;
}

function staleVersion() {
  return new AppError(409, 'VERSION_CONFLICT', 'This task was changed by someone else. Reload and try again.');
}
