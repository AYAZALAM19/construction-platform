import { isValidObjectId } from 'mongoose';
import mongoose from 'mongoose';
import { AppError } from '../../lib/AppError';
import type { AuthContext } from '../../lib/roles';
import { recordAudit } from '../audit/audit.service';
import { insertUser } from '../user/user.service';
import type { CreateOrganizationInput } from './organization.schema';
import { Organization } from './organization.model';

// Organization + first admin + audit entries are saved in ONE transaction:
// if any step fails (for example a duplicate email) nothing is saved.
export async function createOrganization(auth: AuthContext, input: CreateOrganizationInput) {
  const session = await mongoose.startSession();
  try {
    let result!: { organization: InstanceType<typeof Organization>; admin: Awaited<ReturnType<typeof insertUser>> };
    await session.withTransaction(async () => {
      const [organization] = await Organization.create([{ name: input.name }], { session });
      const orgId = organization.id as string;
      const admin = await insertUser({ ...input.admin, orgId, role: 'ORG_ADMIN' }, session);

      const base = { actorId: auth.userId, orgId };
      await recordAudit({ ...base, action: 'ORGANIZATION_CREATED', resourceType: 'Organization', resourceId: organization._id }, session);
      await recordAudit({ ...base, action: 'USER_CREATED', resourceType: 'User', resourceId: admin._id }, session);
      result = { organization, admin };
    });
    return result;
  } finally {
    await session.endSession();
  }
}

// The organization itself is the tenant, so we filter on its _id instead of orgId.
export function listOrganizations(auth: AuthContext) {
  const filter = auth.role === 'SUPER_ADMIN' ? {} : { _id: auth.orgId };
  return Organization.find(filter).sort({ createdAt: 1 });
}

export async function getOrganization(auth: AuthContext, id: string) {
  const allowed = auth.role === 'SUPER_ADMIN' || id === auth.orgId;
  const organization = allowed && isValidObjectId(id) ? await Organization.findById(id) : null;
  if (!organization) throw new AppError(404, 'NOT_FOUND', 'Not found');
  return organization;
}
