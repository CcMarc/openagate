/**
 * Open a Gate: your own key behind the gate, for Node
 *
 * You do not need it to visit others. It is for two cases: the worlds you visit are to see your
 * five signs, or the browser is to talk to nobody but your own server. Start it like this:
 *
 *   OPENAGATE_KEY=key_… node server/gate.mjs
 *
 * and open http://localhost:8080. In a server of your own, take over book() and pass() and give
 * them two addresses: GET <yours>?gates and POST <yours>?passes. The page then says
 * <open-a-gate server="<yours>"></open-a-gate>.
 *
 * Whoever gets through here visits in your name and uses up your tries. So this one listens
 * only on its own computer. In your own server, put both addresses behind your sign-in.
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
import fs from 'node:fs/promises';
import path from 'node:path';

const network = process.env.OPENAGATE_NETWORK ?? 'https://openagate.com';
const key = process.env.OPENAGATE_KEY ?? '';
const port = Number(process.env.PORT ?? 8080);
const host = process.env.HOST ?? '127.0.0.1';

/** One call to the network. null when it did not answer. */
async function call(method, at, body) {
  try {
    const r = await fetch(network + at, {
      method,
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
    const answer = await r.json();
    return answer.format === 1 ? answer : null;
  } catch {
    return null;
  }
}

const SILENCE = { error: 'The network does not answer. Try again later.' };
let last = null;
let asked = 0;
let silent = 0;

/**
 * The phone book, asked for at most once in ten minutes, and after a silence again in a minute.
 * When nobody answers, the last one counts for a week, and "old" says how many seconds old it is.
 */
export async function book() {
  if (Date.now() - asked >= 600_000 && Date.now() - silent >= 60_000) {
    const now = await call('GET', '/api/gates');
    if (now?.error) return now;
    if (now?.gates) {
      // The way into a private world comes with its pass. Its address is not for the page.
      last = { ...now, gates: now.gates.map(({ url, ...w }) => (w.door === 'open' ? { url, ...w } : w)) };
      asked = Date.now();
    } else silent = Date.now();
  }
  const old = Math.round((Date.now() - asked) / 1000);
  if (!last || old >= 604_800) return SILENCE;
  return old < 600 ? last : { ...last, old };
}

/** A way into a world: { go, until } or { error }. */
export async function pass({ to = '', code }) {
  const asks = { to: String(to), ...(code === undefined ? {} : { code: String(code) }) };
  const { go, until, error } = (await call('POST', '/api/passes', asks)) ?? SILENCE;
  return go ? { go, until } : { error };
}

const text = 'text/plain; charset=utf-8';
const files = { '/gate.js': 'text/javascript; charset=utf-8', '/page.css': 'text/css; charset=utf-8' };
const page = `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>A gate</title>
<link rel="stylesheet" href="page.css">
<script type="module" src="gate.js"></script>
<open-a-gate server="/gate" network="${network}"></open-a-gate>
</html>`;

async function answer(req, send) {
  const url = new URL(req.url, 'http://here');
  const json = (data, wrong) => send(data.error ? wrong : 200, 'application/json; charset=utf-8', JSON.stringify(data));

  if (req.method === 'GET') {
    if (url.pathname === '/') return send(200, 'text/html; charset=utf-8', page);
    if (url.pathname === '/gate' && url.searchParams.has('gates')) return json(await book(), 502);
    const type = files[url.pathname];
    if (type) return send(200, type, await fs.readFile(path.join(import.meta.dirname, '../gate', url.pathname)));
  }
  if (req.method === 'POST' && url.pathname === '/gate' && url.searchParams.has('passes')) {
    // Only this site's own page may dial. A page of somebody else could not read the answer,
    // but it could use up your tries.
    if (!['same-origin', 'none', undefined].includes(req.headers['sec-fetch-site'])) {
      return send(403, text, 'Not from here.');
    }
    let body = '';
    for await (const part of req) {
      body += part;
      if (body.length > 2048) return send(400, text, 'Too long.');
    }
    return json(await pass(JSON.parse(body) ?? {}), 403);
  }
  send(404, text, 'There is no such page.');
}

http
  .createServer((req, res) => {
    const send = (status, type, body) => {
      res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
      res.end(body);
    };
    // What cannot be read, or breaks off, does not take the server down.
    answer(req, send).catch(() => (res.headersSent ? res.destroy() : send(400, text, 'That could not be read.')));
  })
  .listen(port, host, () => console.log(`A gate at http://localhost:${port}`));
