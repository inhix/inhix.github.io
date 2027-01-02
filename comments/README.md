# Comments

The service behind the comments on the blog: a Cloudflare Worker with a D1
database. The site itself is only files and can't store anything.

- Nobody registers. The browser keeps a random key, which makes the nickname
  theirs and lets them edit or delete their comments. The database has only a
  hash of it.
- Comments are public once approved at `/admin`. Edited ones wait again, unless
  the reader is always allowed.
- Comments can answer others. A deleted one that has replies leaves an empty
  place, without its text or writer.
- The author writes on the site too: a link on the private page puts a pass
  into the browser. With it, comments that wait show on their post, to approve
  or delete there. It lasts 180 days, and a new `ADMIN_KEY` ends it.
- Cloudflare Turnstile checks for bots when a comment is sent.

Until `src/comments.ts` in the site has the address of the service, posts have
no comments at all. If the service is down, a post shows a short message there.

## On this computer

```sh
npm install
printf 'ADMIN_KEY=local\nTURNSTILE_SECRET=1x0000000000000000000000000000000AA\nSITE=http://localhost:4321\n' > .dev.vars
npx wrangler d1 migrations apply comments --local
npm run dev
```

`SITE` is the address of the site's dev server. The private page is at
http://localhost:8787/admin, and the key for it is `local`. `npm test` runs the
tests, `npm run check` checks the types.

## Going live

1. `npx wrangler login`
2. `npx wrangler d1 create comments`, and put the id into `wrangler.jsonc`
3. `npx wrangler d1 migrations apply comments --remote`
4. `npx wrangler turnstile widget create comments --mode managed --domain inhix.github.io`
5. `npm run deploy`
6. `npx wrangler secret put TURNSTILE_SECRET`, with the widget's secret key
7. `npx wrangler secret put ADMIN_KEY`, with a long random password
8. Put the address of the service and the widget's site key into
   `src/comments.ts` in the site, and publish it.

For a later version, run step 3 and then step 5, before the site is published.

Secrets never belong in this repository; it is public.
