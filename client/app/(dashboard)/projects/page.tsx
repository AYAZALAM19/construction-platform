'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PageHeader } from '@/components/PageHeader';
import { Pager } from '@/components/Pager';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { getErrorMessage } from '@/lib/errors';
import { canManageProjects } from '@/lib/permissions';
import { PROJECT_SORTS, PROJECT_SORT_LABELS, PROJECT_STATUSES, STATUS_LABELS, type ProjectSortKey, type ProjectStatus, formatDate } from '@/lib/projects';
import { createProject, fetchProjectsPage } from '@/lib/projects-api';
import { useDebounced } from '@/lib/useDebounced';
import { useAuthStore } from '@/stores/auth.store';

// The select needs a real value for "no filter", so "ALL" stands for it.
const PAGE_SIZE = 9;
const FILTER_ITEMS: Record<string, string> = { ALL: 'All statuses', ...STATUS_LABELS };

export default function ProjectsPage() {
  const user = useAuthStore((state) => state.user);
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<ProjectStatus | 'ALL'>('ALL');
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<ProjectSortKey>('newest');
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebounced(search.trim());
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');

  // Search, filter, sort and paging all happen on the server. Every option is part of the key,
  // so each combination is cached separately.
  const projects = useQuery({
    queryKey: ['projects', 'page', status, debouncedSearch, sortKey, page],
    queryFn: () => fetchProjectsPage({
      search: debouncedSearch, status: status === 'ALL' ? undefined : status, ...PROJECT_SORTS[sortKey], page, limit: PAGE_SIZE,
    }),
    placeholderData: (previous) => previous, // keep showing the old page while the next one loads
  });

  const create = useMutation({
    mutationFn: () => createProject({ name, location: location || undefined }),
    onSuccess: () => {
      setName('');
      setLocation('');
      queryClient.invalidateQueries({ queryKey: ['projects'] }); // refetch every project list
    },
  });

  const handleCreate = (event: FormEvent) => {
    event.preventDefault();
    create.mutate();
  };

  return (
    <>
      <PageHeader
        title="Projects"
        description="All construction sites you can access."
        actions={
          <>
          <Input aria-label="Search projects" className="w-52 bg-card" placeholder="Search name or location" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          <Select items={PROJECT_SORT_LABELS} value={sortKey} onValueChange={(v) => { setSortKey((v ?? 'newest') as ProjectSortKey); setPage(1); }}>
            <SelectTrigger aria-label="Sort projects" className="w-40 bg-card"><SelectValue /></SelectTrigger>
            <SelectContent>
              {(Object.keys(PROJECT_SORT_LABELS) as ProjectSortKey[]).map((k) => <SelectItem key={k} value={k}>{PROJECT_SORT_LABELS[k]}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select items={FILTER_ITEMS} value={status} onValueChange={(v) => { setStatus((v ?? 'ALL') as ProjectStatus | 'ALL'); setPage(1); }}>
            <SelectTrigger aria-label="Filter by status" className="w-40 bg-card">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All statuses</SelectItem>
              {PROJECT_STATUSES.map((s) => <SelectItem key={s} value={s}>{STATUS_LABELS[s]}</SelectItem>)}
            </SelectContent>
          </Select>
          </>
        }
      />

      {user && canManageProjects(user.role) && (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Add a project</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="flex flex-wrap items-end gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="project-name">Name</Label>
                <Input id="project-name" required value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="project-location">Location</Label>
                <Input id="project-location" value={location} onChange={(e) => setLocation(e.target.value)} />
              </div>
              <Button type="submit" disabled={create.isPending}>{create.isPending ? 'Creating…' : 'New project'}</Button>
              {create.isError && <p role="alert" className="w-full text-sm text-destructive">{getErrorMessage(create.error)}</p>}
            </form>
          </CardContent>
        </Card>
      )}

      {projects.isPending && <p className="mt-6 text-muted-foreground">Loading…</p>}
      {projects.isError && <p role="alert" className="mt-6 text-destructive">{getErrorMessage(projects.error)}</p>}
      {projects.data?.items.length === 0 && <p className="mt-6 text-muted-foreground">{debouncedSearch || status !== 'ALL' ? 'No project matches your search.' : 'No projects yet.'}</p>}

      <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {projects.data?.items.map((p) => (
          <li key={p.id}>
            <Link href={`/projects/${p.id}`}>
              <Card className="transition-colors hover:ring-foreground/30">
                <CardHeader>
                  <CardTitle>{p.name}</CardTitle>
                  <p className="text-sm text-muted-foreground">{p.location ?? 'No location'}</p>
                </CardHeader>
                <CardContent className="flex items-center justify-between text-xs text-muted-foreground">
                  <Badge variant="secondary">{STATUS_LABELS[p.status]}</Badge>
                  <span>{p.members.length} members · {formatDate(p.endDate)}</span>
                </CardContent>
              </Card>
            </Link>
          </li>
        ))}
      </ul>
      {projects.data && <Pager page={page} total={projects.data.total} limit={PAGE_SIZE} onPage={setPage} />}
    </>
  );
}
