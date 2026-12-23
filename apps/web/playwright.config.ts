import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

/**
 * E2E against a real stack: API (port 4100) on its own database `mediadispatch_e2e`, web (port 3100) from the production build.
 * Needs PostgreSQL+Timescale and Redis from infra/docker-compose.dev.yml and E2E_PG_ADMIN_URL (owner URL of that server).
 * The worker runs too (started in e2e/global-setup.ts after the database exists). Chromium runs in CI; the full browser matrix
 * (Firefox, WebKit, Pixel 7, iPhone 15) runs with `pnpm test:e2e:matrix`.
 * The API, worker and database come from a built DigiSol-MediaDispatch-Backend checkout: BACKEND_DIR, default the sibling folder.
 */
export const BACKEND_DIR = path.resolve(
  process.env.BACKEND_DIR ?? path.join(import.meta.dirname, '../../../DigiSol-MediaDispatch-Backend'),
);
const API_PORT = 4100;
const WEB_PORT = 3100;
const WEB = `http://localhost:${WEB_PORT}`;
const admin = process.env.E2E_PG_ADMIN_URL ?? 'postgresql://postgres:devpass@localhost:5432/postgres';
const db = (user: string, pw: string) =>
  admin.replace(/\/\/[^@]+@/, `//${user}:${pw}@`).replace(/\/[^/?]+(\?|$)/, '/mediadispatch_e2e$1');

export const E2E_ENV = {
  // The API refuses TURNSTILE_ENABLED=false in production, so the E2E API runs as 'test'; the web app is the production build.
  NODE_ENV: 'test',
  PORT: String(API_PORT),
  PUBLIC_WEB_URL: WEB,
  PUBLIC_API_URL: `http://localhost:${API_PORT}`,
  CORS_ORIGINS: WEB,
  DATABASE_URL: db('md_app', 'apppass'),
  DATABASE_SYSTEM_URL: db('md_system', 'syspass'),
  REDIS_URL: process.env.REDIS_URL ?? 'redis://localhost:6379/3',
  MASTER_KEY: Buffer.alloc(32, 7).toString('base64'),
  JWT_SECRET: 'e2e-only-jwt-secret-0123456789abcdef0123456789',
  COOKIE_SECURE: 'false',
  TURNSTILE_ENABLED: 'false',
  TURNSTILE_SECRET: 'unused',
  SMTP_URL: 'smtp://localhost:1',
  WEBAUTHN_RP_ID: 'localhost',
  LOG_LEVEL: 'warn',
  API_INTERNAL_URL: `http://localhost:${API_PORT}`,
  // 3.2: platforms answered by the in-process sandbox; the worker (started by global-setup) publishes.
  CONNECTORS_MODE: 'sandbox',
  MEDIA_PUBLIC_BASE_URL: `${WEB}/demo-media/`,
  QUEUE_PREFIX: 'mde2e',
  // 3.3: media in SeaweedFS (dev S3) in its own bucket, scanned by the local ClamAV; the browser loads and uploads there.
  S3_ENDPOINT: process.env.E2E_S3_ENDPOINT ?? 'http://localhost:8333',
  S3_BUCKET: 'md-e2e',
  MEDIA_ORIGINS: process.env.E2E_S3_ENDPOINT ?? 'http://localhost:8333',
};

export default defineConfig({
  testDir: './e2e',
  // Visual baselines run on their own (`pnpm test:visual`), never inside the functional browser matrix.
  testIgnore: '**/visual.spec.ts',
  globalSetup: './e2e/global-setup.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'playwright-report' }],
    ['json', { outputFile: 'test-results/e2e.json' }],
  ],
  use: {
    baseURL: WEB,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    locale: 'en-GB',
    timezoneId: 'Africa/Douala',
  },
  // PW_CHROMIUM_PATH lets a machine with a different pre-installed browser build run the suite (used in this build container).
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
      },
    },
    // 3.7 browser matrix. Each project runs on its own fresh database (one project per run: `pnpm test:e2e:matrix`).
    // Headless Firefox can lose a page process late in a long run ("Page crashed"); the same test passes on its own.
    // One retry keeps the run going and the report still marks such a test as flaky.
    { name: 'firefox', retries: 1, use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', retries: 1, use: { ...devices['Desktop Safari'] } },
    { name: 'mobile-chrome', use: { ...devices['Pixel 7'] } },
    { name: 'mobile-safari', retries: 1, use: { ...devices['iPhone 15'] } },
    // 3.7 visual regression of all 132 screens, light and dark (Chromium, fixed viewport set in the spec).
    {
      name: 'visual',
      testIgnore: [],
      testMatch: 'visual.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
      },
    },
  ],
  webServer: [
    {
      command: `node ${JSON.stringify(path.join(BACKEND_DIR, 'apps/api/dist/server.js'))}`,
      port: API_PORT,
      env: E2E_ENV,
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: `npx next start -p ${WEB_PORT}`,
      url: `${WEB}/en/login`,
      env: { ...E2E_ENV, NODE_ENV: 'production' },
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
