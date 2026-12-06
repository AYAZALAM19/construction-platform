'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { getErrorMessage } from '@/lib/errors';
import { canManageProjects } from '@/lib/permissions';
import { PROJECT_STATUSES, STATUS_LABELS, availableMembers, formatDate, type ProjectStatus } from '@/lib/projects';
import { addMember, fetchProject, removeMember, updateProject } from '@/lib/projects-api';
import { fetchUsers } from '@/lib/users-api';
import { useAuthStore } from '@/stores/auth.store';

export default function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const user = useAuthStore((state) => state.user);
  const queryClient = useQueryClient();
  const [selectedUser, setSelectedUser] = useState('');
  const canManage = !!user && canManageProjects(user.role);

  const project = useQuery({ queryKey: ['project', id], queryFn: () => fetchProject(id) });
  // Only managers may list users (the API enforces it too), so other roles do not ask.
  const users = useQuery({ queryKey: ['users'], queryFn: fetchUsers, enabled: canManage });

  // Every change returns the updated project, so we put it straight into the cache.
  const onChanged = (updated: Awaited<ReturnType<typeof fetchProject>>) => {
    queryClient.setQueryData(['project', id], updated);
    queryClient.invalidateQueries({ queryKey: ['projects'] });
  };
  const changeStatus = useMutation({ mutationFn: (status: ProjectStatus) => updateProject(id, { status }), onSuccess: onChanged });
  const add = useMutation({
    mutationFn: () => addMember(id, selectedUser),
    onSuccess: (updated) => {
      setSelectedUser('');
      onChanged(updated);
    },
  });
  const remove = useMutation({ mutationFn: (userId: string) => removeMember(id, userId), onSuccess: onChanged });

  if (project.isPending) return <p className="text-slate-500">Loading…</p>;
  if (project.isError) return <p role="alert" className="text-red-700">{getErrorMessage(project.error)}</p>;

  const p = project.data;
  const candidates = availableMembers(users.data ?? [], p.members);
  const error = changeStatus.error ?? add.error ?? remove.error;

  return (
    <>
      <Link href="/projects" className="text-sm text-slate-500 hover:underline">← Projects</Link>
      <div className="mt-2 flex items-center justify-between">
        <h1 className="text-2xl font-semibold">{p.name}</h1>
        <Link href={`/projects/${p.id}/board`} className="rounded bg-slate-900 px-3 py-1.5 text-sm text-white">Task board</Link>
      </div>
      <p className="mt-1 text-slate-600">{p.description ?? 'No description'}</p>

      <dl className="mt-4 grid max-w-xl grid-cols-2 gap-2 text-sm">
        <dt className="text-slate-500">Location</dt><dd>{p.location ?? '—'}</dd>
        <dt className="text-slate-500">Start</dt><dd>{formatDate(p.startDate)}</dd>
        <dt className="text-slate-500">End</dt><dd>{formatDate(p.endDate)}</dd>
        <dt className="text-slate-500">Status</dt>
        <dd>
          {canManage ? (
            <select
              aria-label="Project status" value={p.status}
              onChange={(e) => changeStatus.mutate(e.target.value as ProjectStatus)}
              className="rounded border border-slate-300 px-2 py-1"
            >
              {PROJECT_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
            </select>
          ) : STATUS_LABELS[p.status]}
        </dd>
      </dl>

      <h2 className="mt-8 text-lg font-semibold">Members</h2>
      {p.members.length === 0 && <p className="text-sm text-slate-500">Nobody assigned yet.</p>}
      <ul className="mt-2 max-w-xl divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
        {p.members.map((m) => (
          <li key={m.id} className="flex items-center justify-between px-4 py-2 text-sm">
            <span>{m.name} <span className="text-slate-500">· {m.role}</span></span>
            {canManage && (
              <button type="button" onClick={() => remove.mutate(m.id)} className="text-red-700 hover:underline">Remove</button>
            )}
          </li>
        ))}
      </ul>

      {canManage && (
        <div className="mt-3 flex max-w-xl gap-2">
          <select
            aria-label="Person to add" value={selectedUser} onChange={(e) => setSelectedUser(e.target.value)}
            className="flex-1 rounded border border-slate-300 px-2 py-1 text-sm"
          >
            <option value="">Add a person…</option>
            {candidates.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.role})</option>)}
          </select>
          <button
            type="button" disabled={!selectedUser || add.isPending} onClick={() => add.mutate()}
            className="rounded bg-slate-900 px-3 py-1 text-sm text-white disabled:opacity-50"
          >
            Add
          </button>
        </div>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{getErrorMessage(error)}</p>}
    </>
  );
}
