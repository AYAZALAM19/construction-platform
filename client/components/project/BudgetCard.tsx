'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Wallet } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { formatMoney } from '@/lib/dashboard';
import { getErrorMessage } from '@/lib/errors';
import { CATEGORY_LABELS, EXPENSE_CATEGORIES, addExpense, fetchBudget, fetchExpenses, type ExpenseCategory } from '@/lib/finance-api';
import { formatDate } from '@/lib/projects';
import { updateProject } from '@/lib/projects-api';

// Budget against real spending for ONE project. Only shown to people the API allows to see money.
export function BudgetCard({ projectId }: { projectId: string }) {
  const queryClient = useQueryClient();
  const [budgetText, setBudgetText] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('MATERIAL');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');

  const budget = useQuery({ queryKey: ['budget', projectId], queryFn: () => fetchBudget(projectId) });
  const expenses = useQuery({ queryKey: ['expenses', projectId], queryFn: () => fetchExpenses(projectId) });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['budget', projectId] });
    queryClient.invalidateQueries({ queryKey: ['expenses', projectId] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };
  const saveBudget = useMutation({
    mutationFn: () => updateProject(projectId, { budget: Number(budgetText) }),
    onSuccess: () => {
      setBudgetText('');
      refresh();
    },
  });
  const spend = useMutation({
    mutationFn: () => addExpense({ projectId, category, amount: Number(amount), description: description.trim() || undefined }),
    onSuccess: () => {
      setAmount('');
      setDescription('');
      refresh();
    },
  });

  const b = budget.data;
  const used = Math.min(b?.utilization ?? 0, 100); // the bar stops at 100%, the number can go higher
  const error = budget.error ?? saveBudget.error ?? spend.error;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    spend.mutate();
  };

  return (
    <Card className="lg:col-span-2">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Wallet className="size-4" /> Budget and expenses
          {b?.overBudget && <Badge variant="destructive">Over budget</Badge>}
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-6 lg:grid-cols-2">
        <div>
          <dl className="grid grid-cols-3 gap-3 text-sm">
            <div><dt className="text-muted-foreground">Estimated</dt><dd className="text-lg font-semibold">{formatMoney(b?.budget ?? 0)}</dd></div>
            <div><dt className="text-muted-foreground">Spent</dt><dd className="text-lg font-semibold">{formatMoney(b?.spent ?? 0)}</dd></div>
            <div>
              <dt className="text-muted-foreground">Remaining</dt>
              <dd className={`text-lg font-semibold ${b?.overBudget ? 'text-destructive' : ''}`}>{formatMoney(b?.remaining ?? 0)}</dd>
            </div>
          </dl>

          <div className="mt-4 h-3 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Budget used" aria-valuenow={b?.utilization ?? 0} aria-valuemin={0} aria-valuemax={100}>
            <div className={`h-full rounded-full transition-all ${b?.overBudget ? 'bg-destructive' : 'bg-primary'}`} style={{ width: `${used}%` }} />
          </div>
          <p className="mt-1 text-xs text-muted-foreground">{b?.utilization ?? 0}% of the budget used</p>

          {b && (
            <ul className="mt-3 space-y-1 text-sm">
              {EXPENSE_CATEGORIES.filter((c) => b.byCategory[c] > 0).map((c) => (
                <li key={c} className="flex justify-between"><span className="text-muted-foreground">{CATEGORY_LABELS[c]}</span><span>{formatMoney(b.byCategory[c])}</span></li>
              ))}
            </ul>
          )}

          <form
            className="mt-4 flex gap-2 border-t pt-4"
            onSubmit={(e) => {
              e.preventDefault();
              saveBudget.mutate();
            }}
          >
            <Input aria-label="New estimated budget" type="number" min="0" placeholder="Set estimated budget (₹)" value={budgetText} onChange={(e) => setBudgetText(e.target.value)} />
            <Button type="submit" variant="outline" disabled={budgetText === '' || saveBudget.isPending}>Save</Button>
          </form>
        </div>

        <div>
          <form onSubmit={submit} className="grid gap-2">
            <p className="text-sm font-medium">Record an expense</p>
            <div className="flex gap-2">
              <Select items={CATEGORY_LABELS} value={category} onValueChange={(v) => v && setCategory(v as ExpenseCategory)}>
                <SelectTrigger aria-label="Expense category" className="w-44"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {EXPENSE_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{CATEGORY_LABELS[c]}</SelectItem>)}
                </SelectContent>
              </Select>
              <Input aria-label="Expense amount" type="number" min="1" step="any" required placeholder="Amount (₹)" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
            <div className="flex gap-2">
              <Input aria-label="Expense note" placeholder="Note (optional)" value={description} onChange={(e) => setDescription(e.target.value)} />
              <Button type="submit" disabled={Number(amount) <= 0 || spend.isPending}>Add</Button>
            </div>
          </form>

          <ul className="mt-4 divide-y text-sm">
            {expenses.data?.length === 0 && <li className="py-2 text-muted-foreground">No expenses recorded yet.</li>}
            {expenses.data?.slice(0, 5).map((x) => (
              <li key={x.id} className="flex items-center justify-between py-2">
                <span>
                  {CATEGORY_LABELS[x.category]}
                  <span className="block text-xs text-muted-foreground">{formatDate(x.spentOn)}{x.description ? ` · ${x.description}` : ''}</span>
                </span>
                <span className="font-medium">{formatMoney(x.amount)}</span>
              </li>
            ))}
          </ul>
        </div>
        {error && <p role="alert" className="text-sm text-destructive lg:col-span-2">{getErrorMessage(error)}</p>}
      </CardContent>
    </Card>
  );
}
