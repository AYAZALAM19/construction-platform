import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth';
import { create, list } from './expense.controller';

export const expenseRouter = Router();

// Money is sensitive: only the people who manage budgets can see or record it.
const canManageMoney = requireRole('ORG_ADMIN', 'PROJECT_MANAGER');

expenseRouter.use(authenticate, canManageMoney);
expenseRouter.get('/', list);
expenseRouter.post('/', create);
