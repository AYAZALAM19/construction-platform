import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { stats } from './dashboard.controller';

export const dashboardRouter = Router();

// Every logged-in role may open the dashboard; the service decides what each role counts.
dashboardRouter.get('/stats', authenticate, stats);
