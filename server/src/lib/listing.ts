import type { Model, QueryFilter } from 'mongoose';
import { z } from 'zod';

// Shared building blocks for "list" endpoints: search, sort, page and limit.
// Each module adds its own filters and the list of fields it allows sorting by.

export const listingFields = {
  search: z.string().trim().max(100).optional(),
  order: z.enum(['asc', 'desc']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  // No limit = return everything (the Kanban board needs a whole project). Max 100 per page.
  limit: z.coerce.number().int().min(1).max(100).optional(),
};

// Only fields named by the module can be sorted on, so a client cannot sort by passwordHash etc.
export const sortBy = <T extends readonly [string, ...string[]]>(fields: T) => z.enum(fields).optional();

// "true" / "false" in a query string -> boolean.
export const queryBoolean = z.enum(['true', 'false']).transform((value) => value === 'true').optional();

// The user's text is searched literally: "(" or ".*" must not become a regular expression.
const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Case-insensitive "contains" on any of the given fields. Empty search = no condition.
export function searchFilter(fields: string[], search?: string) {
  if (!search) return {};
  const pattern = { $regex: escapeRegex(search), $options: 'i' };
  return { $or: fields.map((field) => ({ [field]: pattern })) };
}

// { name: 1, _id: 1 }. The _id tie-breaker keeps the order stable between pages.
export function sortSpec(sort: string | undefined, order: 'asc' | 'desc' | undefined, fallback: Record<string, 1 | -1>) {
  if (!sort) return fallback;
  const direction = (order ?? 'asc') === 'asc' ? 1 : -1;
  return { [sort]: direction, _id: direction } as Record<string, 1 | -1>;
}

// One page of results plus the total number of matches (for "page 2 of 5").
export async function listPage<T>(
  model: Model<T>,
  filter: Record<string, unknown>,
  sort: Record<string, 1 | -1>,
  { page, limit }: { page: number; limit?: number },
) {
  const where = filter as QueryFilter<T>;
  const query = model.find(where).sort(sort);
  if (limit) query.skip((page - 1) * limit).limit(limit);
  const [items, total] = await Promise.all([query, model.countDocuments(where)]);
  return { items, total, page, limit: limit ?? null };
}
