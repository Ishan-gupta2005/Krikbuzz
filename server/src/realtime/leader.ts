import { isLeading, resumeLiveMatches, startLeading, stopLeading } from '../cricket/runner.ts';
import { INSTANCE_ID } from '../instance.ts';
import { redis } from './redis.ts';

// A lock in Redis decides which instance plays the matches. It expires by itself, so when the
// leader dies another instance takes over within about 10 seconds.
const LOCK_KEY = 'simulator-leader';
const LOCK_MS = 8000;
const CHECK_EVERY_MS = 2500;

// These run inside Redis as one step. Otherwise the lock could change hands between the
// check and the action, and we would extend or delete somebody else's.
const EXTEND_IF_MINE = `return redis.call('get', KEYS[1]) == ARGV[1] and redis.call('pexpire', KEYS[1], ARGV[2]) or 0`;
const DELETE_IF_MINE = `return redis.call('get', KEYS[1]) == ARGV[1] and redis.call('del', KEYS[1]) or 0`;

let shuttingDown = false;

export async function runElection(): Promise<void> {
  if (shuttingDown) return;
  await check();
  setTimeout(runElection, CHECK_EVERY_MS);
}

async function check(): Promise<void> {
  try {
    const mayLead = await holdsLock();
    if (mayLead && !isLeading()) {
      console.log(`Instance ${INSTANCE_ID} now plays the matches`);
      startLeading();
      await resumeLiveMatches();
    }
    if (!mayLead && isLeading()) {
      console.log(`Instance ${INSTANCE_ID} stops playing, another one leads`);
      stopLeading();
    }
  } catch (err) {
    console.error('Leader check failed:', err);
  }
}

async function holdsLock(): Promise<boolean> {
  if (!redis) return true;
  try {
    if (isLeading() && (await redis.eval(EXTEND_IF_MINE, 1, LOCK_KEY, INSTANCE_ID, LOCK_MS)) === 1) return true;
    return (await redis.set(LOCK_KEY, INSTANCE_ID, 'PX', LOCK_MS, 'NX')) === 'OK';
  } catch {
    // Redis is down. Playing on matters more than having one leader: if two instances play,
    // the primary key on (match, seq) still allows only one of them to store each ball.
    return true;
  }
}

// On a planned stop, let the next instance take over at once.
export async function giveUpLead(): Promise<void> {
  shuttingDown = true;
  stopLeading();
  await redis?.eval(DELETE_IF_MINE, 1, LOCK_KEY, INSTANCE_ID).catch(() => {});
}
