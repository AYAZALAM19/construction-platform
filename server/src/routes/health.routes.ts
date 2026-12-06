import { Router } from 'express';
import { isDbConnected } from '../config/db';

export const healthRouter = Router();

healthRouter.get('/', (_req, res) => {
  const connected = isDbConnected();
  res.status(connected ? 200 : 503).json({
    status: connected ? 'ok' : 'error',
    db: connected ? 'connected' : 'disconnected',
  });
});
