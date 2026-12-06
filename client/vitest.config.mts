import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('.', import.meta.url)) },
  },
  test: {
    include: ['tests/**/*.test.ts'],
    // Vitest starts one worker per CPU core by default. On a small or busy machine that
    // runs out of memory and tests fail to even start, so keep it at 2.
    maxWorkers: 2,
  },
});
