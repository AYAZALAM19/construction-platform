import { z } from 'zod';
import { listingFields, queryBoolean, sortBy } from '../../lib/listing';
import { objectId } from '../project/project.schema';

// An optional text field may be sent as "" to clear it.
const optionalEmail = z.email().transform((v) => v.toLowerCase()).or(z.literal(''));

// z.object drops unknown keys, so orgId, createdBy and projectIds never reach the service.
export const createContractorBody = z.object({
  name: z.string().trim().min(1).max(120),
  trade: z.string().trim().min(1).max(80),
  contactName: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(30).optional(),
  email: optionalEmail.optional(),
  userId: objectId.optional(),
});

export const updateContractorBody = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  trade: z.string().trim().min(1).max(80).optional(),
  contactName: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(30).optional(),
  email: optionalEmail.optional(),
  isActive: z.boolean().optional(),
  userId: objectId.nullable().optional(), // null = unlink the user
});

export const assignProjectBody = z.object({ projectId: objectId });

export type CreateContractorInput = z.infer<typeof createContractorBody>;
export type UpdateContractorInput = z.infer<typeof updateContractorBody>;

export const listContractorsQuery = z.object({
  ...listingFields,
  trade: z.string().trim().max(80).optional(),
  active: queryBoolean,
  sort: sortBy(['name', 'trade', 'createdAt']),
});
export type ListContractorsQuery = z.infer<typeof listContractorsQuery>;
