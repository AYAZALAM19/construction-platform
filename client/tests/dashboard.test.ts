// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { api } from '@/lib/api';
import { fetchDashboardStats } from '@/lib/dashboard-api';
import { budgetRows, formatMoney, sumCounts, toChartData } from '@/lib/dashboard';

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

describe('money and budget helpers', () => {
  it('formatMoney writes rupees the Indian way (K, L = lakh, Cr = crore)', () => {
    expect(formatMoney(0)).toBe('₹0');
    expect(formatMoney(950)).toBe('₹950');
    expect(formatMoney(12_500)).toBe('₹12.5K');
    expect(formatMoney(450_000)).toBe('₹4.5L');
    expect(formatMoney(15_000_000)).toBe('₹1.5Cr');
    expect(formatMoney(20_000_000)).toBe('₹2Cr'); // no useless ".0"
    expect(formatMoney(-100_000)).toBe('-₹1L');
  });

  it('budgetRows keeps the worst projects first and marks the ones over budget', () => {
    const rows = budgetRows([
      { projectId: 'a', name: 'A', budget: 100, spent: 50, remaining: 50, utilization: 50, overBudget: false },
      { projectId: 'b', name: 'B', budget: 100, spent: 130, remaining: -30, utilization: 130, overBudget: true },
      { projectId: 'c', name: 'C', budget: 0, spent: 0, remaining: 0, utilization: 0, overBudget: false },
    ]);
    expect(rows.map((r) => r.name)).toEqual(['B', 'A']); // C has no budget, so it has no bar
    expect(rows[0]).toMatchObject({ utilization: 130, overBudget: true });
  });

  it('budgetRows shows at most 8 projects', () => {
    const many = Array.from({ length: 12 }, (_, i) => ({ projectId: `${i}`, name: `P${i}`, budget: 100, spent: i, remaining: 100 - i, utilization: i, overBudget: false }));
    expect(budgetRows(many)).toHaveLength(8);
  });
});

describe('dashboard api with a project filter', () => {
  it('sends projectId only when a project is chosen', async () => {
    const seen: unknown[] = [];
    api.defaults.adapter = async (config) => {
      seen.push(config.params);
      return { data: {}, status: 200, statusText: 'OK', headers: {}, config };
    };
    await fetchDashboardStats();
    await fetchDashboardStats('p1');
    expect(seen).toEqual([undefined, { projectId: 'p1' }]);
  });
});
