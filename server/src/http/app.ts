import express from 'express';
import { errorHandler, notFound } from './middleware/error.ts';
import { askRouter } from './routes/ask.ts';
import { authRouter } from './routes/auth.ts';
import { chatRouter } from './routes/chat.ts';
import { healthRouter } from './routes/health.ts';
import { matchesRouter } from './routes/matches.ts';
import { predictionsRouter } from './routes/predictions.ts';
import { simulateRouter } from './routes/simulate.ts';

// Builds the Express app without listening, so tests can use it directly.
export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  // The host's proxy adds the visitor's address in a header. Trust exactly that one hop.
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '10kb' }));

  app.use('/api', healthRouter, authRouter, matchesRouter, predictionsRouter, chatRouter, askRouter, simulateRouter);
  app.use('/api', notFound);
  app.use(errorHandler);
  return app;
}
