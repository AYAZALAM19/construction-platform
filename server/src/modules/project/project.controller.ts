import type { RequestHandler } from 'express';
import { getAuth } from '../../middleware/auth';
import { getProjectBudget } from '../expense/expense.service';
import {
  addMemberBody, createMilestoneBody, createProjectBody, listProjectsQuery, objectId, updateMilestoneBody, updateProjectBody,
} from './project.schema';
import * as projectService from './project.service';

export const create: RequestHandler = async (req, res) => {
  const project = await projectService.createProject(getAuth(req), createProjectBody.parse(req.body));
  res.status(201).json({ project });
};

export const list: RequestHandler = async (req, res) => {
  const { status } = listProjectsQuery.parse(req.query);
  res.json({ items: await projectService.listProjects(getAuth(req), status) });
};

export const getOne: RequestHandler = async (req, res) => {
  res.json({ project: await projectService.getProject(getAuth(req), String(req.params.id)) });
};

export const update: RequestHandler = async (req, res) => {
  const project = await projectService.updateProject(getAuth(req), String(req.params.id), updateProjectBody.parse(req.body));
  res.json({ project });
};

export const addMember: RequestHandler = async (req, res) => {
  const { userId } = addMemberBody.parse(req.body);
  res.json({ project: await projectService.addMember(getAuth(req), String(req.params.id), userId) });
};

export const removeMember: RequestHandler = async (req, res) => {
  const userId = objectId.parse(req.params.userId);
  res.json({ project: await projectService.removeMember(getAuth(req), String(req.params.id), userId) });
};

export const addMilestone: RequestHandler = async (req, res) => {
  const project = await projectService.addMilestone(getAuth(req), String(req.params.id), createMilestoneBody.parse(req.body));
  res.status(201).json({ project });
};

export const updateMilestone: RequestHandler = async (req, res) => {
  const project = await projectService.updateMilestone(
    getAuth(req), String(req.params.id), String(req.params.milestoneId), updateMilestoneBody.parse(req.body),
  );
  res.json({ project });
};

export const budget: RequestHandler = async (req, res) => {
  res.json(await getProjectBudget(getAuth(req), String(req.params.id)));
};
