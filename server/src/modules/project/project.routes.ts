import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth';
import { addMember, addMilestone, budget, create, getOne, list, removeMember, update, updateMilestone } from './project.controller';

export const projectRouter = Router();

const canManage = requireRole('ORG_ADMIN', 'PROJECT_MANAGER');

projectRouter.use(authenticate);
projectRouter.get('/', list); // every role; the service narrows what a CONTRACTOR sees
projectRouter.get('/:id', getOne);
projectRouter.post('/', canManage, create);
projectRouter.patch('/:id', canManage, update);
projectRouter.get('/:id/budget', canManage, budget); // money is for ORG_ADMIN and PROJECT_MANAGER only
projectRouter.post('/:id/milestones', canManage, addMilestone);
projectRouter.patch('/:id/milestones/:milestoneId', canManage, updateMilestone);
projectRouter.post('/:id/members', canManage, addMember);
projectRouter.delete('/:id/members/:userId', canManage, removeMember);
