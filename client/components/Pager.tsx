'use client';

import { Button } from '@/components/ui/button';
import { pageCount } from '@/lib/paging';

// "Page 2 of 5" with previous / next buttons. Hidden when everything fits on one page.
export function Pager({ page, total, limit, onPage }: { page: number; total: number; limit: number; onPage: (page: number) => void }) {
  const pages = pageCount(total, limit);
  if (total <= limit) return null;
  return (
    <nav aria-label="Pagination" className="mt-6 flex items-center justify-between text-sm">
      <span className="text-muted-foreground">{total} results · page {page} of {pages}</span>
      <span className="flex gap-2">
        <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</Button>
        <Button type="button" variant="outline" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</Button>
      </span>
    </nav>
  );
}
