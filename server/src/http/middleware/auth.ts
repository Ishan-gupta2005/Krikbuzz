import type { Request, RequestHandler, Response } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import type { User } from '../../../../shared/types.ts';
import { config } from '../../config.ts';
import { findUserById } from '../../db/users.ts';
import { HttpError } from './error.ts';

const TOKEN_LIFETIME = '30d';

// The token says only who the user is. The role is read from the database on every request,
// so a token can never grant more than the user has now.
export function createToken(user: User): string {
  return jwt.sign({}, config.jwtSecret, { subject: user.id, expiresIn: TOKEN_LIFETIME });
}

async function userFromRequest(req: Request): Promise<User | null> {
  const token = req.headers.authorization?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) return null;
  try {
    // Naming the algorithm stops a forged token from choosing a weaker one.
    const payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
    const id = z.uuid().safeParse(payload.sub);
    return id.success ? await findUserById(id.data) : null;
  } catch (err) {
    if (err instanceof jwt.JsonWebTokenError) return null; // expired, changed or not a token
    throw err;
  }
}

export const requireAuth: RequestHandler = async (req, res, next) => {
  const user = await userFromRequest(req);
  if (!user) throw new HttpError(401, 'UNAUTHENTICATED', 'Please log in first');
  res.locals.user = user;
  next();
};

export type MaybeUser = User | null;

// For routes that guests may use too. A bad token counts as no token.
export const optionalAuth: RequestHandler = async (req, res, next) => {
  res.locals.user = (await userFromRequest(req)) satisfies MaybeUser;
  next();
};

// Must come after requireAuth.
export const requireAdmin: RequestHandler = (_req, res, next) => {
  if (userOf(res).role !== 'admin') throw new HttpError(403, 'FORBIDDEN', 'Only an admin can do this');
  next();
};

export function userOf(res: Response): User {
  return res.locals.user as User;
}
