import type { RequestHandler } from 'express';
import { getAuth } from '../../middleware/auth';
import { getDashboardStats } from './dashboard.service';

export const stats: RequestHandler = async (req, res) => {
  res.json(await getDashboardStats(getAuth(req)));
};
