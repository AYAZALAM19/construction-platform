'use client';

import { useState, type FormEvent } from 'react';
import { TaskComments } from '@/components/board/TaskComments';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import type { Member } from '@/lib/projects-api';
import { PRIORITY_LABELS, TASK_PRIORITIES, availableDependencies, type Task, type TaskPriority } from '@/lib/tasks';
import { getErrorMessage } from '@/lib/errors';

// What the form hands back. The board decides whether it is a create or an update.
export interface TaskFormValues {
  title: string;
  description: string;
  priority: TaskPriority;
  assigneeId: string | null;
  dueDate: string; // "yyyy-mm-dd" or "" when empty
  dependencies: string[];
}

interface TaskFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task?: Task; // set -> edit mode, missing -> create mode
  members: Member[];
  allTasks: Task[];
  onSubmit: (values: TaskFormValues) => Promise<void>;
}

const NO_ASSIGNEE = 'NONE'; // the Select needs a real value for "nobody"

export function TaskFormDialog({ open, onOpenChange, task, members, allTasks, onSubmit }: TaskFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{task ? 'Edit task' : 'New task'}</DialogTitle>
        </DialogHeader>
        {/* The form is only mounted while the dialog is open, so its fields start fresh every time. */}
        <TaskForm task={task} members={members} allTasks={allTasks} onSubmit={onSubmit} onCancel={() => onOpenChange(false)} />
        {task && <TaskComments taskId={task.id} />}
      </DialogContent>
    </Dialog>
  );
}

function TaskForm({ task, members, allTasks, onSubmit, onCancel }: Omit<TaskFormDialogProps, 'open' | 'onOpenChange'> & { onCancel: () => void }) {
  const [title, setTitle] = useState(task?.title ?? '');
  const [description, setDescription] = useState(task?.description ?? '');
  const [priority, setPriority] = useState<TaskPriority>(task?.priority ?? 'MEDIUM');
  const [assignee, setAssignee] = useState(task?.assigneeId ?? NO_ASSIGNEE);
  const [dueDate, setDueDate] = useState(task?.dueDate ? task.dueDate.slice(0, 10) : '');
  const [dependencies, setDependencies] = useState<string[]>(task?.dependencies ?? []);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // Select shows the label of the chosen value, so it needs a value -> label map.
  const assigneeLabels: Record<string, string> = { [NO_ASSIGNEE]: 'Unassigned', ...Object.fromEntries(members.map((m) => [m.id, m.name])) };
  const dependencyChoices = availableDependencies(allTasks, task?.id);

  const toggleDependency = (id: string, checked: boolean) =>
    setDependencies((current) => (checked ? [...current, id] : current.filter((d) => d !== id)));

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await onSubmit({ title, description, priority, assigneeId: assignee === NO_ASSIGNEE ? null : assignee, dueDate, dependencies });
    } catch (err) {
      setError(getErrorMessage(err)); // for example a circular dependency, shown inside the dialog
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="task-title">Title</Label>
        <Input id="task-title" required value={title} onChange={(e) => setTitle(e.target.value)} />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="task-description">Description</Label>
        <Textarea id="task-description" value={description} onChange={(e) => setDescription(e.target.value)} />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>Priority</Label>
          <Select items={PRIORITY_LABELS} value={priority} onValueChange={(v) => v && setPriority(v as TaskPriority)}>
            <SelectTrigger aria-label="Priority" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              {TASK_PRIORITIES.map((p) => <SelectItem key={p} value={p}>{PRIORITY_LABELS[p]}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="task-due">Due date</Label>
          <Input id="task-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label>Assignee</Label>
        <Select items={assigneeLabels} value={assignee} onValueChange={(v) => setAssignee(v ?? NO_ASSIGNEE)}>
          <SelectTrigger aria-label="Assignee" className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={NO_ASSIGNEE}>Unassigned</SelectItem>
            {members.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-1.5">
        <Label>Must be done first</Label>
        {dependencyChoices.length === 0 && <p className="text-xs text-muted-foreground">No other tasks yet.</p>}
        <div className="max-h-32 space-y-1.5 overflow-y-auto rounded-md border p-2">
          {dependencyChoices.map((t) => (
            <label key={t.id} className="flex items-center gap-2 text-sm">
              <Checkbox checked={dependencies.includes(t.id)} onCheckedChange={(checked) => toggleDependency(t.id, checked === true)} />
              {t.title}
            </label>
          ))}
        </div>
      </div>

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
        <Button type="submit" disabled={saving}>{saving ? 'Saving…' : task ? 'Save changes' : 'Create task'}</Button>
      </DialogFooter>
    </form>
  );
}
