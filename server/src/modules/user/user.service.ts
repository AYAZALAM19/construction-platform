import { hash } from 'bcryptjs';
import type { ClientSession } from 'mongoose';
import { AppError } from '../../lib/AppError';
import type { AuthContext, Role } from '../../lib/roles';
import { findByIdScoped, findScoped } from '../../lib/tenant';
import { emitToOrg } from '../../socket/emit';
import { recordAudit } from '../audit/audit.service';
import type { CreateUserInput, UpdateUserInput } from './user.schema';
import { User } from './user.model';

const HASH_ROUNDS = 10;

// Shared by "create user" and "create organization" (which creates its first admin).
export async function insertUser(
  data: { orgId: string | null; name: string; email: string; password: string; role: Role },
  session?: ClientSession,
) {
  const { password, ...rest } = data;
  const passwordHash = await hash(password, HASH_ROUNDS);
  const [user] = await User.create([{ ...rest, passwordHash }], { session });
  return user;
}

export async function createUser(auth: AuthContext, input: CreateUserInput) {
  // orgId is taken from the token, never from the request.
  const user = await insertUser({ ...input, orgId: auth.orgId });
  await recordAudit({
    actorId: auth.userId, orgId: auth.orgId, action: 'USER_CREATED', resourceType: 'User', resourceId: user._id,
  });
  emitToOrg(auth.orgId, 'user:updated', { id: user.id });
  return user;
}

export function listUsers(auth: AuthContext) {
  return findScoped(User, auth).sort({ createdAt: 1 });
}

export function getUser(auth: AuthContext, id: string) {
  return findByIdScoped(User, auth, id);
}

export async function updateUser(auth: AuthContext, id: string, input: UpdateUserInput) {
  const user = await findByIdScoped(User, auth, id);

  // Stops an admin from locking themselves out of their own organization.
  const changesSelf = input.isActive === false || (input.role !== undefined && input.role !== user.role);
  if (user.id === auth.userId && changesSelf) {
    throw new AppError(400, 'CANNOT_MODIFY_SELF', 'You cannot deactivate or change the role of your own account');
  }

  user.set(input);
  await user.save();
  await recordAudit({
    actorId: auth.userId, orgId: auth.orgId, action: 'USER_UPDATED', resourceType: 'User', resourceId: user._id,
  });
  emitToOrg(auth.orgId, 'user:updated', { id: user.id });
  return user;
}

