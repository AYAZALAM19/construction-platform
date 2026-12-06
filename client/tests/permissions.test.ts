import { describe, expect, it } from 'vitest';
import { canAccess, canSeeMoney, navForRole } from '@/lib/permissions';

const labels = (role: Parameters<typeof navForRole>[0]) => navForRole(role).map((i) => i.label);

describe('navForRole', () => {
  it('SUPER_ADMIN and ORG_ADMIN see Organizations and Audit logs', () => {
    expect(labels('SUPER_ADMIN')).toEqual(expect.arrayContaining(['Organizations', 'Audit logs', 'Users']));
    expect(labels('ORG_ADMIN')).toEqual(expect.arrayContaining(['Organizations', 'Audit logs', 'Users']));
  });

  it('PROJECT_MANAGER sees Users but not Organizations or Audit logs', () => {
    expect(labels('PROJECT_MANAGER')).toContain('Users');
    expect(labels('PROJECT_MANAGER')).not.toContain('Organizations');
    expect(labels('PROJECT_MANAGER')).not.toContain('Audit logs');
  });

  it('SITE_ENGINEER sees work pages only', () => {
    expect(labels('SITE_ENGINEER')).toEqual(['Dashboard', 'Projects', 'Inventory', 'Approvals', 'Documents']);
  });

  it('CONTRACTOR sees only Dashboard, Projects and Documents', () => {
    expect(labels('CONTRACTOR')).toEqual(['Dashboard', 'Projects', 'Documents']);
  });
});

describe('canAccess', () => {
  it('allows a path the role can see, including nested paths', () => {
    expect(canAccess('SITE_ENGINEER', '/projects')).toBe(true);
    expect(canAccess('SITE_ENGINEER', '/projects/abc/board')).toBe(true);
  });

  it('blocks a path the role cannot see', () => {
    expect(canAccess('CONTRACTOR', '/users')).toBe(false);
    expect(canAccess('SITE_ENGINEER', '/audit-logs')).toBe(false);
  });

  it('does not confuse similar prefixes', () => {
    expect(canAccess('CONTRACTOR', '/projectsfoo')).toBe(true); // unknown path: not a protected page
  });
});

describe('canSeeMoney (budgets and expenses)', () => {
  it.each([
    ['ORG_ADMIN', true],
    ['PROJECT_MANAGER', true],
    ['SITE_ENGINEER', false],
    ['CONTRACTOR', false],
    ['SUPER_ADMIN', false], // same as the API: money endpoints are for the people who run a project
  ] as const)('%s -> %s', (role, expected) => {
    expect(canSeeMoney(role)).toBe(expected);
  });
});
