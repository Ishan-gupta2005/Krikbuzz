import { Router } from 'express';
import { z } from 'zod';
import { isAllowed } from '../../chat/moderation.ts';
import { deleteChatMessage, insertChatMessage, listChatMessages } from '../../db/chat.ts';
import { createSharedLimiter } from '../../realtime/sharedLimiter.ts';
import { publish } from '../../realtime/bus.ts';
import { requireAdmin, requireAuth, userOf } from '../middleware/auth.ts';
import { HttpError } from '../middleware/error.ts';
import { loadMatch, matchOf } from '../middleware/match.ts';
import { enforceLimit } from '../middleware/rateLimit.ts';
import { parseBody } from '../validate.ts';

export const chatRouter = Router();

const limiter = createSharedLimiter('chat', 5, 10_000);
const chatSchema = z.object({ text: z.string().trim().min(1).max(280) });
const idSchema = z.coerce.number().int().positive().max(2_147_483_647);

chatRouter.post('/matches/:id/chat', requireAuth, loadMatch, async (req, res) => {
  const user = userOf(res);
  const matchId = matchOf(res).id;
  // The limit comes first, so blocked and invalid messages use it up as well.
  await enforceLimit(limiter, user.id, res, 'You can send 5 messages every 10 seconds.');
  const { text } = parseBody(chatSchema, req.body);
  // A blocked message is not stored and not sent to anyone.
  if (!(await isAllowed(text))) {
    throw new HttpError(422, 'MESSAGE_BLOCKED', 'This message was blocked. Please keep the chat friendly.');
  }
  const message = await insertChatMessage(matchId, user, text);
  publish(matchId, { type: 'chat', message });
  res.status(201).json({ message });
});

chatRouter.get('/matches/:id/chat', loadMatch, async (req, res) => {
  const before = idSchema.optional().safeParse(req.query.before);
  if (!before.success) throw new HttpError(400, 'BAD_BEFORE', '"before" must be a message id');
  res.json({ messages: await listChatMessages(matchOf(res).id, before.data ?? null) });
});

chatRouter.delete('/matches/:id/chat/:messageId', requireAuth, requireAdmin, loadMatch, async (req, res) => {
  const id = idSchema.safeParse(req.params.messageId);
  const matchId = matchOf(res).id;
  if (!id.success || !(await deleteChatMessage(matchId, id.data))) {
    throw new HttpError(404, 'MESSAGE_NOT_FOUND', 'Message not found');
  }
  publish(matchId, { type: 'chat_deleted', id: id.data });
  res.status(204).end();
});
