import { randomUUID } from 'node:crypto';
import type { BallMessage } from '../../../shared/types.ts';
import { loadLiveMatch, playBall, type LiveMatch } from '../../src/cricket/engine.ts';
import { createMatchIfMissing } from '../../src/db/matches.ts';
import { createUser } from '../../src/db/users.ts';
import { createToken } from '../../src/http/middleware/auth.ts';

// Every test gets its own match, so test files can run at the same time on one database.
export async function createTestMatch(): Promise<LiveMatch> {
  const id = `test-${randomUUID()}`;
  await createMatchIfMissing(id, 'Test match');
  return loadLiveMatch(id);
}

export async function playBalls(live: LiveMatch, count: number): Promise<BallMessage[]> {
  const balls: BallMessage[] = [];
  for (let i = 0; i < count; i++) balls.push(await playBall(live));
  return balls;
}

export async function createTestUser(name = 'Test fan') {
  const user = await createUser({ email: `${randomUUID()}@example.test`, name, passwordHash: 'unused' });
  return { id: user!.id, auth: { Authorization: `Bearer ${createToken(user!)}` } };
}
