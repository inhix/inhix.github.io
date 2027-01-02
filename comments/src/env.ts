export interface Env {
  DB: D1Database;
  WRITES: RateLimit;
  LOGINS: RateLimit;
  SITE: string;
  AUTHOR: string;
  ADMIN_KEY?: string;
  TURNSTILE_SECRET?: string;
}
