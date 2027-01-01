/**
 * Open a Gate: the harbor office of Harborview, a tiny system to try the walk on
 *
 * It has what a large one has too: pages that link to each other, a search, a question a page asks
 * once it stands, names that come while one types, a switch that changes only the page, buttons that
 * would really do something, a script and a style that stand in a page, and a token in a form. All it
 * knows is in day.json.
 *
 *   node demo/example/harbor.mjs --day "at work" --port 4102
 *
 * --plant puts a name into a tooltip that looks like one of a real person. The check has to find it.
 *
 * @requires    Node 20.11+. No packages
 * @author      Marcopolo
 * @copyright   2026
 * @license     MIT License - https://github.com/CcMarc/openagate/blob/main/LICENSE.md
 * @version     1.2.0
 * @updated     12-31-2026
 * @github      https://github.com/CcMarc/openagate
 */
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const { values } = parseArgs({
  options: {
    day: { type: 'string', default: 'at work' },
    port: { type: 'string', default: '4102' },
    plant: { type: 'boolean', default: false },
  },
});
const all = JSON.parse(await fs.readFile(path.join(HERE, 'day.json'), 'utf8'));
const day = all.days[values.day];
if (!day) throw new Error(`There is no day called "${values.day}".`);
const boat = id => all.boats.find(one => one.id === id);
const safe = text => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
let light = 'low';

const page = (title, inside) => `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="csrf-token" content="only-for-this-form">
  <title>${title}</title>
  <link rel="icon" href="/boat.svg">
  <link rel="stylesheet" href="/harbor.css?v=3">
  <style>.now { background: url(/boat.svg) right center / 44px no-repeat }</style>
</head>
<body>
  <!-- The office opens at six. Ask Ines for the key. -->
  <header><a href="/"><b>Harborview</b></a> <span data-clock>3:40 PM</span>
    <nav><a href="/boats">Boats</a> <a href="/lighthouse">Lighthouse</a> <a href="https://weather.example/harborview">Weather</a> <a href="/keys">Keys</a></nav>
    <form action="/search"><input name="q" list="names" aria-label="Search" placeholder="Search"><datalist id="names"></datalist><button>Find</button></form></header>
  <main>${inside}</main>
  <script src="/harbor.js" defer></script>
  <script>document.documentElement.classList.add('script')</script>
</body>
</html>`;

const row = entry => {
  const { name } = boat(entry.boat);
  return `<li data-hit><time>${entry.at}</time> ${safe(entry.line).replace(name, `<a href="/boats/${entry.boat}">${name}</a>`)}</li>`;
};
const lamp =
  () => `<img src="/lighthouse.svg" alt="" class="${light}"> <p>The lamp burns ${light}. <a href="/boats/pelican">Pelican</a> sees it ${light === 'low' ? 'two' : 'nine'} miles out.</p>
  ${['low', 'high'].map(one => `<button type="button" data-light="${one}" aria-pressed="${one === light}">${one === 'low' ? 'Low' : 'High'}</button>`).join(' ')}`;

const pages = {
  '/': () =>
    page(
      'The harbor office',
      `<h1>${day.says}</h1>
  <p class="now">${day.waits.length ? `<b>${day.waits.length} things wait for you.</b>` : 'Nothing waits for you.'} <span data-tide="/tide.json">The tide is being asked.</span></p>
  ${day.waits.map(one => `<p class="waits">${safe(one.line)} <a href="/boats/${one.boat}">Look at it</a></p>`).join('')}
  <h2>Today</h2><ul>${day.log.map(row).join('')}</ul>`,
    ),
  '/boats': () =>
    page(
      'Boats',
      `<h1>Boats</h1><ul>${all.boats
        .map(
          one =>
            `<li><a href="/boats/${one.id}"${values.plant && one.id === 'moonrise' ? ' title="Owner: Theodora Quillfeather"' : ''}>${one.name}</a> ${one.kind}. ${day.quay[one.id]}.</li>`,
        )
        .join('')}</ul>`,
    ),
  '/lighthouse': () => page('Lighthouse', `<h1>Lighthouse</h1><div id="lamp">${lamp()}</div>`),
  '/search': asked => {
    const words = (asked.get('q') ?? '').toLowerCase().split(/\s+/).filter(Boolean);
    const rows = [
      ...day.log.map(row),
      ...all.boats.map(
        one =>
          `<li data-hit><a href="/boats/${one.id}">${one.name}</a> ${one.kind}, ${one.who}. ${safe(one.line)}</li>`,
      ),
    ].filter(one =>
      words.every(word =>
        one
          .replace(/<[^>]+>/g, '')
          .toLowerCase()
          .includes(word),
      ),
    );
    return page('Search', `<h1>Search</h1>${rows.length ? `<ul>${rows.join('')}</ul>` : '<p>Nothing found.</p>'}`);
  },
};
for (const one of all.boats)
  pages[`/boats/${one.id}`] = () =>
    page(
      one.name,
      `<h1>${one.name}</h1><p>${one.kind}. ${one.who} is on board. ${safe(one.line)}</p>
  <p>${day.quay[one.id]}.${day.raft && one.id === 'old-tom' ? ' <a href="/raft">What she has in tow</a>' : ''}</p>
  <div class="tank"><i style="width: ${30 + one.name.length * 5}%"></i></div>
  <form method="post" action="/boats/${one.id}/berth"><input type="hidden" name="_token" value="only-for-this-form"><button>Give her berth 4</button></form>
  <p><button type="button" data-bell="/bell">Ring the bell for her</button> <span data-rang></span></p>
  <p><a href="/latest">To the last thing that happened</a></p>`,
    );

// A page that is there on one of the two days only.
if (day.raft)
  pages['/raft'] = () =>
    `<!doctype html><html lang="en"><title>The raft</title><body><h1>The raft</h1><p>${safe(day.raft)}</p><p><a href="/boats/old-tom">Old Tom</a> has it in tow.</p></body></html>`;

const files = {
  '/harbor.css': 'text/css',
  '/harbor.js': 'text/javascript',
  '/boat.svg': 'image/svg+xml',
  '/lighthouse.svg': 'image/svg+xml',
};

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, 'http://here');
    const send = (status, type, body, more = {}) => res.writeHead(status, { 'Content-Type': type, ...more }).end(body);
    if (req.method === 'POST') {
      let body = '';
      for await (const part of req) body += part;
      if (url.pathname === '/lamp') {
        light = new URLSearchParams(body).get('light') === 'high' ? 'high' : 'low';
        return send(200, 'text/html; charset=utf-8', lamp());
      }
      return send(200, 'application/json', '{"message":"Done. In the real office something has happened now."}');
    }
    if (pages[url.pathname]) return send(200, 'text/html; charset=utf-8', pages[url.pathname](url.searchParams));
    if (files[url.pathname]) return send(200, files[url.pathname], await fs.readFile(path.join(HERE, url.pathname)));
    if (url.pathname === '/tide.json')
      return send(200, 'application/json', JSON.stringify({ high: '2026-10-09T18:12:00' }));
    if (url.pathname === '/names.json') {
      const asked = (url.searchParams.get('q') ?? '').toLowerCase();
      const names = all.boats
        .map(({ name, kind }) => ({ name, kind }))
        .filter(one => `${one.name} ${one.kind}`.toLowerCase().includes(asked));
      return send(200, 'application/json', JSON.stringify({ names }));
    }
    if (url.pathname === '/latest') return send(302, 'text/plain', '', { Location: `/boats/${day.log[0].boat}` });
    if (url.pathname === '/keys')
      return send(200, 'text/html; charset=utf-8', page('Keys', '<h1>The keys of the harbor</h1>'));
    send(404, 'text/plain', 'There is no such page.');
  })
  .listen(Number(values.port), '127.0.0.1', () =>
    console.log(`Harborview, ${values.day}: http://127.0.0.1:${values.port}`),
  );
