import type { ErrorRequestHandler, RequestHandler } from 'express';

// Thrown by routes to answer with a specific status. Every error has the same JSON shape.
export class HttpError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const notFound: RequestHandler = (_req, _res, next) => {
  next(new HttpError(404, 'NOT_FOUND', 'Not found'));
};

// Express knows this is an error handler by its four parameters.
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message, code: err.code });
    return;
  }
  // Errors from express.json() (bad JSON, body too large) carry their own 4xx status.
  if (err.status >= 400 && err.status < 500) {
    res.status(err.status).json({ error: 'Invalid request body', code: 'BAD_REQUEST' });
    return;
  }
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Something went wrong', code: 'INTERNAL' });
};
