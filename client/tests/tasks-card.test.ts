import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TaskCard } from '@/components/board/TaskCard';
import type { Task } from '@/lib/tasks';

const task: Task = {
  id: 't1', orgId: 'o', projectId: 'p', title: 'Pour concrete', status: 'TODO', priority: 'HIGH', assigneeId: 'u1',
  dueDate: '2026-06-10T00:00:00.000Z', dependencies: ['a', 'b'], position: 1000, version: 2, createdBy: 'u', createdAt: '', updatedAt: '',
};

const render = (props: Partial<Parameters<typeof TaskCard>[0]> = {}) =>
  renderToStaticMarkup(createElement(TaskCard, { task, blockedBy: 0, ...props }));

describe('TaskCard', () => {
  it('shows the title, priority and due date', () => {
    const html = render();
    expect(html).toContain('Pour concrete');
    expect(html).toContain('High');
    expect(html).toContain('2026');
  });

  it('shows the blocked-by indicator only when something is unfinished', () => {
    expect(render({ blockedBy: 2 })).toContain('Blocked by 2');
    expect(render({ blockedBy: 0 })).not.toContain('Blocked by');
  });

  it('shows the assignee name with initials when known', () => {
    const html = render({ assigneeName: 'Sana Engineer' });
    expect(html).toContain('Sana Engineer');
    expect(html).toContain('SE');
  });
});
