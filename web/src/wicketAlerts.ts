import { api } from './api.ts';

// Safari on the iPhone allows notifications only after the app was added to the home screen.
export const canAlert = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

const keyOf = (matchId: string) => `krikbuzz-alerts-${matchId}`;

// The time until alerts are on, or null. The server switches them off then.
export function alertsUntil(matchId: string): Date | null {
  const until = new Date(localStorage.getItem(keyOf(matchId)) ?? 0);
  return until.getTime() > Date.now() && Notification.permission === 'granted' ? until : null;
}

export async function switchOn(matchId: string, serverKey: string): Promise<Date> {
  if ((await Notification.requestPermission()) !== 'granted') {
    throw new Error('Notifications are blocked. Allow them in the browser settings.');
  }
  const worker = await navigator.serviceWorker.ready;
  // The browser asks its push service for an address that only our server key may use.
  const subscription = await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: serverKey });
  const { expiresAt } = await api.subscribePush(matchId, subscription.toJSON());
  localStorage.setItem(keyOf(matchId), expiresAt);
  return new Date(expiresAt);
}

export async function switchOff(matchId: string): Promise<void> {
  localStorage.removeItem(keyOf(matchId));
  const worker = await navigator.serviceWorker.ready;
  const subscription = await worker.pushManager.getSubscription();
  if (subscription) await api.unsubscribePush(matchId, subscription.endpoint);
}
