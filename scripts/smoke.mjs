// Walks through the whole API contract against a running server, local or deployed. Takes about
// 20 seconds. Scoring after an over is covered by the contract tests.
//   node scripts/smoke.mjs https://your-app.example.com
import { WebSocket } from 'ws';

const baseUrl = (process.argv[2] ?? 'http://localhost:3000').replace(/\/$/, '');
const demo = '/api/matches/demo';
let failed = 0;

function check(ok, text, detail) {
  console.log(`${ok ? 'ok    ' : 'FAILED'} ${text}${ok || detail === undefined ? '' : `  got: ${JSON.stringify(detail)}`}`);
  if (!ok) failed += 1;
}

async function call(method, path, { body, token } = {}) {
  const headers = { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) };
  const response = await fetch(baseUrl + path, { method, headers, body: body && JSON.stringify(body) });
  return { status: response.status, body: await response.json().catch(() => null) };
}

async function collectBalls(query, count) {
  const ws = new WebSocket(`${baseUrl.replace(/^http/, 'ws')}/ws?matchId=demo${query}`);
  const balls = [];
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('no balls within 20 s')), 20_000);
    ws.on('message', (data) => {
      const message = JSON.parse(data);
      if (message.type === 'ball') balls.push(message);
      if (balls.length < count) return;
      clearTimeout(timer);
      resolve();
    });
    ws.on('error', reject);
  });
  ws.close();
  return balls;
}

// Health and matches
const health = await call('GET', '/api/health');
check(health.status === 200 && JSON.stringify(health.body) === '{"status":"ok"}', 'health is exactly {"status":"ok"}', health);
const matches = await call('GET', '/api/matches');
check(matches.body.matches?.some((m) => m.id === 'demo' && m.status === 'live'), 'the demo match is live');

// Auth and roles
const email = `smoke-${Date.now()}@example.test`;
const signup = await call('POST', '/api/auth/signup', { body: { email, password: 'smoke-123', name: 'Smoke Test', role: 'admin' } });
check(signup.status === 201 && signup.body.token && signup.body.user.role === 'fan', 'sign-up works and ignores a role in the body', signup);
const login = await call('POST', '/api/auth/login', { body: { email, password: 'smoke-123' } });
check(login.status === 200 && login.body.token, 'login works', login.status);
const wrong = await call('POST', '/api/auth/login', { body: { email, password: 'wrong-password' } });
check(wrong.status === 401, 'a wrong password is 401', wrong.status);
const { token } = login.body;
const admin = await call('POST', '/api/auth/login', { body: { email: 'admin@krikbuzz.test', password: 'admin-demo-123' } });
const guestSim = await call('POST', `${demo}/simulate`);
const fanSim = await call('POST', `${demo}/simulate`, { token });
const adminSim = await call('POST', `${demo}/simulate`, { token: admin.body.token });
check(guestSim.status === 401 && fanSim.status === 403 && adminSim.status === 200, 'simulate: guest 401, fan 403, admin 200', [guestSim.status, fanSim.status, adminSim.status]);

// Live feed and replay
const live = await collectBalls('', 3);
check(live.every((b, i) => i === 0 || b.seq === live[i - 1].seq + 1), 'live balls have increasing seq numbers', live.map((b) => b.seq));
// The match may be brand new, with fewer than 15 balls so far.
const since = Math.max(0, live.at(-1).seq - 15);
const replayed = await collectBalls(`&since=${since}`, live.at(-1).seq - since + 2);
check(replayed.every((b, i) => b.seq === since + 1 + i), 'a returning fan gets the missed balls in order, then live ones');
const stored = await call('GET', `${demo}/balls?since=${since}`);
check(stored.body.balls[0].seq === since + 1, 'GET /balls?since starts right after since', stored.body.balls[0]?.seq);

// Predictions: take the over after the current one
const last = stored.body.balls.at(-1);
const next = last.over < 19 ? { innings: last.innings, over: last.over + 1 } : { innings: 2, over: 0 };
const predict = (body) => call('POST', `${demo}/predictions`, { token, body });
const first = await predict({ ...next, bucket: '6-10' });
if (last.innings === 2 && last.over === 19) console.log('skip   predictions: it is the last over of the match, run this again');
else {
  check(first.status === 201, `a prediction for over ${next.over} is accepted`, first);
  check((await predict({ ...next, bucket: '0-5' })).status === 409, 'a second prediction for the same over is 409');
}
check((await predict({ innings: last.innings, over: last.over, bucket: '0-5' })).status === 409, 'the current over is locked with 409');
check((await predict({ innings: 1, over: 1, bucket: '99' })).status === 400, 'an unknown bucket is 400');
const board = await call('GET', `${demo}/leaderboard`, { token });
check(board.status === 200 && Array.isArray(board.body.leaderboard), 'the leaderboard answers');

// Ask
const facts = await call('GET', `${demo}/scorecard`);
const top = facts.body.innings.flatMap((i) => i.batters).sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0];
const answer = await call('POST', `${demo}/ask`, { body: { question: 'Who is the top scorer?' } });
check(answer.status === 200 && answer.body.answer.includes(top.name.split(' ')[1]), `ask names the real top scorer, ${top.name}`, answer.body);
const refused = await call('POST', `${demo}/ask`, { body: { question: 'What did Virat Kohli score in the 2011 final?' } });
check(refused.status === 200 && refused.body.grounded === false, 'a question outside the data is refused', refused.body);

// Chat: one good message, one abusive one, then too many
const chat = (text) => call('POST', `${demo}/chat`, { token, body: { text } });
check((await chat('What an over!')).status === 201, 'a chat message is accepted');
check((await chat('you are a fucking idiot')).status === 422, 'abuse is 422');
const burst = [];
for (let i = 0; i < 4; i++) burst.push((await chat(`message ${i}`)).status);
check(burst.at(-1) === 429, 'the sixth message within 10 seconds is 429', burst);

console.log(failed === 0 ? 'PASSED' : `${failed} checks FAILED`);
process.exit(failed === 0 ? 0 : 1);
