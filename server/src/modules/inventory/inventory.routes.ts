import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth';
import { allocate, createItem, listAllocations, listItems, restock, updateItem } from './inventory.controller';

export const inventoryRouter = Router();

// Contractors have no access to inventory at all.
const canRead = requireRole('SUPER_ADMIN', 'ORG_ADMIN', 'PROJECT_MANAGER', 'SITE_ENGINEER');
const canManage = requireRole('ORG_ADMIN', 'PROJECT_MANAGER');
const canAllocate = requireRole('ORG_ADMIN', 'PROJECT_MANAGER', 'SITE_ENGINEER');

inventoryRouter.use(authenticate);
inventoryRouter.get('/items', canRead, listItems);
inventoryRouter.post('/items', canManage, createItem);
inventoryRouter.patch('/items/:id', canManage, updateItem);
inventoryRouter.post('/items/:id/restock', canManage, restock);
inventoryRouter.post('/allocations', canAllocate, allocate);
inventoryRouter.get('/allocations', canRead, listAllocations);
