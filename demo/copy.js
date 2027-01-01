/**
 * Open a Gate: the first script in every page of a demo
 *
 * The pages are finished files and there is no program behind them. This makes them behave all
 * the same. walk.mjs puts it into every page and writes one line in front of it, window.DEMO,
 * with what it found on its walk.
 *
 *   The clock       begins at the moment the invented day shows, and goes on from there
 *   Questions       fetch() gets the answer that was written down on the walk
 *   The search      looks through what the same question brings without any words
 *   Presses         what only changes the page works, what would do something says so instead
 *   The tab         says on every page that this is a demo, turns the day, and has the way out
 *
 * It sends nothing. The rules in the head of each page (Content-Security-Policy) see to that too.
 *
 * @requires    A current browser. No packages
 * @author      Marcopolo
 * @copyright   2026
 * @license     MIT License - https://github.com/CcMarc/openagate/blob/main/LICENSE.md
 * @version     1.2.0
 * @updated     12-31-2026
 * @github      https://github.com/CcMarc/openagate
 */
(() => {
  const DEMO = window.DEMO;
  const page = document.documentElement;
  const home = new URL('.', document.currentScript.src); // the folder of this day, wherever the demo lies
  const here = new URL(page.dataset.demoAt, 'http://demo'); // what this page is called in the real system
  const network = new URL(DEMO.out).origin;

  const keep = (name, value) => {
    try {
      if (value === undefined) return JSON.parse(localStorage.getItem(`demo ${name}`));
      localStorage.setItem(`demo ${name}`, JSON.stringify(value));
    } catch {} // a browser that keeps nothing forgets it with the page
    return null;
  };

  // ------------------------------------------------------------------ the clock

  // A moment without a time zone is read in the zone of the visitor, so the clock shows the same everywhere.
  const RealDate = Date;
  const first = new RealDate(DEMO.at).getTime();
  let began = RealDate.now();
  try {
    began = Number(sessionStorage.getItem('demo began')) || began;
    sessionStorage.setItem('demo began', String(began));
  } catch {} // then it begins anew with each page
  const now = () => first + RealDate.now() - began;
  window.Date = class extends RealDate {
    constructor(...moment) {
      if (moment.length) super(...moment);
      else super(now());
    }
    static now() {
      return now();
    }
  };

  // ------------------------------------------------------------------ what it says

  let line = null;
  let gone = 0;
  function say(words) {
    if (!line) {
      line = document.createElement('div');
      line.className = 'demo-says';
      line.setAttribute('role', 'status');
    }
    // A window that lies over the page would hide it.
    (document.querySelector('dialog[open]') ?? document.body).append(line);
    line.textContent = words || DEMO.says;
    clearTimeout(gone);
    gone = setTimeout(() => line.remove(), 4000);
  }

  // ------------------------------------------------------------------ what a page asks for

  /** An address in the form the walk has written it down in, or null when it leads to somebody else. */
  function address(to) {
    const url = new URL(to, here);
    if (url.origin !== here.origin && url.origin !== location.origin) return null;
    const asked = [...url.searchParams]
      .map(([name, value]) => `${name}=${value}`)
      .sort()
      .join('&');
    return url.pathname + (asked && `?${asked}`);
  }

  /** A press that only changes the page: each position was played on the walk. Where it stands is kept in this browser. */
  const position = (path, it) =>
    Object.entries(DEMO.plays[path].fields)
      .map(([name, can]) => `${name}=${can.includes(it?.[name]) ? it[name] : can[0]}`)
      .join('&');
  function play(path, body) {
    if (!DEMO.plays[path]) return null;
    const sent =
      typeof body === 'string' && body.startsWith('{') ? Object.entries(JSON.parse(body)) : new URLSearchParams(body);
    const it = { ...keep(path) };
    for (const [name, value] of sent) it[name] = String(value);
    keep(path, it);
    return DEMO.plays[path].answers[position(path, it)];
  }

  /** A search leaves only what fits: rows of a piece of a page, or entries of a list in JSON. */
  const wordsOf = text => (text ?? '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  const fits = (text, words) => words.every(word => text.toLowerCase().includes(word));
  function found(text, { rows }, words) {
    if (/^\s*[[{]/.test(text)) {
      const all = JSON.parse(text);
      const only = list => list.filter(one => fits(Object.values(one).join(' '), words));
      return JSON.stringify(Array.isArray(all) ? only(all) : { ...all, [rows]: only(all[rows]) });
    }
    const box = document.createElement('template');
    box.innerHTML = text;
    for (const row of box.content.querySelectorAll(rows)) if (!fits(row.textContent, words)) row.remove();
    return box.innerHTML;
  }

  const realFetch = window.fetch.bind(window);
  /** What was written down. A piece of a page names its addresses without the folder the demo lies in, and gets it here. */
  async function handed(file) {
    const answer = await realFetch(new URL(file, home));
    if (!file.endsWith('.html')) return answer;
    return new Response((await answer.text()).replaceAll('demo:/', home.href), {
      headers: { 'Content-Type': 'text/html' },
    });
  }
  window.fetch = async (what, how = {}) => {
    const to = what instanceof Request ? what.url : String(what);
    if (new URL(to, here).origin === network) return realFetch(what, how); // only the gate asks there
    const at = address(to);
    if ((how.method ?? what.method ?? 'GET').toUpperCase() !== 'GET') {
      const played = at && play(at, how.body);
      if (played) return handed(played);
      say();
      return new Response(JSON.stringify({ message: DEMO.says }), {
        status: 422,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    const [path] = (at ?? '').split('?');
    const file = DEMO.answers[at] ?? DEMO.answers[path];
    if (file) {
      const answer = await handed(file);
      const words = wordsOf(new URL(to, here).searchParams.get(DEMO.search[path]?.field));
      return words.length ? new Response(found(await answer.text(), DEMO.search[path], words), answer) : answer;
    }
    console.warn(`The demo has no answer for ${to}. Put it under "asks" in the plan.`);
    throw new TypeError('Failed to fetch'); // as without a network: the page keeps what it shows
  };
  navigator.sendBeacon = () => true;
  window.open = to => (DEMO.pages[address(to)] ? location.assign(new URL(DEMO.pages[address(to)], home)) : say(), null);

  // A script that goes somewhere names an address of the real system. A newer browser lets us lead it to the file.
  window.navigation?.addEventListener('navigate', e => {
    const file = DEMO.pages[address(e.destination.url)];
    if (!file || !e.cancelable || e.hashChange) return;
    e.preventDefault();
    setTimeout(() => location.assign(new URL(file, home)));
  });

  // ------------------------------------------------------------------ what is pressed

  // The scripts of the page have it first. What is left would lead away or send something.
  addEventListener('click', e => {
    const way = e.target.closest?.('a[href]');
    if (!way || e.defaultPrevented) return;
    const says = way.dataset.demoSays;
    const to = way.getAttribute('href');
    const file = says === undefined && !to.startsWith('#') && DEMO.pages[address(to)]; // a link that a script has made
    if (says === undefined && !file) return;
    e.preventDefault();
    if (file) location.assign(new URL(file, home));
    else say(says);
  });
  addEventListener('submit', e => {
    if (e.defaultPrevented) return;
    e.preventDefault();
    const form = e.target;
    const to = form.getAttribute('action');
    if (form.dataset.demoSays !== undefined || !to) return say(form.dataset.demoSays);
    // A form that only asks goes on doing so.
    location.assign(`${new URL(to, location.href)}?${new URLSearchParams(new FormData(form, e.submitter))}`);
  });

  addEventListener('DOMContentLoaded', () => {
    // The search: the page has every row, and what does not fit goes.
    const search = DEMO.search[here.pathname];
    const asked = search && new URLSearchParams(location.search).get(search.field);
    const words = wordsOf(asked);
    if (words.length) {
      const rows = [...document.querySelectorAll(search.rows)];
      const hits = rows.filter(row => fits(row.textContent, words));
      const last = rows.at(-1)?.parentElement;
      for (const row of rows) if (!hits.includes(row)) row.remove();
      for (const box of document.querySelectorAll(`[name="${search.field}"]`)) box.value = asked;
      if (!hits.length && last) {
        const none = document.createElement('p');
        none.textContent = search.none ?? 'Nothing found.';
        last.after(none);
      }
    }
    // What was pressed on another page before still stands as it was left.
    for (const [path, { part, answers }] of Object.entries(DEMO.plays)) {
      const box = keep(path) && part && document.querySelector(part);
      if (!box) continue;
      handed(answers[position(path, keep(path))])
        .then(answer => answer.text())
        .then(html => (box.innerHTML = html));
    }
    tab();
  });

  // ------------------------------------------------------------------ the tab

  function add(to, tag, name, words) {
    const e = document.createElement(tag);
    if (name) e.className = name;
    if (words) e.textContent = words;
    to.append(e);
    return e;
  }

  function tab() {
    const button = add(document.body, 'button', 'demo-tab', 'Demo');
    button.type = 'button';
    button.setAttribute('aria-expanded', 'false');
    let card = null;
    const shut = () => {
      card?.remove();
      card = null;
      button.setAttribute('aria-expanded', 'false');
    };
    button.addEventListener('click', () => {
      if (card) return shut();
      card = add(document.body, 'div', 'demo-card');
      card.setAttribute('role', 'dialog');
      card.setAttribute('aria-label', 'The demo');
      button.setAttribute('aria-expanded', 'true');
      add(card, 'b', '', DEMO.name);
      if (DEMO.days.length > 1) {
        const days = add(card, 'nav');
        DEMO.days.forEach((day, n) => {
          // The same page on the other day, or its first one when that day does not have it.
          const way = add(days, 'a', '', day.name);
          const same = day.lacks.includes(here.pathname + here.search) ? 'index.html' : page.dataset.demoFile;
          way.href = new URL(same, new URL(day.folder, home)).href;
          if (n === DEMO.day) way.setAttribute('aria-current', 'page');
        });
      }
      add(card, 'p', '', 'All of it is made up. Nothing is sent and nothing is saved.');
      if (DEMO.gate) {
        import(new URL(DEMO.gate, home)).then(() => card && add(card, 'open-a-gate').setAttribute('light', 'night'));
      } else {
        add(card, 'a', 'demo-out', 'To the other worlds').href = DEMO.out;
      }
      card.querySelector('a')?.focus();
    });
    addEventListener('keydown', e => e.key === 'Escape' && card && (shut(), button.focus()));
    addEventListener('pointerdown', e => card && !card.contains(e.target) && e.target !== button && shut());
  }
})();
