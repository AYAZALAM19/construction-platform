import { AxiosError, AxiosHeaders } from 'axios';
import { describe, expect, it } from 'vitest';
import {
  availableDependencies, blockedByCount, canCreateTask, canDragTask, dropPosition, getApiErrorCode, groupByStatus,
  moveTaskInList, positionBetween, TASK_STATUSES, type Task,
} from '@/lib/tasks';

function makeTask(over: Partial<Task> = {}): Task {
  return {
    id: 't', orgId: 'o', projectId: 'p', title: 'T', status: 'TODO', priority: 'MEDIUM', assigneeId: null,
    dependencies: [], position: 1000, version: 0, createdBy: 'u', createdAt: '', updatedAt: '', ...over,
  };
}

describe('positionBetween', () => {
  it('is the midpoint between two neighbours', () => {
    expect(positionBetween(1000, 2000)).toBe(1500);
  });
  it('goes 1000 after the last card when dropped at the end', () => {
    expect(positionBetween(2000, undefined)).toBe(3000);
  });
  it('goes 1000 before the first card when dropped at the top', () => {
    expect(positionBetween(undefined, 1000)).toBe(0);
  });
  it('starts at 1000 in an empty column', () => {
    expect(positionBetween(undefined, undefined)).toBe(1000);
  });
});

describe('dropPosition', () => {
  const column = [makeTask({ id: 'a', position: 1000 }), makeTask({ id: 'b', position: 2000 }), makeTask({ id: 'c', position: 3000 })];
  it('top / middle / end of a column', () => {
    expect(dropPosition(column, 0)).toBe(0);
    expect(dropPosition(column, 1)).toBe(1500);
    expect(dropPosition(column, 3)).toBe(4000);
  });
  it('empty column', () => {
    expect(dropPosition([], 0)).toBe(1000);
  });
});

describe('groupByStatus', () => {
  it('puts tasks in their column, sorted by position, with all four columns present', () => {
    const grouped = groupByStatus([
      makeTask({ id: 'b', status: 'TODO', position: 2000 }),
      makeTask({ id: 'a', status: 'TODO', position: 1000 }),
      makeTask({ id: 'c', status: 'DONE', position: 500 }),
    ]);
    expect(Object.keys(grouped)).toEqual([...TASK_STATUSES]);
    expect(grouped.TODO.map((t) => t.id)).toEqual(['a', 'b']);
    expect(grouped.DONE.map((t) => t.id)).toEqual(['c']);
    expect(grouped.BLOCKED).toEqual([]);
  });
});

describe('blockedByCount', () => {
  const dep1 = makeTask({ id: 'd1', status: 'DONE' });
  const dep2 = makeTask({ id: 'd2', status: 'IN_PROGRESS' });
  const all = [dep1, dep2];
  it('counts only the dependencies that are not DONE', () => {
    expect(blockedByCount(makeTask({ dependencies: ['d1', 'd2'] }), all)).toBe(1);
  });
  it('is 0 without dependencies or when all are done', () => {
    expect(blockedByCount(makeTask(), all)).toBe(0);
    expect(blockedByCount(makeTask({ dependencies: ['d1'] }), all)).toBe(0);
  });
  it('ignores a dependency that is not in the list', () => {
    expect(blockedByCount(makeTask({ dependencies: ['gone'] }), all)).toBe(0);
  });
});

describe('role helpers', () => {
  it('canCreateTask: only ORG_ADMIN, PROJECT_MANAGER and SITE_ENGINEER', () => {
    expect(canCreateTask('ORG_ADMIN')).toBe(true);
    expect(canCreateTask('PROJECT_MANAGER')).toBe(true);
    expect(canCreateTask('SITE_ENGINEER')).toBe(true);
    expect(canCreateTask('CONTRACTOR')).toBe(false);
    expect(canCreateTask('SUPER_ADMIN')).toBe(false);
  });

  it('canDragTask: staff can drag any task', () => {
    expect(canDragTask('SITE_ENGINEER', 'u1', makeTask({ assigneeId: 'someone-else' }))).toBe(true);
    expect(canDragTask('ORG_ADMIN', 'u1', makeTask())).toBe(true);
  });

  it('canDragTask: a contractor can drag only tasks assigned to them', () => {
    expect(canDragTask('CONTRACTOR', 'u1', makeTask({ assigneeId: 'u1' }))).toBe(true);
    expect(canDragTask('CONTRACTOR', 'u1', makeTask({ assigneeId: 'u2' }))).toBe(false);
    expect(canDragTask('CONTRACTOR', 'u1', makeTask({ assigneeId: null }))).toBe(false);
  });

  it('canDragTask: SUPER_ADMIN is read-only', () => {
    expect(canDragTask('SUPER_ADMIN', 'u1', makeTask())).toBe(false);
  });
});

describe('moveTaskInList (optimistic update)', () => {
  it('changes status and position of one task, and leaves the others and the original untouched', () => {
    const original = [makeTask({ id: 'a' }), makeTask({ id: 'b' })];
    const moved = moveTaskInList(original, 'a', 'DONE', 2500);
    expect(moved.find((t) => t.id === 'a')).toMatchObject({ status: 'DONE', position: 2500 });
    expect(moved.find((t) => t.id === 'b')).toBe(original[1]);
    expect(original[0].status).toBe('TODO');
  });
});

describe('availableDependencies', () => {
  it('excludes the task itself and tasks that already depend on it', () => {
    const tasks = [makeTask({ id: 'a' }), makeTask({ id: 'b', dependencies: ['a'] }), makeTask({ id: 'c' })];
    expect(availableDependencies(tasks, 'a').map((t) => t.id)).toEqual(['c']);
  });
  it('for a new task (no id) every task is available', () => {
    expect(availableDependencies([makeTask({ id: 'a' })], undefined)).toHaveLength(1);
  });
});

describe('getApiErrorCode', () => {
  const apiError = (code: string) =>
    new AxiosError('x', 'ERR_BAD_REQUEST', undefined, undefined, {
      status: 409, data: { error: { code, message: 'm' } }, statusText: '', headers: {}, config: { headers: new AxiosHeaders() },
    });
  it('reads the code from the API error format', () => {
    expect(getApiErrorCode(apiError('VERSION_CONFLICT'))).toBe('VERSION_CONFLICT');
  });
  it('is undefined for other errors', () => {
    expect(getApiErrorCode(new Error('boom'))).toBeUndefined();
  });
});
