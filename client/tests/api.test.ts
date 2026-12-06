// @vitest-environment jsdom
import type { InternalAxiosRequestConfig } from 'axios';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api';
import { getToken, removeToken, setToken } from '@/lib/cookies';
import { redirectToLogin } from '@/lib/session';

vi.mock('@/lib/session', () => ({ redirectToLogin: vi.fn() }));

// A fake adapter captures the outgoing request, so nothing goes over the network.
async function sentRequest() {
  let sent!: InternalAxiosRequestConfig;
  await api.get('/health', {
    adapter: async (config) => {
      sent = config;
      return { data: {}, status: 200, statusText: 'OK', headers: {}, config };
    },
  });
  return sent;
}

describe('api JWT interceptor', () => {
  beforeEach(() => removeToken());

  it('adds the Authorization header when a token exists', async () => {
    setToken('my-jwt');
    expect((await sentRequest()).headers.Authorization).toBe('Bearer my-jwt');
  });

  it('sends no Authorization header without a token', async () => {
    expect((await sentRequest()).headers.Authorization).toBeUndefined();
  });
});

// Makes the next request fail with the given HTTP status, like the real API would.
function failWith(status: number, url: string) {
  return api.get(url, {
    adapter: async (config) => {
      const response = { data: {}, status, statusText: '', headers: {}, config };
      throw Object.assign(new Error('fail'), { isAxiosError: true, response, config });
    },
  }).catch(() => undefined);
}

describe('api 401 handling', () => {
  beforeEach(() => {
    removeToken();
    vi.mocked(redirectToLogin).mockClear();
  });

  it('clears the token and goes to /login when the API says 401', async () => {
    setToken('expired');
    await failWith(401, '/users');
    expect(getToken()).toBeNull();
    expect(redirectToLogin).toHaveBeenCalledOnce();
  });

  it('does not redirect on 401 from the login request itself (wrong password)', async () => {
    await failWith(401, '/auth/login');
    expect(redirectToLogin).not.toHaveBeenCalled();
  });

  it('does not clear the token for other errors like 403', async () => {
    setToken('still-valid');
    await failWith(403, '/users');
    expect(getToken()).toBe('still-valid');
    expect(redirectToLogin).not.toHaveBeenCalled();
  });
});
