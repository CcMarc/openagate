/**
 * Open a Gate: the starter city
 *
 * A small city of your own system: every agent, tool and store is a building, its lights say
 * whether it works right now, and what moves between them drives through the streets. The gate
 * to the other worlds stands at the quay. Two files, no packages:
 *
 *   <script type="module" src="gate.js"></script>
 *   <script type="module" src="city.js"></script>
 *   <my-city src="city.json" every="10"></my-city>
 *
 * Everything in it comes from city.json, which CITY.md explains. Your system writes that file,
 * or a script in the page calls set() with the same object. every: seconds until it is read again.
 * city-3d.js beside this file draws it in three dimensions. Without it, where a browser cannot do
 * that, or with look="flat", the city is drawn flat by this file alone.
 * It is a start and not a frame: change the buildings, the colors, the streets, all of it.
 *
 * @requires    A current browser. No packages
 * @author      Marcopolo
 * @copyright   2026
 * @license     MIT License - https://github.com/CcMarc/openagate/blob/main/LICENSE.md
 * @version     1.7.0
 * @updated     01-01-2027
 * @github      https://github.com/CcMarc/openagate
 */

const STATES = { working: 'Working', quiet: 'Quiet', waiting: 'Waits for you', broken: 'Stopped' };
const KINDS = { agent: '#4a90a4', people: '#b4604a', store: '#5f8a6a', works: '#a5813f', outside: '#66759a' };
const LOT = 1.7;
const ROAD = 0.66;
const SLAB = 0.55;
const PIER = 1.5;

const still = matchMedia('(prefers-reduced-motion: reduce)');
const dark = matchMedia('(prefers-color-scheme: dark)');
const el = (tag, set = {}, ...inside) => {
  const n = Object.assign(document.createElement(tag), set);
  n.append(...inside.filter(x => x !== null));
  return n;
};
/** Changes the children only when they are others, so that the keyboard stays where it is. */
const fill = (box, nodes) => {
  if (nodes.length !== box.children.length || nodes.some((n, i) => n !== box.children[i]))
    box.replaceChildren(...nodes);
};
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
const dice = text => {
  let a = [...text].reduce((n, c) => Math.imul(n ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const NIGHT = {
  water: ['#0a2430', '#06141c'],
  ripple: '#3a6472',
  ground: '#1b3f4c',
  street: '#122c37',
  line: '#4a7787',
  wall: '#2a5261',
  wallDark: '#1d404d',
  tree: '#2c6455',
  trunk: '#24434c',
  lamp: '#ffc24a',
  pane: '#ffc24a',
  out: '#17333e',
  far: '#0b222d',
  dim: 0.46,
  truck: '#dbe8e6',
};
const DAY = {
  water: ['#a5c9d2', '#7aa6b3'],
  ripple: '#d5e7ea',
  ground: '#c9d6ce',
  street: '#8fa5ab',
  line: '#eef4f2',
  wall: '#9db5bb',
  wallDark: '#829da5',
  tree: '#6fa07c',
  trunk: '#7d8f86',
  lamp: '#ffc24a',
  pane: '#fff3cf',
  out: '#6f8d96',
  far: '#eef4f2',
  dim: 0.16,
  truck: '#ffffff',
};

const sheet = new CSSStyleSheet();
sheet.replaceSync(`
  :host {
    display: block;
    container-type: inline-size;
    color: #ecf3f0;
    font-size: 1rem;
    line-height: 1.4;
    --paper: #0f2a36;
    --ink: #ecf3f0;
    --soft: #a5bfc4;
    --lamp: #ffc24a;
  }
  :host(.day) { color: #0f2e3a; --paper: #f6f9f8; --ink: #0f2e3a; --soft: #466570; }
  * { box-sizing: border-box; }
  p, h2 { margin: 0; }
  button { font: inherit; color: inherit; }
  :focus-visible { outline: 3px solid var(--lamp); outline-offset: 2px; }
  :host(.day) :focus-visible { outline-color: var(--ink); }
  .scene {
    position: relative;
    overflow: hidden;
    overflow: clip;
    background: #06141c;
    width: 100%;
    aspect-ratio: 16 / 9;
    min-height: 604px;
  }
  :host(.day) .scene { background: #7aa6b3; }
  .view { position: absolute; inset: 0; transition: transform .7s cubic-bezier(.5, .02, .24, 1); }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
  .solid { opacity: 0; transition: opacity .8s; cursor: grab; touch-action: pan-y pinch-zoom; }
  .solid.up { opacity: 1; }
  .solid.on { cursor: pointer; }
  .solid:active { cursor: grabbing; }
  /* The names come with the picture, and not before it. */
  .names { opacity: 0; transition: opacity .8s; }
  .up + .names { opacity: 1; }
  .head {
    position: absolute;
    left: 20px;
    top: 16px;
    max-width: min(28%, 26rem);
    text-wrap: balance;
    text-shadow: 0 1px 6px rgb(4 16 22 / .6);
  }
  :host(.day) .head { text-shadow: 0 1px 6px rgb(255 255 255 / .7); }
  /* Over real water letters are white, by day too. */
  :host(.day) .deep .head { color: #fff; text-shadow: 0 1px 2px rgb(6 38 56 / .8), 0 0 12px rgb(6 38 56 / .7); }
  h2 { font-size: 1.4rem; line-height: 1.2; }
  .label {
    position: absolute;
    left: 0;
    top: 0;
    transform: translate(-50%, -100%);
    display: inline-flex;
    align-items: center;
    gap: 6px;
    border: 0;
    border-radius: 3px;
    padding: 4px 8px;
    min-height: 26px;
    background: color-mix(in srgb, var(--paper) 86%, transparent);
    color: var(--ink);
    font-size: .82rem;
    line-height: 1.2;
    white-space: nowrap;
    cursor: pointer;
    z-index: 1;
  }
  .label:hover, .label.over, .label[aria-pressed="true"] { background: var(--ink); color: var(--paper); z-index: 2; }
  .label svg { width: 10px; height: 10px; flex: none; }
  .label.tight { gap: 0; z-index: 0; }
  .label.tight:not(:hover, :focus-visible, .over, [aria-pressed="true"]) .name {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
  .label.tight:is(:hover, :focus-visible, .over, [aria-pressed="true"]) { gap: 6px; }
  .label.gone { background: var(--paper); outline: 1.5px dashed currentColor; outline-offset: -1.5px; }
  .label.gone svg { opacity: 0; }
  .label.gate {
    background: var(--lamp);
    color: #1a2226;
    font-weight: 650;
    font-size: .95rem;
    padding: 7px 12px;
    z-index: 3;
  }
  .label.gate:hover { background: #ffd27a; color: #1a2226; }
  .label.gate svg { width: 19px; height: 19px; margin: -2px -4px -2px 2px; }
  .turn {
    position: absolute;
    left: 14px;
    bottom: 14px;
    width: 40px;
    height: 40px;
    display: grid;
    place-items: center;
    border: 0;
    border-radius: 3px;
    background: color-mix(in srgb, var(--paper) 86%, transparent);
    color: var(--ink);
    cursor: pointer;
  }
  .turn:hover { background: var(--ink); color: var(--paper); }
  .turn[hidden] { display: none; }
  .turn svg { width: 22px; height: 22px; }
  .card {
    position: absolute;
    right: 16px;
    top: 16px;
    width: min(20rem, calc(100% - 32px));
    background: var(--paper);
    border-top: 3px solid var(--lamp);
    border-radius: 3px;
    padding: 12px 14px;
    display: grid;
    gap: 4px;
    z-index: 4;
  }
  .card[hidden] { display: none; }
  .card small { color: var(--soft); font-size: .9em; }
  .line::before { content: ""; display: inline-block; width: 9px; height: 9px; margin-right: 7px; border-radius: 50%; background: #ffb547; }
  .line.gone::before { background: #ff5a4d; }
  .card a { color: inherit; }
  .panel {
    position: absolute;
    inset: 0;
    overflow: auto;
    background: color-mix(in srgb, var(--paper) 93%, transparent);
    padding: 18px;
    z-index: 5;
    display: grid;
    gap: 12px;
    align-content: start;
  }
  .panel[hidden] { display: none; }
  .back {
    justify-self: start;
    border: 1.5px solid currentColor;
    background: none;
    border-radius: 3px;
    padding: 8px 14px;
    min-height: 40px;
    cursor: pointer;
  }
  ul { list-style: none; margin: 0; padding: 0; background: var(--paper); display: none; }
  li button {
    width: 100%;
    display: grid;
    grid-template-columns: 12px minmax(0, 1fr);
    gap: 0 10px;
    align-items: center;
    text-align: left;
    padding: 11px 16px;
    border: 0;
    border-top: 1px solid color-mix(in srgb, var(--ink) 16%, var(--paper));
    background: none;
    cursor: pointer;
  }
  li button span { grid-column: 2; color: var(--soft); font-size: .92em; }
  li svg { width: 12px; height: 12px; }
  li.gone { outline: 1.5px dashed var(--soft); outline-offset: -4px; }
  li button[aria-expanded="true"] { background: color-mix(in srgb, var(--ink) 9%, var(--paper)); }
  .more {
    display: grid;
    gap: 6px;
    padding: 4px 16px 14px 38px;
    background: color-mix(in srgb, var(--ink) 9%, var(--paper));
  }
  .more[hidden] { display: none; }
  .more small { color: var(--soft); font-size: .92em; }
  .more a { color: inherit; justify-self: start; padding: 6px 0; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .near .head, .near .card, .near .turn { display: none; }
  .flies .label { visibility: hidden; }
  @container (max-width: 800px) {
    .scene.in { aspect-ratio: auto; background: var(--paper); }
    .in .view { display: none; }
    .in .panel { position: static; }
  }
  @container (max-width: 720px) {
    .scene { aspect-ratio: 1 / 1; min-height: 0; }
    .scene.in { aspect-ratio: auto; }
    .in + ul { display: none; }
    .label:not(.gate, [aria-pressed="true"]) { display: none; }
    ul { display: block; }
    .head { left: 14px; right: 14px; top: 12px; max-width: none; text-wrap: wrap; }
    .head p { font-size: .9rem; }
    h2 { font-size: 1.15rem; }
    .card { display: none; }
  }
  @media (prefers-reduced-motion: reduce) {
    .view, .solid, .names { transition: none; }
  }
`);

/** Each state has a shape of its own, so nobody needs to tell the colors apart. */
const mark = state =>
  ({
    working: '<svg viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="5" fill="#3fd38b"/></svg>',
    quiet:
      '<svg viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="4" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
    waiting: '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 .8L11.6 11H.4Z" fill="#f2a01d"/></svg>',
    broken:
      '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" stroke="#ff5a4d" stroke-width="2.6"/></svg>',
  })[state];

/** On the button that turns the city. */
const TURN =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12a7 7 0 1 1 2.5 5.4M5 7v5h5"/></svg>';
/** On the sign at the gate: a newer version of the package is out. A press leads to the gate, which says more. */
const ARROW =
  '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7.5" fill="#1a2226"/><path d="M8 11.6V5M5 7.7L8 4.7l3 3" fill="none" stroke="#ffc24a" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export class MyCity extends HTMLElement {
  static observedAttributes = ['light'];
  #parts = [];
  #moves = [];
  #gone = new Set();
  #frame = 0;
  #again = 0;
  #seen = false;
  #last = 0;
  #asked = false;
  #busy = false;
  #rest = 0;

  attributeChangedCallback() {
    if (this.shadowRoot) this.#light();
  }
  #light = () => {
    const light = this.getAttribute('light');
    this.night = light === 'night' || (light !== 'day' && dark.matches);
    this.classList.toggle('day', !this.night);
    const gate = this.panel.querySelector('open-a-gate');
    if (light) gate?.setAttribute('light', light);
    else gate?.removeAttribute('light');
    this.#build();
  };

  connectedCallback() {
    if (!this.shadowRoot) this.#make();
    dark.addEventListener('change', this.#light);
    document.addEventListener('visibilitychange', this.#run);
    this.#light();
    if (this.hasAttribute('src')) this.#read();
    customElements.whenDefined('open-a-gate').then(() => this.#label());
  }
  disconnectedCallback() {
    dark.removeEventListener('change', this.#light);
    document.removeEventListener('visibilitychange', this.#run);
    clearTimeout(this.#again);
    cancelAnimationFrame(this.#frame);
  }

  #make() {
    const root = this.attachShadow({ mode: 'open' });
    root.adoptedStyleSheets = [sheet];
    this.canvas = el('canvas');
    this.canvas.setAttribute('aria-hidden', 'true');
    this.labels = el('div', { className: 'names' });
    this.view = el('div', { className: 'view' }, this.canvas, this.labels);
    this.view.addEventListener('transitionend', () => this.#label());
    this.heading = el('h2');
    this.sum = el('p');
    this.turn = el('button', {
      type: 'button',
      className: 'turn',
      title: 'Turn the city',
      hidden: true,
      innerHTML: TURN,
    });
    this.turn.setAttribute('aria-label', 'Turn the city');
    this.card = el('div', { className: 'card', hidden: true });
    this.panel = el('div', { className: 'panel', hidden: true });
    this.list = el('ul');
    this.scene = el(
      'div',
      { className: 'scene' },
      this.view,
      el('div', { className: 'head' }, this.heading, this.sum),
      this.turn,
      this.card,
      this.panel,
    );
    root.append(this.scene, this.list);
    new ResizeObserver(() => this.#build()).observe(this.view);
    new IntersectionObserver(([e]) => {
      this.#seen = e.isIntersecting;
      if (this.#seen && !this.#asked) this.#choose();
      this.#run();
    }).observe(this);
  }

  /** In three dimensions or flat? That is decided once, when somebody is about to see it. */
  async #choose() {
    this.#asked = true;
    this.town = this.getAttribute('look') === 'flat' ? null : await this.#rise().catch(() => null);
    this.#build();
  }
  /** Whatever goes wrong in here, a browser without 3D or a file that is not there: then it is drawn flat. */
  async #rise() {
    const { Town, GATE } = await import('./city-3d.js');
    const solid = el('canvas', { className: 'solid' });
    solid.setAttribute('aria-hidden', 'true');
    const town = new Town(solid);
    await town.ready();
    if (!still.matches) town.arrive();
    const at = e => {
      const r = solid.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };
    const point = what => {
      if (town.over === what) return;
      town.over = what;
      solid.classList.toggle('on', what !== null);
      for (const b of this.labels.children)
        b.classList.toggle('over', what !== null && (b.dataset.id ?? GATE) === what);
      this.#run();
    };
    let hand = null;
    solid.addEventListener('pointerdown', e => {
      if (e.button) return;
      hand = { x: e.clientX, y: e.clientY, far: 0 };
      solid.setPointerCapture(e.pointerId);
    });
    solid.addEventListener('pointermove', e => {
      if (!hand) return point(town.pick(...at(e)));
      const [dx, dy] = [e.clientX - hand.x, e.clientY - hand.y];
      hand = { x: e.clientX, y: e.clientY, far: hand.far + Math.abs(dx) + Math.abs(dy) };
      if (hand.far < 7) return;
      // With a finger, up and down belongs to the page.
      town.turn(dx, e.pointerType === 'touch' ? 0 : dy);
      this.#run();
    });
    solid.addEventListener('pointerup', e => {
      const pressed = hand?.far < 7;
      hand = null;
      if (!pressed) return;
      const what = town.pick(...at(e));
      if (what === GATE) this.enter();
      else this.#show(what === this.open ? null : what);
    });
    solid.addEventListener('pointercancel', () => (hand = null));
    solid.addEventListener('pointerleave', () => point(null));
    this.turn.addEventListener('click', () => {
      town.turn(Math.PI / 4);
      this.#run();
    });
    this.turn.hidden = false;
    // A phone that needs the memory takes the picture away, and gives it back later.
    solid.addEventListener('webglcontextlost', e => e.preventDefault());
    solid.addEventListener('webglcontextrestored', async () => {
      await town.again();
      this.#run();
    });
    town.changed = this.#run;
    this.canvas.replaceWith(solid);
    this.canvas = solid;
    this.scene.classList.add('deep');
    return town;
  }

  /** When the file cannot be read, the city stays as it was. */
  async #read() {
    clearTimeout(this.#again);
    try {
      const r = await fetch(this.getAttribute('src'), { cache: 'no-cache' });
      if (r.ok) this.set(await r.json());
    } catch {}
    const every = Number(this.getAttribute('every'));
    if (every >= 2 && this.isConnected) this.#again = setTimeout(() => this.#read(), every * 1000);
  }

  /** The whole city, as in city.json. Call it as often as something changes. */
  set(city) {
    this.city = city;
    const parts = (city.parts ?? []).slice(0, 60).map(p => ({
      line: '',
      news: '',
      ...p,
      id: String(p.id),
      name: String(p.name ?? p.id),
      kind: Object.hasOwn(KINDS, p.kind) ? p.kind : 'agent',
      size: Math.min(5, Math.max(1, Number(p.size) || 2)),
      state: Object.hasOwn(STATES, p.state) ? p.state : 'quiet',
      paint: /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : KINDS[Object.hasOwn(KINDS, p.kind) ? p.kind : 'agent'],
    }));
    for (const p of parts)
      p.needs = []
        .concat(p.needs ?? [])
        .map(String)
        .filter(id => id !== p.id && parts.some(q => q.id === id));
    this.#moves = (city.moves ?? [])
      .slice(0, 24)
      .map(m => ({ ...m, key: `${m.from} ${m.to} ${m.line}` }))
      .filter(m => parts.some(p => p.id === m.from) && parts.some(p => p.id === m.to) && m.from !== m.to)
      .map(m => ({ ...m, at: this.#moves.find(o => o.key === m.key)?.at ?? 0 }));
    this.#parts = parts;
    this.#words();
    this.#build();
  }

  /** Everything that stops when this one stops, however far away it stands. */
  #without(id) {
    const gone = new Set(id == null ? [] : [id]);
    for (const at of gone) for (const p of this.#parts) if (p.needs.includes(at)) gone.add(p.id);
    gone.delete(id);
    return gone;
  }

  #build() {
    const n = Math.max(1, this.#parts.length);
    // Its size in the page, and not how large it looks while it comes closer or goes away again.
    const box = { width: this.view?.clientWidth, height: this.view?.clientHeight };
    if (!box.width || !this.city || this.town === undefined) return;
    const cols = Math.ceil(Math.sqrt(n));
    const rows = Math.ceil(n / cols);
    const start = i => ROAD + i * LOT + Math.floor(i / 2) * ROAD;
    const roads = count => [
      ...Array.from({ length: Math.ceil(count / 2) }, (_, k) => start(2 * k) - ROAD / 2),
      start(count - 1) + LOT + ROAD / 2,
    ];
    const g = (this.g = {
      cols,
      rows,
      X: start(cols - 1) + LOT + ROAD,
      Y: start(rows - 1) + LOT + ROAD,
      rx: roads(cols),
      ry: roads(rows),
      parks: [],
    });
    // The first ones stand at the back, so that nobody is hidden behind a tower.
    const lots = Array.from({ length: cols * rows }, (_, k) => [k % cols, Math.floor(k / cols)]).sort(
      (a, b) => a[0] + a[1] - b[0] - b[1] || a[0] - b[0],
    );
    lots.forEach(([i, j], k) => {
      const p = this.#parts[k];
      const at = { x: start(i) + LOT / 2, y: start(j) + LOT / 2, road: g.ry[j % 2 ? (j + 1) / 2 : j / 2] };
      if (p) Object.assign(p, at);
      else g.parks.push(at);
    });
    if (this.town) {
      this.town.build(this.#parts, { ...g, pier: PIER, way: (a, b) => this.#way(a, b) });
      this.town.size(box.width, box.height);
      this.#label();
      this.#run();
      return;
    }
    // The island with its towers and the gate has to fit.
    const c = Math.cos(Math.PI / 6);
    const right = g.X + PIER;
    const high = Math.max(2.6, ...this.#parts.map(p => this.#height(p) - (p.x + p.y) / 2)) + 0.5;
    const low = Math.max((g.X + g.Y) / 2, (right + 3.4) / 2) + SLAB + 0.3;
    const s = (this.s = Math.min((box.width * 0.94) / ((right + g.Y) * c), (box.height * 0.97) / (high + low)));
    this.ox = box.width / 2 + ((g.Y - right) * c * s) / 2;
    this.oy = (box.height - (high + low) * s) / 2 + high * s;
    // From the plan (x, y and the height z) to the picture.
    this.P = (x, y, z = 0) => [this.ox + (x - y) * c * s, this.oy + ((x + y) / 2) * s - z * s];
    this.dpr = Math.min(2, devicePixelRatio || 1);
    this.canvas.width = Math.round(box.width * this.dpr);
    this.canvas.height = Math.round(box.height * this.dpr);
    this.c = this.night ? NIGHT : DAY;
    this.ground = this.#still([0, 0, box.width, box.height], ctx => this.#ground(ctx)).still;
    const around = (this.around = (p, up) => {
      const [x, y] = this.P(p.x, p.y);
      return [x - 1.3 * s, y - up * s, 2.6 * s, (up + 1.1) * s];
    });
    const [gx, gy] = this.P(right, 1.9);
    this.items = [
      ...this.#parts.map(p => ({
        depth: p.x + p.y,
        p,
        ...this.#still(around(p, this.#height(p) + 0.4), ctx => this.#building(ctx, p)),
      })),
      ...g.parks.map(p => ({ depth: p.x + p.y, ...this.#still(around(p, 1.6), ctx => this.#park(ctx, p)) })),
      { depth: right + 3, ...this.#still([gx - 2.4 * s, gy - 4.6 * s, 4.8 * s, 7.4 * s], ctx => this.#gate(ctx)) },
    ];
    this.#label();
    this.#draw(0);
    this.canvas.classList.add('up');
    this.#run();
  }

  /** What does not move is drawn once and then only copied. */
  #still([x, y, w, h], draw) {
    const still = document.createElement('canvas');
    const d = this.dpr;
    const left = Math.floor(x / 2) * 2;
    const top = Math.floor(y / 2) * 2;
    still.width = Math.ceil(w * d) + 4;
    still.height = Math.ceil(h * d) + 4;
    const ctx = still.getContext('2d');
    ctx.scale(d, d);
    ctx.translate(-left, -top);
    draw(ctx);
    return { still, at: [left * d, top * d] };
  }
  #height(p) {
    return (
      {
        people: 1.4 + p.size * 0.12,
        works: 1.7 + p.size * 0.16,
        store: 1.2 + p.size * 0.18,
        outside: 1.7 + p.size * 0.22,
      }[p.kind] ?? 1.5 + p.size * 0.53
    );
  }

  #shape(ctx, points, fill) {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }
  #box(ctx, x0, y0, x1, y1, z0, z1, color) {
    const P = this.P;
    this.#shape(
      ctx,
      [P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1)],
      mix(color, this.c.far, this.night ? 0.12 : 0.02),
    );
    this.#shape(
      ctx,
      [P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1), P(x1, y0, z1)],
      mix(color, '#06151d', this.night ? 0.34 : 0.2),
    );
    this.#shape(
      ctx,
      [P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)],
      mix(color, '#dfeef2', this.night ? 0.16 : 0.3),
    );
  }
  /** Windows on two walls. lit: the share of them with light. */
  #panes(ctx, x0, y0, x1, y1, z0, z1, lit, roll) {
    const P = this.P;
    const w = 0.1;
    const h = 0.13;
    for (let z = z0 + 0.16; z < z1 - 0.14; z += 0.24)
      for (const wall of [0, 1]) {
        const a = wall ? y0 : x0;
        const b = wall ? y1 : x1;
        for (let t = a + 0.1; t < b - 0.15; t += 0.19) {
          const on = roll() < lit;
          const at = (d, up) => (wall ? P(x1, t + d, z + up) : P(t + d, y1, z + up));
          this.#shape(ctx, [at(0, 0), at(w, 0), at(w, h), at(0, h)], on ? this.c.pane : this.c.out);
        }
      }
  }
  #glow(ctx, [x, y], r, color, strength) {
    const s = this.s;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * s);
    g.addColorStop(0, color);
    g.addColorStop(1, color + '00');
    ctx.globalAlpha = strength;
    ctx.fillStyle = g;
    ctx.fillRect(x - r * s, y - r * s, 2 * r * s, 2 * r * s);
    ctx.globalAlpha = 1;
  }

  #ground(ctx) {
    const { X, Y, rx, ry } = this.g;
    const P = this.P;
    const c = this.c;
    const W = this.canvas.width / this.dpr;
    const H = this.canvas.height / this.dpr;
    const roll = dice('water');
    const sea = ctx.createLinearGradient(0, 0, 0, H);
    sea.addColorStop(0, c.water[0]);
    sea.addColorStop(1, c.water[1]);
    ctx.fillStyle = sea;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = c.ripple;
    ctx.globalAlpha = 0.4;
    ctx.lineWidth = 1.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < (W * H) / 9000; i++) {
      const x = roll() * W;
      const y = roll() * H;
      ctx.moveTo(x, y);
      ctx.lineTo(x + 10 + roll() * 34, y);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
    this.#shape(
      ctx,
      [
        P(0, Y, -SLAB),
        P(X, Y, -SLAB),
        P(X, 0, -SLAB),
        P(X, 0, -SLAB - 0.5),
        P(X, Y, -SLAB - 0.5),
        P(0, Y, -SLAB - 0.5),
      ],
      this.night ? '#04101699' : '#0f2e3a33',
    );
    this.#shape(
      ctx,
      [
        P(X, 3.6, -SLAB),
        P(X + PIER, 3.6, -SLAB),
        P(X + PIER, 0.2, -SLAB),
        P(X + PIER, 0.2, -SLAB - 0.5),
        P(X + PIER, 3.6, -SLAB - 0.5),
        P(X, 3.6, -SLAB - 0.5),
      ],
      this.night ? '#04101699' : '#0f2e3a33',
    );
    this.#box(ctx, X - 0.1, 0.2, X + PIER, 3.6, -SLAB, 0, c.wall);
    this.#shape(ctx, [P(X - 0.1, 0.2), P(X + PIER, 0.2), P(X + PIER, 3.6), P(X - 0.1, 3.6)], c.ground);
    this.#box(ctx, 0, 0, X, Y, -SLAB, 0, c.wall);
    this.#shape(ctx, [P(0, 0), P(X, 0), P(X, Y), P(0, Y)], c.ground);
    this.#shape(
      ctx,
      [P(X - 0.3, 0.3), P(X + 0.3, 0.3), P(X + 0.3, Math.min(Y, 3.5)), P(X - 0.3, Math.min(Y, 3.5))],
      c.ground,
    );
    ctx.strokeStyle = mix(c.wallDark, '#06151d', 0.25);
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let t = 0.8; t < X; t += 0.8) {
      ctx.moveTo(...P(t, Y));
      ctx.lineTo(...P(t, Y, -SLAB));
    }
    for (let t = 0.8; t < Y; t += 0.8) {
      ctx.moveTo(...P(X, t));
      ctx.lineTo(...P(X, t, -SLAB));
    }
    ctx.stroke();
    const q = ROAD * 0.36;
    const e = 0.1;
    this.#shape(
      ctx,
      [P(rx.at(-1), 1.9 - q), P(X + PIER - 0.5, 1.9 - q), P(X + PIER - 0.5, 1.9 + q), P(rx.at(-1), 1.9 + q)],
      c.street,
    );
    for (const x of rx) this.#shape(ctx, [P(x - q, e), P(x + q, e), P(x + q, Y - e), P(x - q, Y - e)], c.street);
    for (const y of ry) this.#shape(ctx, [P(e, y - q), P(X - e, y - q), P(X - e, y + q), P(e, y + q)], c.street);
    ctx.strokeStyle = c.line;
    ctx.globalAlpha = 0.5;
    ctx.setLineDash([this.s * 0.16, this.s * 0.2]);
    ctx.beginPath();
    for (const x of rx) {
      ctx.moveTo(...P(x, 0.3));
      ctx.lineTo(...P(x, Y - 0.3));
    }
    for (const y of ry) {
      ctx.moveTo(...P(0.3, y));
      ctx.lineTo(...P(X - 0.3, y));
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    for (const x of rx)
      for (const y of ry) {
        const a = P(x + q + 0.07, y + q + 0.07);
        const b = P(x + q + 0.07, y + q + 0.07, 0.55);
        ctx.strokeStyle = c.wallDark;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(...a);
        ctx.lineTo(...b);
        ctx.stroke();
        if (this.night) this.#glow(ctx, b, 0.62, c.lamp, 0.42);
        ctx.fillStyle = c.lamp;
        ctx.beginPath();
        ctx.arc(...b, Math.max(1.4, this.s * 0.035), 0, 7);
        ctx.fill();
      }
  }

  #tree(ctx, x, y, h) {
    const [a, b] = this.P(x, y);
    const s = this.s;
    ctx.strokeStyle = this.c.trunk;
    ctx.lineWidth = Math.max(1, s * 0.04);
    ctx.beginPath();
    ctx.moveTo(a, b);
    ctx.lineTo(a, b - h * s * 0.5);
    ctx.stroke();
    for (const [d, r, m] of [
      [0.52, 0.21, 0.12],
      [0.74, 0.16, 0],
    ]) {
      ctx.fillStyle = mix(this.c.tree, '#06151d', this.night ? m + 0.1 : m);
      ctx.beginPath();
      ctx.arc(a, b - h * s * d, r * s * (h + 0.2), 0, 7);
      ctx.fill();
    }
  }
  #park(ctx, p) {
    const roll = dice(`park ${p.x} ${p.y}`);
    Array.from({ length: 7 }, () => [p.x + (roll() - 0.5) * 1.2, p.y + (roll() - 0.5) * 1.2, 0.5 + roll() * 0.4])
      .sort((a, b) => a[0] + a[1] - b[0] - b[1])
      .forEach(t => this.#tree(ctx, ...t));
  }

  #building(ctx, p) {
    const roll = dice(p.id);
    const P = this.P;
    const c = this.c;
    const { x, y, size } = p;
    const base = p.paint;
    const wall = mix(base, c.far, c.dim);
    const lit = this.night
      ? { working: 0.72, quiet: 0.16, waiting: 0.4, broken: 0 }[p.state]
      : { working: 0.8, quiet: 0.3, waiting: 0.5, broken: 0 }[p.state];
    this.#tree(ctx, x - 0.66, y - 0.6, 0.55);
    if (p.kind === 'people') {
      const h = 0.55 + size * 0.12;
      const r = 0.52;
      const top = h + 0.42;
      this.#box(ctx, x - r, y - r, x + r, y + r, 0, h, wall);
      this.#panes(ctx, x - r, y - r, x + r, y + r, 0, h, lit, roll);
      const roof = mix(base, '#3a1510', this.night ? 0.5 : 0.2);
      this.#shape(ctx, [P(x + r, y - r, h), P(x + r, y + r, h), P(x + r, y, top)], mix(wall, '#06151d', 0.25));
      this.#shape(
        ctx,
        [
          P(x - r - 0.06, y + r + 0.06, h - 0.04),
          P(x + r + 0.06, y + r + 0.06, h - 0.04),
          P(x + r + 0.06, y, top),
          P(x - r - 0.06, y, top),
        ],
        roof,
      );
      this.#box(ctx, x - 0.3, y - 0.22, x - 0.14, y - 0.06, h, top + 0.2, wall);
      p.top = top + 0.1;
    } else if (p.kind === 'works') {
      const h = 0.55 + size * 0.16;
      const r = 0.62;
      const teeth = 3;
      this.#box(ctx, x + 0.28, y - 0.62, x + 0.5, y - 0.4, 0, h + 1, wall);
      this.#box(ctx, x - r, y - 0.46, x + r, y + 0.62, 0, h, wall);
      this.#panes(ctx, x - r, y - 0.46, x + r, y + 0.62, 0, h, lit, roll);
      for (let i = 0; i < teeth; i++) {
        const a = x - r + (i * 2 * r) / teeth;
        const b = a + (2 * r) / teeth;
        this.#shape(ctx, [P(a, y + 0.62, h), P(b, y + 0.62, h), P(b, y + 0.62, h + 0.3)], mix(wall, c.far, 0.1));
        this.#shape(
          ctx,
          [P(b, y - 0.46, h), P(b, y + 0.62, h), P(b, y + 0.62, h + 0.3), P(b, y - 0.46, h + 0.3)],
          lit > 0.3 ? mix(c.pane, wall, 0.25) : mix(wall, '#06151d', 0.3),
        );
        this.#shape(
          ctx,
          [P(a, y - 0.46, h), P(a, y + 0.62, h), P(b, y + 0.62, h + 0.3), P(b, y - 0.46, h + 0.3)],
          mix(wall, '#dfeef2', 0.18),
        );
      }
      p.smoke = [x + 0.39, y - 0.51, h + 1.05];
      p.top = h + 0.5;
    } else if (p.kind === 'store') {
      const h = 0.5 + size * 0.1;
      const r = 0.62;
      const tank = (tx, ty, tr, th) => {
        const [a, b] = P(tx, ty);
        const [, t] = P(tx, ty, th);
        const w = tr * this.s * 1.2;
        const d = w * 0.56;
        const g = ctx.createLinearGradient(a - w, 0, a + w, 0);
        g.addColorStop(0, mix(wall, '#dfeef2', 0.24));
        g.addColorStop(1, mix(wall, '#06151d', 0.36));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(a, b, w, d, 0, 0, Math.PI);
        ctx.lineTo(a - w, t);
        ctx.lineTo(a + w, t);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = mix(wall, '#dfeef2', 0.3);
        ctx.beginPath();
        ctx.ellipse(a, t, w, d, 0, 0, 7);
        ctx.fill();
      };
      tank(x - 0.3, y - 0.34, 0.27, h + 0.45 + size * 0.08);
      tank(x + 0.34, y - 0.36, 0.23, h + 0.2 + size * 0.08);
      this.#box(ctx, x - r, y + 0.04, x + r, y + 0.64, 0, h, wall);
      this.#panes(ctx, x - r, y + 0.04, x + r, y + 0.64, 0, h, lit, roll);
      p.top = h + 0.55 + size * 0.08;
    } else if (p.kind === 'outside') {
      const h = 1.5 + size * 0.22;
      this.#box(ctx, x - 0.4, y - 0.4, x + 0.4, y + 0.4, 0, 0.42, wall);
      this.#panes(ctx, x - 0.4, y - 0.4, x + 0.4, y + 0.4, 0, 0.5, lit, roll);
      ctx.strokeStyle = mix(wall, '#dfeef2', 0.4);
      ctx.lineWidth = Math.max(1.2, this.s * 0.035);
      ctx.beginPath();
      const [a, t] = P(x, y, h);
      for (const d of [
        [-0.22, 0.22],
        [0.22, -0.22],
        [0.22, 0.22],
      ]) {
        ctx.moveTo(...P(x + d[0], y + d[1], 0.42));
        ctx.lineTo(a, t);
      }
      for (let z = 0.7; z < h - 0.2; z += 0.3) {
        const k = 0.22 * (1 - (z - 0.42) / (h - 0.42));
        ctx.moveTo(...P(x - k, y + k, z));
        ctx.lineTo(...P(x + k, y + k, z));
        ctx.lineTo(...P(x + k, y - k, z));
      }
      ctx.stroke();
      ctx.fillStyle = mix(wall, '#dfeef2', 0.55);
      ctx.beginPath();
      ctx.ellipse(...P(x + 0.06, y + 0.06, h * 0.68), this.s * 0.2, this.s * 0.15, -0.6, 0, 7);
      ctx.fill();
      p.top = h + 0.1;
    } else {
      const h = 0.9 + size * 0.46;
      const r = 0.5;
      const up = 0.2 + size * 0.07;
      this.#box(ctx, x - r, y - r, x + r, y + r, 0, h, wall);
      this.#panes(ctx, x - r, y - r, x + r, y + r, 0, h, lit, roll);
      this.#box(ctx, x - 0.28, y - 0.28, x + 0.28, y + 0.28, h, h + up, wall);
      this.#box(ctx, x - 0.42, y + 0.1, x - 0.3, y + 0.3, h, h + 0.1, wall);
      ctx.strokeStyle = mix(wall, '#dfeef2', 0.4);
      ctx.lineWidth = Math.max(1, this.s * 0.028);
      ctx.beginPath();
      ctx.moveTo(...P(x, y, h + up));
      ctx.lineTo(...P(x, y, h + up + 0.34));
      ctx.stroke();
      p.top = h + up + 0.36;
    }
    this.#tree(ctx, x + 0.62, y + 0.7, 0.5);
  }

  #gate(ctx) {
    const X = this.g.X + PIER - 0.12;
    const c = this.c;
    const P = this.P;
    const y0 = 0.5;
    const y1 = 3.3;
    const top = 2.35;
    const stone = mix(c.wall, '#dfeef2', this.night ? 0.08 : 0);
    const red = this.night ? '#a03a30' : '#c04a3d';
    const wall = (a, b, z0, z1, fill) => this.#shape(ctx, [P(X, a, z0), P(X, b, z0), P(X, b, z1), P(X, a, z1)], fill);
    this.gateAt = P(X, (y0 + y1) / 2, 0.7);
    this.gateTop = P(X, (y0 + y1) / 2, top + 0.8);
    this.#box(ctx, X - 0.5, y0 - 0.32, X + 0.12, y0 + 0.3, -SLAB, top, stone);
    wall(y0 + 0.3, y1 - 0.3, -SLAB, top - 0.7, red);
    for (const z of [-SLAB + 0.05, 0.1, 0.7, 1.25]) wall(y0 + 0.3, y1 - 0.3, z, z + 0.09, mix(red, '#ff9a7a', 0.32));
    ctx.strokeStyle = mix(red, '#2a0c08', 0.5);
    ctx.lineWidth = Math.max(1, this.s * 0.02);
    ctx.beginPath();
    for (let t = y0 + 0.5; t < y1 - 0.35; t += 0.2) {
      ctx.moveTo(...P(X, t, -SLAB));
      ctx.lineTo(...P(X, t, top - 0.7));
    }
    ctx.stroke();
    const m = (y0 + y1) / 2;
    wall(m - 0.025, m + 0.025, -SLAB, top - 0.7, c.lamp);
    this.#glow(ctx, P(X, m, 0.5), 1.1, c.lamp, this.night ? 0.5 : 0.3);
    this.#box(ctx, X - 0.34, y0 + 0.3, X + 0.04, y1 - 0.3, top - 0.7, top - 0.14, stone);
    for (let i = 0; i < 5; i++) {
      const a = y0 + 0.42 + i * ((y1 - y0 - 0.84) / 5);
      const w = (y1 - y0 - 0.84) / 5 - 0.07;
      const at = P(X + 0.04, a + w / 2, top);
      this.#shape(
        ctx,
        [
          P(X + 0.04, a, top - 0.62),
          P(X + 0.04, a + w, top - 0.62),
          P(X + 0.04, a + w, top - 0.22),
          P(X + 0.04, a, top - 0.22),
        ],
        '#07161e',
      );
      this.#shape(
        ctx,
        [
          P(X + 0.04, a + w * 0.25, top - 0.52),
          P(X + 0.04, a + w * 0.75, top - 0.52),
          P(X + 0.04, a + w * 0.75, top - 0.32),
          P(X + 0.04, a + w * 0.25, top - 0.32),
        ],
        c.lamp,
      );
      this.#glow(ctx, at, 0.34, c.lamp, 0.7);
      ctx.fillStyle = c.lamp;
      ctx.beginPath();
      ctx.arc(...at, Math.max(1.6, this.s * 0.055), 0, 7);
      ctx.fill();
    }
    this.#box(ctx, X - 0.5, y1 - 0.3, X + 0.12, y1 + 0.32, -SLAB, top, stone);
    for (const [y, color] of [
      [y0, '#ff5a4d'],
      [y1, '#3fd38b'],
    ]) {
      this.#box(ctx, X - 0.4, y - 0.22, X, y + 0.22, top, top + 0.22, stone);
      const at = P(X - 0.19, y, top + 0.42);
      this.#glow(ctx, at, 0.4, color, 0.7);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(...at, Math.max(1.6, this.s * 0.05), 0, 7);
      ctx.fill();
    }
    ctx.strokeStyle = c.lamp;
    ctx.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      ctx.globalAlpha = (this.night ? 0.5 : 0.35) * (1 - i / 10);
      ctx.lineWidth = 1.6;
      const [a, b] = P(X + 0.3 + i * 0.16, m + 0.1 + i * 0.13, -SLAB);
      const w = this.s * (0.1 + 0.05 * i * (i % 2 ? 1 : 0.6));
      ctx.beginPath();
      ctx.moveTo(a - w, b);
      ctx.lineTo(a + w, b);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /** The way along the streets from one building to another. */
  #way(a, b) {
    const { rx } = this.g;
    const points = [[a.x, a.road]];
    if (a.road !== b.road) {
      const x = rx.reduce((best, r) =>
        Math.abs(r - a.x) + Math.abs(r - b.x) < Math.abs(best - a.x) + Math.abs(best - b.x) ? r : best,
      );
      points.push([x, a.road], [x, b.road]);
    }
    return [...points, [b.x, b.road]];
  }
  #truck(ctx, m) {
    const a = this.#parts.find(p => p.id === m.from);
    const b = this.#parts.find(p => p.id === m.to);
    const way = this.#way(a, b);
    const legs = way.slice(1).map((q, i) => Math.hypot(q[0] - way[i][0], q[1] - way[i][1]));
    const all = legs.reduce((n, l) => n + l, 0);
    let d = m.at % (all + 1.6);
    let i = 0;
    if (d > all) return null;
    while (i < legs.length - 1 && d > legs[i]) d -= legs[i++];
    const [p, q] = [way[i], way[i + 1]];
    const t = legs[i] ? Math.min(1, d / legs[i]) : 0;
    const dx = Math.sign(q[0] - p[0]);
    const dy = Math.sign(q[1] - p[1]);
    const x = p[0] + (q[0] - p[0]) * t - dy * 0.11;
    const y = p[1] + (q[1] - p[1]) * t + dx * 0.11;
    const l = 0.2;
    const w = 0.085;
    const ex = dx ? l : w;
    const ey = dy ? l : w;
    return {
      depth: x + y + 0.1,
      draw: () => {
        this.#box(ctx, x - ex, y - ey, x + ex, y + ey, 0.04, 0.2, mix(this.c.truck, this.c.far, this.night ? 0.25 : 0));
        this.#box(
          ctx,
          x - (dx ? 0.11 : w) - dx * 0.07,
          y - (dy ? 0.11 : w) - dy * 0.07,
          x + (dx ? 0.11 : w) - dx * 0.07,
          y + (dy ? 0.11 : w) - dy * 0.07,
          0.2,
          0.33,
          '#d9862b',
        );
        if (this.night) this.#glow(ctx, this.P(x + dx * 0.36, y + dy * 0.36, 0.06), 0.3, '#fff0c8', 0.8);
      },
    };
  }

  #draw(time) {
    const ctx = this.canvas.getContext('2d');
    const k = this.dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.ground, 0, 0);
    ctx.setTransform(k, 0, 0, k, 0, 0);
    const gone = this.#gone;
    const trucks = this.#moves
      .filter(m => !gone.has(m.from) && !gone.has(m.to))
      .map(m => this.#truck(ctx, m))
      .filter(Boolean);
    for (const item of [...this.items, ...trucks].sort((a, b) => a.depth - b.depth)) {
      if (item.draw) {
        item.draw();
        continue;
      }
      const p = item.p;
      const off = p && gone.has(p.id);
      if (off)
        item.off ??= this.#still(this.around(p, this.#height(p) + 0.4), to =>
          this.#building(to, { ...p, state: 'broken' }),
        ).still;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(off ? item.off : item.still, ...item.at);
      ctx.setTransform(k, 0, 0, k, 0, 0);
      if (!p || off) continue;
      if (p.kind === 'works' && p.state === 'working')
        for (let i = 0; i < 4; i++) {
          const t = (time / 3200 + i / 4) % 1;
          const [a, b] = this.P(p.smoke[0], p.smoke[1], p.smoke[2] + t * 1.1);
          ctx.globalAlpha = 0.34 * (1 - t);
          ctx.fillStyle = this.night ? '#a5bfc4' : '#ffffff';
          ctx.beginPath();
          ctx.arc(a + t * this.s * 0.3, b, this.s * (0.08 + t * 0.16), 0, 7);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      const color = { working: '#3fd38b', waiting: '#f2a01d', broken: '#ff5a4d' }[p.state];
      if (color) {
        const at = this.P(p.x, p.y, p.top);
        const beat = p.state === 'waiting' && !still.matches ? 0.55 + 0.45 * Math.sin(time / 420) : 1;
        this.#glow(ctx, at, p.state === 'working' ? 0.3 : 0.55, color, 0.75 * beat);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(...at, Math.max(1.8, this.s * 0.05), 0, 7);
        ctx.fill();
      }
    }
  }

  /** Moves only while somebody looks, and only when there is something to move. */
  #run = () => {
    cancelAnimationFrame(this.#frame);
    if (!(this.town?.plan || this.items) || !this.#seen || document.hidden || !this.panel.hidden) return;
    if (this.town) {
      if (still.matches) this.#frame = requestAnimationFrame(() => this.#picture(0));
      else this.#loop(passed => this.#picture(passed));
      return;
    }
    const busy =
      this.#moves.length ||
      this.#parts.some(p => p.state === 'waiting' || (p.kind === 'works' && p.state === 'working'));
    if (!still.matches && busy) this.#loop((passed, now) => this.#draw(now));
  };
  #loop(draw) {
    const step = now => {
      this.#frame = requestAnimationFrame(step);
      const passed = (now - this.#last) / 1000;
      // Thirty pictures a second are enough for trucks and water. When somebody turns the city there are more.
      if (passed < (this.#busy ? 0.007 : 0.031)) return;
      this.#last = now;
      for (const m of this.#moves) m.at += Math.min(0.1, passed) * 1.15;
      draw(passed, now);
    };
    this.#frame = requestAnimationFrame(step);
  }
  /** One picture of the town. When one looks from somewhere else, the names go along. */
  #picture(passed) {
    const { town } = this;
    const from = town.view;
    this.#busy = town.draw(passed, { moves: this.#moves, open: this.open, gone: this.#gone, night: this.night });
    this.canvas.classList.add('up');
    this.scene.classList.toggle('flies', town.flies);
    if (town.view === from) return;
    this.#place();
    clearTimeout(this.#rest);
    this.#rest = setTimeout(() => this.#label(), 120);
  }

  #words() {
    const say = (n, one, many) => `${n} ${n === 1 ? one : many}`;
    const count = s => this.#parts.filter(p => p.state === s).length;
    this.heading.textContent = this.city.name ?? 'My city';
    this.sum.textContent = [
      `${count('working')} of ${this.#parts.length} at work`,
      count('waiting') ? `${say(count('waiting'), 'waits', 'wait')} for you` : '',
      count('broken') ? `${count('broken')} stopped` : '',
      this.#moves.length ? `${this.#moves.length} on the road` : '',
    ]
      .filter(Boolean)
      .join(', ');
    const had = new Map([...this.list.children].map(n => [n.dataset.id, n]));
    fill(
      this.list,
      this.#parts.map(p => {
        const li =
          had.get(p.id) ??
          el('li', {}, el('button', { type: 'button' }), el('div', { className: 'more', hidden: true }));
        const [b] = li.children;
        li.dataset.id = p.id;
        b.innerHTML = mark(p.state);
        b.append(
          el('b', { textContent: p.name }),
          el('span', { textContent: [STATES[p.state], p.news].filter(Boolean).join('. ') }),
        );
        b.onclick = () => this.#show(this.open === p.id ? null : p.id);
        return li;
      }),
    );
    this.#tell();
  }
  /** Each name goes over its building. */
  #place() {
    const wide = this.view.clientWidth;
    const put = (n, [x, y], half = 0) => {
      n.style.translate = `${Math.min(wide - half - 6, Math.max(half + 6, x))}px ${y}px`;
    };
    const { town } = this;
    const names = this.labels.children;
    this.#parts.forEach((p, i) => {
      const [x, z, y] = town ? [p.tip[0], p.tip[1] + 0.13, p.tip[2]] : [p.x, p.top + 0.16, p.y];
      put(names[i], town ? town.at(x, z, y) : this.P(x, y, z));
    });
    const { gate } = town?.plan ?? {};
    put(this.gateLabel, town ? town.at(gate.x, 3.05, gate.z) : this.gateTop, this.gateLabel.title ? 74 : 62);
  }
  #label() {
    if (!(this.town?.plan || this.P)) return;
    const gate = (this.gateLabel ??= (() => {
      const b = el('button', { type: 'button', className: 'label gate', textContent: 'Open a Gate' });
      b.addEventListener('click', () => this.enter());
      return b;
    })());
    const news =
      this.getAttribute('updates') === 'no'
        ? null
        : customElements
            .get('open-a-gate')
            ?.newer?.(this.getAttribute('server') ?? '', this.getAttribute('network') ?? undefined);
    if (gate.title !== (news ? `Version ${news.version} is out` : '')) {
      gate.title = news ? `Version ${news.version} is out` : '';
      gate.innerHTML = `Open a Gate${news ? ARROW : ''}`;
      gate.append(el('span', { className: 'sr', textContent: news ? `, ${gate.title.toLowerCase()}` : '' }));
    }
    const had = new Map([...this.labels.children].filter(n => n.dataset.id).map(n => [n.dataset.id, n]));
    fill(this.labels, [
      ...this.#parts.map(p => {
        const b = had.get(p.id) ?? el('button', { type: 'button', className: 'label' });
        b.dataset.id = p.id;
        b.className = this.#gone.has(p.id) ? 'label gone' : 'label';
        b.innerHTML = mark(p.state);
        b.append(
          el('span', { className: 'name', textContent: p.name }),
          el('span', { className: 'sr', textContent: `, ${STATES[p.state]}` }),
        );
        b.setAttribute('aria-pressed', String(this.open === p.id));
        b.onclick = () => this.#show(this.open === p.id ? null : p.id);
        return b;
      }),
      gate,
    ]);
    this.#place();
    // Where two names would stand on each other, one keeps only its mark until somebody points at it.
    const words = [
      gate,
      ...this.#parts
        .map((p, i) => [p, this.labels.children[i]])
        .sort(([a], [b]) => (a.state === 'quiet') - (b.state === 'quiet'))
        .map(([, b]) => b),
    ];
    const placed = [this.heading, this.sum].map(n => {
      const text = document.createRange();
      text.selectNodeContents(n);
      return text.getBoundingClientRect();
    });
    if (!this.scene.classList.contains('near'))
      for (const b of words) {
        const hits = () => {
          const r = b.getBoundingClientRect();
          return placed.some(
            q => r.left < q.right + 3 && r.right > q.left - 3 && r.top < q.bottom + 2 && r.bottom > q.top - 2,
          );
        };
        if (b !== gate && hits()) b.classList.add('tight');
        placed.push(b.getBoundingClientRect());
      }
  }
  #facts(p) {
    const name = id => this.#parts.find(q => q.id === id).name;
    // In three dimensions there are lines to these, in the color that stands before the words.
    const small = (textContent, line = '') => el('small', { textContent, className: this.town ? line : '' });
    return [
      p.line ? el('span', { textContent: p.line }) : null,
      p.needs.length ? small(`Needs ${p.needs.map(name).join(', ')}`, 'line') : null,
      this.#gone.size ? small(`Stops without it: ${[...this.#gone].map(name).join(', ')}`, 'line gone') : null,
      ...this.#moves
        .filter(m => m.from === p.id || m.to === p.id)
        .map(m =>
          small(`On the road ${m.from === p.id ? `to ${name(m.to)}` : `from ${name(m.from)}`}: ${m.line ?? ''}`),
        ),
      /^(https?:|\/|\.|#)/.test(p.link ?? '') ? el('a', { href: p.link, textContent: 'Open it' }) : null,
    ].filter(Boolean);
  }
  #show(id) {
    this.open = id;
    this.#tell();
    if (this.town) this.#run();
    else if (this.items) this.#draw(performance.now());
  }
  #tell() {
    const p = this.#parts.find(q => q.id === this.open);
    this.open = p?.id ?? null;
    this.#gone = this.#without(this.open);
    for (const b of this.labels.children)
      if (b.dataset.id) {
        b.setAttribute('aria-pressed', String(b.dataset.id === this.open));
        b.classList.toggle('gone', this.#gone.has(b.dataset.id));
      }
    for (const li of this.list.children) {
      const on = li.dataset.id === this.open;
      const [b, more] = li.children;
      b.setAttribute('aria-expanded', String(on));
      li.classList.toggle('gone', this.#gone.has(li.dataset.id));
      more.hidden = !on;
      more.replaceChildren(...(on ? this.#facts(p) : []));
    }
    this.card.hidden = !p;
    if (p)
      this.card.replaceChildren(
        el('b', { textContent: p.name }),
        el('small', { textContent: [STATES[p.state], p.news].filter(Boolean).join('. ') }),
        ...this.#facts(p),
      );
  }

  enter() {
    const { town } = this;
    if (town) town.enter(true);
    else {
      this.view.style.transformOrigin = `${this.gateAt[0]}px ${this.gateAt[1]}px`;
      this.view.style.transform = 'scale(3.2)';
    }
    this.scene.classList.add('near');
    this.#run();
    const gate = this.panel.querySelector('open-a-gate') ?? document.createElement('open-a-gate');
    for (const a of ['light', 'server', 'network', 'remember', 'updates'])
      if (this.hasAttribute(a)) gate.setAttribute(a, this.getAttribute(a));
    const back = el('button', { type: 'button', className: 'back', textContent: 'Back to the city' });
    back.addEventListener('click', () => {
      this.panel.hidden = true;
      town?.enter(false);
      this.view.style.transform = '';
      this.scene.classList.remove('near', 'in');
      this.#build();
      this.gateLabel.focus({ preventScroll: true });
    });
    setTimeout(
      () => {
        this.panel.replaceChildren(back, gate);
        this.panel.hidden = false;
        this.scene.classList.add('in');
        this.#run();
        gate.show?.();
        back.focus({ preventScroll: true });
      },
      still.matches ? 0 : town ? 1650 : 520,
    );
  }
}

customElements.define('my-city', MyCity);
