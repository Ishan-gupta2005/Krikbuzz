import type { RequestHandler } from 'express';
import { getMatch, type Match } from '../../db/matches.ts';
import { noteRequest } from '../../realtime/interest.ts';
import { HttpError } from './error.ts';

// Loads the match named in the URL, so every /matches/:id route answers 404 the same way.
export const loadMatch: RequestHandler = async (req, res, next) => {
  const match = await getMatch(String(req.params.id));
  if (!match) throw new HttpError(404, 'MATCH_NOT_FOUND', 'Match not found');
  noteRequest(match.id);
  res.locals.match = match;
  next();
};

export function matchOf(res: { locals: Record<string, unknown> }): Match {
  return res.locals.match as Match;
}
