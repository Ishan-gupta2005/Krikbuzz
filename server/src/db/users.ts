import type { User } from '../../../shared/types.ts';
import { pool } from './pool.ts';

export interface NewUser {
  email: string;
  name: string;
  passwordHash: string;
}

// Returns null when the email is taken. The unique constraint decides, so two sign-ups
// at the same moment cannot both succeed.
export async function createUser({ email, name, passwordHash }: NewUser): Promise<User | null> {
  const result = await pool.query<User>(
    `INSERT INTO users (email, name, password_hash) VALUES ($1, $2, $3)
     ON CONFLICT (email) DO NOTHING
     RETURNING id, email, name, role`,
    [email, name, passwordHash],
  );
  return result.rows[0] ?? null;
}

export async function findUserByEmail(email: string): Promise<{ user: User; passwordHash: string } | null> {
  const result = await pool.query<User & { password_hash: string }>(
    'SELECT id, email, name, role, password_hash FROM users WHERE email = $1',
    [email],
  );
  const row = result.rows[0];
  if (!row) return null;
  const { password_hash: passwordHash, ...user } = row;
  return { user, passwordHash };
}

export async function findUserById(id: string): Promise<User | null> {
  const result = await pool.query<User>('SELECT id, email, name, role FROM users WHERE id = $1', [id]);
  return result.rows[0] ?? null;
}

// Used only by the seed. There is no route that can make an admin.
export async function saveSeedUser({ email, name, passwordHash }: NewUser, role: User['role']): Promise<void> {
  await pool.query(
    `INSERT INTO users (email, name, password_hash, role) VALUES ($1, $2, $3, $4)
     ON CONFLICT (email) DO NOTHING`,
    [email, name, passwordHash, role],
  );
}

// scripts/smoke.mjs signs up a new fan on every run. Predictions and chat messages go with the user.
export async function deleteSmokeTestUsers(): Promise<void> {
  await pool.query("DELETE FROM users WHERE email LIKE 'smoke-%@example.test'");
}
