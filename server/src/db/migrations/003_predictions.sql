CREATE TABLE predictions (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id    text NOT NULL REFERENCES matches (id) ON DELETE CASCADE,
  cycle       integer NOT NULL,
  innings     smallint NOT NULL,
  over        smallint NOT NULL,
  user_id     uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  bucket      text NOT NULL CHECK (bucket IN ('0-5', '6-10', '11+')),
  actual_runs integer,   -- null until scored, and if the over was never bowled
  points      integer,   -- null until scored
  created_at  timestamptz NOT NULL DEFAULT now(),
  -- One prediction per fan per over. The database enforces it, so two requests at the
  -- same moment cannot both get through.
  UNIQUE (match_id, cycle, innings, over, user_id)
);

CREATE INDEX predictions_unscored ON predictions (match_id, cycle) WHERE points IS NULL;
CREATE INDEX predictions_by_user ON predictions (match_id, user_id);
