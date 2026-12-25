import express from 'express';
import { errorHandler, notFound } from './middleware/error.ts';
import { healthRouter } from './routes/health.ts';
import { matchesRouter } from './routes/matches.ts';

// Builds the Express app without listening, so tests can use it directly.
export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '10kb' }));

  app.use('/api', healthRouter, matchesRouter);
  app.use('/api', notFound);
  app.use(errorHandler);
  return app;
}
