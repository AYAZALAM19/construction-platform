// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { api } from '@/lib/api';
import { fetchComments, addComment } from '@/lib/comments-api';
import { addExpense, addMilestone, fetchBudget, fetchExpenses, updateMilestone } from '@/lib/finance-api';
import { fetchNotifications, markAllNotificationsRead, markNotificationRead } from '@/lib/notifications-api';
import { fetchContractorsPage } from '@/lib/contractors-api';
import { fetchItemsPage } from '@/lib/inventory-api';
import { fetchProjectsPage } from '@/lib/projects-api';

// Records every request and answers with whatever the test sets.
let calls: { method?: string; url?: string; params?: unknown; data?: unknown }[] = [];
let reply: unknown = {};
beforeEach(() => {
  calls = [];
  reply = {};
  api.defaults.adapter = async (config) => {
    calls.push({ method: config.method, url: config.url, params: config.params, data: config.data ? JSON.parse(config.data) : undefined });
    return { data: reply, status: 200, statusText: 'OK', headers: {}, config };
  };
});

describe('budget, expenses and milestones api', () => {
  it('fetchBudget reads /projects/:id/budget', async () => {
    reply = { budget: 100, spent: 50, remaining: 50, utilization: 50, overBudget: false, byCategory: {} };
    expect((await fetchBudget('p1')).utilization).toBe(50);
    expect(calls[0]).toMatchObject({ method: 'get', url: '/projects/p1/budget' });
  });

  it('fetchExpenses can filter by project and unwraps items', async () => {
    reply = { items: [{ id: 'e1' }] };
    expect(await fetchExpenses('p1')).toEqual([{ id: 'e1' }]);
    expect(calls[0]).toMatchObject({ url: '/expenses', params: { projectId: 'p1' } });
  });

  it('addExpense posts to /expenses and unwraps the expense', async () => {
    reply = { expense: { id: 'e1' } };
    expect(await addExpense({ projectId: 'p1', category: 'MATERIAL', amount: 10 })).toEqual({ id: 'e1' });
    expect(calls[0]).toMatchObject({ method: 'post', url: '/expenses', data: { projectId: 'p1', category: 'MATERIAL', amount: 10 } });
  });

  it('addMilestone and updateMilestone use the milestone routes and return the project', async () => {
    reply = { project: { id: 'p1', milestones: [] } };
    await addMilestone('p1', { title: 'Roof', dueDate: '2027-01-01' });
    await updateMilestone('p1', 'm1', { status: 'COMPLETED' });
    expect(calls[0]).toMatchObject({ method: 'post', url: '/projects/p1/milestones', data: { title: 'Roof', dueDate: '2027-01-01' } });
    expect(calls[1]).toMatchObject({ method: 'patch', url: '/projects/p1/milestones/m1', data: { status: 'COMPLETED' } });
  });
});

describe('comments api', () => {
  it('fetchComments and addComment use /tasks/:id/comments', async () => {
    reply = { items: [{ id: 'c1' }] };
    expect(await fetchComments('t1')).toEqual([{ id: 'c1' }]);
    reply = { comment: { id: 'c2' } };
    expect(await addComment('t1', 'hello')).toEqual({ id: 'c2' });
    expect(calls[0]).toMatchObject({ method: 'get', url: '/tasks/t1/comments' });
    expect(calls[1]).toMatchObject({ method: 'post', url: '/tasks/t1/comments', data: { text: 'hello' } });
  });
});

describe('notifications api', () => {
  it('fetchNotifications can ask for unread ones only', async () => {
    reply = { items: [], unreadCount: 0 };
    await fetchNotifications();
    await fetchNotifications(true);
    expect(calls[0].params).toBeUndefined();
    expect(calls[1].params).toEqual({ unread: true });
  });

  it('marks one or all as read', async () => {
    reply = { notification: { id: 'n1' } };
    await markNotificationRead('n1');
    await markAllNotificationsRead();
    expect(calls[0]).toMatchObject({ method: 'patch', url: '/notifications/n1/read' });
    expect(calls[1]).toMatchObject({ method: 'post', url: '/notifications/read-all' });
  });
});

describe('paged list helpers send only the options that are set', () => {
  it('projects', async () => {
    reply = { items: [], total: 0, page: 1, limit: 10 };
    await fetchProjectsPage({ search: 'tower', status: 'ACTIVE', sort: 'name', order: 'asc', page: 2, limit: 10 });
    expect(calls[0]).toMatchObject({ url: '/projects', params: { search: 'tower', status: 'ACTIVE', sort: 'name', order: 'asc', page: 2, limit: 10 } });
    await fetchProjectsPage({ search: '', page: 1, limit: 10 });
    expect(calls[1].params).toEqual({ page: 1, limit: 10 }); // empty search is not sent
  });

  it('contractors', async () => {
    reply = { items: [], total: 0, page: 1, limit: 10 };
    await fetchContractorsPage({ search: 'aqua', trade: 'Plumbing', page: 1, limit: 10 });
    expect(calls[0]).toMatchObject({ url: '/contractors', params: { search: 'aqua', trade: 'Plumbing', page: 1, limit: 10 } });
  });

  it('inventory items', async () => {
    reply = { items: [], total: 0, page: 1, limit: 10 };
    await fetchItemsPage({ lowStock: true, page: 3, limit: 10 });
    expect(calls[0]).toMatchObject({ url: '/inventory/items', params: { lowStock: true, page: 3, limit: 10 } });
  });
});
