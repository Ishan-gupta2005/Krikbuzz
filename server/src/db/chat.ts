import type { ChatMessage } from '../../../shared/types.ts';
import { pool } from './pool.ts';

export async function insertChatMessage(
  matchId: string,
  user: { id: string; name: string },
  text: string,
): Promise<ChatMessage> {
  const result = await pool.query<{ id: number; createdAt: Date }>(
    `INSERT INTO chat_messages (match_id, user_id, text) VALUES ($1, $2, $3)
     RETURNING id, created_at AS "createdAt"`,
    [matchId, user.id, text],
  );
  const { id, createdAt } = result.rows[0]!;
  return { id, userId: user.id, userName: user.name, text, createdAt: createdAt.toISOString() };
}

// The newest 50 messages, or the 50 before a given id, oldest first.
export async function listChatMessages(matchId: string, before: number | null): Promise<ChatMessage[]> {
  const result = await pool.query<ChatMessage>(
    `SELECT c.id, c.user_id AS "userId", u.name AS "userName", c.text, c.created_at AS "createdAt"
     FROM chat_messages c JOIN users u ON u.id = c.user_id
     WHERE c.match_id = $1 AND ($2::int IS NULL OR c.id < $2)
     ORDER BY c.id DESC LIMIT 50`,
    [matchId, before],
  );
  return result.rows.reverse();
}

export async function deleteChatMessage(matchId: string, id: number): Promise<boolean> {
  const result = await pool.query('DELETE FROM chat_messages WHERE match_id = $1 AND id = $2', [matchId, id]);
  return result.rowCount === 1;
}

export async function deleteOldChat(matchId: string, keep: number): Promise<void> {
  await pool.query(
    `DELETE FROM chat_messages WHERE match_id = $1 AND id <
       (SELECT min(id) FROM (SELECT id FROM chat_messages WHERE match_id = $1 ORDER BY id DESC LIMIT $2) newest)`,
    [matchId, keep],
  );
}
