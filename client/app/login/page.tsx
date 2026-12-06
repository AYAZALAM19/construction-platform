'use client';

import { useMutation } from '@tanstack/react-query';
import { HardHat } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-sidebar p-4">
      <div className="flex items-center gap-2 text-white">
        <span className="flex size-10 items-center justify-center rounded-md bg-primary">
          <HardHat className="size-6" />
        </span>
        <span className="text-2xl font-semibold">SiteManager</span>
      </div>
      <Card className="w-full max-w-sm shadow-xl">
        <CardHeader>
          <CardTitle className="text-xl">Sign in to your account</CardTitle>
          <CardDescription>Construction site and contractor management</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <Input id="password" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
            {loginMutation.isError && (
              <p role="alert" className="text-sm text-destructive">{getErrorMessage(loginMutation.error)}</p>
            )}
            <Button type="submit" className="w-full" disabled={loginMutation.isPending}>
              {loginMutation.isPending ? 'Signing in…' : 'Sign in'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
