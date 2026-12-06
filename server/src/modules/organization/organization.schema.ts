import { z } from 'zod';
import { email, password } from '../user/user.schema';

export const createOrganizationBody = z.object({
  name: z.string().trim().min(1),
  // Every organization starts with its first ORG_ADMIN.
  admin: z.object({ name: z.string().trim().min(1), email, password }),
});

export type CreateOrganizationInput = z.infer<typeof createOrganizationBody>;
