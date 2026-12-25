# Krikbuzz Live

A real-time cricket match centre: live scoreboard, ball-by-ball feed, predictions, fan chat and
"Ask the match". Work in progress.

## Run it locally

Needs Node 24 and Docker.

```
docker compose up -d
cp .env.example .env
npm install
npm run dev
```

Then open http://localhost:3000/api/health.
