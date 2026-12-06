import { loadEnv, type Env } from './env';

// Reads and validates env once, on first use, then reuses it.
let cached: Env | undefined;
export function getEnv(): Env {
  cached ??= loadEnv();
  return cached;
}
