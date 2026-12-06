import jwt, { type SignOptions } from 'jsonwebtoken';
import { getEnv } from '../config';
import { AppError } from './AppError';
import type { Role } from './roles';

export interface TokenPayload {
  sub: string; // user id
  orgId: string | null;
  role: Role;
}

export function signToken(payload: TokenPayload): string {
  const env = getEnv();
  return jwt.sign(payload, env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn'],
  });
}

export function verifyToken(token: string): TokenPayload {
  try {
    // Only accept HS256, so an attacker cannot switch the algorithm.
    const decoded = jwt.verify(token, getEnv().JWT_SECRET, { algorithms: ['HS256'] });
    if (typeof decoded === 'string') throw new Error('bad payload');
    return { sub: decoded.sub as string, orgId: (decoded.orgId as string | null) ?? null, role: decoded.role };
  } catch {
    throw new AppError(401, 'UNAUTHORIZED', 'Invalid or expired token');
  }
}
