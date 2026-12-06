import type { RequestHandler } from 'express';
import { z } from 'zod';
import { queryBoolean } from '../../lib/listing';
import { getAuth } from '../../middleware/auth';
import * as notificationService from './notification.service';

const listQuery = z.object({ unread: queryBoolean, limit: z.coerce.number().int().min(1).max(100).default(30) });

export const list: RequestHandler = async (req, res) => {
  const { unread, limit } = listQuery.parse(req.query);
  res.json(await notificationService.listMyNotifications(getAuth(req), unread ?? false, limit));
};

export const read: RequestHandler = async (req, res) => {
  res.json({ notification: await notificationService.markRead(getAuth(req), String(req.params.id)) });
};

export const readAll: RequestHandler = async (req, res) => {
  await notificationService.markAllRead(getAuth(req));
  res.json({ ok: true });
};
