// Checks scaling out: two servers, one Redis, one database. Takes about 40 seconds.
// Needs `docker compose up -d` and a .env file. It starts and stops both servers itself.
//
// 1. A fan on each server must get the same balls, although only one server plays the match.
// 2. When the playing server is killed, the other one must take over with the next seq.
import { spawn } from 'node:child_process';
import { WebSocket } from 'ws';

const wait = (seconds) => new Promise((done) => setTimeout(done, seconds * 1000));

function startServer(port) {
  const env = { ...process.env, PORT: String(port), REDIS_URL: 'redis://localhost:6379' };
  const child = spawn(process.execPath, ['--env-file=.env', 'server/src/index.ts'], { env, stdio: 'inherit' });
  return { port, child };
}

async function details(port) {
  for (let i = 0; i < 60; i++) {
    const response = await fetch(`http://localhost:${port}/api/health/details`).catch(() => null);
    if (response?.ok) return response.json();
    await wait(0.5);
  }
  throw new Error(`Server on port ${port} did not start`);
}

function fanOn(port) {
  const seqs = [];
  const ws = new WebSocket(`ws://localhost:${port}/ws?matchId=demo`);
  ws.on('message', (data) => {
    const message = JSON.parse(data);
    if (message.type === 'ball') seqs.push(message.seq);
  });
  ws.on('error', () => {}); // the killed server drops its fan
  return seqs;
}

const isUnbroken = (seqs) => seqs.length > 0 && seqs.every((seq, i) => i === 0 || seq === seqs[i - 1] + 1);
function check(ok, text) {
  console.log(`${ok ? 'ok    ' : 'FAILED'} ${text}`);
  if (!ok) process.exitCode = 1;
}

const servers = [startServer(3001), startServer(3002)];
try {
  await details(3001);
  await details(3002);
  await wait(3); // time for the election
  const leaders = await Promise.all(servers.map(async (s) => (await details(s.port)).leader));
  check(leaders.filter(Boolean).length === 1, 'exactly one server plays the match');

  const leader = servers[leaders.indexOf(true)];
  const follower = servers[leaders.indexOf(false)];
  const onLeader = fanOn(leader.port);
  const onFollower = fanOn(follower.port);
  await wait(9);
  check(isUnbroken(onFollower) && onFollower.at(-1) === onLeader.at(-1), `both fans have the same balls, up to ${onLeader.at(-1)}`);

  leader.child.kill('SIGKILL');
  const before = onFollower.at(-1);
  await wait(16);
  check((await details(follower.port)).leader, 'the other server took over');
  check(onFollower.at(-1) > before && isUnbroken(onFollower), `its fan went from ball ${before} to ${onFollower.at(-1)} with no gap`);
} finally {
  servers.forEach((server) => server.child.kill('SIGKILL'));
}
process.exit();
