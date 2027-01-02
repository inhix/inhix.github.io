/**
 * Where the comments come from; see comments/README.md. Without an address,
 * posts have no comments at all. Both values are public.
 */
const live = { url: 'https://comments.inhix.workers.dev', siteKey: '0x4AAAAAAHNNlPLPGHdY-Ehi' };

/** The service on this computer, and Cloudflare's test key, which lets everybody through */
const local = { url: 'http://localhost:8787', siteKey: '1x00000000000000000000AA' };

export const comments = import.meta.env.DEV || import.meta.env.PUBLIC_LOCAL_COMMENTS ? local : live;
