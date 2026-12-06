// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { getToken, removeToken, setToken } from '@/lib/cookies';
import { useAuthStore, type User } from '@/stores/auth.store';

const user: User = { id: '1', name: 'Asha', email: 'asha@example.com', role: 'ORG_ADMIN' };

describe('auth store', () => {
  beforeEach(() => {
    removeToken();
    useAuthStore.setState({ token: null, user: null });
  });

  it('setAuth keeps the user in memory and the token in the cookie', () => {
    useAuthStore.getState().setAuth('jwt', user);
    expect(useAuthStore.getState().user).toEqual(user);
    expect(getToken()).toBe('jwt');
  });

  it('hydrate restores the token from the cookie after a reload', () => {
    setToken('saved');
    useAuthStore.getState().hydrate();
    expect(useAuthStore.getState().token).toBe('saved');
  });

  it('logout clears both', () => {
    useAuthStore.getState().setAuth('jwt', user);
    useAuthStore.getState().logout();
    expect(useAuthStore.getState().token).toBeNull();
    expect(useAuthStore.getState().user).toBeNull();
    expect(getToken()).toBeNull();
  });

  it('setUser stores the user without touching the token', () => {
    useAuthStore.setState({ token: 'kept' });
    useAuthStore.getState().setUser(user);
    expect(useAuthStore.getState().user).toEqual(user);
    expect(useAuthStore.getState().token).toBe('kept');
  });
});
