import { execFileSync, spawn } from 'node:child_process';
import path from 'node:path';
import { Redis } from 'ioredis';
import pg from 'pg';

/** Fresh database for every run: create, migrate, grant role logins, seed fictional demo data. */
export default async function globalSetup() {
  const { BACKEND_DIR } = await import('../playwright.config');
  const admin = process.env.E2E_PG_ADMIN_URL ?? 'postgresql://postgres:devpass@localhost:5432/postgres';
  const c = new pg.Client({ connectionString: admin });
  await c.connect();
  await c.query('DROP DATABASE IF EXISTS mediadispatch_e2e WITH (FORCE)');
  await c.query('CREATE DATABASE mediadispatch_e2e');
  await c.end();
  const owner = admin.replace(/\/[^/?]+(\?|$)/, '/mediadispatch_e2e$1');
  const dbDir = path.join(BACKEND_DIR, 'packages/db');
  const env = { ...process.env, DATABASE_MIGRATION_URL: owner };
  // node + Prisma's JS entry: `npx` is a .cmd on Windows and execFileSync cannot start it without a shell.
  execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy'], {
    cwd: dbDir,
    env,
    stdio: 'pipe',
  });
  const o = new pg.Client({ connectionString: owner });
  await o.connect();
  await o.query("ALTER ROLE md_app LOGIN PASSWORD 'apppass'");
  await o.query("ALTER ROLE md_system LOGIN PASSWORD 'syspass'");
  await o.end();
  execFileSync('node', ['dist/seed/run.js'], {
    cwd: dbDir,
    env: {
      ...env,
      DATABASE_SYSTEM_URL: owner,
      SEED_PASSWORD: E2E_PASSWORD,
      SEED_SUPERADMIN_EMAIL: 'superadmin@demo.example.com',
    },
    stdio: 'pipe',
  });
  // The journeys publish directly; the default review step is covered by the API integration tests.
  const w = new pg.Client({ connectionString: owner });
  await w.connect();
  await w.query("DELETE FROM approval_workflows WHERE name = 'Review before publishing'");
  await w.end();
  // Rate-limit counters from an earlier run must not leak into this one.
  const r = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379/3');
  await r.flushdb();
  r.disconnect();

  // Media bucket for this run (SeaweedFS in development; R2 buckets are made in the dashboard).
  const { E2E_ENV: env3 } = await import('../playwright.config');
  execFileSync(
    'node',
    [
      '--input-type=module',
      '-e',
      `import { S3Storage } from './dist/index.js';
       await new S3Storage({ endpoint: process.env.S3_ENDPOINT, bucket: process.env.S3_BUCKET,
         accessKeyId: 'mddevaccess', secretAccessKey: 'mddevsecret-not-for-production' }).ensureBucket();`,
    ],
    {
      cwd: path.join(BACKEND_DIR, 'packages/media'),
      env: { ...process.env, ...env3 } as NodeJS.ProcessEnv,
      stdio: 'pipe',
    },
  );

  // The publishing worker, in sandbox mode, against the fresh database; stopped when the run ends.
  const { E2E_ENV } = await import('../playwright.config');
  const worker = spawn('node', ['dist/main.js'], {
    cwd: path.join(BACKEND_DIR, 'apps/worker'),
    env: { ...process.env, ...E2E_ENV, PUBLISH_CONCURRENCY: '4' } as NodeJS.ProcessEnv,
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  return async () => {
    worker.kill('SIGTERM');
    await new Promise((res) => worker.once('exit', res));
  };
}

export const E2E_PASSWORD = 'Mboa-Foods-e2e-2026!';
