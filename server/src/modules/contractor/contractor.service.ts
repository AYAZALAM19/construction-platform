import { isValidObjectId } from 'mongoose';
import { AppError } from '../../lib/AppError';
import type { AuthContext } from '../../lib/roles';
import { createScoped, findByIdScoped, tenantFilter } from '../../lib/tenant';
import { emitToOrg } from '../../socket/emit';
import { recordAudit } from '../audit/audit.service';
import { findVisibleProject } from '../project/project.service';
import { User } from '../user/user.model';
import type { CreateContractorInput, UpdateContractorInput } from './contractor.schema';
import { listPage, searchFilter, sortSpec } from '../../lib/listing';
import { Contractor } from './contractor.model';
import type { ListContractorsQuery } from './contractor.schema';

// Same idea as visibleProjectFilter: tenant filter, plus a CONTRACTOR user only sees
// the contractor record that is linked to them.
export function visibleContractorFilter(auth: AuthContext, filter: Record<string, unknown> = {}) {
  const scoped = tenantFilter(auth, filter);
  return auth.role === 'CONTRACTOR' ? { ...scoped, userId: auth.userId } : scoped;
}

// 404 when missing, owned by another org, or (for a contractor user) not linked to them.
async function findVisibleContractor(auth: AuthContext, id: string) {
  const contractor = isValidObjectId(id) ? await Contractor.findOne(visibleContractorFilter(auth, { _id: id })) : null;
  if (!contractor) throw new AppError(404, 'NOT_FOUND', 'Not found');
  return contractor;
}

// The linked user must be in the same org (tenant helper -> 404 otherwise) and have the CONTRACTOR role.
async function assertLinkableUser(auth: AuthContext, userId: string) {
  const user = await findByIdScoped(User, auth, userId);
  if (user.role !== 'CONTRACTOR') {
    throw new AppError(400, 'INVALID_USER', 'Only a user with the CONTRACTOR role can be linked');
  }
}

async function audit(auth: AuthContext, action: 'CONTRACTOR_CREATED' | 'CONTRACTOR_UPDATED', contractor: { _id: unknown; id: string }) {
  await recordAudit({
    actorId: auth.userId, orgId: auth.orgId, action, resourceType: 'Contractor', resourceId: contractor._id as never,
  });
  emitToOrg(auth.orgId, 'contractor:updated', { id: contractor.id });
}

export async function createContractor(auth: AuthContext, input: CreateContractorInput) {
  if (input.userId) await assertLinkableUser(auth, input.userId);
  const contractor = await createScoped(Contractor, auth, { ...input, createdBy: auth.userId });
  await audit(auth, 'CONTRACTOR_CREATED', contractor);
  return contractor;
}

export function listContractors(auth: AuthContext, query: ListContractorsQuery) {
  const filter = visibleContractorFilter(auth, {
    ...(query.trade && { trade: query.trade }),
    ...(query.active !== undefined && { isActive: query.active }),
    ...searchFilter(['name', 'trade', 'contactName'], query.search),
  });
  return listPage(Contractor, filter, sortSpec(query.sort, query.order, { createdAt: -1, _id: -1 }), query);
}

export function getContractor(auth: AuthContext, id: string) {
  return findVisibleContractor(auth, id);
}

export async function updateContractor(auth: AuthContext, id: string, input: UpdateContractorInput) {
  const contractor = await findVisibleContractor(auth, id);
  if (input.userId) await assertLinkableUser(auth, input.userId);
  contractor.set(input);
  await contractor.save();
  await audit(auth, 'CONTRACTOR_UPDATED', contractor);
  return contractor;
}

export async function assignProject(auth: AuthContext, id: string, projectId: string) {
  const contractor = await findVisibleContractor(auth, id);
  // Through the project visibility helper: a project of another org is "not found".
  const project = await findVisibleProject(auth, projectId);
  // Atomic: adding the same project twice does nothing, and parallel changes cannot overwrite each other.
  const updated = await Contractor.findByIdAndUpdate(contractor._id, { $addToSet: { projectIds: project._id } }, { returnDocument: 'after' });
  await audit(auth, 'CONTRACTOR_UPDATED', contractor);
  return updated!;
}

export async function unassignProject(auth: AuthContext, id: string, projectId: string) {
  const contractor = await findVisibleContractor(auth, id);
  const updated = await Contractor.findByIdAndUpdate(contractor._id, { $pull: { projectIds: projectId } }, { returnDocument: 'after' });
  await audit(auth, 'CONTRACTOR_UPDATED', contractor);
  return updated!;
}
