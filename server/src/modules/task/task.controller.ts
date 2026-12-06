import type { RequestHandler } from 'express';
import { getAuth } from '../../middleware/auth';
import { createTaskBody, listTasksQuery, updateTaskBody } from './task.schema';
import * as taskService from './task.service';

export const create: RequestHandler = async (req, res) => {
  const task = await taskService.createTask(getAuth(req), createTaskBody.parse(req.body));
  res.status(201).json({ task });
};

export const list: RequestHandler = async (req, res) => {
  const { projectId } = listTasksQuery.parse(req.query);
  res.json({ items: await taskService.listTasks(getAuth(req), projectId) });
};

export const getOne: RequestHandler = async (req, res) => {
  res.json({ task: await taskService.getTask(getAuth(req), String(req.params.id)) });
};

export const update: RequestHandler = async (req, res) => {
  const task = await taskService.updateTask(getAuth(req), String(req.params.id), updateTaskBody.parse(req.body));
  res.json({ task });
};
