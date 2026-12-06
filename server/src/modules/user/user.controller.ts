import type { RequestHandler } from 'express';
import { getAuth } from '../../middleware/auth';
import { createUserBody, updateUserBody } from './user.schema';
import * as userService from './user.service';

export const create: RequestHandler = async (req, res) => {
  const user = await userService.createUser(getAuth(req), createUserBody.parse(req.body));
  res.status(201).json({ user });
};

export const list: RequestHandler = async (req, res) => {
  res.json({ items: await userService.listUsers(getAuth(req)) });
};

export const getOne: RequestHandler = async (req, res) => {
  res.json({ user: await userService.getUser(getAuth(req), String(req.params.id)) });
};

export const update: RequestHandler = async (req, res) => {
  const user = await userService.updateUser(getAuth(req), String(req.params.id), updateUserBody.parse(req.body));
  res.json({ user });
};
