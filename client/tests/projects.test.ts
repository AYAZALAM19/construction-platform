// @vitest-environment jsdom
import type { InternalAxiosRequestConfig } from 'axios';
import { describe, expect, it } from 'vitest';
import { api } from '@/lib/api';
import { canManageProjects } from '@/lib/permissions';
import { PROJECT_SORTS } from '@/lib/projects';
import { addMember, createProject, fetchProject, fetchProjects, removeMember, updateProject } from '@/lib/projects-api';
import { availableMembers, countByStatus, formatDate, STATUS_LABELS } from '@/lib/projects';

function fakeNetwork(reply: unknown) {
  const sent: InternalAxiosRequestConfig[] = [];
  api.defaults.adapter = async (config) => {
    sent.push(config);
    return { data: reply, status: 200, statusText: 'OK', headers: {}, config };
  };
  return sent;
}

const project = { id: 'p1', name: 'Tower', status: 'PLANNING', members: [] };

describe('projects api', () => {
  it('fetchProjects lists, with an optional status filter', async () => {
    const sent = fakeNetwork({ items: [project] });
    expect(await fetchProjects()).toEqual([project]);
    await fetchProjects('ACTIVE');
    expect(sent[0].url).toBe('/projects');
    expect(sent[0].params).toBeUndefined();
    expect(sent[1].params).toEqual({ status: 'ACTIVE' });
  });

  it('fetchProject gets one project', async () => {
    const sent = fakeNetwork({ project });
    expect(await fetchProject('p1')).toEqual(project);
    expect(sent[0].url).toBe('/projects/p1');
  });

  it('createProject posts the form', async () => {
    const sent = fakeNetwork({ project });
    await createProject({ name: 'Tower', location: 'Pune' });
    expect(sent[0].method).toBe('post');
    expect(JSON.parse(sent[0].data)).toEqual({ name: 'Tower', location: 'Pune' });
  });

  it('updateProject patches', async () => {
    const sent = fakeNetwork({ project });
    await updateProject('p1', { status: 'ACTIVE' });
    expect(sent[0].method).toBe('patch');
    expect(sent[0].url).toBe('/projects/p1');
    expect(JSON.parse(sent[0].data)).toEqual({ status: 'ACTIVE' });
  });

  it('addMember and removeMember hit the member routes', async () => {
    const sent = fakeNetwork({ project });
    await addMember('p1', 'u1');
    await removeMember('p1', 'u1');
    expect(sent[0].method).toBe('post');
    expect(sent[0].url).toBe('/projects/p1/members');
    expect(JSON.parse(sent[0].data)).toEqual({ userId: 'u1' });
    expect(sent[1].method).toBe('delete');
    expect(sent[1].url).toBe('/projects/p1/members/u1');
  });
});

describe('canManageProjects', () => {
  it('is true only for ORG_ADMIN and PROJECT_MANAGER', () => {
    expect(canManageProjects('ORG_ADMIN')).toBe(true);
    expect(canManageProjects('PROJECT_MANAGER')).toBe(true);
    expect(canManageProjects('SUPER_ADMIN')).toBe(false); // has no org to manage projects in
    expect(canManageProjects('SITE_ENGINEER')).toBe(false);
    expect(canManageProjects('CONTRACTOR')).toBe(false);
  });
});

describe('availableMembers', () => {
  const users = [
    { id: 'a', name: 'A', email: 'a@x.com', role: 'SITE_ENGINEER' as const, isActive: true },
    { id: 'b', name: 'B', email: 'b@x.com', role: 'CONTRACTOR' as const, isActive: true },
    { id: 'c', name: 'C', email: 'c@x.com', role: 'CONTRACTOR' as const, isActive: false },
  ];

  it('hides people already on the project and deactivated users', () => {
    expect(availableMembers(users, [{ id: 'a' }]).map((u) => u.id)).toEqual(['b']);
  });
});

describe('labels and dates', () => {
  it('has a readable label for every status', () => {
    expect(STATUS_LABELS).toEqual({ PLANNING: 'Planning', ACTIVE: 'Active', ON_HOLD: 'On hold', COMPLETED: 'Completed' });
  });

  it('formatDate handles missing and real dates', () => {
    expect(formatDate(undefined)).toBe('—');
    expect(formatDate('2026-06-10T00:00:00.000Z')).toMatch(/2026/);
  });
});

describe('countByStatus', () => {
  it('counts projects per status, including zeros', () => {
    const counts = countByStatus([{ status: 'ACTIVE' }, { status: 'ACTIVE' }, { status: 'COMPLETED' }]);
    expect(counts).toEqual({ PLANNING: 0, ACTIVE: 2, ON_HOLD: 0, COMPLETED: 1 });
  });
});

describe('project list sorting', () => {
  it('every choice maps to a field and direction the API allows', () => {
    expect(PROJECT_SORTS.newest).toEqual({ sort: 'createdAt', order: 'desc' });
    expect(PROJECT_SORTS.name).toEqual({ sort: 'name', order: 'asc' });
    expect(PROJECT_SORTS.budget).toEqual({ sort: 'budget', order: 'desc' });
    expect(PROJECT_SORTS.ending).toEqual({ sort: 'endDate', order: 'asc' });
  });
});
