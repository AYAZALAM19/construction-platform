import { z } from 'zod';
import { objectId } from '../project/project.schema';
import { EXPENSE_CATEGORIES } from './expense.model';

export const createExpenseBody = z.object({
  projectId: objectId,
  category: z.enum(EXPENSE_CATEGORIES),
  amount: z.number().positive(),
  description: z.string().trim().max(500).optional(),
  spentOn: z.coerce.date().optional(),
});

export const listExpensesQuery = z.object({ projectId: objectId.optional() });

export type CreateExpenseInput = z.infer<typeof createExpenseBody>;
