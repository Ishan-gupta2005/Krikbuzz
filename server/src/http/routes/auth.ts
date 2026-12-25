import { Router } from 'express';
import { z } from 'zod';
import { createUser, findUserByEmail } from '../../db/users.ts';
import { hashPassword, verifyPassword } from '../../password.ts';
import { createSharedLimiter } from '../../realtime/sharedLimiter.ts';
import { createToken, requireAuth, userOf } from '../middleware/auth.ts';
import { HttpError } from '../middleware/error.ts';
import { enforceLimit } from '../middleware/rateLimit.ts';
import { parseBody } from '../validate.ts';

export const authRouter = Router();

// Compared against when the email is unknown, so both failures take the same time and an
// attacker cannot tell which emails have an account.
const DUMMY_HASH = await hashPassword('no such user');

const loginLimiter = createSharedLimiter('login', 30, 60_000);

const email = z.string().trim().toLowerCase().pipe(z.email().max(200));
const password = z.string().min(6).max(200);

// There is no `role` here on purpose: a role in the body is ignored, and everyone signs up as a fan.
const signupSchema = z.object({ email, password, name: z.string().trim().min(1).max(50) });
const loginSchema = z.object({ email, password: z.string().max(200) });

authRouter.post('/auth/signup', async (req, res) => {
  const body = parseBody(signupSchema, req.body);
  const passwordHash = await hashPassword(body.password);
  const user = await createUser({ email: body.email, name: body.name, passwordHash });
  if (!user) throw new HttpError(409, 'EMAIL_TAKEN', 'An account with this email already exists');
  res.status(201).json({ token: createToken(user), user });
});

authRouter.post('/auth/login', async (req, res) => {
  const body = parseBody(loginSchema, req.body);
  // Counted per address and email together, so nobody can lock another fan out of their account.
  await enforceLimit(loginLimiter, `${req.ip} ${body.email}`, res, 'Too many log-in attempts.');
  const found = await findUserByEmail(body.email);
  const matches = await verifyPassword(body.password, found?.passwordHash ?? DUMMY_HASH);
  if (!found || !matches) throw new HttpError(401, 'BAD_CREDENTIALS', 'Wrong email or password');
  res.json({ token: createToken(found.user), user: found.user });
});

authRouter.get('/auth/me', requireAuth, (_req, res) => {
  res.json({ user: userOf(res) });
});
