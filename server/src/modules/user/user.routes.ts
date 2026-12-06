import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth';
import { create, getOne, list, update } from './user.controller';

export const userRouter = Router();

userRouter.use(authenticate);
userRouter.post('/', requireRole('ORG_ADMIN'), create);
userRouter.get('/', requireRole('SUPER_ADMIN', 'ORG_ADMIN', 'PROJECT_MANAGER'), list);
userRouter.get('/:id', requireRole('SUPER_ADMIN', 'ORG_ADMIN', 'PROJECT_MANAGER'), getOne);
userRouter.patch('/:id', requireRole('ORG_ADMIN'), update);
