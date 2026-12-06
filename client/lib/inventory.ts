import type { Role } from '@/stores/auth.store';

// These mirror the API rules, only to decide what to SHOW. The server enforces them for real.
export function canManageInventory(role: Role) {
  return role === 'ORG_ADMIN' || role === 'PROJECT_MANAGER';
}

export function canAllocate(role: Role) {
  return role === 'ORG_ADMIN' || role === 'PROJECT_MANAGER' || role === 'SITE_ENGINEER';
}

export function canViewInventory(role: Role) {
  return role !== 'CONTRACTOR';
}

export function isLowStock(item: { quantity: number; lowStockThreshold?: number }) {
  return item.lowStockThreshold !== undefined && item.quantity <= item.lowStockThreshold;
}

export function formatQuantity(quantity: number, unit: string) {
  return `${quantity} ${unit}`;
}

// Turns what the user typed into a number. Returns null for anything that is not a positive number.
export function parseQuantity(text: string): number | null {
  if (text.trim() === '') return null;
  const value = Number(text);
  return Number.isFinite(value) && value > 0 ? value : null;
}
