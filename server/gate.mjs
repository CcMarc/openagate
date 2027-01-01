/**
 * Open a Gate: your own key behind the gate, for Node
 *
 * You do not need it to visit others. It is for two cases: the worlds you visit are to see your
 * five signs, or the browser is to talk to nobody but your own server. Start it like this:
 *
 *   OPENAGATE_KEY=key_… node server/gate.mjs
 *
 * and open http://localhost:8080. In a server of your own, take over book(), world(), pass() and
 * picture() and give them four addresses: GET <yours>?gates, GET <yours>?gate=PXBQP, POST <yours>?passes
 * and GET <yours>?picture=…. The page then says <open-a-gate server="<yours>"></open-a-gate>.
 *
 * Whoever gets through here visits in your name and uses up your tries. So this one listens
 * only on its own computer. In your own server, put all four behind your sign-in.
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
import fs from 'node:fs/promises';
import path from 'node:path';

const VERSION = '1.5.0';
const network = process.env.OPENAGATE_NETWORK ?? 'https://openagate.com';
const key = process.env.OPENAGATE_KEY ?? '';
const port = Number(process.env.PORT ?? 8080);
const host = process.env.HOST ?? '127.0.0.1';

/** One call to the network: its status and its answer, null when there was none. */
async function call(method, at, body) {
  try {
    const r = await fetch(network + at, {
      method,
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        'User-Agent': `OpenAGate/${VERSION} (server)`,
      },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
    const answer = await r.json();
    if (answer.format === 1) return [r.status, answer];
  } catch {}
  return [502, null];
}

const SILENCE = { error: 'The network does not answer. Try again later.' };
const PICTURE = /^[\w-]+\.jpg$/;
let last = null;
let asked = 0;
let silent = 0;

/**
 * The way into a private world comes with its pass, so its address is not for the page. And its
 * pictures come by way of this server, so that the browser talks to nobody else.
 */
function forPage({ url, ...w }) {
  for (const which of ['picture', 'picture_light'].filter(which => which in w)) {
    const name = String(w[which]).replace(`${network}/pictures/`, '');
    w[which] = PICTURE.test(name) ? `?picture=${name}` : '';
  }
  return w.door === 'open' ? { url, ...w } : w;
}

/**
 * The phone book, asked for at most once in ten minutes, and after a silence again in a minute.
 * When nobody answers, the last one can be read for a week, and "old" says how many seconds old it is.
 */
export async function book() {
  if (Date.now() - asked >= 600_000 && Date.now() - silent >= 60_000) {
    const [status, now] = await call('GET', '/api/gates');
    if (now?.gates) {
      last = { ...now, gates: now.gates.map(forPage) };
      asked = Date.now();
    } else if (now && status !== 429 && status < 500) {
      // A plain no, like for a key that was replaced: then the last one does not count any more.
      last = null;
      return now;
    } else silent = Date.now();
  }
  const old = Math.round((Date.now() - asked) / 1000);
  if (!last || old >= 604_800) return SILENCE;
  return old < 600 ? last : { ...last, old };
}

/** One world as it is right now: its entry, or { error }. */
export async function world(address) {
  const [, entry] = await call('GET', `/api/gates/${encodeURIComponent(address)}`);
  return forPage(entry ?? SILENCE);
}

/** A way into a world: { go, until } or { error }. */
export async function pass({ to = '', code }) {
  const asks = { to: String(to), ...(code === undefined ? {} : { code: String(code) }) };
  const [, answer] = await call('POST', '/api/passes', asks);
  const { go, until, error } = answer ?? SILENCE;
  return go ? { go, until } : { error };
}

/** What one sees behind a gate, by the name that came with the world. Everybody may see it, so no key goes along. */
export async function picture(name) {
  if (!PICTURE.test(name)) return null;
  try {
    const r = await fetch(`${network}/pictures/${name}`, { signal: AbortSignal.timeout(10_000) });
    const data = Buffer.from(await r.arrayBuffer());
    return r.status === 200 && data.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) ? data : null;
  } catch {
    return null;
  }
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
  const asks = what => url.pathname === '/gate' && url.searchParams.has(what);
  const json = data => {
    const status = data.error === SILENCE.error ? 502 : data.error ? 403 : 200;
    send(status, 'application/json; charset=utf-8', JSON.stringify(data));
  };

  // Only this site's own page may dial. A page of somebody else could not read the answer,
  // but it could use up your tries.
  if ((asks('gate') || asks('passes')) && !['same-origin', 'none', undefined].includes(req.headers['sec-fetch-site'])) {
    return send(403, text, 'Not from here.');
  }
  if (req.method === 'GET') {
    if (url.pathname === '/') return send(200, 'text/html; charset=utf-8', page);
    if (asks('gates')) return json(await book());
    if (asks('gate')) return json(await world(url.searchParams.get('gate')));
    if (asks('picture')) {
      const data = await picture(url.searchParams.get('picture'));
      return data
        ? send(200, 'image/jpeg', data, 'private, max-age=604800')
        : send(404, text, 'There is no such picture.');
    }
    const type = files[url.pathname];
    if (type) return send(200, type, await fs.readFile(path.join(import.meta.dirname, '../gate', url.pathname)));
  }
  if (req.method === 'POST' && asks('passes')) {
    let body = '';
    for await (const part of req) {
      body += part;
      if (body.length > 2048) return send(400, text, 'Too long.');
    }
    return json(await pass(JSON.parse(body) ?? {}));
  }
  send(404, text, 'There is no such page.');
}

http
  .createServer((req, res) => {
    const send = (status, type, body, keep = 'no-store') => {
      res.writeHead(status, { 'Content-Type': type, 'Cache-Control': keep, 'X-Content-Type-Options': 'nosniff' });
      res.end(body);
    };
    // What cannot be read, or breaks off, does not take the server down.
    answer(req, send).catch(() => (res.headersSent ? res.destroy() : send(400, text, 'That could not be read.')));
  })
  .listen(port, host, () => console.log(`A gate at http://localhost:${port}`));
