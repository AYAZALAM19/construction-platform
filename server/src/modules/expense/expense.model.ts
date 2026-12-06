import { Schema, model } from 'mongoose';
import { cleanJson } from '../../lib/toJSON';

export const EXPENSE_CATEGORIES = ['MATERIAL', 'CONTRACTOR', 'LABOR', 'EQUIPMENT', 'OTHER'] as const;

// One real payment made for a project. The sum of these is the project's "actual expense".
const expenseSchema = new Schema(
  {
    orgId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
    category: { type: String, enum: EXPENSE_CATEGORIES, required: true },
    amount: { type: Number, required: true, min: 0.01 },
    description: { type: String, trim: true },
    spentOn: { type: Date, default: Date.now },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true, toJSON: cleanJson },
);

// "Expenses of this project" and "expenses of this org, newest first".
expenseSchema.index({ orgId: 1, projectId: 1, spentOn: -1 });
expenseSchema.index({ orgId: 1, spentOn: -1 });

export const Expense = model('Expense', expenseSchema);
