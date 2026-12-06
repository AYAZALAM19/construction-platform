import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { list, read, readAll } from './notification.controller';

export const notificationRouter = Router();

// Every role has an inbox; the service only ever touches the caller's own rows.
notificationRouter.use(authenticate);
notificationRouter.get('/', list);
notificationRouter.post('/read-all', readAll);
notificationRouter.patch('/:id/read', read);
