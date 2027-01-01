/**
 * Open a Gate: whether a demo that is made by walking through a system is what it says
 *
 *   node demo/test.mjs
 *
 * It starts the tiny harbor office, walks through it, and looks at what came out. No arguments, no
 * packages, no network. The finished pages run here without a browser: what they need of one is
 * written down at the end of this file, as small as it can be. One line for each check.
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
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { check, make, planned } from './walk.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const room = await fs.mkdtemp(path.join(os.tmpdir(), 'demo-'));
const demo = path.join(room, 'demo');
let failed = 0;
async function holds(what, look) {
  let why = '';
  try {
    const said = await look();
    if (said !== true) why = typeof said === 'string' ? said : (JSON.stringify(said) ?? 'nothing came');
  } catch (e) {
    why = e.stack;
  }
  if (why) failed++;
  console.log(`${why ? 'FAIL' : 'ok  '}  ${what}${why ? `\n      ${why}` : ''}`);
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b) || `${JSON.stringify(a)} and not ${JSON.stringify(b)}`;
const files = async () =>
  (await fs.readdir(demo, { recursive: true, withFileTypes: true }))
    .filter(one => one.isFile())
    .map(one =>
      path
        .relative(demo, path.join(one.parentPath ?? one.path, one.name))
        .split(path.sep)
        .join('/'),
    );
const text = file => fs.readFile(path.join(demo, file), 'utf8');

const plan = await planned(path.join(HERE, 'example', 'plan.json'));
delete plan.gate; // one of the last checks puts it in
let made;

await holds('the walk finds every page of both days', async () => {
  made = await make(plan, demo);
  return same(made.pages, [9, 10]);
});
const all = await files();
const pages = all.filter(file => file.endsWith('.html') && !file.includes('answers/'));
await holds('what is the same on both days is there once', () =>
  same(all.filter(file => /boat\.svg|harbor\S*\.css|harbor\.js|own\//.test(file)).length, 5),
);
await holds(
  'the two days differ',
  async () =>
    (await text('index.html')) !== (await text('at-work/index.html')) &&
    /Nothing waits/.test(await text('index.html')) &&
    /2 things wait/.test(await text('at-work/index.html')),
);
await holds('every link of every page leads to a file that is there, and the check finds nothing', async () =>
  same(await check(demo, plan), []),
);
await holds('no page says who may come in, how it is built, or how a form proves itself', async () => {
  for (const file of pages) if (/<!--|csrf|_token|only-for-this-form/.test(await text(file))) return file;
  return true;
});
await holds('no script and no style stands in a page, so the strictest rules can hold', async () => {
  for (const file of pages) {
    const page = await text(file);
    if (/<script>|<style|\sstyle=|\son[a-z]+=/.test(page) || !/default-src 'self'/.test(page)) return file;
  }
  return (
    /\.s-[0-9a-f]{8}\{width: 60%!important\}/.test(await text('copy.css')) || 'the style that stood in a tag is lost'
  );
});
await holds(
  'what is left out is not there',
  async () =>
    !all.some(file => file.includes('keys')) &&
    /data-demo-says="This is not in the demo\."[^>]*>Keys/.test(await text('index.html')),
);

await holds('a name of a real person stops everything, and the demo that was there stays', async () => {
  const before = await text('boats.html');
  const planted = { ...plan, days: plan.days.map(day => ({ ...day, run: [...day.run, '--plant'] })) };
  const wrong = await make(planted, demo).then(
    () => 'it was published',
    e => e.wrong ?? e.stack,
  );
  if (!Array.isArray(wrong)) return wrong;
  return (
    (wrong.length === 2 &&
      wrong.every(one => /boats\.html: a word of the real system: Theodora Quillfeather/.test(one)) &&
      before === (await text('boats.html'))) ||
    wrong
  );
});
await holds('so does whatever looks like a secret, a real address, or a way to another host', async () => {
  const odd = path.join(room, 'odd');
  await fs.mkdir(odd);
  // Made anew each time, so this file holds nothing that looks like a secret itself.
  const letters = n => Array.from({ length: n }, () => String.fromCharCode(65 + Math.random() * 26)).join('');
  for (const [what, planted] of [
    ['secret', `AKIA${letters(16)}`],
    ['secret', `password: ${letters(12)}`],
    ['the address of a computer', '10.1.2.3'],
    ['mail', 'lene@harborview.net'],
    ['folder', `/home/${letters(5)}/office`],
    ['another host', 'https://cdn.harborview.net/a.js'],
  ]) {
    await fs.writeFile(path.join(odd, 'a.html'), `<html><script src="copy.js"></script><p>${planted}</p></html>`);
    const wrong = await check(odd);
    if (!wrong.some(one => one.includes(what))) return `${what} was not found: ${wrong}`;
  }
  await fs.writeFile(
    path.join(odd, 'a.html'),
    '<html><script src="copy.js"></script><p>203.0.113.7, lene@harborview.example, https://harborview.example/</p></html>',
  );
  return same(
    (await check(odd)).filter(one => !one.includes('copy.js')),
    [],
  );
});

const browser = { localStorage: new Map(), sessionStorage: new Map() };
await holds('the clock is the one of the invented day, and it goes on', async () => {
  const page = await open('index.html', browser);
  const [hour, minute] = [page.run('new Date().getHours()'), page.run('new Date().getMinutes()')];
  const first = page.run('Date.now()');
  await new Promise(go => setTimeout(go, 30));
  return same(
    [hour, minute, page.one('[data-clock]').textContent, page.run('Date.now()') > first],
    [15, 40, '3:40 PM', true],
  );
});
await holds('a question of the page gets the answer that was written down', async () => {
  const page = await open('index.html', browser);
  return same(page.one('[data-tide]').textContent, 'High water is at 6:12 PM, in 2 h 32 min.');
});
await holds('the search finds, and says it when there is nothing', async () => {
  const page = await open('at-work/index.html', browser);
  page.one('[name="q"]').value = 'rope';
  page.press('submit', page.one('form'));
  if (page.went !== 'http://demo.example/at-work/search.html?q=rope') return page.went;
  const found = await open('at-work/search.html?q=rope', browser);
  const none = await open('at-work/search.html?q=elephant', browser);
  return same(
    [
      found.all('[data-hit]').length,
      found.one('[name="q"]').value,
      none.all('[data-hit]').length,
      /Nothing found\./.test(none.one('main').textContent),
    ],
    [2, 'rope', 0, true],
  );
});
await holds('a search that answers while one types finds too', async () => {
  const page = await open('boats.html', browser);
  const seen = [];
  for (const typed of ['wren', '', 'boat mail']) {
    page.one('[name="q"]').value = typed;
    page.press('input', page.one('[name="q"]'));
    await page.settled();
    seen.push(
      page
        .all('#names option')
        .map(one => one.value)
        .join(),
    );
  }
  return same(seen, ['Little Wren', 'Aurora,Pelican,Little Wren,Old Tom,Moonrise', 'Little Wren']);
});
await holds('a press that would do something says so, and nothing leaves the page', async () => {
  const page = await open('at-work/boats/pelican.html', browser);
  const said = [];
  page.press('submit', page.one('form[method=post]'));
  said.push(page.one('.demo-says')?.textContent);
  page.one('.demo-says')?.remove();
  page.press('click', page.one('[data-bell]'));
  await page.settled();
  said.push(page.one('.demo-says')?.textContent, page.one('[data-rang]').textContent);
  page.press('click', page.all('nav a').at(-1));
  said.push(page.one('.demo-says')?.textContent, page.went);
  return same(
    [said, page.asked],
    [
      [
        'This is a demo. Nothing is sent and nothing is saved.',
        'This is a demo. Nothing is sent and nothing is saved.',
        '',
        'This is not in the demo.',
        null,
      ],
      [],
    ],
  );
});
await holds('a press that only changes the page works, and stays when one comes back', async () => {
  const page = await open('at-work/lighthouse.html', browser);
  const before = page.one('#lamp p').textContent;
  page.press('click', page.one('[data-light=high]'));
  await page.settled();
  const after = [
    page.one('#lamp p').textContent,
    page.one('#lamp img').getAttribute('src'),
    page.one('#lamp a').getAttribute('href'),
  ];
  const again = await open('at-work/lighthouse.html', browser);
  return same(
    [before, after, again.one('#lamp p').textContent],
    [
      'The lamp burns low. Pelican sees it two miles out.',
      [
        'The lamp burns high. Pelican sees it nine miles out.',
        'http://demo.example/at-work/../lighthouse.svg',
        'http://demo.example/at-work/boats/pelican.html',
      ],
      'The lamp burns high. Pelican sees it nine miles out.',
    ],
  );
});
await holds(
  'the tab turns the day: to the same page, or to the first one when the other day does not have it',
  async () => {
    const ways = [];
    for (const file of ['boats/aurora.html', 'at-work/boats/aurora.html', 'at-work/raft.html']) {
      const page = await open(file, browser);
      page.press('click', page.one('.demo-tab'));
      ways.push(
        page.all('.demo-card nav a').map(a => a.href.replace('http://demo.example/', '')),
        page.one('.demo-card [aria-current]').textContent,
      );
    }
    return same(ways, [
      ['boats/aurora.html', 'at-work/boats/aurora.html'],
      'At rest',
      ['boats/aurora.html', 'at-work/boats/aurora.html'],
      'At work',
      ['index.html', 'at-work/raft.html'],
      'At work',
    ]);
  },
);
await holds('the way out leads to the other worlds', async () => {
  const page = await open('index.html', browser);
  page.press('click', page.one('.demo-tab'));
  return same(page.one('.demo-out').href, 'https://openagate.com/');
});
await holds('a folder that holds something else is left alone', async () => {
  const other = path.join(room, 'other');
  await fs.mkdir(other);
  await fs.writeFile(path.join(other, 'letter.txt'), 'Dear Lene');
  const said = await make(plan, other).then(
    () => 'it was cleared',
    e => e.message,
  );
  return same([/holds something that is no demo/.test(said), await fs.readdir(other)], [true, ['letter.txt']]);
});
await holds('a new version takes the place of the old one, and the picture for the network stays', async () => {
  await fs.mkdir(path.join(demo, '.well-known'));
  await fs.writeFile(path.join(demo, '.well-known', 'openagate.jpg'), 'a picture');
  await fs.writeFile(path.join(demo, 'of-the-version-before.html'), '');
  await make({ ...plan, gate: '../../gate/gate.js' }, demo);
  return same(
    [await text('.well-known/openagate.jpg'), (await files()).includes('of-the-version-before.html')],
    ['a picture', false],
  );
});
await holds('with the gate in the plan the way out is a gate of its own', async () => {
  const page = await open('at-work/index.html', browser);
  return same(
    [
      page.run('DEMO.gate'),
      (await text('gate.js')) === (await fs.readFile(path.join(HERE, '..', 'gate', 'gate.js'), 'utf8')),
    ],
    ['../gate.js', true],
  );
});

await fs.rm(room, { recursive: true, force: true });
console.log(failed ? `\n${failed} failed.` : '\nAll is well.');
process.exit(failed ? 1 : 0);

// ------------------------------------------------------------------ as much of a browser as the pages need

/** A finished page, opened: its tags as a tree, its scripts run in their order. asked: whom it asked beside its own files. */
async function open(file, kept) {
  const page = { asked: [], went: null };
  const location = new URL(file, 'http://demo.example/');
  const listeners = new Map();
  let busy = 0;

  class Element {
    kids = [];
    parentElement = null;
    #on = new Map();
    constructor(tag, has = new Map()) {
      Object.assign(this, { tag, has });
      this.dataset = new Proxy(
        {},
        { get: (_, k) => has.get(`data-${String(k).replace(/[A-Z]/g, c => `-${c.toLowerCase()}`)}`) },
      );
    }
    getAttribute = name => this.has.get(name) ?? null;
    setAttribute = (name, value) => void this.has.set(name, String(value));
    get className() {
      return this.has.get('class') ?? '';
    }
    set className(value) {
      this.has.set('class', value);
    }
    get classList() {
      return { add: name => (this.className = `${this.className} ${name}`.trim()) };
    }
    get href() {
      return new URL(this.has.get('href'), location).href;
    }
    set href(value) {
      this.has.set('href', String(value));
    }
    get name() {
      return this.has.get('name') ?? '';
    }
    get value() {
      return this.has.get('value') ?? '';
    }
    set value(value) {
      this.has.set('value', value);
    }
    get textContent() {
      return this.kids.map(kid => (typeof kid === 'string' ? kid : kid.textContent)).join('');
    }
    set textContent(words) {
      this.kids = [String(words)];
    }
    set innerHTML(html) {
      this.kids = [];
      grow(this, html);
    }
    append(...kids) {
      for (const kid of kids)
        (kid.remove?.(), this.kids.push(kid), typeof kid !== 'string' && (kid.parentElement = this));
    }
    replaceChildren(...kids) {
      this.kids = [];
      this.append(...kids);
    }
    after(kid) {
      const all = this.parentElement.kids;
      all.splice(all.indexOf(this) + 1, 0, kid);
      kid.parentElement = this.parentElement;
    }
    remove() {
      const all = this.parentElement?.kids;
      if (all) all.splice(all.indexOf(this), 1);
      this.parentElement = null;
    }
    contains(other) {
      for (let e = other; e; e = e.parentElement) if (e === this) return true;
      return false;
    }
    matches(what) {
      const [, tag, rest] = what.match(/^([\w-]*)(.*)$/);
      return (
        (!tag || tag === this.tag) &&
        [...rest.matchAll(/#([\w-]+)|\.([\w-]+)|\[([\w-]+)(?:="?([^"\]]*)"?)?\]/g)].every(([, id, name, k, v]) =>
          id
            ? this.has.get('id') === id
            : name
              ? this.className.split(/\s+/).includes(name)
              : this.has.has(k) && (v === undefined || this.has.get(k) === v),
        )
      );
    }
    closest(what) {
      for (let e = this; e; e = e.parentElement) if (e.matches(what)) return e;
      return null;
    }
    querySelectorAll(what) {
      const steps = what.trim().split(/\s+/);
      const below = e => e.kids.filter(kid => typeof kid !== 'string').flatMap(kid => [kid, ...below(kid)]);
      return below(this).filter(
        e =>
          e.matches(steps.at(-1)) &&
          steps.slice(0, -1).reduceRight((from, step) => from && (from.parentElement?.closest(step) ?? null), e),
      );
    }
    querySelector(what) {
      return this.querySelectorAll(what)[0] ?? null;
    }
    addEventListener(what, then) {
      this.#on.set(what, [...(this.#on.get(what) ?? []), then]);
    }
    heard(what) {
      return this.#on.get(what) ?? [];
    }
    focus() {}
  }
  const ALONE = /^(?:meta|link|img|input|br|hr|path|source)$/;
  function grow(root, html) {
    let at = root;
    for (const [, ends, tag, inner, closed, words] of html.matchAll(
      /<(\/?)([a-zA-Z][\w-]*)((?:"[^"]*"|[^">])*?)(\/?)>|([^<]+|<)/g,
    )) {
      if (words)
        at.append(
          words
            .replace(/&quot;/g, '"')
            .replace(/&lt;/g, '<')
            .replace(/&amp;/g, '&'),
        );
      else if (ends) at = at.closest(tag)?.parentElement ?? at;
      else if (tag) {
        const e = new Element(
          tag.toLowerCase(),
          new Map([...inner.matchAll(/([^\s=]+)(?:="([^"]*)")?/g)].map(([, k, v]) => [k, v ?? ''])),
        );
        at.append(e);
        if (!ALONE.test(e.tag) && !closed) at = e;
      }
    }
  }

  const root = new Element('#document');
  grow(root, (await text(location.pathname.slice(1))).replace(/<!doctype[^>]*>/i, ''));
  const html = root.querySelector('html');
  const document = {
    currentScript: null,
    documentElement: html,
    body: html.querySelector('body'),
    createElement: tag => new Element(tag),
    querySelector: what => root.querySelector(what),
    querySelectorAll: what => root.querySelectorAll(what),
  };
  const storage = map => ({ getItem: k => map.get(k) ?? null, setItem: (k, v) => void map.set(k, String(v)) });
  const window = {
    document,
    console,
    URL,
    URLSearchParams,
    Response,
    Request,
    setTimeout,
    clearTimeout,
    setInterval: () => 0,
    navigator: {},
    location: {
      href: location.href,
      origin: location.origin,
      search: location.search,
      assign: to => (page.went = String(to)),
    },
    localStorage: storage(kept.localStorage),
    sessionStorage: storage(kept.sessionStorage),
    addEventListener: (what, then) => listeners.set(what, [...(listeners.get(what) ?? []), then]),
    FormData: class {
      constructor(form) {
        this.all = form
          .querySelectorAll('input')
          .filter(e => e.getAttribute('name'))
          .map(e => [e.getAttribute('name'), e.value]);
      }
      [Symbol.iterator]() {
        return this.all[Symbol.iterator]();
      }
    },
    fetch: async to => {
      const url = new URL(to, location);
      busy++;
      try {
        if (url.origin === location.origin)
          return new Response(await text(path.posix.normalize(url.pathname).slice(1)));
        page.asked.push(url.href);
        throw new TypeError('Failed to fetch');
      } finally {
        busy--;
      }
    },
  };
  window.window = window;
  const context = vm.createContext(window);
  page.run = code => vm.runInContext(code, context);
  page.one = what => root.querySelector(what);
  page.all = what => root.querySelectorAll(what);
  page.settled = async () => {
    for (let quiet = 0; quiet < 3; quiet = busy ? 0 : quiet + 1) await new Promise(go => setTimeout(go, 5));
  };
  page.press = (what, target) => {
    const e = { target, defaultPrevented: false, preventDefault: () => (e.defaultPrevented = true) };
    for (let at = target; at; at = at.parentElement) for (const then of at.heard(what)) then(e);
    for (const then of listeners.get(what) ?? []) then(e);
  };
  const scripts = root.querySelectorAll('script');
  for (const script of [...scripts.filter(e => !e.has.has('defer')), ...scripts.filter(e => e.has.has('defer'))]) {
    const src = new URL(script.getAttribute('src'), location);
    document.currentScript = { src: src.href };
    page.run(await text(path.posix.normalize(src.pathname).slice(1)));
  }
  for (const then of listeners.get('DOMContentLoaded') ?? []) then({});
  await page.settled();
  return page;
}
