import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth';
import { create, getOne, list } from './organization.controller';

export const organizationRouter = Router();

organizationRouter.use(authenticate);
organizationRouter.post('/', requireRole('SUPER_ADMIN'), create);
organizationRouter.get('/', requireRole('SUPER_ADMIN', 'ORG_ADMIN'), list);
organizationRouter.get('/:id', requireRole('SUPER_ADMIN', 'ORG_ADMIN'), getOne);
