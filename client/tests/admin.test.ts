import { describe, expect, it } from 'vitest';
import {
  actionLabel, actorLabel, ASSIGNABLE_ROLES, canCreateOrganization, canManageUsers, canViewAuditLogs, formatDateTime, isOwnRow, shortId,
  totalPages,
} from '@/lib/admin';

describe('role helpers', () => {
  it('only ORG_ADMIN manages users', () => {
    expect(canManageUsers('ORG_ADMIN')).toBe(true);
    for (const role of ['SUPER_ADMIN', 'PROJECT_MANAGER', 'SITE_ENGINEER', 'CONTRACTOR'] as const) {
      expect(canManageUsers(role)).toBe(false);
    }
  });

  it('only SUPER_ADMIN creates organizations', () => {
    expect(canCreateOrganization('SUPER_ADMIN')).toBe(true);
    expect(canCreateOrganization('ORG_ADMIN')).toBe(false);
  });

  it('ORG_ADMIN and SUPER_ADMIN view audit logs', () => {
    expect(canViewAuditLogs('SUPER_ADMIN')).toBe(true);
    expect(canViewAuditLogs('ORG_ADMIN')).toBe(true);
    expect(canViewAuditLogs('PROJECT_MANAGER')).toBe(false);
  });

  it('SUPER_ADMIN is not assignable from the UI (the API refuses it too)', () => {
    expect(ASSIGNABLE_ROLES).toEqual(['ORG_ADMIN', 'PROJECT_MANAGER', 'SITE_ENGINEER', 'CONTRACTOR']);
  });

  it('isOwnRow compares ids', () => {
    expect(isOwnRow('a', 'a')).toBe(true);
    expect(isOwnRow('a', 'b')).toBe(false);
    expect(isOwnRow('a', undefined)).toBe(false);
  });
});

describe('audit helpers', () => {
  const users = [{ id: 'u1', name: 'Asha Admin' }];

  it('actorLabel shows the name when the user is known', () => {
    expect(actorLabel('u1', users)).toBe('Asha Admin');
  });

  it('actorLabel falls back to a short id', () => {
    expect(actorLabel('64b64b64b64b64b64b64b999', users)).toBe('User …64b999');
  });

  it('shortId is the last 6 characters', () => {
    expect(shortId('64b64b64b64b64b64b64b999')).toBe('64b999');
    expect(shortId('abc')).toBe('abc');
  });

  it('actionLabel turns PROJECT_MEMBER_ADDED into readable text', () => {
    expect(actionLabel('PROJECT_MEMBER_ADDED')).toBe('Project member added');
    expect(actionLabel('LOGIN')).toBe('Login');
  });

  it('totalPages is at least 1', () => {
    expect(totalPages(0, 20)).toBe(1);
    expect(totalPages(20, 20)).toBe(1);
    expect(totalPages(21, 20)).toBe(2);
    expect(totalPages(101, 25)).toBe(5);
  });

  it('formatDateTime handles real values', () => {
    expect(formatDateTime('2026-06-10T10:30:00.000Z')).toMatch(/2026/);
  });
});
