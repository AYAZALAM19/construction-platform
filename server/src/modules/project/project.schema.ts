import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { PROJECT_STATUSES } from './project.model';

export const objectId = z.string().refine(isValidObjectId, 'Invalid id');

const fields = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(2000),
  location: z.string().trim().max(200),
  status: z.enum(PROJECT_STATUSES),
  startDate: z.coerce.date(),
  endDate: z.coerce.date(),
});

const endAfterStart = (d: { startDate?: Date; endDate?: Date }) => !d.startDate || !d.endDate || d.endDate >= d.startDate;
const endAfterStartIssue = { message: 'endDate must not be before startDate', path: ['endDate'] };

// Unknown keys (orgId, createdBy, members ...) are dropped by Zod, so they never reach the service.
export const createProjectBody = fields
  .partial({ description: true, location: true, status: true, startDate: true, endDate: true })
  .refine(endAfterStart, endAfterStartIssue);

export const updateProjectBody = fields.partial().refine(endAfterStart, endAfterStartIssue);

export const listProjectsQuery = z.object({ status: z.enum(PROJECT_STATUSES).optional() });

export const addMemberBody = z.object({ userId: objectId });

export type CreateProjectInput = z.infer<typeof createProjectBody>;
export type UpdateProjectInput = z.infer<typeof updateProjectBody>;
