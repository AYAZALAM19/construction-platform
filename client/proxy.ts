import { NextResponse, type NextRequest } from 'next/server';
import { TOKEN_COOKIE } from '@/lib/constants';

// Next.js 16 name for middleware.ts. It only checks that the cookie EXISTS, to avoid
// showing dashboard pages to logged-out visitors. The real security check is the
// Express API verifying the JWT on every request.
export function proxy(request: NextRequest) {
  const isLoginPage = request.nextUrl.pathname === '/login';
  if (!isLoginPage && !request.cookies.has(TOKEN_COOKIE)) {
    return NextResponse.redirect(new URL('/login', request.url));
  }
  return NextResponse.next();
}

export const config = {
  // Skip Next's own static files.
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
