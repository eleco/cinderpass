import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['__tests__/**/*.test.ts', '__tests__/**/*.test.tsx'],
    environment: 'node',
    // The production build runs the suite with NODE_ENV=production, which loads React's
    // production bundle; that lacks `act`, which Testing Library needs.
    env: { NODE_ENV: 'test' },
    globals: true,
    setupFiles: ['__tests__/setup.ts'],
    coverage: {
      provider: 'v8',
      include: ['lib/**/*.ts', 'worker/**/*.ts'],
      exclude: ['lib/redis.ts'],
    },
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('.', import.meta.url)),
    },
  },
});
