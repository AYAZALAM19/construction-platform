import type { Request, RequestHandler } from 'express';
import { AppError } from '../lib/AppError';
import { verifyToken } from '../lib/jwt';
import type { AuthContext, Role } from '../lib/roles';
import { User } from '../modules/user/user.model';

export interface AuthedRequest extends Request {
  auth?: AuthContext;
}

// Use inside controllers to read who is calling. Throws if authenticate did not run.
export function getAuth(req: Request): AuthContext {
  const auth = (req as AuthedRequest).auth;
  if (!auth) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
  return auth;
}

// Checks the JWT, then the database, so deactivated users and role changes apply at once.
export const authenticate: RequestHandler = async (req, _res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');

  const payload = verifyToken(header.slice('Bearer '.length));
  const user = await User.findById(payload.sub).select('role isActive');
  if (!user || !user.isActive) throw new AppError(401, 'UNAUTHORIZED', 'Invalid or expired token');

  // orgId comes from the token (it never changes); role comes from the database (it can).
  (req as AuthedRequest).auth = { userId: payload.sub, orgId: payload.orgId, role: user.role };
  next();
};

// Backend permission check. The UI hiding a button is not security; this is.
export function requireRole(...allowed: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!allowed.includes(getAuth(req).role)) {
      throw new AppError(403, 'FORBIDDEN', 'You do not have permission to do this');
    }
    next();
  };
}
