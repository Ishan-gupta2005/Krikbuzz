// Load and replay check against a running server, local or deployed. Takes about a minute.
//   node scripts/load.mjs https://your-app.example.com
//
// 50 fans connect. After 15 seconds, 10 of them drop out for 20 seconds and come back with `since`.
// Fails if any ball is late, missing, repeated or out of order.
import { WebSocket } from 'ws';

const baseUrl = process.argv[2] ?? 'http://localhost:3000';
const FANS = 50;
const DROPPED = 10;
const wsUrl = `${baseUrl.replace(/^http/, 'ws').replace(/\/$/, '')}/ws?matchId=demo`;
const wait = (seconds) => new Promise((done) => setTimeout(done, seconds * 1000));

const problems = [];
const arrivals = new Map(); // seq -> arrival times of the fans that got it live

function connect(fan) {
  return new Promise((resolve, reject) => {
    const since = fan.seqs.at(-1);
    const ws = new WebSocket(since === undefined ? wsUrl : `${wsUrl}&since=${since}`);
    let live = false; // becomes true at "synced", after the replay
    ws.on('message', (data) => {
      const now = performance.now();
      const message = JSON.parse(data);
      if (message.type === 'synced') {
        live = true;
        resolve();
      }
      if (message.type !== 'ball') return;
      fan.seqs.push(message.seq);
      if (!live) fan.replayed += 1;
      else arrivals.set(message.seq, [...(arrivals.get(message.seq) ?? []), now]);
    });
    ws.on('error', reject);
    // Too late to matter once the fan is live, because the promise is then already settled.
    ws.on('close', (code) => reject(new Error(`the server closed a new connection with code ${code}`)));
    fan.ws = ws;
  });
}

const fans = Array.from({ length: FANS }, () => ({ seqs: [], replayed: 0, ws: null }));
await Promise.all(fans.map(connect));
console.log(`${FANS} fans connected to ${wsUrl}`);
await wait(15);

const dropped = fans.slice(0, DROPPED);
for (const fan of dropped) fan.ws.close();
console.log(`${DROPPED} fans dropped out`);
await wait(20);
await Promise.all(dropped.map(connect));
console.log(`${DROPPED} fans came back with since=<last seq>`);
await wait(15);
for (const fan of fans) fan.ws.close();

// Every fan must hold one unbroken run of seq numbers.
fans.forEach(({ seqs }, i) => {
  const broken = seqs.findIndex((seq, n) => n > 0 && seq !== seqs[n - 1] + 1);
  if (broken > 0) problems.push(`fan ${i}: seq ${seqs[broken - 1]} was followed by ${seqs[broken]}`);
  if (seqs.length === 0) problems.push(`fan ${i} got no balls`);
});
for (const fan of dropped) if (fan.replayed === 0) problems.push('a returning fan got no missed balls');

const spreads = [...arrivals.values()].map((times) => Math.max(...times) - Math.min(...times));
const firsts = [...arrivals.values()].map((times) => Math.min(...times)).sort((a, b) => a - b);
const gaps = firsts.slice(1).map((time, i) => time - firsts[i]);
const worstSpread = Math.max(...spreads);
const worstGap = Math.max(...gaps);
if (worstSpread > 1000) problems.push(`a ball took ${worstSpread.toFixed(0)} ms to reach every fan`);
if (worstGap > 3000) problems.push(`${worstGap.toFixed(0)} ms passed between two balls`);

console.log(`Balls seen live:                       ${arrivals.size}`);
console.log(`Worst delay, first fan to last fan:    ${worstSpread.toFixed(0)} ms (limit 1000)`);
console.log(`Worst gap between two balls:           ${worstGap.toFixed(0)} ms (limit 3000)`);
console.log(`Balls replayed to each returning fan:  ${dropped.map((fan) => fan.replayed).join(', ')}`);
if (problems.length > 0) {
  console.error(`FAILED\n${problems.join('\n')}`);
  process.exit(1);
}
console.log('PASSED');
