import { hashPassword } from '../password.ts';
import { createMatchIfMissing } from './matches.ts';
import { deleteSmokeTestUsers, saveSeedUser } from './users.ts';

// Public test logins, listed in the README for the judges. They are not secrets, so an
// admin is only allowed to do things that cannot harm the live demo.
const TEST_USERS = [
  { email: 'fan@krikbuzz.test', name: 'Demo Fan', password: 'fan-demo-123', role: 'fan' },
  { email: 'admin@krikbuzz.test', name: 'Demo Admin', password: 'admin-demo-123', role: 'admin' },
] as const;

// Runs at every boot. Adds what is missing, and keeps players of old smoke tests off the leaderboard.
export async function seed(): Promise<void> {
  await createMatchIfMissing('demo', 'Malabar Monsoons vs Thar Tuskers');
  for (const { email, name, password, role } of TEST_USERS) {
    await saveSeedUser({ email, name, passwordHash: await hashPassword(password) }, role);
  }
  await deleteSmokeTestUsers();
}
