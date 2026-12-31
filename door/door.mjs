/**
 * Open a Gate: the door of a private world, for Node
 *
 * It hands out the finished files of one folder, but only to
 * visitors who came through a gate with a good code. Everybody else sees a closed door.
 * Start it like this:
 *
 *   OPENAGATE_KEY=key_… OPENAGATE_PROOF=gate-… node door/door.mjs ./my-finished-pages
 *
 * The key is the key of this world. The proof is needed only until the network has seen it.
 * Put https in front of it, with Caddy, nginx or whatever serves your other sites.
 *
 * @requires    Node 20.11+. No packages
 * @author      Marcopolo
 * @copyright   2026
 * @license     MIT License - https://github.com/CcMarc/openagate/blob/main/LICENSE.md
 * @version     1.0.0
 * @updated     12-31-2026
 * @github      https://github.com/CcMarc/openagate
 */
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

const network = process.env.OPENAGATE_NETWORK ?? 'https://openagate.com';
const key = process.env.OPENAGATE_KEY ?? '';
const proof = process.env.OPENAGATE_PROOF ?? '';
const port = Number(process.env.PORT ?? 8081);
const world = await fs.realpath(process.argv[2] ?? './world');
const HOURS = 12; // the longest a visit may last
if (!key) throw new Error('Set OPENAGATE_KEY to the key of this world.');

const types = { html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', json: 'application/json', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', ico: 'image/x-icon', woff2: 'font/woff2', txt: 'text/plain; charset=utf-8', mp4: 'video/mp4', webm: 'video/webm' };

/** A visit is a time until which it lasts, signed with your key. With a new key all visits end. */
const sign = until => crypto.createHmac('sha256', key).update(`visit ${until}`).digest('hex');
function isInside(cookies = '') {
  const [until, signature] = (cookies.match(/(?:^|;\s*)visit=(\d+\.[0-9a-f]{64})(?:;|$)/)?.[1] ?? '.').split('.');
  return until !== '' && Number(until) > Date.now() / 1000 && crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(sign(until)));
}

/** Asks the network once. { good, from, code }: the gate the visitor came from and the id of the code. */
async function check(pass) {
  try {
    const r = await fetch(`${network}/api/passes/${pass}`, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(10_000) });
    return await r.json();
  } catch { return { good: false }; }
}

const closed = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Closed</title><h1>This door is closed</h1><p>It opens for visitors with a code, through <a href="${network}">a gate</a>.</p></html>`;

http.createServer(async (req, res) => {
  const send = (status, headers, body) => res.writeHead(status, { 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'private, no-store', ...headers }).end(body);
  const url = new URL(req.url.replace(/^\/+/, '/'), 'http://here');
  // The network itself reads the proof, and it has no pass.
  if (url.pathname === '/.well-known/openagate.txt') return send(200, { 'Content-Type': types.txt }, proof);

  const inside = isInside(req.headers.cookie);
  const pass = url.searchParams.get('gate');
  if (pass !== null) {
    const headers = {};
    // A pass always looks like this, so nothing else is worth a call.
    if (!inside && /^[A-Za-z0-9_-]{43}$/.test(pass) && (await check(pass)).good === true) {
      const until = Math.floor(Date.now() / 1000) + HOURS * 3600;
      headers['Set-Cookie'] = `visit=${until}.${sign(until)}; Max-Age=${HOURS * 3600}; Path=/; HttpOnly; SameSite=Lax${req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''}`;
    }
    // In any case the pass goes out of the address.
    url.searchParams.delete('gate');
    return send(303, { ...headers, Location: url.pathname + url.search }, '');
  }
  if (!inside) return send(403, { 'Content-Type': types.html }, closed);

  // Inside: the file, and nothing that lies outside of the folder.
  try {
    const file = await fs.realpath(path.join(world, decodeURIComponent(url.pathname), url.pathname.endsWith('/') ? 'index.html' : ''));
    const type = types[path.extname(file).slice(1).toLowerCase()];
    if (!type || !file.startsWith(world + path.sep)) throw new Error('outside');
    send(200, { 'Content-Type': type, 'Cache-Control': 'private, max-age=600' }, await fs.readFile(file));
  } catch { send(404, { 'Content-Type': types.txt }, 'There is no such page.'); }
}).listen(port, () => console.log(`The door stands at http://localhost:${port}`));
