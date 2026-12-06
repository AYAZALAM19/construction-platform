import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth';
import { create, getOne, list, update } from './task.controller';

export const taskRouter = Router();

taskRouter.use(authenticate);
taskRouter.get('/', list); // every role; the service hides what a contractor may not see
taskRouter.get('/:id', getOne);
taskRouter.post('/', requireRole('ORG_ADMIN', 'PROJECT_MANAGER', 'SITE_ENGINEER'), create);
// Contractors may PATCH too, but the service limits them to moving their own tasks.
taskRouter.patch('/:id', requireRole('ORG_ADMIN', 'PROJECT_MANAGER', 'SITE_ENGINEER', 'CONTRACTOR'), update);
