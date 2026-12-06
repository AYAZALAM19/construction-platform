import { isValidObjectId } from 'mongoose';
import { AppError } from '../../lib/AppError';
import type { AuthContext } from '../../lib/roles';
import { createScoped, tenantFilter } from '../../lib/tenant';
import { emitToOrg } from '../../socket/emit';
import { notifyUsers } from '../notification/notification.service';
import { User } from '../user/user.model';
import { recordAudit } from '../audit/audit.service';
import { findVisibleProject } from '../project/project.service';
import type { CreateApprovalInput, DecisionInput, ListApprovalsQuery } from './approval.schema';
import { Approval } from './approval.model';

// Same as tenantFilter, plus: a CONTRACTOR only sees the approvals they requested themselves.
function visibleFilter(auth: AuthContext, filter: Record<string, unknown> = {}) {
  const scoped = tenantFilter(auth, filter);
  return auth.role === 'CONTRACTOR' ? { ...scoped, requestedBy: auth.userId } : scoped;
}

// Fills in names so the UI can show "Sana requested this on Tower One" without extra calls.
function withNames<T extends { populate: (path: string, select: string) => T }>(query: T) {
  return query.populate('requestedBy', 'name role').populate('projectId', 'name').populate('history.reviewer', 'name role');
}

export async function createApproval(auth: AuthContext, input: CreateApprovalInput) {
  // The project must be one this user can see (same org, and assigned if they are a contractor).
  await findVisibleProject(auth, input.projectId);

  const approval = await createScoped(Approval, auth, { ...input, status: 'PENDING', requestedBy: auth.userId });
  await recordAudit({
    actorId: auth.userId, orgId: auth.orgId, action: 'APPROVAL_REQUESTED', resourceType: 'Approval', resourceId: approval._id,
  });
  emitToOrg(auth.orgId, 'approval:created', { id: approval.id, projectId: input.projectId });
  // The people who can decide it (admins and project managers of this org) are told.
  const reviewers = await User.find({ orgId: auth.orgId, role: { $in: ['ORG_ADMIN', 'PROJECT_MANAGER'] }, isActive: true }).select('_id');
  await notifyUsers(auth.orgId, reviewers.map((u) => String(u._id)), auth.userId, {
    type: 'APPROVAL_REQUESTED', message: `New approval request: "${input.title}"`, link: '/approvals',
  });
  return getApproval(auth, approval.id);
}

export function listApprovals(auth: AuthContext, query: ListApprovalsQuery) {
  const filter: Record<string, unknown> = {};
  if (query.status) filter.status = query.status;
  if (query.projectId) filter.projectId = query.projectId;
  return withNames(Approval.find(visibleFilter(auth, filter)).sort({ createdAt: -1 }));
}

export async function getApproval(auth: AuthContext, id: string) {
  const approval = isValidObjectId(id) ? await withNames(Approval.findOne(visibleFilter(auth, { _id: id }))) : null;
  if (!approval) throw new AppError(404, 'NOT_FOUND', 'Not found');
  return approval;
}

// The whole decision is ONE conditional update, so two reviewers deciding at the same moment
// cannot both win: only a request that is still PENDING (and not the reviewer's own) matches.
export async function decideApproval(auth: AuthContext, id: string, input: DecisionInput) {
  if (!isValidObjectId(id)) throw new AppError(404, 'NOT_FOUND', 'Not found');

  const now = new Date();
  const updated = await Approval.findOneAndUpdate(
    tenantFilter(auth, { _id: id, status: 'PENDING', requestedBy: { $ne: auth.userId } }),
    {
      $set: { status: input.decision, decidedAt: now },
      $push: { history: { reviewer: auth.userId, decision: input.decision, comment: input.comment, at: now } },
    },
    { returnDocument: 'after' },
  );

  if (!updated) {
    // Nothing matched. Find out why, so the caller gets the right error.
    const existing = await Approval.findOne(tenantFilter(auth, { _id: id }));
    if (!existing) throw new AppError(404, 'NOT_FOUND', 'Not found');
    if (String(existing.requestedBy) === auth.userId) {
      throw new AppError(403, 'CANNOT_APPROVE_OWN', 'You cannot decide your own request');
    }
    throw new AppError(409, 'ALREADY_DECIDED', 'This request has already been decided');
  }

  await recordAudit({
    actorId: auth.userId,
    orgId: auth.orgId,
    action: input.decision === 'APPROVED' ? 'APPROVAL_APPROVED' : 'APPROVAL_REJECTED',
    resourceType: 'Approval',
    resourceId: updated._id,
  });
  emitToOrg(auth.orgId, 'approval:updated', { id: updated.id, projectId: String(updated.projectId) });
  await notifyUsers(auth.orgId, [String(updated.requestedBy)], auth.userId, {
    type: 'APPROVAL_DECIDED',
    message: `Your request "${updated.title}" was ${input.decision === 'APPROVED' ? 'approved' : 'rejected'}: ${input.comment}`,
    link: '/approvals',
  });
  return getApproval(auth, id);
}
