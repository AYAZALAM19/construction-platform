import { hash } from 'bcryptjs';
import type { Types } from 'mongoose';
import { signToken } from '../../src/lib/jwt';
import type { Role } from '../../src/lib/roles';
import { Organization } from '../../src/modules/organization/organization.model';
import { User } from '../../src/modules/user/user.model';

export const PASSWORD = 'Password123!';
let counter = 0;

export function makeOrg(name = `Org ${++counter}`) {
  return Organization.create({ name });
}

interface UserOptions {
  orgId?: Types.ObjectId | string | null;
  role?: Role;
  email?: string;
  isActive?: boolean;
}

export async function makeUser({ orgId = null, role = 'SITE_ENGINEER', email, isActive = true }: UserOptions = {}) {
  counter += 1;
  return User.create({
    orgId,
    role,
    isActive,
    name: `User ${counter}`,
    email: email ?? `user${counter}@test.com`,
    passwordHash: await hash(PASSWORD, 4), // low cost: tests should be fast
  });
}

export function bearer(user: { id: string; orgId?: Types.ObjectId | string | null; role: Role }) {
  const token = signToken({ sub: user.id, orgId: user.orgId ? String(user.orgId) : null, role: user.role });
  return `Bearer ${token}`;
}
