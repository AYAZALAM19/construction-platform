'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { PageHeader } from '@/components/PageHeader';
import { BudgetCard } from '@/components/project/BudgetCard';
import { MilestonesCard } from '@/components/project/MilestonesCard';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button, buttonVariants } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { getErrorMessage } from '@/lib/errors';
import { canManageProjects, canSeeMoney } from '@/lib/permissions';
import { PROJECT_STATUSES, STATUS_LABELS, availableMembers, formatDate, type ProjectStatus } from '@/lib/projects';
import { addMember, fetchProject, removeMember, updateProject } from '@/lib/projects-api';
import { fetchUsers } from '@/lib/users-api';
import { UserAvatar } from '@/components/UserAvatar';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth.store';

export default function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const user = useAuthStore((state) => state.user);
  const queryClient = useQueryClient();
  const [selectedUser, setSelectedUser] = useState('');
  const canManage = !!user && canManageProjects(user.role);
  const showMoney = !!user && canSeeMoney(user.role);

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

  if (project.isPending) return <p className="text-muted-foreground">Loading…</p>;
  if (project.isError) return <p role="alert" className="text-destructive">{getErrorMessage(project.error)}</p>;

  const p = project.data;
  const candidates = availableMembers(users.data ?? [], p.members);
  // Select shows the label of the chosen value, so it needs a value -> label map.
  const candidateLabels = Object.fromEntries(candidates.map((u) => [u.id, `${u.name} (${u.role})`]));
  const error = changeStatus.error ?? add.error ?? remove.error;

  return (
    <>
      <Link href="/projects" className="mb-2 inline-block text-sm text-muted-foreground hover:underline">← Projects</Link>
      <PageHeader
        title={p.name}
        description={p.description ?? 'No description'}
        actions={<Link href={`/projects/${p.id}/board`} className={cn(buttonVariants())}>Task board</Link>}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Details</CardTitle></CardHeader>
          <CardContent>
            <dl className="grid grid-cols-[8rem_1fr] items-center gap-x-4 gap-y-3 text-sm">
              <dt className="text-muted-foreground">Location</dt><dd>{p.location ?? '—'}</dd>
              <dt className="text-muted-foreground">Start date</dt><dd>{formatDate(p.startDate)}</dd>
              <dt className="text-muted-foreground">End date</dt><dd>{formatDate(p.endDate)}</dd>
              <dt className="text-muted-foreground">Status</dt>
              <dd>
                {canManage ? (
                  <Select items={STATUS_LABELS} value={p.status} onValueChange={(v) => v && changeStatus.mutate(v as ProjectStatus)}>
                    <SelectTrigger aria-label="Project status" className="w-40"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {PROJECT_STATUSES.map((st) => <SelectItem key={st} value={st}>{STATUS_LABELS[st]}</SelectItem>)}
                    </SelectContent>
                  </Select>
                ) : STATUS_LABELS[p.status]}
              </dd>
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Members ({p.members.length})</CardTitle></CardHeader>
          <CardContent>
            {p.members.length === 0 && <p className="text-sm text-muted-foreground">Nobody assigned yet.</p>}
            <ul className="divide-y">
              {p.members.map((m) => (
                <li key={m.id} className="flex items-center justify-between py-2 text-sm">
                  <span className="flex items-center gap-3">
                    <UserAvatar name={m.name} />
                    <span>
                      {m.name}
                      <span className="block text-xs text-muted-foreground">{m.role.replace('_', ' ')}</span>
                    </span>
                  </span>
                  {canManage && (
                    <Button type="button" variant="destructive" size="sm" onClick={() => remove.mutate(m.id)}>Remove</Button>
                  )}
                </li>
              ))}
            </ul>

            {canManage && (
              <div className="mt-4 flex gap-2 border-t pt-4">
                <Select items={candidateLabels} value={selectedUser || null} onValueChange={(v) => setSelectedUser(v ?? '')}>
                  <SelectTrigger aria-label="Person to add" className="flex-1">
                    <SelectValue placeholder="Add a person…" />
                  </SelectTrigger>
                  <SelectContent>
                    {candidates.map((u) => <SelectItem key={u.id} value={u.id}>{u.name} ({u.role})</SelectItem>)}
                  </SelectContent>
                </Select>
                <Button type="button" disabled={!selectedUser || add.isPending} onClick={() => add.mutate()}>Add</Button>
              </div>
            )}
          </CardContent>
        </Card>

        {showMoney && <BudgetCard projectId={p.id} />}
        <MilestonesCard projectId={p.id} milestones={p.milestones} canManage={canManage} />
      </div>
      {error && <p role="alert" className="mt-4 text-sm text-destructive">{getErrorMessage(error)}</p>}
    </>
  );
}
