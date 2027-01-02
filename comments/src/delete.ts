import type { Env } from './env.ts';

/**
 * Deletes a comment. One with replies leaves an empty place, so they keep
 * their thread; the place goes with the last of them. With the last comment of
 * a reader goes everything known about them.
 */
export async function deleteComment(env: Env, id: number) {
  await env.DB.batch([
    env.DB.prepare(`UPDATE comments SET body = '', reader_id = NULL, edited = NULL, approved = 1, deleted = 1
      WHERE id = ?1 AND EXISTS (SELECT 1 FROM comments AS reply WHERE reply.parent_id = ?1)`).bind(id),
    env.DB.prepare('DELETE FROM comments WHERE id = ? AND deleted = 0').bind(id),
    env.DB.prepare('DELETE FROM readers WHERE id NOT IN (SELECT reader_id FROM comments WHERE reader_id IS NOT NULL)'),
  ]);
  const prune = env.DB.prepare(`DELETE FROM comments WHERE deleted = 1
    AND NOT EXISTS (SELECT 1 FROM comments AS reply WHERE reply.parent_id = comments.id)`);
  // Each round can empty the place above.
  while ((await prune.run()).meta.changes);
}
