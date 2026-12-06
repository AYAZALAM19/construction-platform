import type { RequestHandler } from 'express';
import { getAuth } from '../../middleware/auth';
import { createDocumentBody, listDocumentsQuery } from './document.schema';
import * as documentService from './document.service';

export const create: RequestHandler = async (req, res) => {
  const document = await documentService.createDocument(getAuth(req), createDocumentBody.parse(req.body));
  res.status(201).json({ document });
};

export const list: RequestHandler = async (req, res) => {
  const { projectId } = listDocumentsQuery.parse(req.query);
  res.json({ items: await documentService.listDocuments(getAuth(req), projectId) });
};

export const getOne: RequestHandler = async (req, res) => {
  res.json({ document: await documentService.getDocument(getAuth(req), String(req.params.id)) });
};

export const remove: RequestHandler = async (req, res) => {
  res.json({ document: await documentService.deleteDocument(getAuth(req), String(req.params.id)) });
};
