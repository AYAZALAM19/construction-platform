import { z } from 'zod';
import { listingFields, sortBy } from '../../lib/listing';
import { objectId } from '../project/project.schema';
import { TASK_PRIORITIES, TASK_STATUSES } from './task.model';

// z.object drops unknown keys, so orgId, createdBy, projectId (on update) can never be forged.
const dependencies = z.array(objectId).transform((ids) => [...new Set(ids)]); // duplicates collapsed

export const createTaskBody = z.object({
  projectId: objectId,
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(5000).optional(),
  priority: z.enum(TASK_PRIORITIES).optional(),
  assigneeId: objectId.nullish(),
  dueDate: z.coerce.date().optional(),
  dependencies: dependencies.optional(),
});

export const updateTaskBody = z
  .object({
    // The version the client last saw. Required: this is what makes updates safe.
    version: z.number().int().min(0),
    title: z.string().trim().min(1).max(200),
    description: z.string().trim().max(5000),
    status: z.enum(TASK_STATUSES),
    priority: z.enum(TASK_PRIORITIES),
    assigneeId: objectId.nullable(), // null = unassign
    dueDate: z.coerce.date().nullable(), // null = clear
    dependencies,
    position: z.number().finite(),
  })
  .partial({ title: true, description: true, status: true, priority: true, assigneeId: true, dueDate: true, dependencies: true, position: true })
  .refine((body) => Object.keys(body).some((key) => key !== 'version'), { message: 'Nothing to update' });

export const listTasksQuery = z.object({
  ...listingFields,
  projectId: objectId,
  status: z.enum(TASK_STATUSES).optional(),
  priority: z.enum(TASK_PRIORITIES).optional(),
  assigneeId: objectId.optional(),
  sort: sortBy(['dueDate', 'title', 'createdAt']), // without a sort the board order is kept
});
export type ListTasksQuery = z.infer<typeof listTasksQuery>;

export type CreateTaskInput = z.infer<typeof createTaskBody>;
export type UpdateTaskInput = z.infer<typeof updateTaskBody>;
