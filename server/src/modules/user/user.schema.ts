import { z } from 'zod';

// SUPER_ADMIN is deliberately missing: it can only be created by the seed script.
export const ASSIGNABLE_ROLES = ['ORG_ADMIN', 'PROJECT_MANAGER', 'SITE_ENGINEER', 'CONTRACTOR'] as const;

export const email = z.email().transform((value) => value.toLowerCase());
export const password = z.string().min(8, 'Password must be at least 8 characters').max(72); // bcrypt reads max 72 bytes

// z.object drops unknown keys, so an "orgId" sent by a client never reaches the service.
export const createUserBody = z.object({
  name: z.string().trim().min(1),
  email,
  password,
  role: z.enum(ASSIGNABLE_ROLES),
});

export const updateUserBody = z.object({
  name: z.string().trim().min(1).optional(),
  role: z.enum(ASSIGNABLE_ROLES).optional(),
  isActive: z.boolean().optional(),
});

export type CreateUserInput = z.infer<typeof createUserBody>;
export type UpdateUserInput = z.infer<typeof updateUserBody>;
