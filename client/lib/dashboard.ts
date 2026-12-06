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

// Indian-style short money: 12500 -> ₹12.5K, 450000 -> ₹4.5L (lakh), 15000000 -> ₹1.5Cr (crore).
export function formatMoney(value: number): string {
  const abs = Math.abs(value);
  const short = (n: number, unit: string) => `${Number(n.toFixed(1))}${unit}`; // 2.0 -> 2
  let text: string;
  if (abs >= 10_000_000) text = short(abs / 10_000_000, 'Cr');
  else if (abs >= 100_000) text = short(abs / 100_000, 'L');
  else if (abs >= 1_000) text = short(abs / 1_000, 'K');
  else text = String(Math.round(abs));
  return `${value < 0 ? '-' : ''}₹${text}`;
}

export interface BudgetRow {
  projectId: string;
  name: string;
  budget: number;
  spent: number;
  remaining: number;
  utilization: number;
  overBudget: boolean;
}

// Bars for "budget used per project": projects without a budget have nothing to compare,
// the most used budgets come first, and eight bars are enough to read.
export function budgetRows(rows: BudgetRow[]): BudgetRow[] {
  return rows.filter((r) => r.budget > 0).sort((a, b) => b.utilization - a.utilization).slice(0, 8);
}
