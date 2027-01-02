/**
 * Lets the author of the site write on it under their own name. The private
 * page hands out a pass, which the site keeps in the browser. It can write,
 * edit and delete the author's comments, and approve or delete those that
 * wait. It can't delete public ones of others, or open the private page.
 */
import { isSame, sign } from './crypto.ts';
import type { Env } from './env.ts';

const validFor = 180 * 24 * 60 * 60;

/** Holds its own end date, signed with the key; a new key ends every pass. */
export async function makePass(env: Env) {
  const until = Math.floor(Date.now() / 1000) + validFor;
  return `${until}.${await sign(`author ${until}`, env.ADMIN_KEY!)}`;
}

export async function isAuthor(request: Request, env: Env) {
  const [, until, signature] = /^(\d{1,12})\.([0-9a-f]{64})$/.exec(request.headers.get('Author-Pass') ?? '') ?? [];
  if (!env.ADMIN_KEY || !until || !signature || Number(until) < Date.now() / 1000) return false;
  return isSame(signature, await sign(`author ${until}`, env.ADMIN_KEY));
}
