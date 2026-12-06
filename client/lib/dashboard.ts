// Pure helpers for the dashboard charts (kept out of the component so they are easy to test).

export interface ChartRow {
  key: string;
  name: string;
  value: number;
}

// { TODO: 3, DONE: 4 } + { TODO: 'To do', DONE: 'Done' } -> rows Recharts can draw.
// The order follows `labels`, and a missing key counts as 0.
export function toChartData(counts: Record<string, number>, labels: Record<string, string>): ChartRow[] {
  return Object.entries(labels).map(([key, name]) => ({ key, name, value: counts[key] ?? 0 }));
}

export function sumCounts(counts: Record<string, number>): number {
  return Object.values(counts).reduce((total, n) => total + n, 0);
}
