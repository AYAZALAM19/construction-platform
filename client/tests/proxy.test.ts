import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { proxy } from '@/proxy';

const run = (path: string, cookie?: string) =>
  proxy(new NextRequest(`http://localhost:3000${path}`, { headers: cookie ? { cookie } : {} }));

describe('proxy (route guard)', () => {
  it.each(['/', '/dashboard', '/projects/42/board'])('redirects %s to /login without a cookie', (path) => {
    const res = run(path);
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe('http://localhost:3000/login');
  });

  it('lets the request through with a token cookie', () => {
    expect(run('/dashboard', 'token=abc').headers.get('location')).toBeNull();
  });

  it('never redirects /login (that would loop)', () => {
    expect(run('/login').headers.get('location')).toBeNull();
  });
});
