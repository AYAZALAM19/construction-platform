import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth';
import { assignProject, create, getOne, list, unassignProject, update } from './contractor.controller';

export const contractorRouter = Router();

const canManage = requireRole('ORG_ADMIN', 'PROJECT_MANAGER');

contractorRouter.use(authenticate);
contractorRouter.get('/', list); // every role; the service narrows what a CONTRACTOR user sees
contractorRouter.get('/:id', getOne);
contractorRouter.post('/', canManage, create);
contractorRouter.patch('/:id', canManage, update);
contractorRouter.post('/:id/projects', canManage, assignProject);
contractorRouter.delete('/:id/projects/:projectId', canManage, unassignProject);
