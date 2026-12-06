import type { RequestHandler } from 'express';
import { getAuth } from '../../middleware/auth';
import { createApprovalBody, decisionBody, listApprovalsQuery } from './approval.schema';
import * as approvalService from './approval.service';

export const create: RequestHandler = async (req, res) => {
  const approval = await approvalService.createApproval(getAuth(req), createApprovalBody.parse(req.body));
  res.status(201).json({ approval });
};

export const list: RequestHandler = async (req, res) => {
  const query = listApprovalsQuery.parse(req.query);
  res.json({ items: await approvalService.listApprovals(getAuth(req), query) });
};

export const getOne: RequestHandler = async (req, res) => {
  res.json({ approval: await approvalService.getApproval(getAuth(req), String(req.params.id)) });
};

export const decide: RequestHandler = async (req, res) => {
  const approval = await approvalService.decideApproval(getAuth(req), String(req.params.id), decisionBody.parse(req.body));
  res.json({ approval });
};
