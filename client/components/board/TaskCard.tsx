import { CalendarDays, Lock } from 'lucide-react';
import { UserAvatar } from '@/components/UserAvatar';
import { Badge } from '@/components/ui/badge';
import { formatDate } from '@/lib/projects';
import { PRIORITY_LABELS, type Task } from '@/lib/tasks';
import { cn } from '@/lib/utils';

interface TaskCardProps {
  task: Task;
  assigneeName?: string;
  blockedBy: number; // how many dependencies are not DONE yet
  className?: string;
}

// Only draws a card. Dragging is added by SortableTaskCard, so the same card can also
// be shown inside the DragOverlay (the "ghost" that follows the mouse).
export function TaskCard({ task, assigneeName, blockedBy, className }: TaskCardProps) {
  return (
    <div className={cn('rounded-md border bg-card p-3 text-sm shadow-sm', className)}>
      <p className="font-medium">{task.title}</p>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        {/* HIGH stands out in red; the other priorities stay quiet */}
        <Badge variant={task.priority === 'HIGH' ? 'destructive' : 'secondary'}>{PRIORITY_LABELS[task.priority]}</Badge>
        {task.dueDate && (
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <CalendarDays className="size-3.5" />
            {formatDate(task.dueDate)}
          </span>
        )}
        {blockedBy > 0 && (
          <span className="flex items-center gap-1 text-xs text-amber-600" title="Finish these tasks first">
            <Lock className="size-3.5" />
            Blocked by {blockedBy}
          </span>
        )}
      </div>

      {assigneeName && (
        <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
          <UserAvatar name={assigneeName} className="size-6 text-[10px]" />
          {assigneeName}
        </div>
      )}
    </div>
  );
}
