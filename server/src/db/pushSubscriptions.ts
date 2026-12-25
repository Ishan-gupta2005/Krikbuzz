import { pool } from './pool.ts';

export interface PushSubscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export async function saveSubscription(matchId: string, sub: PushSubscription, expiresAt: Date): Promise<void> {
  await pool.query(
    `INSERT INTO push_subscriptions (match_id, endpoint, p256dh, auth, expires_at) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (match_id, endpoint) DO UPDATE
       SET p256dh = excluded.p256dh, auth = excluded.auth, expires_at = excluded.expires_at`,
    [matchId, sub.endpoint, sub.keys.p256dh, sub.keys.auth, expiresAt],
  );
}

export async function deleteSubscription(matchId: string, endpoint: string): Promise<void> {
  await pool.query('DELETE FROM push_subscriptions WHERE match_id = $1 AND endpoint = $2', [matchId, endpoint]);
}

// Removes the expired ones on the way, so the table cannot grow for ever.
export async function listSubscriptions(matchId: string): Promise<PushSubscription[]> {
  await pool.query('DELETE FROM push_subscriptions WHERE match_id = $1 AND expires_at < now()', [matchId]);
  const result = await pool.query<{ endpoint: string; p256dh: string; auth: string }>(
    'SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE match_id = $1',
    [matchId],
  );
  return result.rows.map(({ endpoint, p256dh, auth }) => ({ endpoint, keys: { p256dh, auth } }));
}
