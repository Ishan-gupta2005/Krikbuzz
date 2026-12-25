CREATE TABLE push_subscriptions (
  endpoint   text NOT NULL,  -- the address at the browser's push service, one per browser
  match_id   text NOT NULL REFERENCES matches (id) ON DELETE CASCADE,
  p256dh     text NOT NULL,  -- the browser's keys: only this browser can read the message
  auth       text NOT NULL,
  expires_at timestamptz NOT NULL,
  PRIMARY KEY (match_id, endpoint)
);
