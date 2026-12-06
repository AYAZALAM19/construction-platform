import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth';
import { create, decide, getOne, list } from './approval.controller';

export const approvalRouter = Router();

approvalRouter.use(authenticate);
approvalRouter.get('/', list); // every role; the service narrows what a CONTRACTOR sees
approvalRouter.get('/:id', getOne);
// Anyone who works on a project can ask for an approval (contractors too).
approvalRouter.post('/', requireRole('ORG_ADMIN', 'PROJECT_MANAGER', 'SITE_ENGINEER', 'CONTRACTOR'), create);
// Only these roles may review. The service also blocks reviewing your own request.
approvalRouter.post('/:id/decision', requireRole('ORG_ADMIN', 'PROJECT_MANAGER'), decide);
