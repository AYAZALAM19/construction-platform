import axios from 'axios';
import { getToken, removeToken } from './cookies';
import { redirectToLogin } from './session';

// NEXT_PUBLIC_ variables are copied into the browser bundle at build time.
export const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api',
});

// Read the cookie on every request, so login and logout apply immediately.
api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// A 401 means the token is missing, expired or the user was deactivated: log out.
// The login request itself is excluded, because a wrong password also returns 401.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const isLoginRequest = String(error.config?.url ?? '').includes('/auth/login');
    if (error.response?.status === 401 && !isLoginRequest) {
      removeToken();
      redirectToLogin();
    }
    return Promise.reject(error);
  },
);
