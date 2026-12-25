import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import type { ServerMessage } from '../../../shared/types.ts';
import { api } from '../api.ts';
import { initialState, matchReducer } from './matchState.ts';
import { loadSavedMatch, saveMatch } from './savedMatch.ts';

export type Status = 'connecting' | 'live' | 'catching-up' | 'reconnecting' | 'offline';

const FEED_START = 40; // balls shown when the page opens
const SILENCE_MS = 10_000; // a ball comes every 2 seconds, so this long without one means trouble
const MAX_BACKOFF_MS = 8000;

// Keeps one match up to date: loads the scorecard, follows the WebSocket, and reconnects with
// the last seq so the server can send what was missed.
export function useMatch(matchId: string) {
  const [state, dispatch] = useReducer(matchReducer, initialState);
  const [status, setStatus] = useState<Status>('connecting');
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0); // raised by "try again"
  // The socket callbacks need the newest state, not the one from when they were created.
  const latest = useRef(state);
  useEffect(() => {
    latest.current = state;
  }, [state]);
  useEffect(() => {
    if (state.loaded) saveMatch(matchId, latest.current);
  }, [matchId, state.loaded, state.lastSeq]);

  useEffect(() => {
    let socket: WebSocket | null = null;
    let timer = 0;
    let silence = 0;
    let failures = 0;
    let lastSeq = 0;
    let stopped = false;

    async function start() {
      try {
        const card = await api.scorecard(matchId);
        if (stopped) return;
        lastSeq = Math.max(card.lastSeq - FEED_START, 0);
        dispatch({ type: 'scorecard', ...card, feedFrom: lastSeq });
        setError(null);
        connect();
      } catch (err) {
        if (stopped) return;
        setError((err as Error).message);
        const saved = latest.current.loaded ? null : loadSavedMatch(matchId);
        if (saved) dispatch({ type: 'restored', saved });
        setStatus('offline');
        retryLater(start);
      }
    }

    function connect() {
      const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
      socket = new WebSocket(`${scheme}://${location.host}/ws?matchId=${encodeURIComponent(matchId)}&since=${lastSeq}`);
      socket.onopen = () => setStatus((old) => (old === 'connecting' ? old : 'catching-up'));
      watchForSilence();
      socket.onmessage = (event) => receive(JSON.parse(event.data));
      socket.onclose = () => {
        clearTimeout(silence);
        if (stopped) return;
        // One lost connection is normal on a phone. Only a failed retry means offline.
        setStatus(failures === 0 ? 'reconnecting' : 'offline');
        retryLater(connect);
      };
    }

    function receive(message: ServerMessage) {
      watchForSilence();
      if (message.type === 'ball') {
        // Away for so long that the server has deleted the balls in between: start afresh.
        if (lastSeq > 0 && message.seq > lastSeq + 1) return restart();
        lastSeq = Math.max(lastSeq, message.seq);
      }
      if (message.type === 'synced') {
        failures = 0;
        setStatus('live');
        void fetchMissedLines();
        void fetchSummaries();
      }
      dispatch(message);
    }

    // Commentary comes after its ball. Lines sent while this browser was offline are fetched.
    async function fetchMissedLines() {
      const oldest = latest.current.balls.find((ball) => ball.commentary === null);
      if (!oldest) return;
      const result = await api.balls(matchId, oldest.seq - 1).catch(() => null);
      if (result && !stopped) dispatch({ type: 'lines', balls: result.balls });
    }

    async function fetchSummaries() {
      const result = await api.summaries(matchId).catch(() => null);
      if (result && !stopped) dispatch({ type: 'summaries', summaries: result.summaries });
    }

    function restart() {
      closeSocket();
      void start();
    }

    function closeSocket() {
      clearTimeout(timer);
      clearTimeout(silence);
      if (!socket) return;
      socket.onopen = null;
      socket.onclose = null;
      socket.onmessage = null;
      socket.close();
      socket = null;
    }

    // Waits longer after each failure. The random part keeps thousands of fans from coming
    // back in the same instant after an outage.
    function retryLater(action: () => void) {
      const wait = Math.min(500 * 2 ** failures, MAX_BACKOFF_MS) * (0.5 + Math.random() / 2);
      failures += 1;
      timer = window.setTimeout(action, wait);
    }

    // A phone that loses signal gets no close event, so silence is treated as a lost connection.
    function watchForSilence() {
      clearTimeout(silence);
      silence = window.setTimeout(reconnectNow, SILENCE_MS);
    }

    function reconnectNow() {
      closeSocket();
      setStatus((old) => (old === 'offline' ? old : 'reconnecting'));
      if (lastSeq > 0) connect();
      else void start();
    }

    void start();
    window.addEventListener('online', reconnectNow);
    return () => {
      stopped = true;
      closeSocket();
      window.removeEventListener('online', reconnectNow);
    };
  }, [matchId, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { state, dispatch, status, error, retry };
}
