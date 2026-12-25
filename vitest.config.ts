import { defineConfig } from 'vitest/config';
import { TEST_DATABASE_URL } from './server/test/testDatabase.ts';

const env = { DATABASE_URL: TEST_DATABASE_URL, JWT_SECRET: 'a-secret-used-only-in-tests' };

export default defineConfig({
  test: {
    projects: [
      // Unit tests need no database. Contract tests need the Postgres from docker compose.
      { test: { name: 'unit', env, include: ['server/test/unit/*.test.ts'] } },
      {
        test: {
          name: 'contract',
          env,
          include: ['server/test/contract/*.test.ts'],
          globalSetup: 'server/test/contract/globalSetup.ts',
          // These wait for a real database, so they get more time and fewer run at once.
          testTimeout: 20_000,
          maxWorkers: 2,
          sequence: { groupOrder: 1 }, // after the unit tests
        },
      },
    ],
  },
});
