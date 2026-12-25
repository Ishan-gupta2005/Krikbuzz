import { sendNotification } from 'web-push';
import type { BallMessage } from '../../../shared/types.ts';
import { config } from '../config.ts';
import { deleteSubscription, listSubscriptions, type PushSubscription } from '../db/pushSubscriptions.ts';

const APP_URL = 'https://krikbuzz-matchcentre.onrender.com'; // tells the push services who is sending
const TTL_SECONDS = 60; // a phone that was off does not need to hear about old wickets

// Called for every wicket, by the one instance that plays the match, so each fan gets one alert.
export async function sendWicketAlerts(ball: BallMessage): Promise<void> {
  if (!ball.wicket || !config.vapidPublicKey) return;
  const { playerOut, kind } = ball.wicket;
  const payload = JSON.stringify({
    title: `Wicket! ${playerOut}, ${kind}`,
    body: `${ball.battingTeam} ${ball.score.runs}/${ball.score.wickets} in ${ball.score.overs} overs`,
    url: ball.matchId === 'demo' ? '/' : `/?match=${ball.matchId}`,
  });
  const subscriptions = await listSubscriptions(ball.matchId);
  await Promise.all(subscriptions.map((sub) => sendOne(ball.matchId, sub, payload)));
}

async function sendOne(matchId: string, sub: PushSubscription, payload: string): Promise<void> {
  try {
    await sendNotification(sub, payload, {
      TTL: TTL_SECONDS,
      timeout: 5000,
      vapidDetails: { subject: APP_URL, publicKey: config.vapidPublicKey!, privateKey: config.vapidPrivateKey! },
    });
  } catch (err) {
    const status = (err as { statusCode?: number }).statusCode;
    // The browser has unsubscribed or was removed.
    if (status === 404 || status === 410) await deleteSubscription(matchId, sub.endpoint);
    else console.warn(`Wicket alert failed: ${status ?? String(err).slice(0, 100)}`);
  }
}
