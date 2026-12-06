import mongoose, { isValidObjectId } from 'mongoose';
import { AppError } from '../../lib/AppError';
import type { AuthContext } from '../../lib/roles';
import { listPage, searchFilter, sortSpec } from '../../lib/listing';
import { createScoped, findByIdScoped, tenantFilter } from '../../lib/tenant';
import { emitToOrg } from '../../socket/emit';
import { recordAudit } from '../audit/audit.service';
import { findVisibleProject } from '../project/project.service';
import { Allocation } from './allocation.model';
import { InventoryItem } from './inventoryItem.model';
import type { AllocateInput, CreateItemInput, ListItemsQuery, UpdateItemInput } from './inventory.schema';

export async function createItem(auth: AuthContext, input: CreateItemInput) {
  const item = await createScoped(InventoryItem, auth, input);
  await recordAudit({
    actorId: auth.userId, orgId: auth.orgId, action: 'INVENTORY_ITEM_CREATED', resourceType: 'InventoryItem', resourceId: item._id,
  });
  emitToOrg(auth.orgId, 'inventory:updated', { id: item.id });
  return item;
}

export function listItems(auth: AuthContext, query: ListItemsQuery) {
  const lowStock = query.lowStock
    ? { lowStockThreshold: { $exists: true }, $expr: { $lte: ['$quantity', '$lowStockThreshold'] } }
    : {};
  const filter = tenantFilter(auth, { ...lowStock, ...searchFilter(['name', 'sku'], query.search) });
  return listPage(InventoryItem, filter, sortSpec(query.sort, query.order, { name: 1, _id: 1 }), query);
}

export async function updateItem(auth: AuthContext, id: string, input: UpdateItemInput) {
  const item = await findByIdScoped(InventoryItem, auth, id);
  item.set(input); // quantity is not in the schema, so it can never be changed here
  await item.save();
  await recordAudit({
    actorId: auth.userId, orgId: auth.orgId, action: 'INVENTORY_ITEM_UPDATED', resourceType: 'InventoryItem', resourceId: item._id,
  });
  emitToOrg(auth.orgId, 'inventory:updated', { id: item.id });
  return item;
}

// Adding stock is one atomic $inc, so two restocks at the same time both count.
export async function restockItem(auth: AuthContext, id: string, quantity: number) {
  if (!isValidObjectId(id)) throw new AppError(404, 'NOT_FOUND', 'Not found');
  const item = await InventoryItem.findOneAndUpdate(
    tenantFilter(auth, { _id: id }),
    { $inc: { quantity } },
    { returnDocument: 'after' },
  );
  if (!item) throw new AppError(404, 'NOT_FOUND', 'Not found');
  await recordAudit({
    actorId: auth.userId, orgId: auth.orgId, action: 'INVENTORY_RESTOCKED', resourceType: 'InventoryItem', resourceId: item._id,
  });
  emitToOrg(auth.orgId, 'inventory:updated', { id: item.id });
  return item;
}

// The heart of the module. Stock must never go below zero, even when many requests arrive together.
//
// The check and the decrement are ONE MongoDB operation:
//   findOneAndUpdate({ _id, orgId, quantity: { $gte: q } }, { $inc: { quantity: -q } })
// MongoDB applies a single-document update atomically, so two requests can never both pass the
// "enough stock" check on the same old number. The loser matches nothing and gets 409.
//
// Decrement + allocation record + audit entry run in one transaction: if any step fails, the stock
// is rolled back. withTransaction also retries on write conflicts, and a retry re-checks the condition.
export async function allocateItem(auth: AuthContext, input: AllocateInput) {
  // 404 if the project is not visible to the caller (other org, or not theirs).
  const project = await findVisibleProject(auth, input.projectId);
  const orgId = auth.orgId!; // allocation is only allowed for roles that belong to an org

  const session = await mongoose.startSession();
  try {
    let result!: { allocation: InstanceType<typeof Allocation>; item: InstanceType<typeof InventoryItem> };
    await session.withTransaction(async () => {
      const item = await InventoryItem.findOneAndUpdate(
        { _id: input.itemId, orgId, quantity: { $gte: input.quantity } },
        { $inc: { quantity: -input.quantity } },
        { returnDocument: 'after', session },
      );

      if (!item) {
        // Nothing matched: either the item is not in this org, or there is not enough stock.
        const current = await InventoryItem.findOne({ _id: input.itemId, orgId }).session(session);
        if (!current) throw new AppError(404, 'NOT_FOUND', 'Not found');
        throw new AppError(409, 'INSUFFICIENT_STOCK', `Only ${current.quantity} ${current.unit} in stock, ${input.quantity} requested`);
      }

      const [allocation] = await Allocation.create(
        [{ orgId, itemId: item._id, projectId: project._id, quantity: input.quantity, allocatedBy: auth.userId }],
        { session },
      );
      await recordAudit(
        { actorId: auth.userId, orgId, action: 'INVENTORY_ALLOCATED', resourceType: 'Allocation', resourceId: allocation._id },
        session,
      );
      result = { allocation, item };
    });
    emitToOrg(orgId, 'inventory:updated', { id: result.item.id });
    return result;
  } finally {
    await session.endSession();
  }
}

// History, newest first. Names are filled in so the page can show them without more requests.
export async function listAllocations(auth: AuthContext, projectId?: string) {
  const filter = tenantFilter(auth, projectId ? { projectId } : {});
  const rows = await Allocation.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .limit(100)
    .populate('itemId', 'name unit')
    .populate('projectId', 'name')
    .populate('allocatedBy', 'name');

  return rows.map((row) => ({
    id: row.id,
    quantity: row.quantity,
    createdAt: row.createdAt,
    item: row.itemId,
    project: row.projectId,
    allocatedBy: row.allocatedBy,
  }));
}
