import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { navItems } from '@/lib/nav';

const routes = [
  'login',
  '(dashboard)/dashboard',
  '(dashboard)/projects',
  '(dashboard)/projects/[id]',
  '(dashboard)/projects/[id]/board',
  '(dashboard)/inventory',
  '(dashboard)/approvals',
  '(dashboard)/contractors',
  '(dashboard)/documents',
  '(dashboard)/users',
  '(dashboard)/organizations',
  '(dashboard)/audit-logs',
];

describe('route structure', () => {
  it.each(routes)('has a page for %s', (route) => {
    expect(existsSync(`app/${route}/page.tsx`)).toBe(true);
  });

  it('every sidebar link points to a real page', () => {
    expect(navItems.length).toBeGreaterThan(0);
    for (const { href } of navItems) {
      expect(existsSync(`app/(dashboard)${href}/page.tsx`)).toBe(true);
    }
  });
});
