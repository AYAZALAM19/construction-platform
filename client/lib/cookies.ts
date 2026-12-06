import { TOKEN_COOKIE } from './constants';

// The cookie is readable by JavaScript on purpose: the browser must put the token
// into the Authorization header. Trade-off: an XSS bug could read it.
const ONE_DAY_SECONDS = 60 * 60 * 24;

function write(value: string, maxAge: number) {
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${TOKEN_COOKIE}=${value}; Path=/; Max-Age=${maxAge}; SameSite=Lax${secure}`;
}

export function setToken(token: string) {
  write(encodeURIComponent(token), ONE_DAY_SECONDS);
}

export function getToken(): string | null {
  if (typeof document === 'undefined') return null; // server render
  const match = document.cookie.split('; ').find((c) => c.startsWith(`${TOKEN_COOKIE}=`));
  return match ? decodeURIComponent(match.slice(TOKEN_COOKIE.length + 1)) : null;
}

export function removeToken() {
  write('', 0);
}
