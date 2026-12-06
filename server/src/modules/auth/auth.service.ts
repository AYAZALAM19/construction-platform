import { compare, hashSync } from 'bcryptjs';
import { AppError } from '../../lib/AppError';
import { signToken } from '../../lib/jwt';
import type { AuthContext } from '../../lib/roles';
import { recordAudit } from '../audit/audit.service';
import { User } from '../user/user.model';

// Compared against when the email does not exist, so "unknown email" takes as long as
// "wrong password" and timing cannot reveal which emails are registered.
const DUMMY_HASH = hashSync('not-a-real-password', 10);

export async function login(email: string, password: string) {
  const user = await User.findOne({ email }).select('+passwordHash');
  const passwordOk = await compare(password, user?.passwordHash ?? DUMMY_HASH);

  // One message for every failure, so attackers cannot tell what was wrong.
  if (!user || !passwordOk || !user.isActive) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  const orgId = user.orgId ? String(user.orgId) : null;
  const token = signToken({ sub: user.id, orgId, role: user.role });
  await recordAudit({ actorId: user.id, orgId, action: 'LOGIN', resourceType: 'User', resourceId: user._id });
  return { token, user };
}

export async function getCurrentUser(auth: AuthContext) {
  const user = await User.findById(auth.userId);
  if (!user) throw new AppError(401, 'UNAUTHORIZED', 'Invalid or expired token');
  return user;
}
