'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { getErrorMessage } from '@/lib/errors';
import { canManageProjects } from '@/lib/permissions';
import { PROJECT_STATUSES, STATUS_LABELS, type ProjectStatus, formatDate } from '@/lib/projects';
import { createProject, fetchProjects } from '@/lib/projects-api';
import { useAuthStore } from '@/stores/auth.store';

export default function ProjectsPage() {
  const user = useAuthStore((state) => state.user);
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<ProjectStatus | ''>('');
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');

  // The status is part of the key, so each filter is cached separately.
  const projects = useQuery({
    queryKey: ['projects', status],
    queryFn: () => fetchProjects(status || undefined),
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
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Projects</h1>
        <select
          aria-label="Filter by status" value={status}
          onChange={(e) => setStatus(e.target.value as ProjectStatus | '')}
          className="rounded border border-slate-300 px-2 py-1 text-sm"
        >
          <option value="">All statuses</option>
          {PROJECT_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
        </select>
      </div>

      {user && canManageProjects(user.role) && (
        <form onSubmit={handleCreate} className="mt-4 flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-white p-4">
          <label className="text-sm">
            Name
            <input required value={name} onChange={(e) => setName(e.target.value)} className="mt-1 block rounded border border-slate-300 px-2 py-1" />
          </label>
          <label className="text-sm">
            Location
            <input value={location} onChange={(e) => setLocation(e.target.value)} className="mt-1 block rounded border border-slate-300 px-2 py-1" />
          </label>
          <button type="submit" disabled={create.isPending} className="rounded bg-slate-900 px-3 py-1.5 text-sm text-white disabled:opacity-50">
            {create.isPending ? 'Creating…' : 'New project'}
          </button>
          {create.isError && <p role="alert" className="w-full text-sm text-red-700">{getErrorMessage(create.error)}</p>}
        </form>
      )}

      {projects.isPending && <p className="mt-6 text-slate-500">Loading…</p>}
      {projects.isError && <p role="alert" className="mt-6 text-red-700">{getErrorMessage(projects.error)}</p>}
      {projects.data?.length === 0 && <p className="mt-6 text-slate-500">No projects yet.</p>}

      <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {projects.data?.map((p) => (
          <li key={p.id}>
            <Link href={`/projects/${p.id}`} className="block rounded-lg border border-slate-200 bg-white p-4 hover:border-slate-400">
              <p className="font-medium">{p.name}</p>
              <p className="text-sm text-slate-500">{p.location ?? 'No location'}</p>
              <p className="mt-2 flex justify-between text-xs text-slate-600">
                <span className="rounded bg-slate-100 px-2 py-0.5">{STATUS_LABELS[p.status]}</span>
                <span>{p.members.length} members · {formatDate(p.endDate)}</span>
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
