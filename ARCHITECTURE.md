# Architecture

One Node process serves the API, the WebSocket and the built web app. Postgres holds the truth. Redis is only needed
to run more than one instance.

```mermaid
flowchart LR
  subgraph Browser
    UI[React app] --- R1[shared/reducer.ts]
  end
  subgraph Instance A, the leader
    SIM[Simulator] --> ENG[Engine] --> BUSA[Bus] --> HUBA[Hub]
    API[HTTP API]
    ENG -.-> BG[Commentary, scoring, summary]
  end
  subgraph Instance B
    BUSB[Bus] --> HUBB[Hub]
  end
  ENG -- "1. store" --> PG[(Postgres)]
  BUSA -- "2. publish" --> REDIS{{Redis}} --> BUSB
  API --> PG
  HUBA -- WebSocket --> UI
  HUBB -- WebSocket --> UI
  BG -- "word it" --> LLM[Gemini, Groq]
```

## A ball, from the simulator to the fan

[engine.ts](server/src/cricket/engine.ts), every 2 seconds:

1. The simulator picks the next ball from the current state.
2. The engine **stores it first**. `(match_id, seq)` is the primary key, so a ball can never be stored twice.
3. Only then it is sent to the fans. So whatever a fan has seen can always be replayed.
4. Commentary, scoring and summaries start in the background. The next ball does not wait for them.

If storing fails, nothing is sent, and the engine rebuilds its state from the database before the next ball. The same
rebuild runs after a restart. There is one recovery path, not two.

**Every number comes from one pure function**, `applyBall` in [reducer.ts](shared/reducer.ts). The engine, the
scorecard route, the AI fact sheet and the browser all use it, so they cannot disagree.

## How a returning fan gets the missed balls

The browser remembers the last `seq` it has seen and sends it when it reconnects.

```mermaid
sequenceDiagram
  participant F as Fan
  participant H as Hub
  participant D as Memory or Postgres
  F->>H: connect, since=41
  H->>H: register fan, hold live messages
  H->>D: balls after 41
  Note over H: ball 45 arrives now and is held
  D-->>H: 42, 43, 44, 45
  H-->>F: 42, 43, 44, 45
  Note over H: the held 45 was already sent, skip it
  H-->>F: synced
  H-->>F: 46, live
```

The danger is a ball that arrives while the missed ones are being read. So the fan is **registered first and the read
comes second**: the new ball waits, which leaves no gap. If the read also returned it, the `seq` check drops the copy,
which leaves no duplicate. See [client.ts](server/src/realtime/client.ts).

- The stored balls are kept in memory. After a restart they are read from the database once, before the first fan can
  connect, so a crowd that reconnects at once is served from memory.
- The server keeps no session. The replay needs only `since`, so a fan can come back to any instance.
- The browser reconnects with growing, randomised pauses, and treats 10 seconds of silence as a lost connection.

## How the AI is kept from inventing numbers

**Code computes every number. The AI only words it. Code checks the wording.**

"Ask the match" ([ask.ts](server/src/ai/ask.ts)):

1. [facts.ts](server/src/ai/facts.ts) builds a fact sheet from the stored balls: totals, every batter and bowler, overs,
   wickets, top scorer, best bowler, and more.
2. The model gets this sheet and the question, and must answer in JSON or say that it cannot.
3. [answerCheck.ts](server/src/ai/answerCheck.ts) throws the answer away if
   - a number is not on the sheet, or belongs to a different player than the sentence names,
   - it names somebody who is not in this match, predicts something, or holds no checkable fact,
   - it disagrees with the answer that code already knows (top scorer, score, run rate).
4. A rejected answer is replaced by the rule-based one ([answerRules.ts](server/src/ai/answerRules.ts)), or refused.

Commentary works the same way with a smaller world: the model sees one ball's data, and
[commentaryCheck.ts](server/src/ai/commentaryCheck.ts) refuses a six that was a four, a wicket that did not fall, a
fielding position, a milestone, the end of an over, or how the ball was played. Teams and players are invented, so the model knows nothing about them from elsewhere.

**Known limit:** the check compares facts, not meaning. A true number in a wrong statement can pass if the sentence names
nobody and no rule covers the question. The cost on the other side: questions that need new arithmetic are refused.

**Fitting the free plans.** One call per ball would be 30 a minute. Groq allows 10 a minute and 100 a day per model. So one
call writes lines for all balls of the last 10 seconds, only while somebody follows the match, and it serves every fan.
Without AI, every ball still has a template line, and the interface marks which lines are from the AI.

**Moderation** has two layers: a word list that answers at once, then Gemini's Decisions API, which returns the
probability that a message is abusive. If it is down, the word list works alone. An open chat with a weaker filter was
judged better than no chat; an admin can delete messages. On the free plan Google may use the messages to improve its products.

## Data model

| Table | Holds | Worth knowing |
|---|---|---|
| `balls` | the event log | only commentary is ever added to a row; each ball carries the score after it |
| `matches` | title, teams, status, `cycle` | the demo loops: each round is a new cycle, `seq` goes on |
| `predictions` | one row per fan and over | unique on match, cycle, innings, over, user |
| `push_subscriptions` | browsers that want wicket alerts | the address at the push service; ends after 30 minutes |
| `users`, `chat_messages`, `innings_summaries` | | |

43,000 balls a day would fill a free database in weeks. At the start of each cycle, balls older than the previous cycle
and all but the newest 500 chat messages are deleted.

## Predictions

- **Lock:** `INSERT ... SELECT ... WHERE NOT EXISTS (a ball of this over)`. Check and insert are one statement. A ball is
  sent only after it is committed, so nobody can have seen the over's first ball if this check still passes.
- **No double predictions:** a unique constraint, not a check before the insert. Ten equal requests at once leave one row.
- **Scoring** looks for every finished over with open predictions, not just the last one, so an over missed in a crash is
  caught up. `points IS NULL` in the update makes running it twice harmless.

## Two instances

- **Bus** ([bus.ts](server/src/realtime/bus.ts)): a message goes to the instance's own fans directly, then to the others
  through Redis. Redis pub/sub can lose messages, so when the hub sees a jump in `seq` it loads the missing balls first.
- **Leader** ([leader.ts](server/src/realtime/leader.ts)): a Redis lock that expires after 8 seconds decides who plays the
  matches. If the leader dies, another instance takes over in about 10 seconds with the next `seq`.
- **If Redis is down**, every instance plays. The primary key lets only one of them store each ball, so the log stays
  right. Balls can then reach some fans late.

## Offline, alerts and voice

- **Offline:** a small [service worker](web/public/sw.js) keeps the app's files, and the page saves the last state of the match in
  `localStorage`. Without a network the scorecard opens with a banner that says how old it is. API answers are never cached
  by the worker, so an old score cannot pass for a live one.
- **Wicket alerts** ([wicketAlerts.ts](server/src/push/wicketAlerts.ts)): the leader sends them, so each fan gets one per wicket, and
  in the background, so a slow push service cannot delay a ball. The browser tells the server which address to send to. A
  visitor could name an internal address there, so [push.ts](server/src/http/routes/push.ts) accepts only the known push services.
- **Voice** ([voice.ts](web/src/voice.ts)): the browser turns speech into text, and the text goes the same way as a typed question, with
  the same checks. The server never gets any audio.

## Trade-offs

| Decision | Gain | Price |
|---|---|---|
| Store before sending | no lost ball | a slow database delays the feed |
| Raw SQL, no ORM | every query is visible | mapping columns by hand |
| Token in `localStorage` | simple, works with a bearer header | readable by injected scripts; a strict CSP and React's escaping limit that |
| Role read from the database per request | a role change works at once | one more query |
| Rate limits counted in Redis, in memory without it | the same limit on every instance | while Redis is down, two instances count separately |
| Database certificate not verified | works with hosted poolers | encrypted, but the server is not authenticated |
| Free hosting | costs nothing | one small instance; about a minute to start if it ever sleeps |

## What breaks first at 100,000 fans

1. **The single small process.** Every socket costs memory, and every ball has to be written to every socket. With 512 MB and
   a tenth of a CPU that ends somewhere in the thousands. *Next:* more instances, which already works, then a separate socket gateway.
2. **Chat.** Each message goes to every fan, so traffic grows with the square of the audience. Balls do not: there is one every
   2 seconds, however many fans watch. *Next:* rooms, or showing each fan a sample.
3. **Everybody reconnecting at once** after a deploy. The balls in memory and the random pauses soften it, but each browser still asks
   for the innings reports once, which is a database query. *Next:* restart
   instances one after another.
4. **Postgres.** It has 5 connections per instance. The leaderboard is one query per 2 seconds however many ask, but
   predictions are one write per fan, all in the same few seconds. *Next:* a queue in front, the leaderboard in Redis, read replicas.
5. **AI limits** on questions and moderation. Commentary is safe: one line per ball, for any number of fans. *Next:* a paid plan
   and a cache of answers per ball.
