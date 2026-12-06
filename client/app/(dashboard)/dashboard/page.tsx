'use client';

import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle, Building2, ClipboardCheck, Flag, FolderKanban, ListChecks, PackageMinus, PackageSearch, Receipt, Users, Wallet,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { PageHeader } from '@/components/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { budgetRows, formatMoney, sumCounts, toChartData } from '@/lib/dashboard';
import { fetchDashboardStats } from '@/lib/dashboard-api';
import { getErrorMessage } from '@/lib/errors';
import { STATUS_LABELS } from '@/lib/projects';
import { fetchProjects } from '@/lib/projects-api';
import { COLUMN_LABELS } from '@/lib/tasks';
import { useAuthStore } from '@/stores/auth.store';

// One colour per status (CSS variables from globals.css, so the theme stays in one place).
const TASK_COLORS: Record<string, string> = {
  TODO: 'var(--chart-3)', IN_PROGRESS: 'var(--chart-1)', BLOCKED: 'var(--destructive)', DONE: 'var(--chart-2)',
};
const PROJECT_COLORS: Record<string, string> = {
  PLANNING: 'var(--chart-3)', ACTIVE: 'var(--chart-1)', ON_HOLD: 'var(--chart-4)', COMPLETED: 'var(--chart-2)',
};
const ALL = 'ALL'; // the filter Select needs a real value for "every project"

function StatCard({ label, value, icon: Icon, href, danger }: { label: string; value: number | string; icon: LucideIcon; href?: string; danger?: boolean }) {
  const card = (
    <Card className={href ? 'transition-colors hover:ring-foreground/30' : undefined}>
      <CardContent className="flex items-center justify-between">
        <div>
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className={`mt-1 text-3xl font-semibold ${danger ? 'text-destructive' : ''}`}>{value}</p>
        </div>
        <span className={`flex size-12 items-center justify-center rounded-full ${danger ? 'bg-destructive/10 text-destructive' : 'bg-primary/10 text-primary'}`}>
          <Icon className="size-6" />
        </span>
      </CardContent>
    </Card>
  );
  return href ? <Link href={href}>{card}</Link> : card;
}

export default function DashboardPage() {
  const user = useAuthStore((state) => state.user);
  const [projectFilter, setProjectFilter] = useState(ALL);
  const projectId = projectFilter === ALL ? undefined : projectFilter;

  // The key starts with "dashboard", so live updates (socket events) refresh it too.
  const stats = useQuery({ queryKey: ['dashboard', 'stats', projectFilter], queryFn: () => fetchDashboardStats(projectId) });
  // Same key as the projects page, so the cached list is reused.
  const projects = useQuery({ queryKey: ['projects', 'ALL'], queryFn: () => fetchProjects() });

  const data = stats.data;
  const totals = data?.totals;
  const loading = stats.isPending ? '…' : undefined;
  const taskRows = data ? toChartData(data.tasksByStatus, COLUMN_LABELS) : [];
  const projectRows = data ? toChartData(data.projectsByStatus, STATUS_LABELS) : [];
  const totalProjects = data ? sumCounts(data.projectsByStatus) : 0;
  const bars = data ? budgetRows(data.projectBudgets) : [];
  const overBudget = data ? data.projectBudgets.filter((p) => p.overBudget) : [];
  const isContractor = user?.role === 'CONTRACTOR'; // contractors have no approvals, inventory or money
  const filterItems: Record<string, string> = { [ALL]: 'All projects', ...Object.fromEntries((projects.data ?? []).map((p) => [p.id, p.name])) };

  return (
    <>
      <PageHeader
        title={`Welcome back${user ? `, ${user.name.split(' ')[0]}` : ''}`}
        description="Here is what is happening on your sites."
        actions={
          <Select items={filterItems} value={projectFilter} onValueChange={(v) => setProjectFilter(v ?? ALL)}>
            <SelectTrigger aria-label="Filter by project" className="w-52 bg-card"><SelectValue /></SelectTrigger>
            <SelectContent>
              {Object.entries(filterItems).map(([id, label]) => <SelectItem key={id} value={id}>{label}</SelectItem>)}
            </SelectContent>
          </Select>
        }
      />
      {stats.isError && <p role="alert" className="mb-4 text-sm text-destructive">{getErrorMessage(stats.error)}</p>}

      <div className={`grid gap-4 sm:grid-cols-2 ${isContractor ? 'lg:grid-cols-3' : 'lg:grid-cols-5'}`}>
        <StatCard label="Projects" value={loading ?? totals?.projects ?? 0} icon={FolderKanban} href="/projects" />
        <StatCard label="Active sites" value={loading ?? totals?.activeProjects ?? 0} icon={Building2} href="/projects" />
        {!isContractor && <StatCard label="Contractors" value={loading ?? totals?.contractors ?? 0} icon={Users} href="/contractors" />}
        <StatCard label="Pending tasks" value={loading ?? totals?.pendingTasks ?? 0} icon={ListChecks} />
        <StatCard label="Overdue tasks" value={loading ?? data?.overdueTasks ?? 0} icon={AlertTriangle} danger={(data?.overdueTasks ?? 0) > 0} />
        <StatCard label="Delayed milestones" value={loading ?? totals?.delayedMilestones ?? 0} icon={Flag} danger={(totals?.delayedMilestones ?? 0) > 0} />
        {!isContractor && <StatCard label="Material requests" value={loading ?? totals?.materialRequests ?? 0} icon={PackageSearch} href="/approvals" />}
        {!isContractor && <StatCard label="Pending approvals" value={loading ?? data?.pendingApprovals ?? 0} icon={ClipboardCheck} href="/approvals" />}
        {!isContractor && <StatCard label="Low stock items" value={loading ?? data?.lowStockItems ?? 0} icon={PackageMinus} href="/inventory" />}
        {!isContractor && <StatCard label="Estimated budget" value={loading ?? formatMoney(totals?.budget ?? 0)} icon={Wallet} />}
        {!isContractor && (
          <StatCard
            label="Actual expenses"
            value={loading ?? formatMoney(totals?.expenses ?? 0)}
            icon={Receipt}
            danger={(totals?.budget ?? 0) > 0 && (totals?.expenses ?? 0) > (totals?.budget ?? 0)}
          />
        )}
      </div>

      <Card className="mt-6">
        <CardContent>
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium">Overall progress</span>
            <span className="text-muted-foreground">{totals?.progressPercent ?? 0}% of tasks done</span>
          </div>
          <div className="mt-3 h-3 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Overall progress" aria-valuenow={totals?.progressPercent ?? 0} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${totals?.progressPercent ?? 0}%` }} />
          </div>
        </CardContent>
      </Card>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><ListChecks className="size-4" /> Tasks by status</CardTitle></CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={taskRows}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" tickLine={false} axisLine={false} fontSize={12} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} width={28} />
                <Tooltip cursor={{ fill: 'var(--muted)' }} />
                <Bar dataKey="value" name="Tasks" radius={[4, 4, 0, 0]}>
                  {taskRows.map((row) => <Cell key={row.key} fill={TASK_COLORS[row.key]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><FolderKanban className="size-4" /> Projects by status</CardTitle></CardHeader>
          <CardContent className="h-64">
            {totalProjects === 0 ? (
              <p className="pt-8 text-center text-sm text-muted-foreground">No projects yet.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={projectRows.filter((r) => r.value > 0)} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={2}>
                    {projectRows.filter((r) => r.value > 0).map((row) => <Cell key={row.key} fill={PROJECT_COLORS[row.key]} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {!isContractor && (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Wallet className="size-4" /> Budget used per project
              {overBudget.length > 0 && <Badge variant="destructive">{overBudget.length} over budget</Badge>}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {bars.length === 0 ? (
              <p className="text-sm text-muted-foreground">No project has a budget yet.</p>
            ) : (
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={bars} layout="vertical" margin={{ left: 16, right: 16 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                    <XAxis type="number" unit="%" tickLine={false} axisLine={false} fontSize={12} />
                    <YAxis type="category" dataKey="name" width={130} tickLine={false} axisLine={false} fontSize={12} />
                    <Tooltip
                      cursor={{ fill: 'var(--muted)' }}
                      formatter={(value) => [`${value}%`, 'Budget used']}
                    />
                    <ReferenceLine x={100} stroke="var(--destructive)" strokeDasharray="4 4" />
                    <Bar dataKey="utilization" name="Budget used" radius={[0, 4, 4, 0]}>
                      {bars.map((row) => <Cell key={row.projectId} fill={row.overBudget ? 'var(--destructive)' : 'var(--chart-1)'} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
            {overBudget.length > 0 && (
              <ul className="mt-3 space-y-1 text-sm">
                {overBudget.map((p) => (
                  <li key={p.projectId} className="text-destructive">
                    <Link href={`/projects/${p.projectId}`} className="font-medium hover:underline">{p.name}</Link>
                    {' '}spent {formatMoney(p.spent)} of {formatMoney(p.budget)} ({p.utilization}%)
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      <Card className="mt-6">
        <CardHeader><CardTitle>Recent projects</CardTitle></CardHeader>
        <CardContent>
          {projects.data?.length === 0 && <p className="text-sm text-muted-foreground">No projects yet.</p>}
          <ul className="divide-y">
            {projects.data?.slice(0, 5).map((p) => (
              <li key={p.id}>
                <Link href={`/projects/${p.id}`} className="flex items-center justify-between py-3 text-sm hover:text-primary">
                  <span>
                    <span className="font-medium">{p.name}</span>
                    <span className="block text-xs text-muted-foreground">{p.location ?? 'No location'}</span>
                  </span>
                  <Badge variant="secondary">{STATUS_LABELS[p.status]}</Badge>
                </Link>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </>
  );
}
