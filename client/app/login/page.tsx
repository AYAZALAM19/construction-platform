'use client';

import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { login } from '@/lib/auth-api';
import { getErrorMessage } from '@/lib/errors';
import { useAuthStore } from '@/stores/auth.store';

export default function LoginPage() {
  const router = useRouter();
  const setAuth = useAuthStore((state) => state.setAuth);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const loginMutation = useMutation({
    mutationFn: () => login(email, password),
    onSuccess: ({ token, user }) => {
      setAuth(token, user); // saves the token cookie and the user in memory
      router.replace('/dashboard');
    },
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault(); // stop the browser from reloading the page
    loginMutation.mutate();
  };

  return (
    <main className="flex min-h-screen items-center justify-center">
      <form onSubmit={handleSubmit} className="w-full max-w-sm rounded-lg border border-slate-200 bg-white p-8">
        <h1 className="text-2xl font-semibold">Sign in</h1>

        <label className="mt-6 block text-sm font-medium" htmlFor="email">Email</label>
        <input
          id="email" type="email" required autoComplete="email" value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="mt-1 w-full rounded border border-slate-300 px-3 py-2"
        />

        <label className="mt-4 block text-sm font-medium" htmlFor="password">Password</label>
        <input
          id="password" type="password" required autoComplete="current-password" value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="mt-1 w-full rounded border border-slate-300 px-3 py-2"
        />

        {loginMutation.isError && (
          <p role="alert" className="mt-4 text-sm text-red-700">{getErrorMessage(loginMutation.error)}</p>
        )}

        <button
          type="submit" disabled={loginMutation.isPending}
          className="mt-6 w-full rounded bg-slate-900 px-3 py-2 text-white disabled:opacity-50"
        >
          {loginMutation.isPending ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </main>
  );
}
