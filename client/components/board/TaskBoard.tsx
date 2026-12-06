'use client';

import {
  DndContext, DragOverlay, KeyboardSensor, PointerSensor, closestCorners, useSensor, useSensors,
  type DragEndEvent, type DragStartEvent,
} from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { getErrorMessage } from '@/lib/errors';
import type { Member } from '@/lib/projects-api';
import {
  TASK_STATUSES, blockedByCount, canCreateTask, canDragTask, dropPosition, getApiErrorCode, groupByStatus, moveTaskInList,
  type Task, type TaskStatus,
} from '@/lib/tasks';
import { createTask, fetchTasks, updateTask } from '@/lib/tasks-api';
import { useAuthStore } from '@/stores/auth.store';
import { BoardColumn, columnId } from './BoardColumn';
import { SortableTaskCard } from './SortableTaskCard';
import { TaskCard } from './TaskCard';
import { TaskFormDialog, type TaskFormValues } from './TaskFormDialog';

type DialogState = { mode: 'create' } | { mode: 'edit'; task: Task } | null;

export function TaskBoard({ projectId, members }: { projectId: string; members: Member[] }) {
  const user = useAuthStore((state) => state.user);
  const queryClient = useQueryClient();
  const tasksKey = ['tasks', projectId]; // this exact key is what live (Socket.IO) updates refresh
  const [activeId, setActiveId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<DialogState>(null);
  const justDragged = useRef(false); // stops a drop from also counting as a click

  const tasksQuery = useQuery({ queryKey: tasksKey, queryFn: () => fetchTasks(projectId) });
  const tasks = useMemo(() => tasksQuery.data ?? [], [tasksQuery.data]);
  const columns = useMemo(() => groupByStatus(tasks), [tasks]);
  const nameById = useMemo(() => new Map(members.map((m) => [m.id, m.name])), [members]);

  // A drag starts only after the mouse moved 5px, so a plain click still opens the edit dialog.
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  // ---------- moving a card (optimistic update) ----------
  const move = useMutation({
    mutationFn: ({ task, status, position }: { task: Task; status: TaskStatus; position: number }) =>
      updateTask(task.id, { version: task.version, status, position }),

    // 1) Before the request: show the move immediately, and remember the old list.
    onMutate: async ({ task, status, position }) => {
      await queryClient.cancelQueries({ queryKey: tasksKey }); // an in-flight refetch must not overwrite our change
      const previous = queryClient.getQueryData<Task[]>(tasksKey);
      queryClient.setQueryData<Task[]>(tasksKey, (old) => moveTaskInList(old ?? [], task.id, status, position));
      return { previous };
    },
    // 2a) Server said yes: store the returned task, which has the NEW version number.
    onSuccess: (updated) => {
      queryClient.setQueryData<Task[]>(tasksKey, (old) => (old ?? []).map((t) => (t.id === updated.id ? updated : t)));
    },
    // 2b) Server said no: put the old list back, so the card snaps back, and explain why.
    onError: (err, _vars, context) => {
      if (context?.previous) queryClient.setQueryData(tasksKey, context.previous);
      if (getApiErrorCode(err) === 'VERSION_CONFLICT') toast.error('Someone else changed this task, board refreshed');
      else toast.error(getErrorMessage(err)); // for example the DEPENDENCIES_NOT_DONE message from the server
    },
    // 3) Either way, ask the server for the truth once more.
    onSettled: () => queryClient.invalidateQueries({ queryKey: tasksKey }),
  });

  // ---------- drag events ----------
  const handleDragStart = (event: DragStartEvent) => setActiveId(String(event.active.id));

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    setActiveId(null);
    justDragged.current = true;
    setTimeout(() => { justDragged.current = false; }, 0);

    const task = tasks.find((t) => t.id === active.id);
    if (!over || !task || !user || !canDragTask(user.role, user.id, task)) return;

    // Where did it land? Either on an empty column, or on top of another card.
    const overTask = tasks.find((t) => t.id === over.id);
    const targetStatus: TaskStatus | undefined = overTask
      ? overTask.status
      : TASK_STATUSES.find((s) => columnId(s) === over.id);
    if (!targetStatus) return;

    // The target column without the dragged card, so "index" means "slot in the new list".
    const target = columns[targetStatus].filter((t) => t.id !== task.id);
    let index = overTask ? target.findIndex((t) => t.id === overTask.id) : target.length;
    // Moving DOWN inside the same column: the card should land after the card it was dropped on.
    if (overTask && task.status === targetStatus) {
      const oldIndex = columns[targetStatus].findIndex((t) => t.id === task.id);
      const overIndex = columns[targetStatus].findIndex((t) => t.id === overTask.id);
      if (oldIndex < overIndex) index += 1;
      if (oldIndex === index) return; // dropped back where it was: nothing to save
    }

    move.mutate({ task, status: targetStatus, position: dropPosition(target, index) });
  };

  // ---------- create / edit ----------
  const save = async (values: TaskFormValues) => {
    if (dialog?.mode === 'edit') {
      const task = dialog.task;
      try {
        await updateTask(task.id, {
          version: task.version,
          title: values.title,
          description: values.description,
          priority: values.priority,
          assigneeId: values.assigneeId,
          dependencies: values.dependencies,
          ...(values.dueDate ? { dueDate: values.dueDate } : {}),
        });
      } catch (err) {
        if (getApiErrorCode(err) === 'VERSION_CONFLICT') {
          toast.error('Someone else changed this task, board refreshed');
          queryClient.invalidateQueries({ queryKey: tasksKey });
          setDialog(null);
          return;
        }
        throw err; // the dialog shows every other error
      }
    } else {
      await createTask({
        projectId,
        title: values.title,
        ...(values.description ? { description: values.description } : {}),
        priority: values.priority,
        ...(values.assigneeId ? { assigneeId: values.assigneeId } : {}),
        ...(values.dueDate ? { dueDate: values.dueDate } : {}),
        dependencies: values.dependencies,
      });
    }
    queryClient.invalidateQueries({ queryKey: tasksKey });
    setDialog(null);
  };

  const openEdit = (task: Task) => {
    if (justDragged.current) return; // this "click" was really the end of a drag
    if (user && canCreateTask(user.role)) setDialog({ mode: 'edit', task }); // contractors cannot edit
  };

  const activeTask = tasks.find((t) => t.id === activeId);

  if (tasksQuery.isPending) return <p className="text-muted-foreground">Loading tasks…</p>;
  if (tasksQuery.isError) return <p role="alert" className="text-destructive">{getErrorMessage(tasksQuery.error)}</p>;

  return (
    <>
      {user && canCreateTask(user.role) && (
        <div className="mb-4">
          <Button type="button" onClick={() => setDialog({ mode: 'create' })}>New task</Button>
        </div>
      )}

      <DndContext sensors={sensors} collisionDetection={closestCorners} onDragStart={handleDragStart} onDragEnd={handleDragEnd} onDragCancel={() => setActiveId(null)}>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {TASK_STATUSES.map((status) => (
            <BoardColumn key={status} status={status} tasks={columns[status]}>
              {columns[status].map((task) => (
                <SortableTaskCard
                  key={task.id}
                  task={task}
                  assigneeName={task.assigneeId ? nameById.get(task.assigneeId) : undefined}
                  blockedBy={blockedByCount(task, tasks)}
                  canDrag={!!user && canDragTask(user.role, user.id, task)}
                  onOpen={openEdit}
                />
              ))}
            </BoardColumn>
          ))}
        </div>
        {/* The copy of the card that follows the mouse while dragging */}
        <DragOverlay>
          {activeTask && (
            <TaskCard
              task={activeTask}
              assigneeName={activeTask.assigneeId ? nameById.get(activeTask.assigneeId) : undefined}
              blockedBy={blockedByCount(activeTask, tasks)}
              className="shadow-lg"
            />
          )}
        </DragOverlay>
      </DndContext>

      <TaskFormDialog
        open={dialog !== null}
        onOpenChange={(open) => !open && setDialog(null)}
        task={dialog?.mode === 'edit' ? dialog.task : undefined}
        members={members}
        allTasks={tasks}
        onSubmit={save}
      />
    </>
  );
}
