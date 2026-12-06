// @vitest-environment jsdom
import type { InternalAxiosRequestConfig } from 'axios';
import { describe, expect, it } from 'vitest';
import { api } from '@/lib/api';
import { createUser, updateUser } from '@/lib/users-api';

function fakeNetwork(reply: unknown, status = 200) {
  const sent: InternalAxiosRequestConfig[] = [];
  api.defaults.adapter = async (config) => {
    sent.push(config);
    return { data: reply, status, statusText: 'OK', headers: {}, config };
  };
  return sent;
}

const user = { id: 'u1', name: 'New', email: 'new@x.com', role: 'SITE_ENGINEER', isActive: true };

describe('users api (create and update)', () => {
  it('createUser posts the form and returns the user', async () => {
    const sent = fakeNetwork({ user }, 201);
    const input = { name: 'New', email: 'new@x.com', password: 'Password123!', role: 'SITE_ENGINEER' as const };
    expect(await createUser(input)).toEqual(user);
    expect(sent[0].method).toBe('post');
    expect(sent[0].url).toBe('/users');
    expect(JSON.parse(sent[0].data)).toEqual(input);
  });

  it('updateUser patches only the given fields', async () => {
    const sent = fakeNetwork({ user });
    expect(await updateUser('u1', { isActive: false })).toEqual(user);
    expect(sent[0].method).toBe('patch');
    expect(sent[0].url).toBe('/users/u1');
    expect(JSON.parse(sent[0].data)).toEqual({ isActive: false });
  });
});
