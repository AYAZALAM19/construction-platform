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

  // Tabs share one cookie but each tab has its own memory. Another tab can change the cookie.
  describe('syncWithCookie (another tab logged in or out)', () => {
    it('does nothing when the cookie still matches this tab', () => {
      useAuthStore.getState().setAuth('jwt', user);
      expect(useAuthStore.getState().syncWithCookie()).toBe(false);
      expect(useAuthStore.getState().user).toEqual(user);
    });

    it('takes the new token and forgets the old user when another tab logged in as someone else', () => {
      useAuthStore.getState().setAuth('token-of-bela', user);
      setToken('token-of-asha'); // what the other tab wrote
      expect(useAuthStore.getState().syncWithCookie()).toBe(true);
      expect(useAuthStore.getState().token).toBe('token-of-asha');
      expect(useAuthStore.getState().user).toBeNull(); // AuthGate reloads it from /auth/me
    });

    it('logs this tab out when another tab logged out', () => {
      useAuthStore.getState().setAuth('jwt', user);
      removeToken();
      expect(useAuthStore.getState().syncWithCookie()).toBe(true);
      expect(useAuthStore.getState().token).toBeNull();
      expect(useAuthStore.getState().user).toBeNull();
    });

    it('does nothing for a tab that was never logged in', () => {
      expect(useAuthStore.getState().syncWithCookie()).toBe(false);
    });
  });

  it('setUser stores the user without touching the token', () => {
    useAuthStore.setState({ token: 'kept' });
    useAuthStore.getState().setUser(user);
    expect(useAuthStore.getState().user).toEqual(user);
    expect(useAuthStore.getState().token).toBe('kept');
  });
});
