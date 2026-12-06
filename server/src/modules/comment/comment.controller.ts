import type { RequestHandler } from 'express';
import { getAuth } from '../../middleware/auth';
import { createCommentBody } from './comment.schema';
import * as commentService from './comment.service';

export const list: RequestHandler = async (req, res) => {
  res.json({ items: await commentService.listComments(getAuth(req), String(req.params.id)) });
};

export const create: RequestHandler = async (req, res) => {
  const { text } = createCommentBody.parse(req.body);
  res.status(201).json({ comment: await commentService.addComment(getAuth(req), String(req.params.id), text) });
};
