import type { RequestHandler } from 'express';
import { z } from 'zod';
import { getAuth } from '../../middleware/auth';
import { objectId } from '../project/project.schema';
import { getDashboardStats } from './dashboard.service';

const statsQuery = z.object({ projectId: objectId.optional() });

export const stats: RequestHandler = async (req, res) => {
  const { projectId } = statsQuery.parse(req.query);
  res.json(await getDashboardStats(getAuth(req), projectId));
};
