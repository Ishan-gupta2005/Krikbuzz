CREATE TABLE matches (
  id         text PRIMARY KEY,
  title      text NOT NULL,
  team_a     text NOT NULL,
  team_b     text NOT NULL,
  -- The demo match loops forever. Each loop is a new cycle with a fresh score.
  cycle      integer NOT NULL DEFAULT 1,
  status     text NOT NULL DEFAULT 'live' CHECK (status IN ('live', 'finished', 'stopped')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- The ball table is an event log: rows are only added, and every score is derived from it.
CREATE TABLE balls (
  match_id          text NOT NULL REFERENCES matches (id) ON DELETE CASCADE,
  seq               integer NOT NULL,       -- per match, from 1, never resets
  cycle             integer NOT NULL,
  innings           smallint NOT NULL CHECK (innings IN (1, 2)),
  over              smallint NOT NULL,      -- 0 to 19
  ball              smallint NOT NULL,      -- 1 to 6, legal balls in the over
  batting_team      text NOT NULL,
  batter            text NOT NULL,
  non_striker       text NOT NULL,
  bowler            text NOT NULL,
  runs_bat          smallint NOT NULL,
  extras            smallint NOT NULL,
  extra_type        text CHECK (extra_type IN ('wide', 'noball', 'bye', 'legbye')),
  legal             boolean NOT NULL,
  wicket_kind       text,
  player_out        text,
  -- Innings score after this ball, so one ball is enough to draw a scoreboard.
  score_runs        integer NOT NULL,
  score_wickets     smallint NOT NULL,
  score_legal_balls smallint NOT NULL,
  target            integer,
  commentary        text,
  commentary_source text CHECK (commentary_source IN ('ai', 'template')),
  created_at        timestamptz NOT NULL DEFAULT now(),
  -- Two writers can never store the same ball twice.
  PRIMARY KEY (match_id, seq)
);

CREATE INDEX balls_by_over ON balls (match_id, cycle, innings, over);
