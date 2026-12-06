import type { RequestHandler } from 'express';
import { getAuth } from '../../middleware/auth';
import { allocateBody, createItemBody, listAllocationsQuery, listItemsQuery, restockBody, updateItemBody } from './inventory.schema';
import * as inventoryService from './inventory.service';

export const createItem: RequestHandler = async (req, res) => {
  const item = await inventoryService.createItem(getAuth(req), createItemBody.parse(req.body));
  res.status(201).json({ item });
};

export const listItems: RequestHandler = async (req, res) => {
  res.json(await inventoryService.listItems(getAuth(req), listItemsQuery.parse(req.query)));
};

export const updateItem: RequestHandler = async (req, res) => {
  const item = await inventoryService.updateItem(getAuth(req), String(req.params.id), updateItemBody.parse(req.body));
  res.json({ item });
};

export const restock: RequestHandler = async (req, res) => {
  const { quantity } = restockBody.parse(req.body);
  res.json({ item: await inventoryService.restockItem(getAuth(req), String(req.params.id), quantity) });
};

export const allocate: RequestHandler = async (req, res) => {
  const { allocation, item } = await inventoryService.allocateItem(getAuth(req), allocateBody.parse(req.body));
  res.status(201).json({ allocation, item });
};

export const listAllocations: RequestHandler = async (req, res) => {
  const { projectId } = listAllocationsQuery.parse(req.query);
  res.json({ items: await inventoryService.listAllocations(getAuth(req), projectId) });
};

