import type { RequestHandler } from 'express';
import { getAuth } from '../../middleware/auth';
import { createOrganizationBody } from './organization.schema';
import * as organizationService from './organization.service';

export const create: RequestHandler = async (req, res) => {
  const result = await organizationService.createOrganization(getAuth(req), createOrganizationBody.parse(req.body));
  res.status(201).json({ organization: result.organization, admin: result.admin });
};

export const list: RequestHandler = async (req, res) => {
  res.json({ items: await organizationService.listOrganizations(getAuth(req)) });
};

export const getOne: RequestHandler = async (req, res) => {
  res.json({ organization: await organizationService.getOrganization(getAuth(req), String(req.params.id)) });
};
