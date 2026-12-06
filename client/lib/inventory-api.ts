import { api } from './api';
import { cleanParams, type Page } from './paging';

export interface InventoryItem {
  id: string;
  name: string;
  sku?: string;
  unit: string;
  quantity: number;
  lowStockThreshold?: number;
}

export interface ItemInput {
  name: string;
  sku?: string;
  unit: string;
  quantity?: number; // opening stock
  lowStockThreshold?: number;
}

export interface AllocationRow {
  id: string;
  quantity: number;
  createdAt: string;
  item: { id: string; name: string; unit: string } | null;
  project: { id: string; name: string } | null;
  allocatedBy: { id: string; name: string } | null;
}

export async function fetchItems() {
  const { data } = await api.get<{ items: InventoryItem[] }>('/inventory/items');
  return data.items;
}

export async function createItem(input: ItemInput) {
  const { data } = await api.post<{ item: InventoryItem }>('/inventory/items', input);
  return data.item;
}

// Stock is not part of the update: it only changes through restock and allocation.
export async function updateItem(id: string, input: Partial<Omit<ItemInput, 'quantity'>>) {
  const { data } = await api.patch<{ item: InventoryItem }>(`/inventory/items/${id}`, input);
  return data.item;
}

export async function restockItem(id: string, quantity: number) {
  const { data } = await api.post<{ item: InventoryItem }>(`/inventory/items/${id}/restock`, { quantity });
  return data.item;
}

export async function allocateStock(input: { itemId: string; projectId: string; quantity: number }) {
  const { data } = await api.post<{ allocation: { id: string }; item: InventoryItem }>('/inventory/allocations', input);
  return data;
}

export async function fetchAllocations(projectId?: string) {
  const { data } = await api.get<{ items: AllocationRow[] }>('/inventory/allocations', projectId ? { params: { projectId } } : undefined);
  return data.items;
}

export interface ItemListOptions {
  search?: string;
  lowStock?: boolean;
  sort?: 'name' | 'quantity' | 'createdAt';
  order?: 'asc' | 'desc';
  page: number;
  limit: number;
}

export async function fetchItemsPage(options: ItemListOptions) {
  const { data } = await api.get<Page<InventoryItem>>('/inventory/items', { params: cleanParams({ ...options }) });
  return data;
}
