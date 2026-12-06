import { create } from 'zustand';
import { getToken, removeToken, setToken } from '@/lib/cookies';

export type Role =
  | 'SUPER_ADMIN'
  | 'ORG_ADMIN'
  | 'PROJECT_MANAGER'
  | 'SITE_ENGINEER'
  | 'CONTRACTOR';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
}

interface AuthState {
  token: string | null;
  user: User | null;
  setAuth: (token: string, user: User) => void;
  setUser: (user: User) => void;
  hydrate: () => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>()((set) => ({
  token: null,
  user: null,
  setAuth: (token, user) => {
    setToken(token);
    set({ token, user });
  },
  setUser: (user) => set({ user }),
  // Memory is lost on page reload; the cookie is not.
  hydrate: () => set({ token: getToken() }),
  logout: () => {
    removeToken();
    set({ token: null, user: null });
  },
}));
