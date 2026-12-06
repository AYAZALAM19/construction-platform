import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth';
import { create, getOne, list, remove } from './document.controller';

export const documentRouter = Router();

documentRouter.use(authenticate);
documentRouter.get('/', list); // every role; the service narrows what a CONTRACTOR sees
documentRouter.get('/:id', getOne);
documentRouter.post('/', requireRole('ORG_ADMIN', 'PROJECT_MANAGER', 'SITE_ENGINEER'), create);
// Who may delete (managers or the uploader) depends on the document, so the service decides.
documentRouter.delete('/:id', remove);
