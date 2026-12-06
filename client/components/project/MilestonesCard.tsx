'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Flag } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { getErrorMessage } from '@/lib/errors';
import { addMilestone, updateMilestone } from '@/lib/finance-api';
import { groupByPhase, isDelayed } from '@/lib/milestones';
import { formatDate } from '@/lib/projects';
import type { Milestone, ProjectDetail } from '@/lib/projects-api';

// The project plan: milestones grouped by phase. Managers can add them and tick them off.
export function MilestonesCard({ projectId, milestones, canManage }: { projectId: string; milestones: Milestone[] | undefined; canManage: boolean }) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState('');
  const [phase, setPhase] = useState('');
  const [dueDate, setDueDate] = useState('');

  const onChanged = (updated: ProjectDetail) => {
    queryClient.setQueryData(['project', projectId], updated);
    queryClient.invalidateQueries({ queryKey: ['dashboard'] }); // "delayed milestones" may change
  };
  const add = useMutation({
    mutationFn: () => addMilestone(projectId, { title: title.trim(), phase: phase.trim() || undefined, dueDate }),
    onSuccess: (updated) => {
      setTitle('');
      setPhase('');
      setDueDate('');
      onChanged(updated);
    },
  });
  const toggle = useMutation({
    mutationFn: (m: Milestone) => updateMilestone(projectId, m.id, { status: m.status === 'COMPLETED' ? 'PENDING' : 'COMPLETED' }),
    onSuccess: onChanged,
  });

  const groups = groupByPhase(milestones);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    add.mutate();
  };
  const error = add.error ?? toggle.error;

  return (
    <Card className="lg:col-span-2">
      <CardHeader><CardTitle className="flex items-center gap-2"><Flag className="size-4" /> Phases and milestones</CardTitle></CardHeader>
      <CardContent>
        {groups.length === 0 && <p className="text-sm text-muted-foreground">No milestones yet.</p>}
        <div className="grid gap-4 md:grid-cols-3">
          {groups.map((g) => (
            <section key={g.phase}>
              <h3 className="mb-2 text-sm font-semibold">{g.phase}</h3>
              <ul className="space-y-2">
                {g.milestones.map((m) => (
                  <li key={m.id} className="rounded-lg border p-3 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <span className={m.status === 'COMPLETED' ? 'text-muted-foreground line-through' : 'font-medium'}>{m.title}</span>
                      {m.status === 'COMPLETED' ? <Badge variant="secondary">Done</Badge> : isDelayed(m) ? <Badge variant="destructive">Delayed</Badge> : <Badge variant="outline">Pending</Badge>}
                    </div>
                    <div className="mt-1 flex items-center justify-between text-xs text-muted-foreground">
                      <span>Due {formatDate(m.dueDate)}</span>
                      {canManage && (
                        <Button type="button" variant="ghost" size="sm" disabled={toggle.isPending} onClick={() => toggle.mutate(m)}>
                          {m.status === 'COMPLETED' ? 'Reopen' : 'Mark done'}
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        {canManage && (
          <form onSubmit={submit} className="mt-4 flex flex-wrap gap-2 border-t pt-4">
            <Input aria-label="Milestone title" className="min-w-48 flex-1" required placeholder="Milestone, for example Roof slab done" value={title} onChange={(e) => setTitle(e.target.value)} />
            <Input aria-label="Phase" className="w-40" placeholder="Phase (optional)" value={phase} onChange={(e) => setPhase(e.target.value)} />
            <Input aria-label="Due date" className="w-44" type="date" required value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            <Button type="submit" disabled={!title.trim() || !dueDate || add.isPending}>Add milestone</Button>
          </form>
        )}
        {error && <p role="alert" className="mt-2 text-sm text-destructive">{getErrorMessage(error)}</p>}
      </CardContent>
    </Card>
  );
}
