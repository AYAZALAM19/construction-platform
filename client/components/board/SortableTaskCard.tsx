'use client';

import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { TaskCard } from './TaskCard';
import type { Task } from '@/lib/tasks';
import { cn } from '@/lib/utils';

interface SortableTaskCardProps {
  task: Task;
  assigneeName?: string;
  blockedBy: number;
  canDrag: boolean; // false -> the card cannot be picked up (for example another person's task for a contractor)
  onOpen: (task: Task) => void; // click -> edit dialog
}

// A TaskCard that dnd-kit can pick up and move.
export function SortableTaskCard({ task, assigneeName, blockedBy, canDrag, onOpen }: SortableTaskCardProps) {
  // useSortable gives us: listeners (mouse/keyboard handlers), a transform (where the card
  // should be drawn while moving) and isDragging.
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    disabled: !canDrag,
  });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      // while dragging, the original card is faded; the DragOverlay shows the moving copy
      className={cn(isDragging && 'opacity-40', canDrag ? 'cursor-grab' : 'cursor-default')}
      onClick={() => onOpen(task)}
      {...attributes}
      {...listeners}
    >
      <TaskCard task={task} assigneeName={assigneeName} blockedBy={blockedBy} />
    </div>
  );
}
