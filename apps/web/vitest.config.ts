import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
    coverage: {
      include: ['src/lib/**', 'src/components/auth/after-sign-in.ts'],
      exclude: ['src/lib/api-server.ts', 'src/lib/**/__tests__/**'],
    },
  },
});
