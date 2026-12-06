import { isValidObjectId } from 'mongoose';
import { AppError } from '../../lib/AppError';
import type { AuthContext } from '../../lib/roles';
import { listPage, searchFilter, sortSpec } from '../../lib/listing';
import { createScoped, findByIdScoped, tenantFilter } from '../../lib/tenant';
import { emitToOrg } from '../../socket/emit';
import { notifyUsers } from '../notification/notification.service';
import { recordAudit } from '../audit/audit.service';
import { User } from '../user/user.model';
import type { CreateMilestoneInput, CreateProjectInput, ListProjectsQuery, UpdateMilestoneInput, UpdateProjectInput } from './project.schema';
import { Project } from './project.model';

// Same as tenantFilter, plus: a CONTRACTOR only sees projects they are assigned to.
// Other modules (tasks, inventory ...) reuse this to find the project they belong to.
export function visibleProjectFilter(auth: AuthContext, filter: Record<string, unknown> = {}) {
  const scoped = tenantFilter(auth, filter);
  return auth.role === 'CONTRACTOR' ? { ...scoped, members: auth.userId } : scoped;
}

// 404 when it does not exist, belongs to another org, or the contractor is not assigned.
export async function findVisibleProject(auth: AuthContext, id: string) {
  const project = isValidObjectId(id) ? await Project.findOne(visibleProjectFilter(auth, { _id: id })) : null;
  if (!project) throw new AppError(404, 'NOT_FOUND', 'Not found');
  return project;
}

const MEMBER_FIELDS = 'name email role';

export async function createProject(auth: AuthContext, input: CreateProjectInput) {
  const project = await createScoped(Project, auth, { ...input, createdBy: auth.userId });
  await recordAudit({
    actorId: auth.userId, orgId: auth.orgId, action: 'PROJECT_CREATED', resourceType: 'Project', resourceId: project._id,
  });
  emitToOrg(auth.orgId, 'project:created', { id: project.id });
  return project;
}

export function listProjects(auth: AuthContext, query: ListProjectsQuery) {
  const filter = visibleProjectFilter(auth, { ...(query.status && { status: query.status }), ...searchFilter(['name', 'location'], query.search) });
  return listPage(Project, filter, sortSpec(query.sort, query.order, { createdAt: -1, _id: -1 }), query);
}

export async function getProject(auth: AuthContext, id: string) {
  const project = await findVisibleProject(auth, id);
  return project.populate('members', MEMBER_FIELDS);
}

export async function updateProject(auth: AuthContext, id: string, input: UpdateProjectInput) {
  const project = await findVisibleProject(auth, id);

  // The new dates may only be half of the pair, so check them against the stored ones.
  const start = input.startDate ?? project.startDate;
  const end = input.endDate ?? project.endDate;
  if (start && end && end < start) {
    throw new AppError(400, 'VALIDATION_ERROR', 'endDate: endDate must not be before startDate');
  }

  project.set(input);
  await project.save();
  await recordAudit({
    actorId: auth.userId, orgId: auth.orgId, action: 'PROJECT_UPDATED', resourceType: 'Project', resourceId: project._id,
  });
  emitToOrg(auth.orgId, 'project:updated', { id: project.id });
  return project.populate('members', MEMBER_FIELDS);
}

export async function addMember(auth: AuthContext, projectId: string, userId: string) {
  const project = await findVisibleProject(auth, projectId);
  // Looked up through the tenant helper: a user of another org is "not found".
  const user = await findByIdScoped(User, auth, userId);

  // One atomic MongoDB update. $addToSet adds only if missing, so adding twice does nothing,
  // and two admins adding different people at once cannot overwrite each other.
  const updated = await Project.findByIdAndUpdate(project._id, { $addToSet: { members: user._id } }, { returnDocument: 'after' });
  await recordAudit({
    actorId: auth.userId, orgId: auth.orgId, action: 'PROJECT_MEMBER_ADDED', resourceType: 'Project', resourceId: project._id,
  });
  emitToOrg(auth.orgId, 'project:updated', { id: project.id });
  await notifyUsers(auth.orgId, [userId], auth.userId, {
    type: 'PROJECT_MEMBER_ADDED', message: `You were added to "${project.name}"`, link: `/projects/${project.id}`,
  });
  return updated!.populate('members', MEMBER_FIELDS);
}

export async function removeMember(auth: AuthContext, projectId: string, userId: string) {
  const project = await findVisibleProject(auth, projectId);
  const updated = await Project.findByIdAndUpdate(project._id, { $pull: { members: userId } }, { returnDocument: 'after' });
  await recordAudit({
    actorId: auth.userId, orgId: auth.orgId, action: 'PROJECT_MEMBER_REMOVED', resourceType: 'Project', resourceId: project._id,
  });
  emitToOrg(auth.orgId, 'project:updated', { id: project.id });
  return updated!.populate('members', MEMBER_FIELDS);
}

// ---------- milestones ----------
export async function addMilestone(auth: AuthContext, projectId: string, input: CreateMilestoneInput) {
  const project = await findVisibleProject(auth, projectId);
  // $push is one atomic update, so two managers adding milestones at once both succeed.
  const updated = await Project.findByIdAndUpdate(project._id, { $push: { milestones: input } }, { returnDocument: 'after', runValidators: true });
  await recordAudit({
    actorId: auth.userId, orgId: auth.orgId, action: 'MILESTONE_ADDED', resourceType: 'Project', resourceId: project._id,
  });
  emitToOrg(auth.orgId, 'project:updated', { id: project.id });
  return updated!.populate('members', MEMBER_FIELDS);
}

export async function updateMilestone(auth: AuthContext, projectId: string, milestoneId: string, input: UpdateMilestoneInput) {
  const project = await findVisibleProject(auth, projectId);
  const milestone = isValidObjectId(milestoneId) ? project.milestones.id(milestoneId) : null;
  if (!milestone) throw new AppError(404, 'NOT_FOUND', 'Not found');

  const wasCompleted = milestone.status === 'COMPLETED';
  milestone.set(input);
  // completedAt follows the status: set when it becomes COMPLETED, cleared when it is reopened.
  if (input.status === 'COMPLETED' && !wasCompleted) milestone.completedAt = new Date();
  if (input.status === 'PENDING') milestone.completedAt = undefined;

  await project.save();
  await recordAudit({
    actorId: auth.userId, orgId: auth.orgId, action: 'MILESTONE_UPDATED', resourceType: 'Project', resourceId: project._id,
  });
  emitToOrg(auth.orgId, 'project:updated', { id: project.id });
  return project.populate('members', MEMBER_FIELDS);
}
