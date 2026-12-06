import { isValidObjectId, type HydratedDocument, type Model, type QueryFilter } from 'mongoose';
import { AppError } from './AppError';
import type { AuthContext } from './roles';

// Every tenant query goes through these helpers, so orgId can never be forgotten
// and never comes from the request body or URL.

type Filter = Record<string, unknown>;

// Normal users are locked to their own org. SUPER_ADMIN is not filtered (sees all orgs).
// The org is added last, so an orgId smuggled into `filter` is overwritten.
export function tenantFilter(auth: AuthContext, filter: Filter = {}): Filter {
  if (auth.role === 'SUPER_ADMIN') return filter;
  if (!auth.orgId) throw new AppError(403, 'NO_ORGANIZATION', 'Your account has no organization');
  return { ...filter, orgId: auth.orgId };
}

export function findScoped<T>(model: Model<T>, auth: AuthContext, filter: Filter = {}) {
  return model.find(tenantFilter(auth, filter) as QueryFilter<T>);
}

// 404 (not 403) when missing OR owned by another org, so ids cannot be probed.
export async function findByIdScoped<T>(model: Model<T>, auth: AuthContext, id: string): Promise<HydratedDocument<T>> {
  if (!isValidObjectId(id)) throw new AppError(404, 'NOT_FOUND', 'Not found');
  const doc = await model.findOne(tenantFilter(auth, { _id: id }) as QueryFilter<T>);
  if (!doc) throw new AppError(404, 'NOT_FOUND', 'Not found');
  return doc;
}

// Stamps orgId from the token. SUPER_ADMIN has no org, so cannot create tenant data.
export async function createScoped<T>(model: Model<T>, auth: AuthContext, data: Filter): Promise<HydratedDocument<T>> {
  if (!auth.orgId) throw new AppError(403, 'NO_ORGANIZATION', 'Your account has no organization');
  // The cast is needed because T is generic; the data is validated by the schema anyway.
  const [doc] = await (model as unknown as Model<Record<string, unknown>>).create([{ ...data, orgId: auth.orgId }]);
  return doc as unknown as HydratedDocument<T>;
}
