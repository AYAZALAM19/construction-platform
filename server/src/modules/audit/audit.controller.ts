import type { RequestHandler } from 'express';
import { getAuth } from '../../middleware/auth';
import { listAuditLogs } from './audit.service';
import { listAuditQuery } from './audit.schema';

export const list: RequestHandler = async (req, res) => {
  const { page, limit, action, resourceType } = listAuditQuery.parse(req.query);
  res.json(await listAuditLogs(getAuth(req), page, limit, { action, resourceType }));
};
