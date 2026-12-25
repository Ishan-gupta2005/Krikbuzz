import express from 'express';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { securityHeaders } from './middleware/securityHeaders.ts';
import { errorHandler, notFound } from './middleware/error.ts';
import { askRouter } from './routes/ask.ts';
import { authRouter } from './routes/auth.ts';
import { chatRouter } from './routes/chat.ts';
import { healthRouter } from './routes/health.ts';
import { matchesRouter } from './routes/matches.ts';
import { predictionsRouter } from './routes/predictions.ts';
import { pushRouter } from './routes/push.ts';
import { simulateRouter } from './routes/simulate.ts';

// The built web app. In development Vite serves it instead, so the folder may not exist.
const WEB_DIR = fileURLToPath(new URL('../../../web/dist/', import.meta.url));

// Builds the Express app without listening, so tests can use it directly.
export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  // The host's proxy adds the visitor's address in a header. Trust exactly that one hop.
  app.set('trust proxy', 1);
  app.use(securityHeaders);
  app.use(express.json({ limit: '10kb' }));

  app.use('/api', healthRouter, authRouter, matchesRouter, predictionsRouter, chatRouter, askRouter, pushRouter, simulateRouter);
  app.use('/api', notFound);

  if (existsSync(WEB_DIR)) {
    // File names under /assets contain a hash of the content, so they never go stale.
    app.use('/assets', express.static(`${WEB_DIR}assets`, { immutable: true, maxAge: '1y', fallthrough: false }));
    app.use(express.static(WEB_DIR));
    // Any other address opens the app.
    app.get('/{*path}', (_req, res) => res.sendFile('index.html', { root: WEB_DIR }));
  }
  app.use(errorHandler);
  return app;
}
