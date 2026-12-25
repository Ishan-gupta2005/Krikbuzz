import type {
  Bucket, ChatMessage, InningsCard, InningsNumber, InningsSummary, LeaderboardEntry, Prediction, User, BallMessage,
} from '../../shared/types.ts';

export interface Session {
  token: string;
  user: User;
}

export class ApiError extends Error {
  status: number;
  code: string;
  retryAfterSeconds: number;

  constructor(status: number, code: string, message: string, retryAfterSeconds = 0) {
    super(message);
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

const SESSION_KEY = 'krikbuzz-session';

export function loadSession(): Session | null {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null');
  } catch {
    return null; // storage is blocked or holds something else
  }
}

export function saveSession(session: Session | null): void {
  try {
    if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    // Private windows may refuse storage. The login then lasts until the page is closed.
  }
}

async function request<T>(method: string, path: string, body?: object, token?: string): Promise<T> {
  const headers: Record<string, string> = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  let response: Response;
  try {
    response = await fetch(`/api${path}`, { method, headers, body: body && JSON.stringify(body) });
  } catch {
    throw new ApiError(0, 'OFFLINE', 'No connection. Check your network and try again.');
  }
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiError(
      response.status,
      data.code ?? 'ERROR',
      data.error ?? 'Something went wrong. Please try again.',
      Number(response.headers.get('retry-after')) || 0,
    );
  }
  return data;
}

const match = (id: string) => `/matches/${encodeURIComponent(id)}`;

export const api = {
  signup: (body: { name: string; email: string; password: string }) => request<Session>('POST', '/auth/signup', body),
  login: (body: { email: string; password: string }) => request<Session>('POST', '/auth/login', body),

  scorecard: (id: string) =>
    request<{ cycle: number; lastSeq: number; innings: InningsCard[] }>('GET', `${match(id)}/scorecard`),
  balls: (id: string, since: number) => request<{ balls: BallMessage[] }>('GET', `${match(id)}/balls?since=${since}`),

  summaries: (id: string) => request<{ summaries: InningsSummary[] }>('GET', `${match(id)}/summaries`),

  predict: (id: string, body: { innings: InningsNumber; over: number; bucket: Bucket }, token: string) =>
    request<{ prediction: Prediction }>('POST', `${match(id)}/predictions`, body, token),
  myPredictions: (id: string, token: string) =>
    request<{ predictions: Prediction[] }>('GET', `${match(id)}/predictions/me`, undefined, token),
  leaderboard: (id: string, token?: string) =>
    request<{ leaderboard: LeaderboardEntry[]; me: LeaderboardEntry | null }>('GET', `${match(id)}/leaderboard`, undefined, token),

  chat: (id: string) => request<{ messages: ChatMessage[] }>('GET', `${match(id)}/chat`),
  sendChat: (id: string, text: string, token: string) =>
    request<{ message: ChatMessage }>('POST', `${match(id)}/chat`, { text }, token),
  deleteChat: (id: string, messageId: number, token: string) =>
    request<void>('DELETE', `${match(id)}/chat/${messageId}`, undefined, token),

  pushKey: () => request<{ key: string | null }>('GET', '/push/key'),
  subscribePush: (id: string, subscription: object) =>
    request<{ expiresAt: string }>('POST', `${match(id)}/push`, subscription),
  unsubscribePush: (id: string, endpoint: string) => request<void>('DELETE', `${match(id)}/push`, { endpoint }),

  ask: (id: string, question: string, token?: string) =>
    request<{ answer: string; grounded: boolean }>('POST', `${match(id)}/ask`, { question }, token),
};
