import pg from 'pg';
import { migrate } from '../../src/db/migrate.ts';
import { TEST_DATABASE_URL } from '../testDatabase.ts';

// Runs once before all contract tests: starts from an empty, migrated database.
export default async function setup() {
  const admin = new pg.Client(TEST_DATABASE_URL.replace('/krikbuzz_test', '/postgres'));
  await admin.connect();
  await admin.query('DROP DATABASE IF EXISTS krikbuzz_test WITH (FORCE)');
  await admin.query('CREATE DATABASE krikbuzz_test');
  // Do not wait for the disk on every write. Fine for data that is thrown away, and much faster.
  await admin.query('ALTER DATABASE krikbuzz_test SET synchronous_commit = off');
  await admin.end();

  const pool = new pg.Pool({ connectionString: TEST_DATABASE_URL });
  await migrate(pool);
  await pool.end();
}
