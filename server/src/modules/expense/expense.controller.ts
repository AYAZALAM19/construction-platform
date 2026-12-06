import type { RequestHandler } from 'express';
import { getAuth } from '../../middleware/auth';
import { createExpenseBody, listExpensesQuery } from './expense.schema';
import * as expenseService from './expense.service';

export const create: RequestHandler = async (req, res) => {
  const expense = await expenseService.createExpense(getAuth(req), createExpenseBody.parse(req.body));
  res.status(201).json({ expense });
};

export const list: RequestHandler = async (req, res) => {
  const { projectId } = listExpensesQuery.parse(req.query);
  res.json({ items: await expenseService.listExpenses(getAuth(req), projectId) });
};
