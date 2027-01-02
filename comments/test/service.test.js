/** Runs the whole service on this computer, with an empty database. */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';

const port = 8799;
const base = `http://localhost:${port}`;
const site = 'https://inhix.github.io';
const state = mkdtempSync(join(tmpdir(), 'comments-'));
let service;
let visitor = 0;

// Cloudflare's own test secret, which accepts any token; not a real one.
const vars = { ADMIN_KEY: 'only-for-tests', TURNSTILE_SECRET: '1x0000000000000000000000000000000AA' };

before(async () => {
  const wrangler = join(import.meta.dirname, '../node_modules/.bin/wrangler');
  const options = { cwd: join(import.meta.dirname, '..'), env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' } };
  const { status, stderr } = spawnSync(wrangler, ['d1', 'migrations', 'apply', 'comments', '--local', '--persist-to', state], options);
  assert.equal(status, 0, String(stderr));
  // Instead of .dev.vars, which is for trying things out
  const file = join(state, 'vars');
  writeFileSync(file, Object.entries(vars).map(([name, value]) => `${name}=${value}\n`).join(''));
  service = spawn(wrangler, ['dev', '--port', port, '--persist-to', state, '--env-file', file], { ...options, stdio: 'ignore' });
  for (let i = 0; i < 100; i++) {
    if (await fetch(`${base}/admin`).then((r) => r.ok, () => false)) return;
    await new Promise((done) => setTimeout(done, 200));
  }
  throw new Error('The service did not start.');
});

after(async () => {
  const gone = new Promise((done) => service.once('exit', done));
  service.kill('SIGINT');
  await gone;
  rmSync(state, { recursive: true, force: true });
});

/** A browser with its own key and address */
function browser() {
  const key = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url');
  const address = `192.0.2.${++visitor}`;
  const call = async (method, path, data, headers = {}) => {
    const response = await fetch(base + path, {
      method,
      headers: { Origin: site, Authorization: `Bearer ${key}`, 'CF-Connecting-IP': address, ...headers },
      body: data && JSON.stringify(data),
    });
    return { status: response.status, headers: response.headers, ...(await response.json()) };
  };
  return {
    call,
    list: (post = 'first-post') => call('GET', `/comments?post=${post}`),
    say: (body, name, post = 'first-post', parent) => call('POST', '/comments', { post, name, body, parent, token: 'test' }),
  };
}

const form = (path, fields = {}, headers = {}) =>
  fetch(base + path, { method: 'POST', redirect: 'manual', headers: { Origin: base, ...headers }, body: new URLSearchParams(fields) });

async function signIn() {
  const response = await form('/admin/login', { key: vars.ADMIN_KEY });
  const Cookie = response.headers.get('Set-Cookie').split(';')[0];
  return {
    act: (action, fields) => form(`/admin/${action}`, fields, { Cookie }),
    read: () => fetch(`${base}/admin`, { headers: { Cookie } }).then((r) => r.text()),
  };
}

test('a comment waits until it is approved', async () => {
  const [mira, guest, me] = [browser(), browser(), await signIn()];
  assert.equal((await mira.say('Hello <b>there</b>', 'Mira')).status, 201);
  assert.deepEqual((await guest.list()).comments, []);
  const [own] = (await mira.list()).comments;
  assert.deepEqual([own.name, own.mine, own.waiting, own.author], ['Mira', true, true, false]);
  assert.match(await me.read(), /Hello &#60;b&#62;there/);

  await me.act('approve', { id: own.id });
  const [seen] = (await guest.list()).comments;
  assert.deepEqual([seen.body, seen.mine, seen.waiting], ['Hello <b>there</b>', false, false]);
  assert.ok(!JSON.stringify(await guest.list()).includes('hash'));

  // Changed comments wait again.
  assert.equal((await mira.call('PATCH', `/comments/${own.id}`, { body: 'Buy this' })).waiting, true);
  assert.deepEqual((await guest.list()).comments, []);

  await me.act('trust', { id: own.id });
  assert.equal((await mira.say('Another one')).waiting, false);
  assert.equal((await guest.list()).comments.length, 2);

  await me.act('answer', { id: own.id, body: 'Thank you' });
  const answer = (await guest.list()).comments.at(-1);
  assert.deepEqual([answer.name, answer.author], ['Arsenii Tkachenko', true]);
});

test('nobody can take a name, or touch what others wrote', async () => {
  const [owner, thief] = [browser(), browser()];
  await owner.say('Mine', 'Oleh Koval', 'names');
  for (const name of ['oleh koval', 'OlehKoval', 'Оlеh Kоvаl', 'Oleh  K0val']) assert.equal((await thief.say('Hi', name, 'names')).status, 409, name);
  for (const name of ['Arsenii', 'Arsenii Tkachenko', 'The Arsenii Tkachenko', 'Аrsеnіі', 'Admin', 'author']) assert.equal((await thief.say('Hi', name, 'names')).status, 409, name);
  await new Promise((done) => setTimeout(done, 100));
  const [{ id }] = (await owner.list('names')).comments;
  const other = browser();
  await other.say('Hi', 'Somebody', 'names');
  assert.equal((await other.call('PATCH', `/comments/${id}`, { body: 'Changed' })).status, 404);
  await other.call('DELETE', `/comments/${id}`);
  assert.equal((await owner.list('names')).comments[0].body, 'Mine');

  // The name is free again once nothing is left.
  await owner.call('DELETE', `/comments/${id}`);
  assert.equal((await owner.list('names')).name, null);
  assert.equal((await browser().say('Hi', 'Oleh Koval', 'names')).status, 201);
});

test('what can not be a comment is refused', async () => {
  const guest = browser();
  assert.equal((await guest.say('   ', 'Guest')).status, 400);
  assert.equal((await guest.say('x'.repeat(2001), 'Guest')).status, 400);
  assert.equal((await guest.say('Hi', '<script>')).status, 400);
  assert.equal((await guest.say('Hi', 'x')).status, 400);
  assert.equal((await browser().say('Hi', 'Jonas K.', 'initials')).status, 201);
  assert.equal((await guest.say('Hi', 'Guest', '../admin')).status, 400);
  assert.equal((await guest.call('POST', '/comments', { post: 'a', name: 'Guest', body: 'Hi' })).status, 403);
  const elsewhere = await browser().call('POST', '/comments', { post: 'a', name: 'Guest', body: 'Hi', token: 'test' }, { Origin: 'https://example.com' });
  assert.equal(elsewhere.status, 403);
  assert.equal(elsewhere.headers.get('Access-Control-Allow-Origin'), null);
});

test('only a few comments can wait, and only a few come in a minute', async () => {
  const guest = browser();
  for (let i = 0; i < 5; i++) assert.equal((await guest.say(`${i}`, 'Many')).status, 201);
  assert.equal((await guest.say('6', 'Many')).status, 429);
  const statuses = [];
  for (let i = 0; i < 12; i++) statuses.push((await guest.say('', 'Many')).status);
  assert.equal(statuses.at(-1), 429);
});

test('the private page stays private', async () => {
  const waiting = browser();
  await waiting.say('Secret until approved', 'Quiet');
  const open = await fetch(`${base}/admin`).then((r) => r.text());
  assert.ok(!open.includes('Secret until approved'));
  const [{ id }] = (await waiting.list()).comments.filter(({ waiting }) => waiting);

  for (const Cookie of ['', '__Host-admin=9999999999.00', `__Host-admin=9999999999.${'0'.repeat(64)}`]) await form('/admin/approve', { id }, { Cookie });
  // Signed in, but the form comes from another site
  const login = await form('/admin/login', { key: vars.ADMIN_KEY }, { 'CF-Connecting-IP': '198.51.100.1' });
  assert.match(login.headers.get('Set-Cookie'), /Secure; HttpOnly; SameSite=Strict/);
  const Cookie = login.headers.get('Set-Cookie').split(';')[0];
  assert.equal((await form('/admin/approve', { id }, { Cookie, Origin: 'https://example.com' })).status, 403);
  assert.ok((await waiting.list()).comments.find((comment) => comment.id === id).waiting);

  const tries = [];
  for (let i = 0; i < 7; i++) tries.push((await form('/admin/login', { key: 'guess' }, { 'CF-Connecting-IP': '198.51.100.2' })).status);
  assert.equal(tries[0], 403);
  assert.equal(tries.at(-1), 429);
});

/** Each comment with its replies, as text */
const tree = (comments, parent = null) =>
  comments.filter((comment) => comment.parent === parent).map(({ id, body, gone }) => [gone ?? body, ...tree(comments, id)]);

test('replies keep their thread, whatever happens above them', async () => {
  const [ada, ben, guest, me] = [browser(), browser(), browser(), await signIn()];
  const post = 'threads';
  const top = await ada.say('Top', 'Ada', post);
  assert.equal((await ben.say('Too early', 'Ben', post, top.id)).status, 404);
  await me.act('trust', { id: top.id });
  assert.equal((await ben.say('Elsewhere', 'Ben', 'another-post', top.id)).status, 404);
  assert.equal((await ben.say('Nowhere', 'Ben', post, '1 OR 1')).status, 404);

  const reply = await ben.say('Reply', 'Ben', post, top.id);
  assert.deepEqual(tree((await guest.list(post)).comments), [['Top']]);
  assert.deepEqual(tree((await ben.list(post)).comments), [['Top', ['Reply']]]);
  assert.match(await me.read(), /<blockquote>Ada: Top<\/blockquote>/);
  await me.act('trust', { id: reply.id });
  const deep = await ada.say('Deep', undefined, post, reply.id);
  assert.deepEqual(tree((await guest.list(post)).comments), [['Top', ['Reply', ['Deep']]]]);

  // Changed and waiting again
  await me.act('distrust', { id: reply.id });
  await ben.call('PATCH', `/comments/${reply.id}`, { body: 'Changed' });
  assert.deepEqual(tree((await guest.list(post)).comments), [['Top', ['waiting', ['Deep']]]]);
  assert.ok(!JSON.stringify(await guest.list(post)).includes('Changed'));

  // Deleted ones leave an empty place, until the last reply goes.
  await ben.call('DELETE', `/comments/${reply.id}`);
  await ada.call('DELETE', `/comments/${top.id}`);
  const left = (await guest.list(post)).comments;
  assert.deepEqual(tree(left), [['deleted', ['deleted', ['Deep']]]]);
  assert.ok(!('name' in left[0]) && !('body' in left[0]));
  assert.equal((await ben.list(post)).name, null);
  assert.equal((await ada.call('PATCH', `/comments/${top.id}`, { body: 'Back' })).status, 404);
  assert.equal((await guest.say('Hi', 'Cleo', post, top.id)).status, 404);
  await ada.call('DELETE', `/comments/${deep.id}`);
  assert.deepEqual((await guest.list(post)).comments, []);
});

test('only the author can write as the author', async () => {
  const [mira, guest, me] = [browser(), browser(), await signIn()];
  const post = 'as-author';
  const pass = /#author=(\d+\.[0-9a-f]{64})"/.exec(await me.read())[1];
  const write = (method, path, data) => guest.call(method, path, data, { 'Author-Pass': pass });

  const question = await mira.say('A question', 'Mira Q', post);
  await me.act('answer', { id: question.id, body: 'From the private page' });
  const answer = await write('POST', '/comments', { post, body: 'From the site', parent: question.id });
  assert.deepEqual([answer.status, answer.waiting], [201, false]);
  const { comments } = await mira.list(post);
  assert.deepEqual(tree(comments), [['A question', ['From the private page'], ['From the site']]]);
  assert.deepEqual(comments.map(({ author, mine }) => [author, mine]), [[false, true], [true, false], [true, false]]);
  const own = await write('GET', `/comments?post=${post}`);
  assert.deepEqual([own.author, own.name, ...own.comments.map(({ mine }) => mine)], [true, 'Arsenii Tkachenko', false, true, true]);

  // The pass can't touch public comments of others, or open the private page.
  assert.equal((await write('PATCH', `/comments/${answer.id}`, { body: 'Changed' })).waiting, false);
  assert.equal((await write('DELETE', `/comments/${question.id}`)).status, 404);
  assert.equal((await mira.call('DELETE', `/comments/${answer.id}`)).status, 404);
  const [until, signature] = pass.split('.');
  assert.ok(!(await fetch(`${base}/admin`, { headers: { Cookie: `__Host-admin=${pass}` } }).then((r) => r.text())).includes('A question'));
  const forger = browser();
  const forge = (method, path, data, value) => forger.call(method, path, data, { 'Author-Pass': value });
  for (const wrong of [`${until}.${'0'.repeat(64)}`, `${Number(until) + 1}.${signature}`, `1.${signature}`, 'x']) {
    assert.equal((await forge('POST', '/comments', { post, body: 'Fake' }, wrong)).status, 400, wrong);
    assert.equal((await forge('DELETE', `/comments/${answer.id}`, undefined, wrong)).status, 403, wrong);
  }
  assert.equal((await write('DELETE', `/comments/${answer.id}`)).status, 200);
});

test('the author decides on the site', async () => {
  const [kim, lee, guest, me] = [browser(), browser(), browser(), await signIn()];
  const post = 'deciding';
  const pass = /#author=([^"]+)"/.exec(await me.read())[1];
  const author = (method, path, data) => guest.call(method, path, data, { 'Author-Pass': pass });
  const seen = async (who) => (await who()).comments.map(({ body, waiting }) => [body, waiting]);

  const first = await kim.say('First', 'Kim', post);
  const spam = await lee.say('Spam', 'Lee', post);
  assert.deepEqual(await seen(() => guest.list(post)), []);
  assert.deepEqual(await seen(() => author('GET', `/comments?post=${post}`)), [['First', true], ['Spam', true]]);
  for (const who of [kim, lee, guest]) assert.equal((await who.call('POST', `/comments/${first.id}/approve`, { edited: null, trust: true })).status, 403);
  assert.equal((await guest.call('DELETE', `/comments/${spam.id}`)).status, 403);

  // Changed after the author has read it
  await kim.call('PATCH', `/comments/${first.id}`, { body: 'Something else' });
  assert.equal((await author('POST', `/comments/${first.id}/approve`, { edited: null })).status, 409);
  assert.deepEqual(await seen(() => guest.list(post)), []);

  const [{ edited }] = (await author('GET', `/comments?post=${post}`)).comments;
  assert.equal((await author('POST', `/comments/${first.id}/approve`, { edited })).status, 200);
  assert.equal((await author('DELETE', `/comments/${spam.id}`)).status, 200);
  assert.equal((await author('DELETE', `/comments/${first.id}`)).status, 404);
  assert.deepEqual(await seen(() => guest.list(post)), [['Something else', false]]);

  const second = await kim.say('Second', undefined, post);
  assert.equal(second.waiting, true);
  await author('POST', `/comments/${second.id}/approve`, { edited: null, trust: true });
  assert.equal((await kim.say('Third', undefined, post)).waiting, false);
});
