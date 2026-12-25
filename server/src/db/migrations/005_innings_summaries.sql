CREATE TABLE innings_summaries (
  match_id   text NOT NULL REFERENCES matches (id) ON DELETE CASCADE,
  cycle      integer NOT NULL,
  innings    smallint NOT NULL,
  summary    text NOT NULL,
  highlights jsonb NOT NULL,  -- 3 short texts
  source     text NOT NULL CHECK (source IN ('ai', 'template')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (match_id, cycle, innings)
);
