'use client';

import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, ClipboardList, FolderKanban, PlayCircle, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { PageHeader } from '@/components/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { getErrorMessage } from '@/lib/errors';
import { STATUS_LABELS, countByStatus } from '@/lib/projects';
import { fetchProjects } from '@/lib/projects-api';
import { useAuthStore } from '@/stores/auth.store';

function StatCard({ label, value, icon: Icon }: { label: string; value: number | string; icon: LucideIcon }) {
  return (
    <Card>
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
}

export default function DashboardPage() {
  const user = useAuthStore((state) => state.user);
  // Same query key as the projects page, so the cached list is reused.
  const projects = useQuery({ queryKey: ['projects', 'ALL'], queryFn: () => fetchProjects() });
  const counts = countByStatus(projects.data ?? []);
  const loading = projects.isPending ? '…' : undefined;

  return (
    <>
      <PageHeader title={`Welcome back${user ? `, ${user.name.split(' ')[0]}` : ''}`} description="Here is what is happening on your sites." />
      {projects.isError && <p role="alert" className="mb-4 text-sm text-destructive">{getErrorMessage(projects.error)}</p>}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total projects" value={loading ?? projects.data?.length ?? 0} icon={FolderKanban} />
        <StatCard label="Active" value={loading ?? counts.ACTIVE} icon={PlayCircle} />
        <StatCard label="Planning" value={loading ?? counts.PLANNING} icon={ClipboardList} />
        <StatCard label="Completed" value={loading ?? counts.COMPLETED} icon={CheckCircle2} />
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
