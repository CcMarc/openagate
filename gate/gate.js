/**
 * Open a Gate: the gate
 *
 * Something for your own environment: you press it, pick a world, five lamps go on, it opens, and
 * you are in somebody else's world. One file, no packages, no server, no key:
 *
 *   <script type="module" src="gate.js"></script>
 *   <open-a-gate></open-a-gate>
 *
 * Keep this file on your own host. A script that is loaded from somebody else's could read your page.
 *
 * What it does on the network (JOIN.md has the calls): it asks for the phone book when somebody
 * opens the gate, and says its own version with that. It asks for a world when somebody dials it,
 * sends a code when somebody types one, and says which open world was entered, so that visits can
 * be counted. Nothing else leaves your page.
 *
 *   server="/gate.php"   ask your own server instead, which has your key (server/ in the repository)
 *   light="night"        night or day, otherwise as the device is set
 *   open                 the phone book is open from the start
 *   remember="no"        never offer to remember a code in this browser
 *   updates="no"         never show the small lamp that says a newer version of this file is out
 *
 * Colors: --gate-lamp, --gate-leaf, --gate-stone, --gate-paper, --gate-ink. The font is that of your page.
 * Your own gate (a ring, a door in a 3D scene): take Network, sign() and skyline() from here and
 * draw the rest yourself, or listen to this one: gate-dial, gate-lamp, gate-open, gate-go, gate-update.
 *
 * @requires    A current browser. No packages
 * @author      Marcopolo
 * @copyright   2026
 * @license     MIT License - https://github.com/CcMarc/openagate/blob/main/LICENSE.md
 * @version     1.5.0
 * @updated     12-31-2026
 * @github      https://github.com/CcMarc/openagate
 */

export const VERSION = '1.5.0';
export const NETWORK = 'https://openagate.com';
const HOME = 'https://github.com/CcMarc/openagate';
/** The test world. Everybody may go in, and its code is TEST-GATE. */
const TEST = '0000H';

// The signs are the same everywhere. An address is five of them, each is a letter and a flag.

export const LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const closes = ([a, b, c, d]) => (17 + a + 3 * b + 5 * c + 7 * d) % 32;
export const values = letters => [...letters].map(c => LETTERS.indexOf(c));

/** What somebody typed, as the letters that were meant. */
export const clean = typed =>
  typed
    .toUpperCase()
    .replace(/[\s-]+/g, '')
    .replace(/[ILOU]/g, c => ({ I: '1', L: '1', O: '0', U: 'V' })[c]);

/** Whether five letters are an address: the fifth one closes it. */
export const fits = letters => {
  const v = values(letters);
  return v.length === 5 && !v.includes(-1) && closes(v) === v[4];
};

const shapes = v =>
  '<path fill-rule="evenodd" d="' +
  (v & 1 ? 'M8 8h8v8H8z' : '') +
  (v & 2 ? 'M2 2h10v20H2z' : '') +
  (v & 4 ? 'M2 2h20v10H2z' : '') +
  (v & 8 ? 'M2 2h20L2 22z' : '') +
  (v & 16 ? 'M5 5h14v14H5z' : '') +
  '"/><path d="M2 2h20v20H2z" fill="none" stroke="currentColor" stroke-width="1.5"/>';

/** One sign as SVG, v from 0 to 31. */
export const sign = v => `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${shapes(v)}</svg>`;

/** Whether a version is newer than this file. */
const isNewer = version => {
  if (typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version)) return false;
  const [a, b] = [version, VERSION].map(v => v.split('.').map(Number));
  const i = a.findIndex((n, k) => n !== b[k]);
  return i >= 0 && a[i] > b[i];
};

export class Network {
  /** server: your own server part, or nothing to ask the network itself. */
  constructor(server = '', network = NETWORK) {
    this.server = server;
    this.network = network;
  }

  async #ask(what, body) {
    const at = this.server ? `${this.server}?${what}` : `${this.network}/api/${what}`;
    const headers = { 'Content-Type': 'application/json' };
    try {
      const r = await fetch(at, body && { method: 'POST', headers, body: JSON.stringify(body), keepalive: true });
      const answer = await r.json();
      return r.status === 429 || r.status >= 500 ? { ...answer, silent: true } : answer;
    } catch {
      return { error: 'The network does not answer. Try again later.', silent: true };
    }
  }

  /**
   * The phone book: { me, gates }, asked for once in ten minutes. When nobody answers, the last
   * one can still be read for a week, and "old" says how many seconds old it is. After a plain no
   * it is gone.
   */
  async book() {
    const kept = this.get('book');
    const age = kept ? (Date.now() - kept.at) / 1000 : Infinity;
    if (age < 600) return kept.book;
    const book = await this.#ask(this.server ? 'gates' : `gates?gate=${VERSION}`);
    if (Array.isArray(book.gates)) {
      this.package = book.package;
      if (!book.old) this.set('book', { at: Date.now(), book });
      return book;
    }
    if (book.silent && age < 604_800) return { ...kept.book, old: Math.round(age) };
    this.set('book', null);
    return book;
  }

  /**
   * One world as it is right now: its entry, or { error }. A gate asks this before it opens, because
   * a world may have moved, gone dark or been taken out since the phone book was fetched.
   */
  world(address) {
    return this.#ask((this.server ? 'gate=' : 'gates/') + encodeURIComponent(address));
  }

  /** A way into a world: { go, until } or { error }. An open one needs no code, and asking counts the visit. */
  pass(to, code) {
    return this.#ask('passes', code === undefined ? { to } : { to, code });
  }

  /**
   * Where the picture behind the gate of a world is, or '' when it shows none: then there is its skyline.
   * Some worlds have a second one for light pages, and day says that yours is one. It comes from the
   * network, or from your own server when you have one, and from nowhere else.
   */
  picture({ picture, picture_light: light }, day = false) {
    const good = at =>
      typeof at === 'string' && (this.server ? /^\?picture=[\w.-]+$/.test(at) : at.startsWith(`${this.network}/`));
    const at = [day && light, picture].find(good);
    return at ? this.server + at : '';
  }

  /**
   * A newer version of this file, as the last phone book named it: { version, news }, or null. Nobody is
   * asked for that, and nothing ever changes by itself. later() puts it away until the next one.
   */
  newer() {
    const { version, news } = this.package ?? this.get('book')?.book?.package ?? {};
    return isNewer(version) && this.get('later') !== version ? { version, news: String(news ?? '') } : null;
  }
  later(version) {
    this.set('later', version);
  }

  /** Only https leads anywhere, whatever somebody sent, or the network itself when it runs on your own computer. */
  leads(go) {
    return (
      typeof go === 'string' &&
      (/^https:\/\//i.test(go) || (this.network.startsWith('http://') && go.startsWith(this.network + '/')))
    );
  }

  // What this browser keeps, for each network and each way to it by itself.
  #name(what) {
    return ['open-a-gate', what, this.network, this.server].join(' ').trim();
  }
  get(what) {
    try {
      return JSON.parse(localStorage.getItem(this.#name(what)));
    } catch {
      return null;
    }
  }
  set(what, value) {
    try {
      localStorage.setItem(this.#name(what), JSON.stringify(value));
    } catch {}
  }
}

const W = 360;
const H = 294;
const SHORE = 238;
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, part) => {
  const x = rgb(a);
  const y = rgb(b);
  return (
    '#' +
    x
      .map((v, i) =>
        Math.round(v * (1 - part) + y[i] * part)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
};
export const color = c => (/^#[0-9a-f]{6}$/i.test(c) ? c : '#ffb52e');

function dice(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The skyline of a world, as the inside of an SVG of 360 by 294. It looks the same every time. */
export function skyline(address, hex, night = true) {
  const roll = dice(values(address).reduce((n, v) => (n * 32 + v) >>> 0, 7));
  const c = color(hex);
  const deep = night ? '#06151d' : '#123240';
  const light = mix(c, '#fff6dc', 0.72);
  const low = mix(c, night ? '#fff0cf' : '#ffffff', night ? 0.1 : 0.5);
  const top = mix(c, night ? '#06151d' : '#dfeef2', night ? 0.82 : 0.62);
  const peak = 90 + roll() * 180;
  const id = 'w' + values(address).join('-');
  const shade = (part, from, to) =>
    `<linearGradient id="${id}${part}" x2="0" y2="1"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>`;
  const row = (fill, lit, step, height, hill, at, gap) => {
    let walls = '';
    let panes = '';
    for (let x = -8; x < W;) {
      const w = step + Math.round(roll() * 22);
      const h = height + roll() * 42 + hill * Math.exp(-(((x + w / 2 - at) / 84) ** 2));
      const y0 = SHORE - h;
      const roof = Math.floor(roll() * 5);
      walls +=
        roof === 0
          ? `M${x} ${SHORE}V${y0 + 10}L${x + w / 2} ${y0}L${x + w} ${y0 + 10}V${SHORE}Z`
          : roof === 1
            ? `M${x} ${SHORE}V${y0 + 14}h${w * 0.25}V${y0}h${w * 0.5}V${y0 + 14}h${w * 0.25}V${SHORE}Z`
            : `M${x} ${SHORE}V${y0}h${w}V${SHORE}Z`;
      if (roof === 2) walls += `M${x + w * 0.5} ${y0 + 1}v-${12 + Math.round(roll() * 12)}h1.6v26z`;
      for (let y = y0 + 19; y < SHORE - 7; y += 8)
        for (let n = 0; n < Math.floor((w - 5) / 6); n++)
          if (roll() < lit) panes += `M${(x + 4 + n * 6).toFixed(1)} ${y.toFixed(1)}h3.4v3.8h-3.4z`;
      x += w + Math.round(roll() * gap);
    }
    return `<path d="${walls}" fill="${fill}"/><path d="${panes}" fill="${light}"/>`;
  };
  let waves = '';
  let stars = '';
  for (let y = SHORE + 5, i = 0; y < H; y += 4 + i * 0.5, i++)
    for (let n = 0; n < 5; n++) waves += `M${Math.round(roll() * W)} ${y}h${12 + Math.round(roll() * 46)}`;
  if (night) for (let i = 0; i < 22; i++) stars += `M${Math.round(roll() * W)} ${Math.round(roll() * 108)}h.01`;
  return (
    `<defs>${shade('s', top, low)}${shade('w', mix(low, deep, night ? 0.5 : 0.22), mix(c, deep, night ? 0.78 : 0.38))}</defs>` +
    `<path d="M0 0H${W}V${SHORE}H0Z" fill="url(#${id}s)"/>` +
    `<path d="${stars}" stroke="#fff6dc" stroke-opacity=".6" stroke-width="1.5" stroke-linecap="round"/>` +
    row(mix(c, deep, night ? 0.55 : 0.36), 0.1, 16, 46, 82, peak, 3) +
    row(mix(c, deep, night ? 0.86 : 0.74), 0.3, 22, 20, 38, W - peak, 8) +
    `<path d="M0 ${SHORE}H${W}V${H}H0Z" fill="url(#${id}w)"/>` +
    `<path d="${waves}" stroke="${light}" stroke-opacity=".5" stroke-width="1.5" stroke-linecap="round"/>`
  );
}

const still = matchMedia('(prefers-reduced-motion: reduce)');
const dark = matchMedia('(prefers-color-scheme: dark)');
const since = s =>
  s < 5400
    ? `${Math.round(s / 60)} minutes`
    : s < 129_600
      ? `${Math.round(s / 3600)} hours`
      : `${Math.round(s / 86_400)} days`;
const wait = ms => new Promise(done => setTimeout(done, still.matches ? 0 : ms));

/** What the owners of the worlds wrote goes in as text, never as HTML. */
const el = (tag, set = {}, ...inside) => {
  const n = Object.assign(document.createElement(tag), set);
  n.append(...inside.filter(x => x !== null));
  return n;
};

const LEAF = `
  <svg viewBox="0 0 180 294" preserveAspectRatio="none">
    <path class="plate" d="M0 0H180V294H0Z"/>
    <path class="plank" d="M22.5 0V294M45 0V294M67.5 0V294M90 0V294M112.5 0V294M135 0V294M157.5 0V294"/>
    <path class="brace" d="M8 280L172 26"/>
    <path class="beam" d="M0 4H180M0 52H180M0 101H180M0 150H180M0 199H180M0 248H180M0 290H180M4 0V294M175.5 0V294"/>
  </svg>`;
const tower = (side, x) => {
  const inner = side === 'left' ? x + 62 : x;
  const m = x + 43;
  const lines = Array.from({ length: 8 }, (_, i) => `M${x} ${104 + i * 46}h86`).join('');
  const rungs = Array.from({ length: 23 }, (_, i) => `M${m - 7} ${90 + i * 16}h14`).join('');
  return `
    <g class="${side}">
      <path class="stone" d="M${x} 66h86V470h-86Z"/>
      <path class="shade" d="M${inner} 66h24V470h-24Z"/>
      <path class="line" d="${lines}"/>
      <path class="ladder" d="M${m - 7} 74V470M${m + 7} 74V470${rungs}"/>
      <path class="cap" d="M${x - 8} 56h102v12h-102Z"/>
      <path class="shade" d="M${x + 12} 56V36h62v20Z"/>
      <path class="pane" d="M${x + 20} 42h12v8h-12ZM${x + 37} 42h12v8h-12ZM${x + 54} 42h12v8h-12Z"/>
      <path class="ladder" d="M${m} 36V24"/>
      <circle class="buoy" cx="${m}" cy="17" r="7"/>
    </g>`;
};
const slot = i => `
    <g class="slot">
      <path class="ladder" d="M${142 + 69 * i} 88v-9"/>
      <circle class="halo" cx="${142 + 69 * i}" cy="73" r="15"/>
      <circle class="lamp" cx="${142 + 69 * i}" cy="73" r="7.5"/>
      <rect class="board" x="${112 + 69 * i}" y="102" width="60" height="60" rx="2"/>
      <svg class="mark" x="${116 + 69 * i}" y="106" width="52" height="52" viewBox="0 0 24 24" fill="currentColor"></svg>
    </g>`;
const PICTURE = `
  <div class="opening">
    <svg class="beyond" viewBox="0 0 360 294" preserveAspectRatio="none"></svg>
    <img class="beyond" alt="" referrerpolicy="no-referrer" hidden>
    <div class="leaf left">${LEAF}</div>
    <div class="leaf right">${LEAF}</div>
    <div class="slit"></div>
    <div class="lock">
      <i></i><i></i>
      <div class="tag">
        <svg viewBox="0 0 48 56">
          <path class="shackle" d="M13 26V17a11 11 0 0 1 22 0v9"/>
          <path class="case" d="M5 25H43V53H5Z"/>
          <path class="hole" d="M24 33a4.2 4.2 0 0 1 2.3 7.7L27.8 47h-7.6l1.5-6.3A4.2 4.2 0 0 1 24 33Z"/>
        </svg>
        <b></b>
      </div>
    </div>
  </div>
  <svg class="frame" viewBox="0 0 560 470">
    ${tower('left', 14)}
    ${tower('right', 460)}
    <path class="shade" d="M100 88H460V176H100Z"/>
    <path class="ladder" d="M100 172L112 92M172 172L181 92M241 172L250 92M310 172L319 92M379 172L388 92M448 172L460 92"/>
    <path class="rail" d="M100 88H460M100 176H460"/>
    ${[0, 1, 2, 3, 4].map(slot).join('')}
  </svg>`;
const ARROW = `
  <svg viewBox="0 0 44 44" aria-hidden="true">
    <circle class="halo" cx="22" cy="22" r="20"/>
    <circle class="lit" cx="22" cy="22" r="13"/>
    <path class="arrow" d="M22 28.5V16.5M16.5 21.5L22 16l5.5 5.5"/>
  </svg>`;

const sheet = new CSSStyleSheet();
sheet.replaceSync(`
  :host {
    --lamp: var(--gate-lamp, #ffc24a);
    --plate: var(--gate-leaf, #8f2f28);
    --stone: var(--gate-stone, #2a5261);
    --paper: var(--gate-paper, #0f2a36);
    --ink: var(--gate-ink, #ecf3f0);
    --board: #07161e;
    --there: #ffb52e;
    display: block;
    container-type: inline-size;
    color: var(--ink);
    font-size: 1rem;
    line-height: 1.4;
  }
  :host([hidden]) { display: none; }
  :host(.day) {
    --plate: var(--gate-leaf, #b63a30);
    --stone: var(--gate-stone, #9db5bb);
    --paper: var(--gate-paper, #f6f9f8);
    --ink: var(--gate-ink, #0f2e3a);
    --board: #17323d;
  }
  * { box-sizing: border-box; }
  p { margin: 0; }
  button, input { font: inherit; color: inherit; }
  :focus-visible { outline: 3px solid var(--lamp); outline-offset: 3px; }
  :host(.day) :focus-visible { outline-color: var(--ink); }
  .all { display: grid; gap: 14px; justify-items: center; }
  .stand { position: relative; display: grid; gap: 14px; width: min(100%, 440px); }
  .gate {
    display: block;
    position: relative;
    width: 100%;
    aspect-ratio: 560 / 470;
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
  }
  .frame { position: absolute; inset: 0; width: 100%; height: 100%; }
  .opening {
    position: absolute;
    left: 17.857%;
    width: 64.286%;
    top: 37.447%;
    height: 62.553%;
    overflow: hidden;
    perspective: 700px;
    background: #050f15;
  }
  .beyond { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  .beyond[hidden] { display: none; }
  .leaf {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 50.2%;
    transition: transform 1s cubic-bezier(.5, .02, .24, 1);
    backface-visibility: hidden;
  }
  .leaf svg { display: block; width: 100%; height: 100%; }
  .leaf.left { left: 0; transform-origin: 0 50%; }
  .leaf.right { right: 0; transform-origin: 100% 50%; }
  .leaf.right svg { transform: scaleX(-1); }
  .open .leaf.left { transform: rotateY(86deg); }
  .open .leaf.right { transform: rotateY(-86deg); }
  .slit {
    position: absolute;
    inset: 0 calc(50% - 1.5px);
    background: var(--there);
    box-shadow: 0 0 22px 5px var(--there);
    opacity: 0;
    transition: opacity .2s;
  }
  .fits .slit { opacity: .9; }
  .open .slit { opacity: 0; }
  .lock { position: absolute; inset: 0; visibility: hidden; transition: visibility 0s .35s; }
  .lock i {
    position: absolute;
    top: 45%;
    width: 50.4%;
    height: 10%;
    background: linear-gradient(
      color-mix(in srgb, var(--stone) 62%, #dfeef2) 0 12%,
      var(--stone) 12% 76%,
      color-mix(in srgb, var(--stone) 76%, #06151d) 76%
    );
    transition: translate .32s cubic-bezier(.5, .02, .24, 1);
  }
  .lock i:first-child { left: 0; translate: -101%; }
  .lock i + i { right: 0; translate: 101%; }
  .tag {
    position: absolute;
    left: 50%;
    top: 50%;
    translate: -50% -50%;
    scale: .72;
    opacity: 0;
    display: grid;
    justify-items: center;
    gap: clamp(4px, 2cqi, 9px);
    width: max-content;
    padding: clamp(7px, 3cqi, 14px) clamp(9px, 4cqi, 20px);
    background: var(--board);
    border: 1.5px solid color-mix(in srgb, var(--stone) 62%, #dfeef2);
    border-radius: 3px;
    color: #ecf3f0;
    transition: opacity .16s, scale .2s;
  }
  .tag svg { height: clamp(24px, 12cqi, 56px); overflow: visible; color: var(--lamp); transition: color .15s; }
  .tag b { display: none; font-size: clamp(14px, 5cqi, 20px); font-weight: 650; line-height: 1.1; }
  .shackle {
    fill: none;
    stroke: currentColor;
    stroke-width: 6;
    transition: translate .2s cubic-bezier(.3, 1.6, .5, 1);
  }
  .case { fill: currentColor; }
  .hole { fill: var(--board); }
  .locked .lock { visibility: visible; transition: none; }
  .locked .lock i { translate: none; }
  .locked .tag {
    opacity: 1;
    scale: 1;
    transition: opacity .16s .2s, scale .32s .2s cubic-bezier(.3, 1.5, .5, 1);
  }
  .unlocked .tag svg { color: #3fd38b; }
  .unlocked .shackle { translate: 0 -7px; }
  .plate { fill: var(--plate); }
  .plank { stroke: color-mix(in srgb, var(--plate) 74%, #000); stroke-width: 1.2; }
  .brace { stroke: color-mix(in srgb, var(--plate) 74%, #000); stroke-width: 7; }
  .beam { stroke: color-mix(in srgb, var(--plate) 72%, #ff8a6a); stroke-width: 6; }
  .stone { fill: var(--stone); }
  .shade { fill: color-mix(in srgb, var(--stone) 76%, #06151d); }
  .cap { fill: color-mix(in srgb, var(--stone) 70%, #dfeef2); }
  .pane { fill: var(--lamp); opacity: .85; }
  .line, .ladder, .rail {
    fill: none;
    stroke: color-mix(in srgb, var(--stone) 62%, #dfeef2);
    stroke-width: 1.7;
    opacity: .7;
  }
  .line { stroke: color-mix(in srgb, var(--stone) 80%, #06151d); }
  .rail { stroke-width: 5; opacity: 1; }
  .left .buoy { fill: #3fd38b; }
  .right .buoy { fill: #ff5a4d; }
  .board { fill: var(--board); stroke: color-mix(in srgb, var(--stone) 62%, #dfeef2); stroke-width: 1.5; }
  .mark { color: var(--lamp); }
  .lamp {
    fill: color-mix(in srgb, var(--stone) 82%, #06151d);
    stroke: color-mix(in srgb, var(--stone) 62%, #dfeef2);
    stroke-width: 1.5;
  }
  .halo { fill: var(--lamp); opacity: 0; }
  .on .lamp { fill: var(--lamp); stroke: #fff2cf; }
  .on .halo { opacity: .32; }
  .wrong .slot:last-of-type .lamp { fill: #ff8d78; }
  .wrong .slot:last-of-type .mark { color: #ff8d78; }
  .newer {
    position: absolute;
    top: -6px;
    left: calc(50% - 22px);
    width: 44px;
    height: 44px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: none;
    cursor: pointer;
  }
  .newer[hidden] { display: none; }
  .newer .halo { opacity: .3; }
  .newer:hover .halo { opacity: .55; }
  .newer .lit { fill: var(--lamp); stroke: #fff2cf; stroke-width: 1.5; }
  .arrow { fill: none; stroke: #1a2226; stroke-width: 2.6; stroke-linecap: round; stroke-linejoin: round; }
  .note code { padding: 10px 12px; background: var(--board); color: #ecf3f0; border-radius: 3px; overflow-wrap: anywhere; }
  .note div { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; }
  .panel {
    width: 100%;
    max-width: 560px;
    background: var(--paper);
    border-top: 3px solid var(--stone);
    border-radius: 3px;
    padding: 14px 16px;
    display: grid;
    gap: 12px;
  }
  .panel[hidden] { display: none; }
  .panel.note { border-color: var(--lamp); }
  .say { min-height: 1.4em; }
  .way { display: grid; gap: 10px; }
  .way:empty { display: none; }
  .way form { display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: center; }
  .plain {
    border: 0;
    background: none;
    padding: 10px 4px;
    min-height: 44px;
    text-decoration: underline;
    text-underline-offset: 3px;
    cursor: pointer;
  }
  .press {
    justify-self: start;
    display: inline-block;
    border: 0;
    border-radius: 3px;
    background: var(--lamp);
    color: #1a2226;
    font-weight: 650;
    padding: 10px 18px;
    min-height: 44px;
    text-decoration: none;
    cursor: pointer;
  }
  :host(.day) .press { box-shadow: inset 0 0 0 1.5px #8a6413; }
  input[type="text"] {
    font-size: max(1rem, 16px);
    min-height: 44px;
    padding: 8px 12px;
    border: 1.5px solid color-mix(in srgb, var(--ink) 48%, var(--paper));
    border-radius: 3px;
    background: color-mix(in srgb, var(--paper) 72%, var(--board));
  }
  :host(.day) input[type="text"] { background: #fff; }
  .code { width: 9.5em; letter-spacing: .05em; text-transform: uppercase; }
  .find { width: 100%; }
  label { display: inline-flex; align-items: center; gap: 8px; }
  label:has(.code) { flex-wrap: wrap; }
  input[type="checkbox"] { width: 20px; height: 20px; margin: 0; accent-color: #d89a1f; }
  ul { list-style: none; margin: 0; padding: 0; max-height: 340px; overflow: auto; }
  li + li { border-top: 1px solid color-mix(in srgb, var(--ink) 16%, var(--paper)); }
  .world {
    width: 100%;
    display: grid;
    grid-template-columns: 14px minmax(0, 1fr) auto;
    gap: 2px 12px;
    align-items: center;
    padding: 10px 6px;
    border: 0;
    background: none;
    text-align: left;
    cursor: pointer;
  }
  .world:hover:enabled { background: color-mix(in srgb, var(--ink) 9%, transparent); }
  .world svg { width: 14px; height: 14px; overflow: visible; }
  .world b { font-weight: 650; }
  .world span { grid-column: 2 / -1; }
  .world small, .foot { color: color-mix(in srgb, var(--ink) 76%, var(--paper)); font-size: .9em; }
  .world .number { letter-spacing: .08em; }
  .world:disabled { cursor: default; }
  .world:disabled :is(b, span) { color: color-mix(in srgb, var(--ink) 72%, var(--paper)); }
  .foot a { color: inherit; }
  @container (min-width: 270px) {
    .tag b { display: block; }
  }
  @container (min-width: 760px) {
    .all.wide { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); align-items: start; gap: 28px; }
  }
  @media (prefers-reduced-motion: reduce) {
    * { transition: none !important; }
  }
`);

export class OpenAGate extends HTMLElement {
  static observedAttributes = ['light'];
  #turn = 0;
  #book = null;
  #at = 0;
  #old = 0;
  #late = 0;

  attributeChangedCallback() {
    if (this.shadowRoot) this.#light();
  }
  #light = () => {
    const light = this.getAttribute('light');
    this.classList.toggle('day', light === 'day' || (light !== 'night' && !dark.matches));
    if (this.world) this.#paint();
  };

  /** The same as newer() of Network, for a page that has no gate in it yet, like the city. */
  static newer(server, network) {
    return new Network(server, network).newer();
  }

  connectedCallback() {
    if (!this.shadowRoot) this.#make();
    dark.addEventListener('change', this.#light);
    this.#light();
    this.#newer();
  }
  disconnectedCallback() {
    dark.removeEventListener('change', this.#light);
  }

  #make() {
    this.network = new Network(this.getAttribute('server') ?? '', this.getAttribute('network') ?? NETWORK);
    const root = this.attachShadow({ mode: 'open' });
    root.adoptedStyleSheets = [sheet];
    this.gate = el('button', { type: 'button', className: 'gate' });
    this.gate.innerHTML = PICTURE;
    this.gate.addEventListener('click', () => (this.panel.hidden ? this.show() : this.hide()));
    this.lamp = el('button', { type: 'button', className: 'newer', hidden: true });
    this.lamp.innerHTML = ARROW;
    this.lamp.addEventListener('click', () => this.#note(this.note.hidden));
    this.note = el('div', { className: 'panel note', hidden: true });
    this.say = el('p', { className: 'say' });
    this.say.setAttribute('role', 'status');
    this.way = el('div', { className: 'way' });
    this.find = el('input', {
      type: 'text',
      className: 'find',
      placeholder: 'Find a world, or dial its five signs',
      autocomplete: 'off',
      spellcheck: false,
    });
    this.find.setAttribute('aria-label', this.find.placeholder);
    this.find.addEventListener('input', () => this.#typed());
    this.list = el('ul');
    this.panel = el(
      'div',
      { className: 'panel', hidden: true },
      this.say,
      this.way,
      this.find,
      this.list,
      el(
        'p',
        { className: 'foot' },
        el('a', { href: this.network.network, target: '_blank', rel: 'noopener', textContent: 'Open a Gate' }),
        ' is an independent network for exploring what others are building with AI.',
      ),
    );
    this.all = el(
      'div',
      { className: 'all' },
      el('div', { className: 'stand' }, this.gate, this.lamp, this.note),
      this.panel,
    );
    root.append(this.all);
    this.#label();
    if (this.hasAttribute('open')) this.show();
  }

  #label() {
    this.gate.setAttribute('aria-expanded', String(!this.panel.hidden));
    this.gate.setAttribute(
      'aria-label',
      this.panel.hidden ? 'Open a Gate: show the worlds you can visit' : 'Close the gate',
    );
  }
  #tell(name, detail) {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true }));
  }

  /** A small lamp on the gate says that a newer version is out. What to do about it is up to whoever sees it. */
  #newer() {
    const news = this.getAttribute('updates') === 'no' ? null : this.network.newer();
    this.lamp.hidden = !news;
    if (!news) return this.#note(false);
    this.lamp.title = `Version ${news.version} of this gate is out`;
    this.lamp.setAttribute('aria-label', this.lamp.title);
    this.#tell('gate-update', news);
  }
  #note(open) {
    const news = open && this.network.newer();
    this.lamp.setAttribute('aria-expanded', String(Boolean(news)));
    this.note.hidden = !news;
    if (!news) return;
    const ask = `Read ${HOME}/blob/main/UPDATE.md and update my gate.`;
    const copy = el('button', { type: 'button', className: 'press', textContent: 'Copy' });
    const later = el('button', { type: 'button', className: 'plain', textContent: 'Not now' });
    copy.hidden = !navigator.clipboard;
    copy.addEventListener('click', async () => {
      await navigator.clipboard.writeText(ask);
      copy.textContent = 'Copied';
    });
    later.addEventListener('click', () => {
      this.network.later(news.version);
      this.#newer();
      this.gate.focus();
    });
    this.note.replaceChildren(
      el('b', { textContent: this.lamp.title }),
      el('p', { textContent: news.news }),
      el('p', { textContent: 'Nothing changes by itself. To get it, tell your AI:' }),
      el('code', { textContent: ask }),
      el('div', {}, copy, later),
    );
  }

  async show() {
    this.panel.hidden = false;
    this.all.classList.add('wide');
    this.#label();
    if (this.#book && Date.now() - this.#at < (this.#old ? 30_000 : 600_000)) return;
    if (!this.#book) this.say.textContent = 'Opening the phone book';
    const book = await this.network.book();
    if (!Array.isArray(book.gates)) {
      this.#book = null;
      this.list.replaceChildren();
      this.say.textContent = book.error ?? 'The phone book did not open.';
      return;
    }
    this.#at = Date.now();
    this.#old = book.old ?? 0;
    this.#book = book.gates.filter(w => w.address !== book.me);
    this.#newer();
    const lit = this.#book.filter(w => w.lit).length;
    this.say.textContent = this.#old
      ? `The network does not answer. This is the phone book from ${since(this.#old)} ago.`
      : lit === 1
        ? 'One world is lit.'
        : `${lit} worlds are lit. Pick one.`;
    this.list.replaceChildren(...this.#book.map(w => this.#line(w)));
    this.#filter();
  }

  hide() {
    this.#turn++;
    clearTimeout(this.#late);
    this.panel.hidden = true;
    this.all.classList.remove('wide');
    this.gate.classList.remove('open', 'fits', 'wrong', 'locked', 'unlocked');
    this.#lamps('');
    this.way.replaceChildren();
    this.world = null;
    this.#label();
    if (this.#book && !this.#old) this.say.textContent = 'Pick a world.';
  }

  #line(w) {
    const dot = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    dot.setAttribute('viewBox', '0 0 14 14');
    dot.innerHTML =
      w.lit && !this.#old
        ? `<circle cx="7" cy="7" r="5" fill="${color(w.color)}"/>`
        : '<circle cx="7" cy="7" r="4.4" fill="none" stroke="currentColor" stroke-width="1.4"/>';
    const says = [w.door === 'code' ? 'Opens with a code' : '', w.lit ? w.news : 'Dark at the moment']
      .filter(Boolean)
      .join('. ');
    const pick = el(
      'button',
      { type: 'button', className: 'world', disabled: !w.lit },
      dot,
      el('b', { textContent: w.name }),
      el('small', { className: 'number', textContent: w.address }),
      el('span', { textContent: w.line }),
      says ? el('span', {}, el('small', { textContent: says })) : null,
    );
    pick.addEventListener('click', () => this.dial(w.address));
    return el('li', {}, pick);
  }

  #typed() {
    this.#filter();
    const five = clean(this.find.value);
    if (fits(five)) this.dial(five);
  }
  #filter() {
    const typed = this.find.value.trim().toLowerCase();
    const five = clean(this.find.value);
    [...this.list.children].forEach((li, i) => {
      const w = this.#book[i];
      li.hidden =
        typed !== '' && !`${w.name} ${w.line} ${w.news}`.toLowerCase().includes(typed) && !w.address.startsWith(five);
    });
  }

  #lamps(letters) {
    this.gate.querySelectorAll('.slot').forEach((slot, i) => {
      const v = LETTERS.indexOf(letters[i] ?? '?');
      slot.classList.toggle('on', v >= 0);
      slot.querySelector('.mark').innerHTML = v >= 0 ? shapes(v) : '';
    });
  }

  #paint() {
    const [drawn, real] = this.gate.querySelectorAll('.beyond');
    this.gate.style.setProperty('--there', color(this.world.color));
    const day = this.classList.contains('day');
    drawn.innerHTML = skyline(this.world.address, this.world.color, !day);
    // A real picture comes over the skyline once it is there. If the rules of the page keep it out, the skyline stays.
    const at = this.network.picture(this.world, day);
    if (real.getAttribute('src') === at) return;
    real.hidden = true;
    real.onload = () => (real.hidden = false);
    if (at) real.setAttribute('src', at);
    else real.removeAttribute('src');
  }

  /** One lamp after the other, then the gate opens or asks for the code. */
  async dial(address) {
    const mine = ++this.#turn;
    clearTimeout(this.#late);
    await this.show();
    if (mine !== this.#turn || !this.#book) return;
    this.way.replaceChildren();
    this.say.textContent = `Dialing ${address}`;
    this.#tell('gate-dial', { address });
    this.gate.classList.remove('open', 'fits', 'wrong', 'locked', 'unlocked');
    this.#lamps('');
    this.gate.scrollIntoView({ block: 'nearest', behavior: still.matches ? 'auto' : 'smooth' });
    // While the lamps go on, its picture is on the way already.
    const at = this.network.picture(this.#book.find(w => w.address === address) ?? {}, this.classList.contains('day'));
    if (at) Object.assign(new Image(), { referrerPolicy: 'no-referrer', src: at });
    // The way in never comes out of the phone book, which may be old. The network says it now.
    const asked = this.network.world(address);
    for (let i = 1; i <= 5; i++) {
      await wait(190);
      if (mine !== this.#turn) return;
      this.#lamps(address.slice(0, i));
      this.#tell('gate-lamp', { address, lamp: i });
    }
    await wait(240);
    const world = await asked;
    if (mine !== this.#turn) return;
    if (!world.lit) {
      this.gate.classList.add('wrong');
      this.say.textContent = world.error ?? `${world.name} is dark at the moment.`;
      return;
    }
    this.world = world;
    this.#paint();
    if (world.door === 'code') this.#askForCode(world);
    else this.#open(world, world.url);
  }

  /** The gate stays shut and says why: a bolt with a lock slides over it. The test world has no secret. */
  #askForCode(world) {
    const test = world.address === TEST;
    const may = this.getAttribute('remember') !== 'no';
    const codes = (may && this.network.get('codes')) || {};
    const known = codes[world.address];
    this.#board('You need a code');
    this.gate.classList.add(test ? 'fits' : 'locked');
    this.say.textContent = test
      ? `The code of ${world.name} is in the field. Press Open.`
      : known
        ? `${world.name} needs a code, and this browser remembers yours.`
        : `You need a code. Only the owner of ${world.name} gives one out. Without it this gate stays closed.`;
    const field = el('input', {
      type: 'text',
      className: 'code',
      autocomplete: 'off',
      spellcheck: false,
      placeholder: 'XXXX-XXXX',
      value: known ?? (test ? 'TEST-GATE' : ''),
    });
    const keep = el('input', { type: 'checkbox' });
    const press = el('button', { type: 'submit', className: 'press', textContent: 'Open' });
    const forget = el('button', { type: 'button', className: 'plain', textContent: 'Forget this code' });
    // Every page of this host can read what is remembered. So it is asked for, and goes with one press.
    const form = el(
      'form',
      {},
      el('label', {}, test ? 'Code ' : 'Your code ', field),
      press,
      !may ? null : known ? forget : el('label', {}, keep, 'Remember it in this browser. Not on a shared one'),
    );
    forget.addEventListener('click', () => {
      delete codes[world.address];
      this.network.set('codes', codes);
      this.#askForCode(world);
      this.say.textContent = 'Forgotten.';
    });
    form.addEventListener('submit', async ev => {
      ev.preventDefault();
      if (!field.value.trim()) {
        this.#deny(`Type the code first. ${test ? 'It is TEST-GATE.' : `You get it from the owner of ${world.name}.`}`);
        field.focus();
        return;
      }
      const mine = this.#turn;
      press.disabled = true;
      const a = await this.network.pass(world.address, field.value);
      press.disabled = false;
      if (mine !== this.#turn) return;
      if (!a.go) {
        this.#deny(a.error ?? 'That did not work.');
        field.select();
        return;
      }
      if (keep.checked || known) {
        codes[world.address] = field.value;
        this.network.set('codes', codes);
      }
      this.#open(world, a.go, a.until);
    });
    this.way.replaceChildren(form);
    field.focus();
  }

  #board(words) {
    this.gate.querySelector('.tag b').textContent = words;
  }
  #deny(why) {
    this.say.textContent = why;
    const shaken = { translate: [-50, -54, -46, -53, -47, -50].map(x => `${x}% -50%`) };
    if (!still.matches) this.gate.querySelector('.tag').animate(shaken, 360);
  }

  /** A world opens in a tab of its own, and that tab does not learn where it was opened. */
  async #open(world, go, until) {
    if (!this.network.leads(go)) {
      this.say.textContent = 'That is not a web address.';
      return;
    }
    if (this.gate.classList.contains('locked')) {
      const mine = this.#turn;
      this.#board('It fits');
      this.gate.classList.add('unlocked');
      await wait(460);
      if (mine !== this.#turn) return;
      this.gate.classList.remove('locked', 'unlocked');
    }
    this.gate.classList.add('fits', 'open');
    this.say.textContent = `The gate to ${world.name} is open.`;
    this.#tell('gate-open', { world });
    const link = el('a', {
      className: 'press',
      href: go,
      target: '_blank',
      rel: 'noopener noreferrer',
      textContent: 'Go in',
    });
    this.way.replaceChildren(link);
    link.focus();
    const shut = text => {
      this.gate.classList.remove('open', 'fits');
      this.way.replaceChildren();
      this.#lamps('');
      this.find.value = '';
      this.#typed();
      this.say.textContent = text;
    };
    // A pass is good for two minutes. They are counted here, because the clock of a computer may be wrong.
    if (until) this.#late = setTimeout(() => shut('The pass has run out. Dial again.'), 115_000);
    link.addEventListener('click', () => {
      clearTimeout(this.#late);
      this.#tell('gate-go', { world });
      if (!until) this.network.pass(world.address);
      setTimeout(() => shut(`${world.name} opened in a tab of its own.`), 60);
    });
  }
}

customElements.define('open-a-gate', OpenAGate);
