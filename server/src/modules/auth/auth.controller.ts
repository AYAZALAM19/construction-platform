import type { RequestHandler } from 'express';
import { getAuth } from '../../middleware/auth';
import { loginBody } from './auth.schema';
import * as authService from './auth.service';

export const login: RequestHandler = async (req, res) => {
  const { email, password } = loginBody.parse(req.body);
  res.json(await authService.login(email, password));
};

export const me: RequestHandler = async (req, res) => {
  res.json({ user: await authService.getCurrentUser(getAuth(req)) });
};
