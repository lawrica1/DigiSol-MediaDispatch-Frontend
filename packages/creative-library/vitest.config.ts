import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      // The browser renderer and the in-page audit are the audited Phase 4 files wrapped as modules (generated); they
      // run in Chromium and are exercised by the worker's export integration test and the web E2E suite.
      exclude: ['src/**/*.test.ts', 'src/index.ts', 'src/browser/**'],
      thresholds: { lines: 85 },
    },
  },
});
