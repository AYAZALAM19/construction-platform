import { describe, expect, it } from 'vitest';
import { cleanParams, pageCount } from '@/lib/paging';

describe('cleanParams', () => {
  it('keeps real values, including 0 and false', () => {
    expect(cleanParams({ page: 0, lowStock: false, search: 'tower' })).toEqual({ page: 0, lowStock: false, search: 'tower' });
  });

  it('drops undefined and empty strings', () => {
    expect(cleanParams({ search: '', status: undefined, page: 1 })).toEqual({ page: 1 });
  });
});

describe('pageCount', () => {
  it.each([
    [0, 10, 1], // an empty list still has one (empty) page
    [10, 10, 1],
    [11, 10, 2],
    [95, 10, 10],
  ])('%i items with %i per page -> %i pages', (total, limit, pages) => {
    expect(pageCount(total, limit)).toBe(pages);
  });
});
