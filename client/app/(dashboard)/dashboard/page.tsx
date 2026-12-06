'use client';

import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ClipboardCheck, FolderKanban, ListChecks, PackageMinus, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { PageHeader } from '@/components/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { fetchDashboardStats } from '@/lib/dashboard-api';
import { sumCounts, toChartData } from '@/lib/dashboard';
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

function StatCard({ label, value, icon: Icon, href }: { label: string; value: number | string; icon: LucideIcon; href?: string }) {
  const card = (
    <Card className={href ? 'transition-colors hover:ring-foreground/30' : undefined}>
      <CardContent className="flex items-center justify-between">
        <div>
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="mt-1 text-3xl font-semibold">{value}</p>
        </div>
        <span className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Icon className="size-6" />
        </span>
      </CardContent>
    </Card>
  );
  return href ? <Link href={href}>{card}</Link> : card;
}

export default function DashboardPage() {
  const user = useAuthStore((state) => state.user);
  const stats = useQuery({ queryKey: ['dashboard', 'stats'], queryFn: fetchDashboardStats });
  // Same key as the projects page, so the cached list is reused.
  const projects = useQuery({ queryKey: ['projects', 'ALL'], queryFn: () => fetchProjects() });

  const data = stats.data;
  const loading = stats.isPending ? '…' : undefined;
  const taskRows = data ? toChartData(data.tasksByStatus, COLUMN_LABELS) : [];
  const projectRows = data ? toChartData(data.projectsByStatus, STATUS_LABELS) : [];
  const totalProjects = data ? sumCounts(data.projectsByStatus) : 0;
  const canSeeStock = user?.role !== 'CONTRACTOR'; // contractors have no approvals or inventory

  return (
    <>
      <PageHeader title={`Welcome back${user ? `, ${user.name.split(' ')[0]}` : ''}`} description="Here is what is happening on your sites." />
      {stats.isError && <p role="alert" className="mb-4 text-sm text-destructive">{getErrorMessage(stats.error)}</p>}

      <div className={`grid gap-4 sm:grid-cols-2 ${canSeeStock ? 'lg:grid-cols-4' : 'lg:grid-cols-2'}`}>
        <StatCard label="Projects" value={loading ?? totalProjects} icon={FolderKanban} href="/projects" />
        <StatCard label="Overdue tasks" value={loading ?? data?.overdueTasks ?? 0} icon={AlertTriangle} />
        {canSeeStock && <StatCard label="Pending approvals" value={loading ?? data?.pendingApprovals ?? 0} icon={ClipboardCheck} href="/approvals" />}
        {canSeeStock && <StatCard label="Low stock items" value={loading ?? data?.lowStockItems ?? 0} icon={PackageMinus} href="/inventory" />}
      </div>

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
