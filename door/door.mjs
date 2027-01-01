/**
 * Open a Gate: the door of a private world, for Node
 *
 * It hands out the finished files of one folder, but only to visitors who came through a gate
 * with a good code. Everybody else sees a closed door. Start it like this:
 *
 *   OPENAGATE_KEY=key_… OPENAGATE_PROOF=gate-… node door/door.mjs ./my-finished-pages
 *
 * The key is the key of this world. The proof is needed only until the network has seen it.
 * It listens only on its own computer (HOST changes that). Put https in front of it, with
 * Caddy, nginx or whatever serves your other sites.
 *
 * One of the files is for everybody: .well-known/openagate.jpg, the picture that one sees behind
 * your gate, and openagate-light.jpg beside it, if there is one for light mode too. PICTURE.md
 * says how to make them. Without these files there is none.
 *
 * @requires    Node 20.11+. No packages
 * @author      Marcopolo
 * @copyright   2026
 * @license     MIT License - https://github.com/CcMarc/openagate/blob/main/LICENSE.md
 * @version     1.5.0
 * @updated     12-31-2026
 * @github      https://github.com/CcMarc/openagate
 */
import http from 'node:http';
import crypto from 'node:crypto';
import { createReadStream } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';

const VERSION = '1.5.0';
const network = process.env.OPENAGATE_NETWORK ?? 'https://openagate.com';
const key = process.env.OPENAGATE_KEY ?? '';
const proof = process.env.OPENAGATE_PROOF ?? '';
const port = Number(process.env.PORT ?? 8081);
const host = process.env.HOST ?? '127.0.0.1';
const world = await fs.realpath(process.argv[2] ?? './world');
const HOURS = 12; // the longest a visit may last
if (!key) throw new Error('Set OPENAGATE_KEY to the key of this world.');

const types = {
  html: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  json: 'application/json',
  svg: 'image/svg+xml',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  ico: 'image/x-icon',
  woff2: 'font/woff2',
  txt: 'text/plain; charset=utf-8',
  mp4: 'video/mp4',
  webm: 'video/webm',
};

/**
 * A visit is a time until which it lasts, signed with your key. A code that is switched off
 * ends no visit, a new key ends all.
 */
const sign = until => crypto.createHmac('sha256', key).update(`visit ${until}`).digest('hex');
function isInside(cookies = '') {
  const [until, signature] = (cookies.match(/(?:^|;\s*)visit=(\d+\.[0-9a-f]{64})(?:;|$)/)?.[1] ?? '.').split('.');
  return (
    until !== '' &&
    Number(until) > Date.now() / 1000 &&
    crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(sign(until)))
  );
}

// Only on your own computer a visit may begin without https.
const home = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

/** Asks the network once. { good, from, code }: the gate the visitor came from and the id of the code. */
async function check(pass) {
  try {
    const r = await fetch(`${network}/api/passes/${pass}`, {
      headers: { Authorization: `Bearer ${key}`, 'User-Agent': `OpenAGate/${VERSION} (door)` },
      signal: AbortSignal.timeout(10_000),
    });
    return r.status === 200 ? await r.json() : { good: false };
  } catch {
    return { good: false };
  }
}

const closed = `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>Closed</title>
<h1>This door is closed</h1>
<p>It opens for visitors with a code, through <a href="${network}">a gate</a>.</p>
</html>`;

async function answer(req, send) {
  const url = new URL(req.url, 'http://here');
  // One slash at the front, so that no address leads to another host.
  const at = url.pathname.replace(/^\/+/, '/');
  // The network itself reads the proof, and it has no pass.
  if (at === '/.well-known/openagate.txt') return send(200, { 'Content-Type': types.txt }, proof);

  // The pictures that everybody may see go the same way as the files further down.
  const inside = isInside(req.headers.cookie) || /^\/\.well-known\/openagate(-light)?\.jpg$/.test(at);
  const pass = url.searchParams.get('gate');
  if (pass !== null) {
    const headers = {};
    // A pass always looks like this, so nothing else is worth a call, and a HEAD is nobody who arrives.
    if (!inside && req.method === 'GET' && /^[A-Za-z0-9_-]{43}$/.test(pass) && (await check(pass)).good === true) {
      const until = Math.floor(Date.now() / 1000) + HOURS * 3600;
      const plain = home.test(req.headers.host ?? '') && req.headers['x-forwarded-proto'] !== 'https';
      headers['Set-Cookie'] =
        `visit=${until}.${sign(until)}; Max-Age=${HOURS * 3600}; Path=/; HttpOnly; SameSite=Lax${plain ? '' : '; Secure'}`;
    }
    // In any case the pass goes out of the address.
    url.searchParams.delete('gate');
    return send(303, { ...headers, Location: at + url.search }, '');
  }
  if (!inside) return send(403, { 'Content-Type': types.html }, closed);

  // Inside: the file, and nothing that lies outside of the folder.
  const file = await fs
    .realpath(path.join(world, decodeURIComponent(at), at.endsWith('/') ? 'index.html' : ''))
    .catch(() => '');
  const type = types[path.extname(file).slice(1).toLowerCase()];
  if (!type || !file.startsWith(world + path.sep))
    return send(404, { 'Content-Type': types.txt }, 'There is no such page.');
  const headers = { 'Content-Type': type, 'Accept-Ranges': 'bytes' };
  if (!/html|json|plain/.test(type)) headers['Cache-Control'] = 'private, max-age=600';
  // A phone asks for a video in parts.
  const { size } = await fs.stat(file);
  const [, from, to] = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '') ?? [];
  const start = Number(from);
  const end = Math.min(Number(to || size), size - 1);
  if (start <= end) {
    headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
    headers['Content-Length'] = end - start + 1;
    return send(206, headers, createReadStream(file, { start, end }));
  }
  headers['Content-Length'] = size;
  send(200, headers, createReadStream(file));
}

http
  .createServer((req, res) => {
    const send = (status, headers, body) => {
      res.writeHead(status, {
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'Referrer-Policy': 'no-referrer',
        'Cache-Control': 'private, no-store',
        ...headers,
      });
      if (typeof body === 'string') res.end(body);
      else pipeline(body, res).catch(() => {});
    };
    // What cannot be read does not take the server down.
    answer(req, send).catch(() => (res.headersSent ? res.destroy() : send(400, { 'Content-Type': types.txt }, '')));
  })
  .listen(port, host, () => console.log(`The door stands at http://localhost:${port}`));
