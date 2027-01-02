/**
 * Comments for the blog, as a Cloudflare Worker with a D1 database.
 *
 * Nobody registers. The browser makes up a key with the first comment and
 * sends it along from then on, which keeps the nickname theirs and lets them
 * change or delete what they wrote. A comment is public once it is approved on
 * the private page at /admin.
 */
import { admin } from './admin.ts';
import { hash } from './crypto.ts';
import type { Env } from './env.ts';
import { cleanBody, cleanName, isReserved, maxBody, maxName, nameKey } from './text.ts';

interface Reader {
  id: number;
  name: string;
  trusted: number;
}

const maxWaiting = { reader: 5, all: 500 };

/** An answer that the page shows to the person as it is */
class Refusal extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/admin' || url.pathname.startsWith('/admin/')) return admin(request, env);

    const origin = request.headers.get('Origin') ?? '';
    const headers = new Headers({ 'Cache-Control': 'no-store', Vary: 'Origin', 'X-Content-Type-Options': 'nosniff' });
    const isAllowed = env.SITE.split(' ').includes(origin);
    if (isAllowed) headers.set('Access-Control-Allow-Origin', origin);

    if (request.method === 'OPTIONS') {
      headers.set('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE');
      headers.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      headers.set('Access-Control-Max-Age', '86400');
      return new Response(null, { status: 204, headers });
    }

    try {
      const [, root, id, ...rest] = url.pathname.split('/');
      if (root !== 'comments' || rest.length || (id !== undefined && !/^\d{1,15}$/.test(id))) throw new Refusal(404, 'Not found.');
      if (request.method === 'GET' && !id) return Response.json(await list(request, env, url), { headers });

      if (!isAllowed) throw new Refusal(403, 'Comments can only be sent from the site.');
      const visitor = request.headers.get('CF-Connecting-IP') ?? 'unknown';
      if (!(await env.WRITES.limit({ key: visitor })).success) throw new Refusal(429, 'That was a lot at once. Please try again in a minute.');

      if (request.method === 'POST' && !id) return Response.json(await add(request, env), { status: 201, headers });
      if (request.method === 'PATCH' && id) return Response.json(await change(request, env, Number(id)), { headers });
      if (request.method === 'DELETE' && id) return Response.json(await remove(request, env, Number(id)), { headers });
      throw new Refusal(405, 'Not possible.');
    } catch (error) {
      if (error instanceof Refusal) return Response.json({ error: error.message }, { status: error.status, headers });
      console.error(error);
      return Response.json({ error: 'Something went wrong. Please try again later.' }, { status: 500, headers });
    }
  },
} satisfies ExportedHandler<Env>;

/** The reader's own key, or nothing on a first visit */
async function keyHash(request: Request) {
  const key = /^Bearer ([\w-]{43})$/.exec(request.headers.get('Authorization') ?? '')?.[1];
  return key && hash(key);
}

const findReader = (env: Env, key: string) =>
  env.DB.prepare('SELECT id, name, trusted FROM readers WHERE key_hash = ?').bind(key).first<Reader>();

const readPost = (value: unknown) => {
  if (typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,99}$/.test(value)) return value;
  throw new Refusal(400, 'Which post is this about?');
};

const readBody = (value: unknown) => {
  const body = cleanBody(value);
  if (body) return body;
  throw new Refusal(400, `Please write something, up to ${maxBody} characters.`);
};

async function readJson(request: Request) {
  // Far more than the longest comment needs
  if (Number(request.headers.get('Content-Length') ?? Infinity) > 20_000) throw new Refusal(413, 'That is too long.');
  const data = await request.json().catch(() => undefined);
  if (data && typeof data === 'object') return data as Record<string, unknown>;
  throw new Refusal(400, 'That could not be read.');
}

/** What is public, and the reader's own comments that still wait */
async function list(request: Request, env: Env, url: URL) {
  const post = readPost(url.searchParams.get('post'));
  const key = await keyHash(request);
  const reader = key ? await findReader(env, key) : null;
  const { results } = await env.DB.prepare(
    `SELECT comments.id, readers.name, body, approved, created, edited, reader_id
     FROM comments LEFT JOIN readers ON readers.id = reader_id
     WHERE post = ?1 AND (approved = 1 OR reader_id = ?2)
     ORDER BY created, comments.id LIMIT 500`,
  ).bind(post, reader?.id ?? null).all<{
    id: number; name: string | null; body: string; approved: number; created: number; edited: number | null; reader_id: number | null;
  }>();
  return {
    name: reader?.name ?? null,
    comments: results.map(({ reader_id, approved, name, ...comment }) => ({
      ...comment,
      name: name ?? env.AUTHOR,
      author: reader_id === null,
      mine: reader !== null && reader_id === reader.id,
      waiting: !approved,
    })),
  };
}

async function add(request: Request, env: Env) {
  const key = await keyHash(request);
  if (!key) throw new Refusal(401, 'Your browser did not send its key.');
  const data = await readJson(request);
  const post = readPost(data.post);
  const body = readBody(data.body);
  let reader = await findReader(env, key);

  const name = reader?.name ?? cleanName(data.name);
  if (!name) throw new Refusal(400, `Please choose a nickname with 2 to ${maxName} letters or numbers.`);
  if (!reader && isReserved(name, env.AUTHOR)) throw new Refusal(409, 'That nickname is reserved. Please choose another.');

  const waiting = await env.DB.prepare('SELECT count(*) AS everyone, count(reader_id = ? OR NULL) AS own FROM comments WHERE approved = 0')
    .bind(reader?.id ?? null).first<{ everyone: number; own: number }>();
  if (waiting && waiting.own >= maxWaiting.reader) throw new Refusal(429, 'A few of your comments still wait for approval. Please come back after that.');
  if (waiting && waiting.everyone >= maxWaiting.all) throw new Refusal(503, 'Too many comments wait for approval right now. Please try again another day.');

  await checkPerson(data.token, request, env);

  if (!reader) {
    reader = await env.DB.prepare('INSERT INTO readers (key_hash, name, name_key) VALUES (?, ?, ?) ON CONFLICT DO NOTHING RETURNING id, name, trusted')
      .bind(key, name, nameKey(name)).first<Reader>();
    if (!reader) throw new Refusal(409, 'Somebody already uses that nickname. Please choose another.');
  }
  await env.DB.prepare('INSERT INTO comments (post, reader_id, body, approved, created) VALUES (?, ?, ?, ?, ?)')
    .bind(post, reader.id, body, reader.trusted, Date.now()).run();
  return { waiting: !reader.trusted };
}

/** Changed comments are approved again, or a harmless one could turn into something else. */
async function change(request: Request, env: Env, id: number) {
  const reader = await owner(request, env);
  const body = readBody((await readJson(request)).body);
  const { meta } = await env.DB.prepare('UPDATE comments SET body = ?, edited = ?, approved = ? WHERE id = ? AND reader_id = ?')
    .bind(body, Date.now(), reader.trusted, id, reader.id).run();
  if (!meta.changes) throw new Refusal(404, 'That comment is gone.');
  return { waiting: !reader.trusted };
}

/** With the last comment goes everything known about the reader. */
async function remove(request: Request, env: Env, id: number) {
  const reader = await owner(request, env);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM comments WHERE id = ? AND reader_id = ?').bind(id, reader.id),
    env.DB.prepare('DELETE FROM readers WHERE id = ?1 AND NOT EXISTS (SELECT 1 FROM comments WHERE reader_id = ?1)').bind(reader.id),
  ]);
  return {};
}

async function owner(request: Request, env: Env) {
  const key = await keyHash(request);
  const reader = key && (await findReader(env, key));
  if (!reader) throw new Refusal(403, 'This comment belongs to another browser.');
  return reader;
}

/** Asks Cloudflare Turnstile whether a person sent this. */
async function checkPerson(token: unknown, request: Request, env: Env) {
  if (!env.TURNSTILE_SECRET) throw new Refusal(503, 'Comments are not set up yet.');
  if (typeof token === 'string' && token.length <= 2048) {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret: env.TURNSTILE_SECRET, response: token, remoteip: request.headers.get('CF-Connecting-IP') ?? undefined }),
    });
    const { success } = await response.json<{ success: boolean }>();
    if (success) return;
  }
  throw new Refusal(403, 'The check for bots failed. Please try again.');
}
