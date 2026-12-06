// @vitest-environment jsdom
import type { InternalAxiosRequestConfig } from 'axios';
import { describe, expect, it } from 'vitest';
import { api } from '@/lib/api';
import { allocateStock, createItem, fetchAllocations, fetchItems, restockItem, updateItem } from '@/lib/inventory-api';
import { canAllocate, canManageInventory, canViewInventory, formatQuantity, isLowStock, parseQuantity } from '@/lib/inventory';

function fakeNetwork(reply: unknown, status = 200) {
  const sent: InternalAxiosRequestConfig[] = [];
  api.defaults.adapter = async (config) => {
    sent.push(config);
    return { data: reply, status, statusText: 'OK', headers: {}, config };
  };
  return sent;
}

const item = { id: 'i1', name: 'Cement', unit: 'bag', quantity: 10 };

describe('inventory api', () => {
  it('fetchItems returns the items array', async () => {
    const sent = fakeNetwork({ items: [item] });
    expect(await fetchItems()).toEqual([item]);
    expect(sent[0].url).toBe('/inventory/items');
  });

  it('createItem posts the form', async () => {
    const sent = fakeNetwork({ item });
    expect(await createItem({ name: 'Cement', unit: 'bag', quantity: 10 })).toEqual(item);
    expect(sent[0].method).toBe('post');
    expect(sent[0].url).toBe('/inventory/items');
    expect(JSON.parse(sent[0].data)).toEqual({ name: 'Cement', unit: 'bag', quantity: 10 });
  });

  it('updateItem patches without a quantity field', async () => {
    const sent = fakeNetwork({ item });
    await updateItem('i1', { name: 'OPC Cement' });
    expect(sent[0].method).toBe('patch');
    expect(sent[0].url).toBe('/inventory/items/i1');
  });

  it('restockItem posts the quantity to the item', async () => {
    const sent = fakeNetwork({ item });
    await restockItem('i1', 5);
    expect(sent[0].url).toBe('/inventory/items/i1/restock');
    expect(JSON.parse(sent[0].data)).toEqual({ quantity: 5 });
  });

  it('allocateStock posts item, project and quantity', async () => {
    const sent = fakeNetwork({ allocation: { id: 'a1' }, item }, 201);
    const result = await allocateStock({ itemId: 'i1', projectId: 'p1', quantity: 3 });
    expect(sent[0].url).toBe('/inventory/allocations');
    expect(JSON.parse(sent[0].data)).toEqual({ itemId: 'i1', projectId: 'p1', quantity: 3 });
    expect(result.item).toEqual(item);
  });

  it('fetchAllocations passes the optional project filter', async () => {
    const sent = fakeNetwork({ items: [] });
    await fetchAllocations();
    await fetchAllocations('p1');
    expect(sent[0].params).toBeUndefined();
    expect(sent[1].params).toEqual({ projectId: 'p1' });
  });
});

describe('role helpers match the API permissions', () => {
  it('canManageInventory: ORG_ADMIN and PROJECT_MANAGER only', () => {
    expect(canManageInventory('ORG_ADMIN')).toBe(true);
    expect(canManageInventory('PROJECT_MANAGER')).toBe(true);
    expect(canManageInventory('SITE_ENGINEER')).toBe(false);
    expect(canManageInventory('CONTRACTOR')).toBe(false);
    expect(canManageInventory('SUPER_ADMIN')).toBe(false);
  });

  it('canAllocate: engineers too, but not contractors or super admin', () => {
    expect(canAllocate('SITE_ENGINEER')).toBe(true);
    expect(canAllocate('ORG_ADMIN')).toBe(true);
    expect(canAllocate('CONTRACTOR')).toBe(false);
    expect(canAllocate('SUPER_ADMIN')).toBe(false);
  });

  it('canViewInventory: everyone except contractors', () => {
    expect(canViewInventory('SUPER_ADMIN')).toBe(true);
    expect(canViewInventory('SITE_ENGINEER')).toBe(true);
    expect(canViewInventory('CONTRACTOR')).toBe(false);
  });
});

describe('isLowStock', () => {
  it('is true when stock is at or below the threshold', () => {
    expect(isLowStock({ quantity: 5, lowStockThreshold: 5 })).toBe(true);
    expect(isLowStock({ quantity: 2, lowStockThreshold: 5 })).toBe(true);
  });

  it('is false above the threshold or when no threshold is set', () => {
    expect(isLowStock({ quantity: 6, lowStockThreshold: 5 })).toBe(false);
    expect(isLowStock({ quantity: 0 })).toBe(false);
  });
});

describe('formatQuantity and parseQuantity', () => {
  it('formatQuantity joins number and unit', () => {
    expect(formatQuantity(12, 'bag')).toBe('12 bag');
    expect(formatQuantity(2.5, 'ton')).toBe('2.5 ton');
  });

  it('parseQuantity accepts positive numbers only', () => {
    expect(parseQuantity('4')).toBe(4);
    expect(parseQuantity(' 2.5 ')).toBe(2.5);
    expect(parseQuantity('0')).toBeNull();
    expect(parseQuantity('-3')).toBeNull();
    expect(parseQuantity('abc')).toBeNull();
    expect(parseQuantity('')).toBeNull();
  });
});
