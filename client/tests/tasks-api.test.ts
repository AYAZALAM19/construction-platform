// @vitest-environment jsdom
import type { InternalAxiosRequestConfig } from 'axios';
import { describe, expect, it } from 'vitest';
import { api } from '@/lib/api';
import { createTask, fetchTask, fetchTasks, updateTask } from '@/lib/tasks-api';

// A fake adapter records the outgoing request, so nothing goes over the network.
function fakeNetwork(reply: unknown) {
  const sent: InternalAxiosRequestConfig[] = [];
  api.defaults.adapter = async (config) => {
    sent.push(config);
    return { data: reply, status: 200, statusText: 'OK', headers: {}, config };
  };
  return sent;
}

const task = { id: 't1', title: 'Pour concrete', status: 'TODO', version: 0 };

describe('tasks api', () => {
  it('fetchTasks asks for one project and returns the items', async () => {
    const sent = fakeNetwork({ items: [task] });
    expect(await fetchTasks('p1')).toEqual([task]);
    expect(sent[0].method).toBe('get');
    expect(sent[0].url).toBe('/tasks');
    expect(sent[0].params).toEqual({ projectId: 'p1' });
  });

  it('fetchTask gets one task', async () => {
    const sent = fakeNetwork({ task });
    expect(await fetchTask('t1')).toEqual(task);
    expect(sent[0].url).toBe('/tasks/t1');
  });

  it('createTask posts the form including the projectId', async () => {
    const sent = fakeNetwork({ task });
    await createTask({ projectId: 'p1', title: 'Pour concrete', priority: 'HIGH', dependencies: ['t0'] });
    expect(sent[0].method).toBe('post');
    expect(sent[0].url).toBe('/tasks');
    expect(JSON.parse(sent[0].data)).toEqual({ projectId: 'p1', title: 'Pour concrete', priority: 'HIGH', dependencies: ['t0'] });
  });

  it('updateTask patches and always sends the version we last saw', async () => {
    const sent = fakeNetwork({ task });
    await updateTask('t1', { version: 3, status: 'DONE', position: 1500 });
    expect(sent[0].method).toBe('patch');
    expect(sent[0].url).toBe('/tasks/t1');
    expect(JSON.parse(sent[0].data)).toEqual({ version: 3, status: 'DONE', position: 1500 });
  });
});
