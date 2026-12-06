// @vitest-environment jsdom
import type { InternalAxiosRequestConfig } from 'axios';
import { describe, expect, it } from 'vitest';
import { api } from '@/lib/api';
import {
  assignProject, createContractor, fetchContractor, fetchContractors, unassignProject, updateContractor,
} from '@/lib/contractors-api';
import { canManageContractors, linkableUsers, projectNames } from '@/lib/contractors';

function fakeNetwork(reply: unknown) {
  const sent: InternalAxiosRequestConfig[] = [];
  api.defaults.adapter = async (config) => {
    sent.push(config);
    return { data: reply, status: 200, statusText: 'OK', headers: {}, config };
  };
  return sent;
}

const contractor = { id: 'c1', name: 'Volt', trade: 'Electrical', isActive: true, userId: null, projectIds: [] };

describe('contractors api', () => {
  it('fetchContractors returns the items array', async () => {
    const sent = fakeNetwork({ items: [contractor] });
    expect(await fetchContractors()).toEqual([contractor]);
    expect(sent[0].url).toBe('/contractors');
  });

  it('fetchContractor gets one', async () => {
    const sent = fakeNetwork({ contractor });
    expect(await fetchContractor('c1')).toEqual(contractor);
    expect(sent[0].url).toBe('/contractors/c1');
  });

  it('createContractor posts the form', async () => {
    const sent = fakeNetwork({ contractor });
    await createContractor({ name: 'Volt', trade: 'Electrical', userId: 'u1' });
    expect(sent[0].method).toBe('post');
    expect(sent[0].url).toBe('/contractors');
    expect(JSON.parse(sent[0].data)).toEqual({ name: 'Volt', trade: 'Electrical', userId: 'u1' });
  });

  it('updateContractor patches, and can unlink the user with null', async () => {
    const sent = fakeNetwork({ contractor });
    await updateContractor('c1', { userId: null, isActive: false });
    expect(sent[0].method).toBe('patch');
    expect(sent[0].url).toBe('/contractors/c1');
    expect(JSON.parse(sent[0].data)).toEqual({ userId: null, isActive: false });
  });

  it('assignProject and unassignProject hit the project routes', async () => {
    const sent = fakeNetwork({ contractor });
    await assignProject('c1', 'p1');
    await unassignProject('c1', 'p1');
    expect(sent[0].method).toBe('post');
    expect(sent[0].url).toBe('/contractors/c1/projects');
    expect(JSON.parse(sent[0].data)).toEqual({ projectId: 'p1' });
    expect(sent[1].method).toBe('delete');
    expect(sent[1].url).toBe('/contractors/c1/projects/p1');
  });
});

describe('canManageContractors', () => {
  it('is true only for ORG_ADMIN and PROJECT_MANAGER', () => {
    expect(canManageContractors('ORG_ADMIN')).toBe(true);
    expect(canManageContractors('PROJECT_MANAGER')).toBe(true);
    expect(canManageContractors('SUPER_ADMIN')).toBe(false); // read-only
    expect(canManageContractors('SITE_ENGINEER')).toBe(false);
    expect(canManageContractors('CONTRACTOR')).toBe(false);
  });
});

describe('linkableUsers', () => {
  const users = [
    { id: 'a', name: 'A', email: 'a@x.com', role: 'CONTRACTOR' as const, isActive: true },
    { id: 'b', name: 'B', email: 'b@x.com', role: 'CONTRACTOR' as const, isActive: true },
    { id: 'c', name: 'C', email: 'c@x.com', role: 'CONTRACTOR' as const, isActive: false },
    { id: 'd', name: 'D', email: 'd@x.com', role: 'SITE_ENGINEER' as const, isActive: true },
  ];

  it('offers only active CONTRACTOR users that are not linked to another company', () => {
    const linked = [{ userId: 'a' }];
    expect(linkableUsers(users, linked).map((u) => u.id)).toEqual(['b']);
  });

  it('keeps the user already linked to the contractor being edited', () => {
    const linked = [{ userId: 'a' }];
    expect(linkableUsers(users, linked, 'a').map((u) => u.id)).toEqual(['a', 'b']);
  });
});

describe('projectNames', () => {
  it('maps ids to names and skips unknown ids', () => {
    const projects = [{ id: 'p1', name: 'Tower' }, { id: 'p2', name: 'Mall' }];
    expect(projectNames(['p2', 'zzz', 'p1'], projects)).toEqual(['Mall', 'Tower']);
  });
});
