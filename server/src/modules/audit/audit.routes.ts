import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth';
import { list } from './audit.controller';

export const auditRouter = Router();

// Read-only on purpose: audit entries can never be edited or deleted through the API.
auditRouter.get('/', authenticate, requireRole('SUPER_ADMIN', 'ORG_ADMIN'), list);
