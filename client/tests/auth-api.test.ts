// @vitest-environment jsdom
import type { InternalAxiosRequestConfig } from 'axios';
import { describe, expect, it } from 'vitest';
import { api } from '@/lib/api';
import { fetchMe, login } from '@/lib/auth-api';

const user = { id: '1', name: 'Asha', email: 'asha@acme.com', role: 'ORG_ADMIN' as const };

// Replaces the network with a function, and records what was sent.
function fakeNetwork(reply: unknown) {
  const sent: InternalAxiosRequestConfig[] = [];
  api.defaults.adapter = async (config) => {
    sent.push(config);
    return { data: reply, status: 200, statusText: 'OK', headers: {}, config };
  };
  return sent;
}

describe('auth api', () => {
  it('login posts email and password and returns token + user', async () => {
    const sent = fakeNetwork({ token: 'jwt', user });
    const result = await login('asha@acme.com', 'Password123!');
    expect(sent[0].method).toBe('post');
    expect(sent[0].url).toBe('/auth/login');
    expect(JSON.parse(sent[0].data)).toEqual({ email: 'asha@acme.com', password: 'Password123!' });
    expect(result).toEqual({ token: 'jwt', user });
  });

  it('fetchMe returns the current user', async () => {
    const sent = fakeNetwork({ user });
    expect(await fetchMe()).toEqual(user);
    expect(sent[0].url).toBe('/auth/me');
  });
});
