'use client';

import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import type { ReactNode } from 'react';
import { COLUMN_LABELS, type Task, type TaskStatus } from '@/lib/tasks';
import { cn } from '@/lib/utils';

// Id used to drop a card into an EMPTY column (there is no card to drop onto).
export const columnId = (status: TaskStatus) => `column-${status}`;

export function BoardColumn({ status, tasks, children }: { status: TaskStatus; tasks: Task[]; children: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: columnId(status) });

  return (
    <section className="flex min-h-64 flex-col rounded-lg bg-muted/60 p-3">
      <header className="mb-3 flex items-center justify-between text-sm font-semibold">
        {COLUMN_LABELS[status]}
        <span className="rounded-full bg-background px-2 py-0.5 text-xs font-normal text-muted-foreground">{tasks.length}</span>
      </header>
      {/* SortableContext needs the ids of the cards, in the order they are shown */}
      <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <div ref={setNodeRef} className={cn('flex flex-1 flex-col gap-2 rounded-md', isOver && 'bg-primary/5')}>
          {children}
        </div>
      </SortableContext>
    </section>
  );
}
