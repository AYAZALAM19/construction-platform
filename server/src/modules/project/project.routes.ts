import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth';
import { addMember, create, getOne, list, removeMember, update } from './project.controller';

export const projectRouter = Router();

const canManage = requireRole('ORG_ADMIN', 'PROJECT_MANAGER');

projectRouter.use(authenticate);
projectRouter.get('/', list); // every role; the service narrows what a CONTRACTOR sees
projectRouter.get('/:id', getOne);
projectRouter.post('/', canManage, create);
projectRouter.patch('/:id', canManage, update);
projectRouter.post('/:id/members', canManage, addMember);
projectRouter.delete('/:id/members/:userId', canManage, removeMember);
