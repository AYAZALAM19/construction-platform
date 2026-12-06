import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { listingFields, sortBy } from '../../lib/listing';
import { MILESTONE_STATUSES, PROJECT_STATUSES } from './project.model';

export const objectId = z.string().refine(isValidObjectId, 'Invalid id');

const fields = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(2000),
  location: z.string().trim().max(200),
  status: z.enum(PROJECT_STATUSES),
  startDate: z.coerce.date(),
  endDate: z.coerce.date(),
  budget: z.number().min(0),
});

const endAfterStart = (d: { startDate?: Date; endDate?: Date }) => !d.startDate || !d.endDate || d.endDate >= d.startDate;
const endAfterStartIssue = { message: 'endDate must not be before startDate', path: ['endDate'] };

// Unknown keys (orgId, createdBy, members ...) are dropped by Zod, so they never reach the service.
export const createProjectBody = fields
  .partial({ description: true, location: true, status: true, startDate: true, endDate: true, budget: true })
  .refine(endAfterStart, endAfterStartIssue);

export const updateProjectBody = fields.partial().refine(endAfterStart, endAfterStartIssue);

export const listProjectsQuery = z.object({
  ...listingFields,
  status: z.enum(PROJECT_STATUSES).optional(),
  sort: sortBy(['name', 'createdAt', 'startDate', 'endDate', 'budget']),
});
export type ListProjectsQuery = z.infer<typeof listProjectsQuery>;

export const createMilestoneBody = z.object({
  title: z.string().trim().min(1).max(200),
  phase: z.string().trim().max(100).optional(),
  dueDate: z.coerce.date(),
});

export const updateMilestoneBody = z.object({
  title: z.string().trim().min(1).max(200),
  phase: z.string().trim().max(100),
  dueDate: z.coerce.date(),
  status: z.enum(MILESTONE_STATUSES),
}).partial();

export const addMemberBody = z.object({ userId: objectId });

export type CreateProjectInput = z.infer<typeof createProjectBody>;
export type CreateMilestoneInput = z.infer<typeof createMilestoneBody>;
export type UpdateMilestoneInput = z.infer<typeof updateMilestoneBody>;
export type UpdateProjectInput = z.infer<typeof updateProjectBody>;
