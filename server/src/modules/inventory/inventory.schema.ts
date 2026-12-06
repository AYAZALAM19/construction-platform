import { z } from 'zod';
import { listingFields, queryBoolean, sortBy } from '../../lib/listing';
import { objectId } from '../project/project.schema';

// A quantity is always a positive, finite number (zero and negatives are rejected).
const positiveQuantity = z.number().positive().max(1_000_000_000);

// Unknown keys (orgId ...) are dropped by Zod. Note: quantity is NOT allowed in the update body,
// stock only changes through restock and allocation.
export const createItemBody = z.object({
  name: z.string().trim().min(1).max(120),
  sku: z.string().trim().min(1).max(60).optional(),
  unit: z.string().trim().min(1).max(20),
  quantity: z.number().min(0).max(1_000_000_000).optional(), // opening stock
  lowStockThreshold: z.number().min(0).optional(),
});

export const updateItemBody = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  sku: z.string().trim().min(1).max(60).optional(),
  unit: z.string().trim().min(1).max(20).optional(),
  lowStockThreshold: z.number().min(0).optional(),
});

export const restockBody = z.object({ quantity: positiveQuantity });

export const allocateBody = z.object({
  itemId: objectId,
  projectId: objectId,
  quantity: positiveQuantity,
});

export const listAllocationsQuery = z.object({ projectId: objectId.optional() });

export type CreateItemInput = z.infer<typeof createItemBody>;
export type UpdateItemInput = z.infer<typeof updateItemBody>;
export type AllocateInput = z.infer<typeof allocateBody>;

export const listItemsQuery = z.object({
  ...listingFields,
  lowStock: queryBoolean, // lowStock=true: only items at or below their own threshold
  sort: sortBy(['name', 'quantity', 'createdAt']),
});
export type ListItemsQuery = z.infer<typeof listItemsQuery>;
