/** The private page where comments are approved, answered and deleted. */
import { makePass } from './author.ts';
import { isSame, sign } from './crypto.ts';
import { deleteComment } from './delete.ts';
import type { Env } from './env.ts';
import { cleanBody, maxBody } from './text.ts';

const cookie = '__Host-admin';
const signedInFor = 30 * 24 * 60 * 60;

/** Text that is safe to put into a page; html`` escapes everything else. */
class Html {
  constructor(readonly text: string) {}
}

function html(strings: TemplateStringsArray, ...values: unknown[]) {
  const write = (value: unknown): string =>
    value instanceof Html ? value.text
    : Array.isArray(value) ? value.map(write).join('')
    : value === false ? ''
    : String(value ?? '').replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);
  return new Html(strings.reduce((text, part, index) => text + write(values[index - 1]) + part));
}

interface Row {
  id: number;
  post: string;
  body: string;
  approved: number;
  created: number;
  edited: number | null;
  name: string | null;
  trusted: number | null;
  /** What it answers */
  above: string | null;
  above_name: string | null;
}

export async function admin(request: Request, env: Env) {
  const url = new URL(request.url);
  const isPost = request.method === 'POST';
  if (!isPost && request.method !== 'GET') return page('Not possible', html`<p>Not possible.</p>`, 405);
  // Other sites can't send these forms.
  if (isPost && request.headers.get('Origin') !== url.origin) return page('Not possible', html`<p>Not possible.</p>`, 403);

  if (isPost && url.pathname === '/admin/login') return login(request, env);
  if (!(await isSignedIn(request, env))) return url.pathname === '/admin' ? loginPage() : redirect();
  if (isPost) await act(url.pathname, await request.formData(), env);
  return url.pathname === '/admin' ? overview(env) : redirect(url.pathname === '/admin/logout' ? `${cookie}=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0` : undefined);
}

async function login(request: Request, env: Env) {
  const visitor = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  if (!(await env.LOGINS.limit({ key: visitor })).success) return loginPage('Too many tries. Please wait a minute.', 429);
  const key = (await request.formData()).get('key');
  if (!env.ADMIN_KEY || typeof key !== 'string' || !(await isSame(key, env.ADMIN_KEY))) return loginPage('That is not the key.', 403);
  const until = String(Math.floor(Date.now() / 1000) + signedInFor);
  return redirect(`${cookie}=${until}.${await sign(`admin ${until}`, env.ADMIN_KEY)}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=${signedInFor}`);
}

/** The cookie holds its own end date, signed with the key; a new key ends every session. */
async function isSignedIn(request: Request, env: Env) {
  const [, until, signature] = new RegExp(`(?:^|; )${cookie}=(\\d+)\\.([0-9a-f]+)`).exec(request.headers.get('Cookie') ?? '') ?? [];
  if (!env.ADMIN_KEY || !until || !signature || Number(until) < Date.now() / 1000) return false;
  return isSame(signature, await sign(`admin ${until}`, env.ADMIN_KEY));
}

async function act(path: string, form: FormData, env: Env) {
  const id = Number(form.get('id'));
  if (path === '/admin/approve' || path === '/admin/trust') {
    await env.DB.prepare('UPDATE comments SET approved = 1 WHERE id = ?').bind(id).run();
  }
  if (path === '/admin/trust') {
    await env.DB.prepare('UPDATE readers SET trusted = 1 WHERE id = (SELECT reader_id FROM comments WHERE id = ?)').bind(id).run();
  }
  if (path === '/admin/distrust') {
    await env.DB.prepare('UPDATE readers SET trusted = 0 WHERE id = (SELECT reader_id FROM comments WHERE id = ?)').bind(id).run();
  }
  if (path === '/admin/delete') {
    await deleteComment(env, id);
  }
  const body = path === '/admin/answer' && cleanBody(form.get('body'));
  if (body) {
    // Nobody could tell what the answer is about while the comment still waits.
    await env.DB.batch([
      env.DB.prepare('UPDATE comments SET approved = 1 WHERE id = ?').bind(id),
      env.DB.prepare('INSERT INTO comments (post, parent_id, body, approved, created) SELECT post, id, ?, 1, ? FROM comments WHERE id = ? AND deleted = 0')
        .bind(body, Date.now(), id),
    ]);
  }
}

async function overview(env: Env) {
  const select = `SELECT comments.id, comments.post, comments.body, comments.approved, comments.created, comments.edited,
      readers.name, readers.trusted, above.body AS above, above_readers.name AS above_name
    FROM comments LEFT JOIN readers ON readers.id = comments.reader_id
    LEFT JOIN comments AS above ON above.id = comments.parent_id AND above.deleted = 0
    LEFT JOIN readers AS above_readers ON above_readers.id = above.reader_id
    WHERE comments.deleted = 0`;
  const [waiting, public_] = await env.DB.batch<Row>([
    env.DB.prepare(`${select} AND comments.approved = 0 ORDER BY comments.created LIMIT 200`),
    env.DB.prepare(`${select} AND comments.approved = 1 ORDER BY comments.created DESC LIMIT 200`),
  ]);
  const site = env.SITE.split(' ')[0];
  const show = (row: Row) => html`<article>
    <header>
      <b>${row.name ?? env.AUTHOR}</b>${row.name === null && ' (you)'}${row.trusted === 1 && ' (always allowed)'}
      · <a href="${site}/blog/${row.post}/">${row.post}</a>
      · ${new Date(row.created).toISOString().slice(0, 16).replace('T', ' ')} UTC${row.edited && ', edited'}
    </header>
    ${row.above !== null && html`<blockquote>${row.above_name ?? env.AUTHOR}: ${row.above.slice(0, 200)}${row.above.length > 200 && '…'}</blockquote>`}
    <p>${row.body}</p>
    <form method="post">
      <input type="hidden" name="id" value="${row.id}">
      ${!row.approved && html`<button formaction="/admin/approve">Approve</button>`}
      ${!row.approved && html`<button formaction="/admin/trust">Approve, and always allow ${row.name}</button>`}
      ${row.trusted === 1 && html`<button formaction="/admin/distrust">Ask again next time</button>`}
      <button formaction="/admin/delete">Delete</button>
    </form>
    <details>
      <summary>${!row.approved && 'Approve and '}${row.approved ? 'Answer' : 'answer'} as ${env.AUTHOR}</summary>
      <form method="post" action="/admin/answer">
        <input type="hidden" name="id" value="${row.id}">
        <textarea name="body" aria-label="Answer" rows="3" maxlength="${maxBody}" required></textarea>
        <button>Publish answer</button>
      </form>
    </details>
  </article>`;
  const rows = (result?: D1Result<Row>) => (result?.results.length ? result.results.map(show) : html`<p>None.</p>`);
  return page('Comments', html`
    <form class="out" method="post" action="/admin/logout"><button>Sign out</button></form>
    <h1>Comments</h1>
    <p><a href="${site}/blog/#author=${await makePass(env)}">Write on the site as ${env.AUTHOR}</a>: opens the blog, where this browser can then write and answer as you.</p>
    <h2>Waiting for you</h2>${rows(waiting)}
    <h2>Public</h2>${rows(public_)}`);
}

const loginPage = (problem = '', status = 200) => page('Sign in', html`
  <h1>Comments</h1>
  <form method="post" action="/admin/login">
    <label>Your key <input type="password" name="key" autocomplete="current-password" required autofocus></label>
    <button>Sign in</button>
  </form>
  <p role="alert">${problem}</p>`, status);

const redirect = (setCookie?: string) =>
  new Response(null, { status: 303, headers: { Location: '/admin', ...(setCookie && { 'Set-Cookie': setCookie }) } });

const page = (title: string, content: Html, status = 200) => new Response(html`<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<meta name="robots" content="noindex">
<title>${title}</title>
<style>
  body { max-width: 42rem; margin: 2rem auto; padding: 0 1rem; font: 1rem/1.5 system-ui, sans-serif; color-scheme: light dark; }
  h2 { margin-top: 2.5rem; }
  article { padding: 1rem 0; border-top: 1px solid #8886; }
  blockquote { margin: 0.5rem 0; padding-left: 0.75rem; border-left: 3px solid #8886; opacity: 0.75; overflow-wrap: anywhere; }
  article p { white-space: pre-wrap; overflow-wrap: anywhere; }
  button, input, textarea { padding: 0.5rem 0.75rem; font: inherit; }
  textarea { display: block; box-sizing: border-box; width: 100%; margin: 0.5rem 0; }
  details { margin-top: 0.5rem; }
  .out { float: right; }
</style>
${content}`.text, {
  status,
  headers: {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
    'Referrer-Policy': 'same-origin',
    'X-Content-Type-Options': 'nosniff',
  },
});
