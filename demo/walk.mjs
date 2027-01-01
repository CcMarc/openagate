/**
 * Open a Gate: a demo of your own system, made by walking through it
 *
 * Your program runs in a fresh place, filled with an invented day. This goes through it the way a
 * browser does: it asks for the first page, follows every link, and writes each page down as a
 * finished file. What comes out is a folder that any host can serve. There is no program behind
 * it, no database and no key.
 *
 *   node demo/walk.mjs demo/example/plan.json ./my-demo
 *   node demo/walk.mjs demo/example/plan.json ./my-demo --show     and look at it on http://localhost:8090
 *   node demo/walk.mjs demo/example/plan.json ./my-demo --list     and name every address that is in it
 *
 * DEMO.md says how to get there and what stands in the plan. The demo that was there before stays
 * until the new one has passed every check.
 *
 * @requires    Node 20.11+. No packages
 * @author      Marcopolo
 * @copyright   2026
 * @license     MIT License - https://github.com/CcMarc/openagate/blob/main/LICENSE.md
 * @version     1.2.0
 * @updated     12-31-2026
 * @github      https://github.com/CcMarc/openagate
 */
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { FOLDERS, FOR_EXAMPLES, HOSTS, IN_WORDS, MAIL, NUMBERS, SECRETS } from './suspicious.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MOST = 5000; // more addresses than this is a calendar without an end, not a system
const SAYS = 'This is a demo. Nothing is sent and nothing is saved.';
const OUT = 'https://openagate.com/';
const CREDIT = '/* Open a Gate | MIT License | github.com/CcMarc/openagate */\n';
/** What a page of the demo may do: show itself. Only the gate asks somebody, and that is the network. */
const RULES =
  "default-src 'self'; img-src 'self' data: https://openagate.com; connect-src 'self' https://openagate.com; form-action 'none'; base-uri 'none'";

const mark = text => crypto.createHash('sha256').update(text).digest('hex').slice(0, 8);
const slug = text =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const plain = text =>
  text.replace(/&(?:(amp|lt|gt|quot|apos)|#(\d+)|#x([0-9a-f]+));/gi, (_, name, n, x) =>
    name ? NAMED[name.toLowerCase()] : String.fromCodePoint(n ? Number(n) : parseInt(x, 16)),
  );
const safe = text => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/**
 * An address in one form: its path, and what is asked with it in one order. null when it leads to
 * somebody else. copy.js does the same in the browser.
 */
export function address(to, from = '/', origin = 'http://demo') {
  let url;
  try {
    url = new URL(to, new URL(from, origin));
  } catch {
    return null;
  }
  if (url.origin !== origin) return null;
  const asked = [...url.searchParams]
    .map(([name, value]) => `${name}=${value}`)
    .sort()
    .join('&');
  return url.pathname + (asked && `?${asked}`);
}

// ------------------------------------------------------------------ reading a page

const INNER = `(?:"[^"]*"|'[^']*'|[^'">])*`;
const PIECE = new RegExp(
  `<!--[\\s\\S]*?-->|<(script|style|textarea|title)\\b(${INNER})>([\\s\\S]*?)</\\1\\s*>|<([a-zA-Z][\\w:-]*)(${INNER})>`,
  'gi',
);
const ATTRIBUTE = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

/** A page as its pieces: text, and tags with what stands in them. Comments are left out, they speak to whoever builds the system. */
function* pieces(html) {
  let at = 0;
  for (const m of html.matchAll(PIECE)) {
    yield { text: html.slice(at, m.index) };
    at = m.index + m[0].length;
    const name = m[1] ?? m[4];
    if (!name) continue;
    const has = new Map();
    for (const [, k, a, b, c] of (m[2] ?? m[5]).matchAll(ATTRIBUTE)) has.set(k.toLowerCase(), a ?? b ?? c ?? null);
    yield { name, tag: name.toLowerCase(), has, inside: m[3], ends: /\/\s*$/.test(m[5] ?? '') };
  }
  yield { text: html.slice(at) };
}
const written = ({ name, has, inside, ends }) =>
  `<${name}${[...has].map(([k, v]) => (v === null ? ` ${k}` : ` ${k}="${v.replace(/"/g, '&quot;')}"`)).join('')}${ends ? '/' : ''}>` +
  (inside === undefined ? '' : `${inside}</${name}>`);

/** Where an element leads to, and what it loads. */
const LEADS = { a: 'href', area: 'href', iframe: 'src' };
const LOADS = {
  link: ['href'],
  script: ['src'],
  img: ['src', 'srcset'],
  source: ['src', 'srcset'],
  video: ['src', 'poster'],
  audio: ['src'],
  track: ['src'],
  input: ['src'],
  embed: ['src'],
  object: ['data'],
  image: ['href', 'xlink:href'],
  use: ['href', 'xlink:href'],
};
const NOT_IN_A_COPY = /^(?:manifest|modulepreload|preconnect|dns-prefetch|prefetch|canonical|alternate)$/i;
const PROVES = /^(?:_token|csrf\S*|authenticity_token|__requestverificationtoken)$/i; // what a form proves itself with
const noAddress = to => to === null || to === undefined || /^(?:#|$|data:|blob:|mailto:|tel:|javascript:)/i.test(to);
const isProgram = has =>
  !has.get('type') || /^(?:module|(?:text|application)\/(?:java|ecma)script)$/i.test(has.get('type'));
const IN_STYLE = /url\(\s*(['"]?)([^'")]+)\1\s*\)/g;
const IN_PROGRAM = /\b(?:from|import)\s*\(?\s*(['"])(\.{0,2}\/[^'"]*)\1/g;

/** Every address of its own that a page names: [the address, whether it is only a guess]. */
function named(html, at, origin) {
  const found = [];
  const add = (to, guess = false) => noAddress(to) || found.push([address(plain(to), at, origin), guess]);
  for (const { tag, has, inside } of pieces(html)) {
    if (!tag) continue;
    if (tag === 'style') for (const [, , to] of inside.matchAll(IN_STYLE)) add(to);
    if (tag === 'form' && !/^(?:post|dialog)$/i.test(has.get('method') ?? '')) add(has.get('action') ?? at);
    if (tag === 'link' && NOT_IN_A_COPY.test(has.get('rel') ?? '')) continue;
    for (const k of [LEADS[tag], ...(LOADS[tag] ?? [])]) {
      if (k === 'srcset') for (const one of (has.get(k) ?? '').split(/,\s+/)) add(one.trim().split(/\s+/)[0]);
      else if (k) add(has.get(k));
    }
    // An address that a script of the page will ask for, or send something to.
    for (const [k, v] of has) if (k.startsWith('data-') && /^\/(?!\/)\S*$/.test(v ?? '')) add(v, true);
  }
  return found.filter(([to]) => to);
}

// ------------------------------------------------------------------ the walk

/** Why an address is not in the demo, or undefined. */
const leftOut = (plan, at) =>
  Object.entries(plan.leave ?? {}).find(
    ([from]) => at === from || at.startsWith(`${from}/`) || at.startsWith(`${from}?`),
  )?.[1];

/** One day: every page, what the pages ask for, and what was met on the way that should not be there. */
async function walk(plan, from) {
  const origin = new URL(from).origin;
  const day = {
    origin,
    pages: new Map(),
    answers: new Map(),
    files: new Map(),
    leads: new Map(),
    plays: {},
    broken: [],
  };
  const asked = [...(plan.start ?? ['/']), ...(plan.asks ?? []), ...Object.keys(plan.search ?? {})];
  const queue = asked.map(at => [address(at), 'the plan']);
  const seen = new Set();
  while (queue.length) {
    const [at, by, guess] = queue.shift();
    if (seen.has(at) || leftOut(plan, at)) continue;
    seen.add(at);
    if (seen.size > MOST)
      throw new Error(`More than ${MOST} addresses, the last one is ${at}. Leave out what has no end.`);
    const answer = await fetch(new URL(at, origin), { redirect: 'manual', headers: plan.headers ?? {} });
    const type = (answer.headers.get('content-type') ?? '').toLowerCase();
    const body = Buffer.from(await answer.arrayBuffer());
    if (answer.status >= 300 && answer.status < 400) {
      const to = address(answer.headers.get('location') ?? '/', at, origin);
      if (to) (queue.push([to, at]), day.leads.set(at, to));
      else day.broken.push(`${at} leads to somebody else (${by})`);
    } else if (answer.status !== 200) {
      if (!guess) day.broken.push(`${at} answers ${answer.status} (${by})`);
    } else if (/html|json/.test(type)) {
      const text = body.toString();
      const whole = /html/.test(type) && /<html\b/i.test(text);
      (whole ? day.pages : day.answers).set(at, whole ? text : { text, ending: /json/.test(type) ? '.json' : '.html' });
      if (/html/.test(type)) for (const [to, guess] of named(text, at, origin)) queue.push([to, at, guess]);
    } else {
      const kind = /css/.test(type) ? 'style' : /(?:java|ecma)script/.test(type) ? 'program' : 'file';
      day.files.set(at, { body, kind });
      if (kind !== 'file')
        for (const m of body.toString().matchAll(kind === 'style' ? IN_STYLE : IN_PROGRAM)) {
          const to = noAddress(m[2]) ? null : address(m[2], at, origin);
          if (to) queue.push([to, at]);
        }
    }
  }
  // What only changes the page is played in each position it can have. That comes last, for it changes the system.
  for (const [at, { fields }] of Object.entries(plan.plays ?? {})) {
    day.plays[at] = {};
    for (const position of positions(fields)) {
      const answer = await fetch(new URL(at, origin), {
        method: 'POST',
        body: new URLSearchParams(position),
        headers: plan.headers ?? {},
      });
      if (answer.status !== 200) throw new Error(`${at} does not take ${position}: it answers ${answer.status}.`);
      day.plays[at][position] = await answer.text();
    }
  }
  return day;
}
const positions = fields =>
  Object.entries(fields).reduce(
    (all, [name, can]) => all.flatMap(one => can.map(v => (one ? `${one}&` : '') + `${name}=${v}`)),
    [''],
  );

// ------------------------------------------------------------------ the finished files

class Copy {
  files = new Map(); // the name of each finished file, and what stands in it
  wrong = [];
  notes = new Set();
  #names = new Map();
  #taken = new Set(['copy.js', 'copy.css', 'gate.js']);
  #rules = new Map();

  constructor(plan, days) {
    this.plan = plan;
    this.days = days;
    // The first day lies at the root, each other one in a folder of its own.
    days.forEach((day, n) => (day.folder = n ? `${slug(plan.days[n].name)}/` : ''));
    for (const day of days) this.#places(day);
    days.forEach((day, n) => this.#write(day, n));
  }

  /**
   * The name an address gets as a file. Small letters only, because some disks do not tell A from a.
   * Whatever a name cannot hold makes it end with a few letters of its own.
   */
  #name(at, ending = '') {
    const key = `${at} ${ending}`;
    if (!this.#names.has(key)) {
      const [where, asked] = at.split('?');
      const bare = where.replace(/^\/+|\/+$/g, '') || 'index';
      const low = bare
        .toLowerCase()
        .replace(/[^a-z0-9/._-]+/g, '-')
        .replace(/(^|\/)\.+/g, '$1');
      const own = path.posix.extname(low);
      const stem = own && (!ending || own === ending) ? low.slice(0, -own.length) : low;
      let name = stem + (ending || own);
      if (asked !== undefined || low !== bare || this.#taken.has(name)) name = `${stem}-${mark(at)}${ending || own}`;
      this.#taken.add(name);
      this.#names.set(key, name);
    }
    return this.#names.get(key);
  }

  /** Where everything of a day will lie. A picture or a style that is the same on both days is there once. */
  #places(day) {
    day.where = new Map();
    for (const at of day.pages.keys()) day.where.set(at, day.folder + this.#name(at, '.html'));
    for (const [at, { ending }] of day.answers) day.where.set(at, `${day.folder}answers/${this.#name(at, ending)}`);
    for (const [at, { body }] of day.files) {
      const name = this.#name(at);
      const first = this.days[0].files.get(at);
      day.where.set(at, first === undefined || first.body.equals(body) ? name : day.folder + name);
    }
    for (const at of day.leads.keys()) {
      let to = at;
      for (let n = 0; day.leads.has(to) && n < 9; n++) to = day.leads.get(to);
      if (day.pages.has(to)) day.where.set(at, day.where.get(to));
      else day.broken.push(`${at} leads to ${to}, which is no page`);
    }
  }

  #write(day, n) {
    const { plan } = this;
    for (const [at, { body, kind }] of day.files) {
      const file = day.where.get(at);
      if (this.files.has(file)) continue;
      if (kind === 'style') this.files.set(file, this.#style(body.toString(), at, day, file));
      else this.files.set(file, body);
      if (kind === 'program') this.#look(body.toString(), at);
    }
    for (const [at, html] of day.pages) this.files.set(day.where.get(at), this.#page(html, at, day));
    for (const [at, { text, ending }] of day.answers)
      this.files.set(day.where.get(at), ending === '.html' ? this.#part(text, at, day) : text);
    const from = file => path.posix.relative(day.folder || '.', file);
    const list = (map, take = from) => Object.fromEntries([...map].map(([at]) => [at, take(day.where.get(at))]));
    const plays = {};
    for (const [at, answers] of Object.entries(day.plays)) {
      plays[at] = { ...plan.plays[at], answers: {} };
      for (const [position, html] of Object.entries(answers)) {
        const file = `${day.folder}answers/${this.#name(`${at}?${position}`, '.html')}`;
        this.files.set(file, this.#part(html, at, day));
        plays[at].answers[position] = from(file);
      }
    }
    const demo = {
      name: plan.name,
      at: plan.at,
      says: plan.says ?? SAYS,
      out: plan.out ?? OUT,
      gate: plan.gate ? from('gate.js') : null,
      day: n,
      days: this.days.map((other, m) => ({
        name: plan.days[m].name,
        folder: path.posix.relative(day.folder || '.', other.folder || '.') + '/',
        lacks: [...day.pages.keys()].filter(at => !other.pages.has(at)),
      })),
      pages: list([...day.pages, ...[...day.leads].filter(([at]) => day.where.has(at))]),
      answers: list(day.answers),
      plays,
      search: plan.search ?? {},
    };
    demo.days.forEach(one => one.folder === '/' && (one.folder = './'));
    this.files.set(`${day.folder}copy.js`, demo);
    this.wrong.push(...day.broken);
  }

  /** What the page's own programs do that a finished page cannot answer. It stops nothing, but somebody should look. */
  #look(program, at) {
    for (const [what, sign] of Object.entries({
      'asks with XMLHttpRequest': /\bXMLHttpRequest\b/,
      'keeps a line open (WebSocket, EventSource)': /\b(?:WebSocket|EventSource)\b/,
      'reads its own address': /\blocation\.(?:pathname|search|href)\b(?!\s*=[^=])/,
    }))
      if (sign.test(program))
        this.notes.add(`A program of ${at} ${what}. copy.js does not do that for it, see DEMO.md.`);
  }

  #style(css, at, day, file) {
    return css.replace(/\/\*[\s\S]*?\*\//g, '').replace(IN_STYLE, (all, quote, to) => {
      const where = noAddress(to) ? null : day.where.get(address(to, at, day.origin));
      if (!noAddress(to) && !where) this.wrong.push(`A style of ${at} loads ${to}, which is not in the demo`);
      return where ? `url("${path.posix.relative(path.posix.dirname(file), where)}")` : all;
    });
  }

  /** A whole page: its tags, and in front of all the rules, the style and the first script of the demo. */
  #page(html, at, day) {
    const file = day.where.get(at);
    const to = where => path.posix.relative(path.posix.dirname(file), where) || path.posix.basename(where);
    const begins =
      `<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${safe(this.plan.rules ?? RULES)}">` +
      `<meta name="robots" content="noindex"><link rel="stylesheet" href="${to('copy.css')}"><script src="${to(`${day.folder}copy.js`)}"></script>`;
    let out = this.#tags(html, at, day, to);
    out = out.replace(
      /<html\b/i,
      all => `${all} data-demo-at="${safe(at)}" data-demo-file="${path.posix.relative(day.folder || '.', file)}"`,
    );
    // A page may leave out its <head>, and then it begins right behind <html>.
    const place = /<head\b[^>]*>/i.test(out) ? /<head\b[^>]*>/i : /<html\b[^>]*>/i;
    return out.replace(place, all => all + begins);
  }

  /** A piece of a page that a script puts somewhere. It cannot know where, so copy.js writes the folder in when it hands it over. */
  #part(html, at, day) {
    return this.#tags(html, at, day, where => `demo:/${path.posix.relative(day.folder || '.', where)}`);
  }

  #tags(html, at, day, to) {
    let out = '';
    const where = text => (noAddress(text) ? undefined : day.where.get(address(plain(text), at, day.origin)));
    for (const piece of pieces(html)) {
      const { tag, has } = piece;
      if (!tag) {
        out += piece.text;
        continue;
      }
      for (const k of [...has.keys()])
        if (/^on[a-z]/.test(k))
          this.wrong.push(
            `${at}: <${tag} ${k}> cannot run under the rules of the demo. Put it into a script of the page`,
          );
      if (has.has('style')) this.#rule(has);
      has.delete('nonce');
      has.delete('integrity');
      has.delete('formaction');
      if (
        tag === 'meta' &&
        (/^(?:content-security-policy|refresh)$/i.test(has.get('http-equiv') ?? '') ||
          has.has('charset') ||
          PROVES.test(has.get('name') ?? ''))
      )
        continue;
      if (tag === 'input' && PROVES.test(has.get('name') ?? '')) continue;
      if (tag === 'base') this.wrong.push(`${at}: <base> moves every link. Leave it out`);
      if (tag === 'link' && NOT_IN_A_COPY.test(has.get('rel') ?? '')) continue;
      if (tag === 'title') piece.inside = `Demo · ${piece.inside.trim()}`;
      if (tag === 'style') {
        const name = `own/${mark(piece.inside)}.css`;
        this.files.set(name, this.#style(piece.inside, at, day, name));
        out += `<link rel="stylesheet" href="${to(name)}">`;
        continue;
      }
      if (tag === 'script' && !has.has('src') && isProgram(has)) {
        // A program that stands in the page becomes a file, in the same place. The same one in many pages is there once.
        const name = `own/${mark(piece.inside)}.js`;
        this.files.set(name, piece.inside);
        this.#look(piece.inside, at);
        has.set('src', to(name));
        piece.inside = '';
        out += written(piece);
        continue;
      }
      if (tag === 'form') this.#form(has, at, where, to);
      for (const k of [LEADS[tag], ...(LOADS[tag] ?? [])]) {
        const text = k && has.get(k);
        if (!k || noAddress(text)) continue;
        if (k === 'srcset') {
          has.set(
            k,
            text
              .split(/,\s+/)
              .map(one => one.trim().split(/\s+/))
              .map(([of, ...size]) => [where(of) ? to(where(of)) : of, ...size].join(' '))
              .join(', '),
          );
          continue;
        }
        const file = where(text);
        const hash = plain(text).match(/#.*$/)?.[0] ?? '';
        if (file) has.set(k, safe(to(file) + hash));
        else if (k !== LEADS[tag]) this.wrong.push(`${at}: <${tag}> loads ${text}, which is not in the demo`);
        else if (!plain(text).startsWith(this.plan.out ?? OUT)) {
          has.set(k, '#');
          has.set(
            'data-demo-says',
            safe(address(plain(text), at, day.origin) ? 'This is not in the demo.' : 'This leads out of the demo.'),
          );
        }
      }
      out += written(piece);
    }
    return out;
  }

  /** A form that only asks leads to the page that answers. One that sends says what it would have done. */
  #form(has, at, where, to) {
    if (/^dialog$/i.test(has.get('method') ?? '')) return;
    if (/^post$/i.test(has.get('method') ?? '')) return void has.set('data-demo-says', has.get('data-demo-says') ?? '');
    const file = where(has.get('action') ?? at) ?? where(at);
    if (file) has.set('action', safe(to(file)));
    else has.set('data-demo-says', 'This is not in the demo.');
  }

  /** A style that stands in a tag is not allowed to work. It becomes a class of its own. */
  #rule(has) {
    const parts = plain(has.get('style') ?? '')
      .split(/;(?![^(]*\))/)
      .map(one => one.trim())
      .filter(Boolean);
    has.delete('style');
    if (!parts.length) return;
    const rule = parts.map(one => (/!\s*important$/.test(one) ? one : `${one}!important`)).join(';');
    this.#rules.set(`s-${mark(rule)}`, rule);
    has.set('class', `${has.get('class') ?? ''} s-${mark(rule)}`.trim());
  }

  /** All of it, as it is written to the disk. */
  async *all() {
    // What stands at the top of these two speaks to whoever builds the demo. In the demo one line is enough.
    const [program, style] = await Promise.all(
      ['copy.js', 'copy.css'].map(async name =>
        (await fs.readFile(path.join(HERE, name), 'utf8')).replace(/^\/\*[\s\S]*?\*\/\n/, CREDIT),
      ),
    );
    yield ['copy.css', style + [...this.#rules].map(([name, rule]) => `.${name}{${rule}}\n`).join('')];
    if (this.plan.gate) yield ['gate.js', await fs.readFile(path.resolve(this.plan.folder ?? '.', this.plan.gate))];
    for (const [file, body] of this.files)
      yield [
        file,
        file.endsWith('copy.js') && !Buffer.isBuffer(body) && typeof body === 'object'
          ? `window.DEMO = ${JSON.stringify(body)};\n${program}`
          : body,
      ];
  }
}

// ------------------------------------------------------------------ the check

const invented = host => /(?:^|\.)(?:example|example\.(?:com|net|org)|test|invalid)$/i.test(host);

/** Reads every finished file and says what must not be in there. Nothing found: an empty list. */
export async function check(folder, plan = {}) {
  const wrong = [];
  const all = (await fs.readdir(folder, { recursive: true, withFileTypes: true }))
    .filter(one => one.isFile())
    .map(one =>
      path
        .relative(folder, path.join(one.parentPath ?? one.path, one.name))
        .split(path.sep)
        .join('/'),
    );
  const there = new Set(all);
  const words = (plan.words ?? []).map(word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const real = words.length ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${words.join('|')})(?![\\p{L}\\p{N}])`, 'giu') : null;
  const ways = new Set(['www.w3.org', new URL(plan.out ?? OUT).host]);
  for (const file of all) {
    const tell = (what, found) => wrong.push(`${file}: ${what}: ${found}`);
    if (real && file.replace(/[-_/.]/g, ' ').match(real)) tell('its name says whose this is', file);
    const body = await fs.readFile(path.join(folder, file));
    if (/\.(?:jpe?g|png|webp|gif|ico|woff2?|mp4|webm|pdf)$/.test(file)) {
      if (body.includes('Exif\0')) tell('the picture says more than it shows', 'Exif');
      continue;
    }
    const text = body.toString();
    for (const [found] of real ? text.matchAll(real) : []) tell('a word of the real system', found);
    if (file === 'gate.js') continue; // it is the repository's own
    for (const sign of SECRETS)
      for (const [found] of text.matchAll(sign)) tell('it looks like a secret', `${found.slice(0, 12)}…`);
    if (/\.(?:html|json|txt)$/.test(file))
      for (const [found] of text.matchAll(IN_WORDS)) tell('it looks like a secret', `${found.slice(0, 12)}…`);
    for (const [found] of text.replace(/\sd="[^"]*"/g, '').matchAll(NUMBERS))
      if (found.split('.').every(n => n < 256) && !FOR_EXAMPLES.test(found)) tell('the address of a computer', found);
    for (const [found] of text.matchAll(MAIL))
      if (!invented(found.split('@')[1]) && !/\.(?:png|jpe?g|webp|gif|svg)$/i.test(found))
        tell('a mail address', found);
    for (const [found] of text.matchAll(FOLDERS)) tell('a folder of a real computer', found);
    for (const [found, host] of text.matchAll(HOSTS))
      if (!invented(host) && !ways.has(host) && host !== 'demo') tell('another host', found);
    if (/\bsourceMappingURL=/.test(text)) tell('it leads to its source', 'sourceMappingURL');
    if (!file.endsWith('.html')) continue;
    if (!file.includes('answers/') && !/<script src="[^"]*copy\.js"><\/script>/.test(text))
      tell('the first script is missing', 'copy.js');
    for (const { tag, has, inside } of pieces(text)) {
      if (tag === 'script' && !has.get('src') && isProgram(has) && inside.trim())
        tell('a script that stands in the page', inside.trim().slice(0, 40));
      if (has?.has('style')) tell('a style that stands in a tag', has.get('style'));
      for (const k of [
        LEADS[tag],
        ...(LOADS[tag] ?? []),
        tag === 'form' && !/^post$/i.test(has.get('method') ?? '') ? 'action' : null,
      ]) {
        const to = k && k !== 'srcset' ? has.get(k) : null;
        if (noAddress(to) || /^(?:https?|demo):/.test(to)) continue;
        const where = path.posix.join(path.posix.dirname(file), decodeURIComponent(plain(to).split(/[?#]/)[0]));
        if (!there.has(where)) tell('it leads nowhere', to);
      }
    }
  }
  return wrong;
}

// ------------------------------------------------------------------ all of it

/** The program for one day, started and ready to answer. */
async function started({ run, from }, folder) {
  const [name, ...rest] = run;
  const program = spawn(name === 'node' ? process.execPath : name, rest, {
    cwd: folder,
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  let over = null;
  program.on('exit', code => (over = code ?? 1)).on('error', e => (over = e.message));
  for (let n = 0; n < 200; n++) {
    if (over !== null) throw new Error(`${run.join(' ')} ended before it answered (${over}).`);
    if (
      await fetch(from).then(
        () => true,
        () => false,
      )
    )
      return program;
    await new Promise(go => setTimeout(go, 100));
  }
  program.kill();
  throw new Error(`${from} does not answer.`);
}

/** What is in a folder that may be cleared. One that holds something else than a demo is nobody's to clear. */
async function ours(folder) {
  const all = await fs.readdir(folder).catch(() => []);
  if (all.length && !(all.includes('copy.js') && all.includes('copy.css')))
    throw new Error(`${folder} holds something that is no demo. Name an empty folder.`);
  return all;
}

/** Makes the demo of a plan in a folder, and puts it there only when nothing is wrong with it. */
export async function make(plan, out) {
  const next = `${path.resolve(out)}.next`;
  const old = await ours(out);
  await ours(next);
  const days = [];
  for (const day of plan.days) {
    const program = day.run ? await started(day, plan.folder) : null;
    try {
      days.push(await walk(plan, day.from));
    } finally {
      program?.kill();
    }
  }
  const copy = new Copy(plan, days);
  await fs.rm(next, { recursive: true, force: true });
  let size = 0;
  for await (const [file, body] of copy.all()) {
    await fs.mkdir(path.dirname(path.join(next, file)), { recursive: true });
    await fs.writeFile(path.join(next, file), body);
    size += Buffer.byteLength(body);
  }
  // The proof and the picture for the network lie in there too, and they stay.
  if (old.includes('.well-known'))
    await fs.cp(path.join(out, '.well-known'), path.join(next, '.well-known'), { recursive: true });
  const wrong = [...new Set([...copy.wrong, ...(await check(next, plan))])];
  if (wrong.length) {
    await fs.rm(next, { recursive: true, force: true });
    throw Object.assign(
      new Error(`The demo was not published. ${wrong.length} found:\n  ${wrong.slice(0, 40).join('\n  ')}`),
      { wrong },
    );
  }
  await fs.rm(out, { recursive: true, force: true });
  await fs.rename(next, path.resolve(out));
  const addresses = [...new Set(days.flatMap(day => [...day.where.keys(), ...Object.keys(day.plays)]))].sort();
  return { pages: days.map(day => day.pages.size), files: copy.files.size, size, notes: [...copy.notes], addresses };
}

/** A plan from its file. What it names lies beside it. */
export async function planned(file) {
  const plan = JSON.parse(await fs.readFile(file, 'utf8'));
  plan.folder = path.dirname(path.resolve(file));
  // The words of the real system are nobody's business, so they lie in a file of their own, outside of the repository.
  if (typeof plan.words === 'string')
    plan.words = (await fs.readFile(path.resolve(plan.folder, plan.words), 'utf8'))
      .split(/\r?\n/)
      .map(word => word.trim())
      .filter(word => word && !word.startsWith('#'));
  return plan;
}

const TYPES = {
  html: 'text/html; charset=utf-8',
  css: 'text/css',
  js: 'text/javascript',
  json: 'application/json',
  svg: 'image/svg+xml',
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
  woff2: 'font/woff2',
};
/** To look at it on this computer. On the web door/ stands in front of it, or any host that serves files. */
export const show = (folder, port = 8090) =>
  http
    .createServer(async (req, res) => {
      const at = decodeURIComponent(new URL(req.url, 'http://here').pathname);
      const file = path.join(path.resolve(folder), at.endsWith('/') ? `${at}index.html` : at);
      const body = file.startsWith(path.resolve(folder) + path.sep) ? await fs.readFile(file).catch(() => null) : null;
      res
        .writeHead(body ? 200 : 404, {
          'Content-Type': TYPES[path.extname(file).slice(1)] ?? 'text/plain',
          'Cache-Control': 'no-store',
        })
        .end(body ?? 'There is no such page.');
    })
    .listen(port, '127.0.0.1');

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [file, out, ...more] = process.argv.slice(2);
  if (!file || !out) {
    console.error('node demo/walk.mjs <plan.json> <folder> [--show] [--list]');
    process.exit(2);
  }
  try {
    const plan = await planned(file);
    const made = await make(plan, out);
    console.log(
      `${made.pages.map((n, i) => `${plan.days[i].name}: ${n} pages`).join(', ')}. ${made.files} files, ${(made.size / 1024).toFixed(0)} KB. Nothing found that must not be in there.`,
    );
    for (const note of made.notes) console.log(`Look at this: ${note}`);
    if (more.includes('--list')) console.log(made.addresses.join('\n'));
    if (more.includes('--show'))
      show(out).on('listening', () => console.log('The demo stands at http://localhost:8090'));
  } catch (e) {
    console.error(e.wrong ? e.message : e.stack);
    process.exit(1);
  }
}
