// Shared by every list that supports server-side search and pages.
export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  limit: number | null;
}

// Leaves out empty values, so the URL only carries the options that are really set.
export function cleanParams(params: Record<string, string | number | boolean | undefined>) {
  return Object.fromEntries(Object.entries(params).filter(([, value]) => value !== undefined && value !== ''));
}

export function pageCount(total: number, limit: number) {
  return Math.max(1, Math.ceil(total / limit));
}
