// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { api } from '@/lib/api';
import { fetchDashboardStats } from '@/lib/dashboard-api';
import { sumCounts, toChartData } from '@/lib/dashboard';

describe('dashboard api', () => {
  it('fetchDashboardStats gets /dashboard/stats', async () => {
    let url = '';
    const stats = {
      projectsByStatus: { PLANNING: 1, ACTIVE: 2, ON_HOLD: 0, COMPLETED: 0 },
      tasksByStatus: { TODO: 3, IN_PROGRESS: 1, BLOCKED: 0, DONE: 4 },
      overdueTasks: 1, pendingApprovals: 2, lowStockItems: 0,
    };
    api.defaults.adapter = async (config) => {
      url = config.url!;
      return { data: stats, status: 200, statusText: 'OK', headers: {}, config };
    };
    expect(await fetchDashboardStats()).toEqual(stats);
    expect(url).toBe('/dashboard/stats');
  });
});

describe('chart helpers', () => {
  const labels = { TODO: 'To do', DONE: 'Done' };

  it('toChartData turns counts into labelled rows, in the order of the labels', () => {
    expect(toChartData({ DONE: 4, TODO: 3 }, labels)).toEqual([
      { key: 'TODO', name: 'To do', value: 3 },
      { key: 'DONE', name: 'Done', value: 4 },
    ]);
  });

  it('toChartData uses 0 for a missing key', () => {
    expect(toChartData({ TODO: 2 }, labels)).toEqual([
      { key: 'TODO', name: 'To do', value: 2 },
      { key: 'DONE', name: 'Done', value: 0 },
    ]);
  });

  it('sumCounts adds all values', () => {
    expect(sumCounts({ A: 1, B: 2, C: 3 })).toBe(6);
    expect(sumCounts({})).toBe(0);
  });
});
