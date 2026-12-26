# Krikbuzz Live

A cricket match centre that is always live. A simulator bowls a ball every 2 seconds, every fan sees it at
once, and a fan who loses the network gets every missed ball back, in order. On top of that: predictions
with a leaderboard, moderated fan chat, AI commentary, and "Ask the match", which answers only from the
stored balls.

**Live link:** https://krikbuzz-matchcentre.onrender.com

| Test login | Email | Password |
|---|---|---|
| Fan | `fan@krikbuzz.test` | `fan-demo-123` |
| Admin | `admin@krikbuzz.test` | `admin-demo-123` |

Watching needs no login. How it works inside, and why: [ARCHITECTURE.md](ARCHITECTURE.md).

## Run it

Needs Node 24 and Docker.

```
docker compose up -d        # Postgres and Redis
cp .env.example .env        # works as it is, AI keys are optional
npm install
npm run dev                 # open http://localhost:5173
```

As in production, with the server also serving the built web app: `npm run build`, then `npm start`, then open
http://localhost:3000.

Two instances behind nginx on http://localhost:8090:

```
docker compose -f docker-compose.yml -f docker-compose.scale.yml up -d --build
```

### Settings (`.env`)

| Name | Needed | What it does |
|---|---|---|
| `DATABASE_URL` | yes | Postgres. For Supabase use the session pooler address |
| `DATABASE_SSL` | no | `true` for a hosted Postgres |
| `JWT_SECRET` | yes | Signs the login tokens |
| `PORT` | no | Default 3000 |
| `SIM_INTERVAL_MS` | no | Time between balls, 500 to 3000, default 2000 |
| `REDIS_URL` | no | Only for more than one instance |
| `GEMINI_API_KEY`, `GROQ_API_KEY` | no | Without them, commentary comes from templates, answers from fixed rules, and moderation from the word list |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | no | For wicket alerts. Make a pair with `npx web-push generate-vapid-keys` |

### Scripts

| Command | What it does |
|---|---|
| `npm test` | Unit and contract tests. Contract tests need the Postgres from docker compose |
| `npm run lint`, `npm run typecheck` | Static checks |
| `npm run smoke -- <url>` | Walks through the whole API contract on a running server |
| `npm run load -- <url>` | 50 fans: measures delays and checks the replay after a drop-out |
| `node scripts/two-instances.mjs` | Two servers: same balls on both, and takeover when one is killed |

## Feature status

| | Feature | Status |
|---|---|---|
| M1 | Sign-up, login, fan and admin roles checked on the server | works |
| M2 | Every ball stored with a sequence number, scoreboard and full scorecard | works |
| M3 | WebSocket feed, replay after a reconnect | works |
| M4 | Predictions: lock, one per over, scoring, live leaderboard | works |
| M5 | Chat, 5 messages per 10 seconds, moderation with 422 | works: word list first, then the AI classifier |
| M6 | Commentary for every ball, "Ask the match" | works, with templates and rules when no AI answers |
| M7 | Phone layout, loading, empty and error states, keyboard and screen reader basics | works |
| G1 | Two instances with Redis | works locally: same balls, takeover, shared rate limits; the live link runs one instance |
| G2 | Innings summary with 3 highlights | works, with a template when no AI answers |
| Bonus | Voice questions in "Ask the match", with a spoken answer | works in browsers with speech recognition (Chrome, Edge, Safari); hidden in others. The browser may send the audio to its maker to recognise it |
| Bonus | Installable app, scorecard works offline | works after the first visit; a banner shows how old the score is |
| Bonus | Push notifications for wickets, for 30 minutes per tap on the bell | works, tested on the live link with Chrome on a PC. On an iPhone only after adding the app to the home screen, which we have not tested |

## API

| Method and path | Login | |
|---|---|---|
| `GET /api/health` | | exactly `{"status":"ok"}`; diagnostics are on `/api/health/details` |
| `POST /api/auth/signup`, `/api/auth/login` | | `{ token, user }` |
| `GET /api/auth/me` | yes | `{ user }` |
| `GET /api/matches`, `/api/matches/:id` | | `{ matches }`, `{ match }`, each with its latest ball |
| `GET /api/matches/:id/balls?since=<seq>` | | `{ balls }`, every stored ball after `seq` |
| `GET /api/matches/:id/scorecard`, `/summaries` | | full scorecard, innings reports |
| `POST /api/matches/:id/predictions` | yes | `{ innings, over, bucket }` |
| `GET /api/matches/:id/predictions/me` | yes | own predictions with points |
| `GET /api/matches/:id/leaderboard` | optional | `{ leaderboard, me }` |
| `GET`, `POST /api/matches/:id/chat` | to post | `{ messages }`, `{ message }` |
| `DELETE /api/matches/:id/chat/:messageId` | admin | |
| `POST /api/matches/:id/ask` | optional | `{ answer, grounded }`; `grounded: false` means refused |
| `POST /api/matches/:id/simulate` | admin | `{ action: "start" \| "restart" \| "stop", intervalMs }` |
| `GET /api/push/key` | | `{ key }`, `null` if alerts are off on this server |
| `POST`, `DELETE /api/matches/:id/push` | | switches wicket alerts for this browser on, `{ expiresAt }`, or off |
| `WS /ws?matchId=<id>&since=<seq>` | | balls and other live messages |

### Conventions

- **Innings is 1 or 2. Over counts from 0 to 19**, in the feed and in predictions. "12.3" overs means 12 complete
  overs and 3 legal balls.
- `seq` is per match, starts at 1, grows by exactly 1 and never resets, also when the demo match starts again. Only
  `ball` messages have a `seq` field.
- The last two rounds of the demo match are stored. A `since` older than that returns what is left.
- Errors are `{ "error": "<text>", "code": "<CODE>" }`. No or bad token 401, wrong role 403, unknown match 404 (on the
  WebSocket: close code 1008), bad input 400, locked or repeated prediction 409, abusive message 422, too fast 429 with
  `Retry-After`.
- A role in the sign-up body is ignored. Everybody signs up as a fan.
- Prediction points: 10 for the right range, and 3 if the real range is directly next to it, on either side. That is how
  we read "3 for the next one".
- The admin login is public, so `stop` and `restart` are refused for `demo` (409).

## Load test

`npm run load` connects 50 fans, drops 10 of them for 20 seconds and lets them come back with `since`.

| Where | Slowest fan behind the first | Longest gap between balls | Replay |
|---|---|---|---|
| **Live link**, one instance on the free plan, last run | 206 ms | 2011 ms | complete, in order |
| Local, one instance | 8 ms | 2080 ms | complete, in order |
| Local, two instances with Redis, 50 fans on each at the same time | 24 ms | 2321 ms | complete, in order |

On the live link the delay changes from run to run: the run before showed 15 ms, and the very first one failed with 1879 ms for one ball and a gap
of 3110 ms. We did not find the cause, and it has not come back.

The local run with two instances used two Node processes next to each other. In containers behind nginx, the same test showed 21 ms and a complete
replay, but one gap of 3402 ms, which is over the limit. The clock of Docker on that PC runs 8% slow and jumps, also in an empty
container, so timings from there are not reliable.

## How this was built, and how AI was used

I designed this project and led it from the brief to the live link, with Claude Code as my development tool.

**My design.** Before there was any code, I wrote the plan that it follows: architecture, data model, message formats, build order and tests. The
decisions that matter most:

- **Every ball is an event** with a sequence number, stored before anybody sees it. Scoreboard, scorecard and AI facts are all computed from that log.
- **Replay without gaps or duplicates:** a returning fan is registered first, new balls wait, and the missed ones are sent before them.
- **The AI never supplies a number.** Code computes, the AI words it, and code checks the result. Without AI the app still works.
- **Scaling out:** Redis carries the messages, and a lock that expires decides which instance plays the match.
- **Predictions cannot be late:** checking the lock and saving are one SQL statement.

**How I led the work**

- **Direction:** the riskiest part came first. The live feed and the replay had to work, tested, before any AI feature or bonus was started.
- **Quality bar:** small files, plain functions, a comment wherever the reason is not obvious. If I could not explain it, it did not belong here.
- **Proof before progress:** every step was tested before its own commit. 50 fans at once and dropped connections were measured on the
  live link, and a killed server with two local instances.
- **Honesty:** AI provider limits were checked in their docs, not taken from an AI's memory. Every mistake was written down, and no feature is claimed
  here that does not work on the live link.
- **Production:** I set up the repository, the database, the hosting and the AI providers, and took the app live.
- **Hands-on testing:** I used the live app as a fan would, and found a bug that every automated test had missed.

**Where AI was used:** Claude Code for implementation, tests and documents, following my plan and rules. Gemini and Groq inside the app, for commentary,
"Ask the match", innings summaries and chat moderation.

AI output was never trusted blindly. Some places where it was wrong, and how that was caught:

- **Chat text came out backwards in my browser**, "iH" for "Hi", while all tests were green. I noticed it while using the chat. React
  wrote to the text field after every key, which could move the cursor to the start. Now the browser keeps the text until it is sent.
- **The chat tab blanked the whole app** while types, lint and unit tests were green. Walking through the app in a real
  Chrome showed it: an effect returned the promise of `scrollIntoView`, and React called it as a function.
- **Fans on the second instance got no balls.** The two-instance script showed it: Redis was connected before the code
  that waits for the connection event ran.
- **AI commentary told a story the data does not hold**: "gets off the mark" for a batter who already had runs, "finishes the
  over" in the middle of one. Reading 60 real lines showed it. These lines are now test cases, and the check refuses them.
- **Every reconnecting fan cost a database query**, although the design said the replay comes from memory. A load run on an
  overloaded machine showed it. Now a crowd shares one read, and a test counts the queries.

Where measuring changed my design:

- **"Every number must be in the facts" was too weak a check for AI answers**, because it let one player have another
  player's runs. Now numbers in a sentence about a player must come from that player's own line.
- **The planned ball interval of 2.5 seconds** broke the 3 second limit when one database write was slow. The load script
  measured it. The interval is now 2 seconds.
- **The planned one AI call per ball** did not fit any current free plan. Now one call covers about five balls.
