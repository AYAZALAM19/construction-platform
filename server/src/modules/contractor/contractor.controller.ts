import type { RequestHandler } from 'express';
import { getAuth } from '../../middleware/auth';
import { objectId } from '../project/project.schema';
import { assignProjectBody, createContractorBody, listContractorsQuery, updateContractorBody } from './contractor.schema';
import * as contractorService from './contractor.service';

export const create: RequestHandler = async (req, res) => {
  const contractor = await contractorService.createContractor(getAuth(req), createContractorBody.parse(req.body));
  res.status(201).json({ contractor });
};

export const list: RequestHandler = async (req, res) => {
  res.json(await contractorService.listContractors(getAuth(req), listContractorsQuery.parse(req.query)));
};

export const getOne: RequestHandler = async (req, res) => {
  res.json({ contractor: await contractorService.getContractor(getAuth(req), String(req.params.id)) });
};

export const update: RequestHandler = async (req, res) => {
  const contractor = await contractorService.updateContractor(getAuth(req), String(req.params.id), updateContractorBody.parse(req.body));
  res.json({ contractor });
};

export const assignProject: RequestHandler = async (req, res) => {
  const { projectId } = assignProjectBody.parse(req.body);
  res.json({ contractor: await contractorService.assignProject(getAuth(req), String(req.params.id), projectId) });
};

export const unassignProject: RequestHandler = async (req, res) => {
  const projectId = objectId.parse(req.params.projectId);
  res.json({ contractor: await contractorService.unassignProject(getAuth(req), String(req.params.id), projectId) });
};
