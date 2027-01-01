/**
 * Open a Gate: the starter city in three dimensions
 *
 * city.js loads this file by itself when it lies in the same folder. Without it, and in browsers
 * that do not draw in 3D, the city is drawn flat. Nothing else changes: the same city.json, the
 * same lights, the same gate.
 *
 * Who wants other buildings looks at BUILDINGS: each kind is one function that puts boxes, roofs,
 * tubes and beams together. The first part of this file makes shapes, the second the town, the
 * third is what the graphics card does, and the last one draws.
 *
 * @requires    A browser with WebGL 2. No packages
 * @author      Marcopolo
 * @copyright   2027
 * @license     MIT License - https://github.com/CcMarc/openagate/blob/main/LICENSE.md
 * @version     1.6.1
 * @updated     01-01-2027
 * @github      https://github.com/CcMarc/openagate
 */

/** The water lies so much below the streets. */
const SEA = -0.46;
/** So many buildings at most, and a place for everything that belongs to none. */
const MOST = 64;
/** From where one looks at first: across the corner, as on a map one can walk into. */
const HOME = { yaw: 0.8, pitch: 0.39 };
const FOV = 0.4;

/** What lies under the mouse when it is not a building. */
export const GATE = Symbol('the gate');

const sub = (a, b) => a.map((v, i) => v - b[i]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => a.map(v => v / (Math.hypot(...a) || 1));
const between = (a, b, k) => a + (b - a) * k;
const soft = k => k * k * (3 - 2 * k);
const dice = text => {
  let a = [...text].reduce((n, c) => Math.imul(n ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
/** A list of numbers, two by two or four by four: places on the ground, corners, bars. */
const by = (n, ...list) => Array.from({ length: list.length / n }, (_, i) => list.slice(i * n, (i + 1) * n));
const rgb = c => (Array.isArray(c) ? c : [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)));
const mix = (a, b, k) => {
  const y = rgb(b);
  return rgb(a).map((v, i) => Math.round(between(v, y[i], k)));
};

// Shapes

/** What something is made of. The program for everything solid knows what to do with each. */
const MATTE = 0;
const WINDOWS = 1;
const LAMP = 2;
const SIGNAL = 3;
const GROUND = 4;
const LEAF = 5;
const STRIP = 6;
/** How windows look, when they are not small ones in a wall: bands of glass, or from the floor to the ceiling. */
const BAND = 1;
const TALL = 2;

class Shape {
  points = [];
  corners = [];
  /** How many walls with windows there are. Each has its own ones, so none is lit like another. */
  walls = 0;
  /** @param {number} part which building this is, so that it gets its light. 0 for everything else */
  constructor(part = 0) {
    this.part = part;
  }

  /** A flat face, its corners counterclockwise for whoever looks at it. */
  face(list, color, { made = MATTE, style = 0, uv = null } = {}) {
    const first = this.points.length;
    const n = unit(cross(sub(list[1], list[0]), sub(list.at(-1), list[0])));
    const c = rgb(color);
    list.forEach((p, i) => this.points.push([...p, ...n, ...c, made, this.part, style, ...(uv?.[i] ?? [0, 0])]));
    for (let i = 2; i < list.length; i++) this.corners.push(first, first + i - 1, first + i);
    return this;
  }
  /** A box that stands on y. With a cell its sides are full of windows of that size. */
  box(x, y, z, w, h, d, color, { cell = null, top = color, thin = 0, made = cell ? WINDOWS : MATTE, style } = {}) {
    const ring = (k, e) =>
      by(2, -1, 1, 1, 1, 1, -1, -1, -1).map(([a, b]) => [x + (a * w * k) / 2, e, z + (b * d * k) / 2]);
    const low = ring(1, y);
    const high = ring(1 - thin, y + h);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      const u = cell ? Math.max(1, Math.round((i % 2 ? d : w) / cell[0])) : 1;
      const v = cell ? Math.max(1, Math.round(h / cell[1])) : 1;
      const a = cell ? 8 * (this.walls++ % 20) : 0;
      const uv = by(2, a, 0, a + u, 0, a + u, v, a, v);
      this.face([low[i], low[j], high[j], high[i]], color, { made, style, uv });
    }
    return this.face(high, top, { made: made === WINDOWS || made === STRIP ? MATTE : made });
  }
  /** A roof with a ridge along x, or along z when it is turned. */
  roof(x, y, z, w, h, d, color, { turn = false, over = 0.06, wall = color } = {}) {
    const a = (turn ? d : w) / 2;
    const b = (turn ? w : d) / 2;
    const to = (u, e, v) => (turn ? [x + v, e, z - u] : [x + u, e, z + v]);
    const A = a + over;
    const B = b + over;
    const low = y - (over * h) / b;
    this.face([to(-A, low, B), to(A, low, B), to(A, y + h, 0), to(-A, y + h, 0)], color);
    this.face([to(A, low, -B), to(-A, low, -B), to(-A, y + h, 0), to(A, y + h, 0)], color);
    this.face([to(a, y, b), to(a, y, -b), to(a, y + h, 0)], wall);
    return this.face([to(-a, y, -b), to(-a, y, b), to(-a, y + h, 0)], wall);
  }
  /** Something round that stands on y. With a top of 0 it ends in a point. */
  tube(x, y, z, r, h, color, { sides = 10, top = r, rows = 1, cap = color, ...o } = {}) {
    const at = (i, q, e) => {
      const t = (i / sides) * 2 * Math.PI;
      return [x + Math.cos(t) * q, e, z - Math.sin(t) * q];
    };
    const a = 8 * (this.walls % 20);
    if (o.made === WINDOWS) this.walls += Math.ceil(sides / 8);
    for (let i = 0; i < sides; i++)
      this.face([at(i, r, y), at(i + 1, r, y), at(i + 1, top, y + h), at(i, top, y + h)], color, {
        ...o,
        uv: by(2, a + i, 0, a + i + 1, 0, a + i + 1, rows, a + i, rows),
      });
    const lid = Array.from({ length: sides }, (_, i) => at(i, top, y + h));
    return this.face(lid, cap, { made: o.made === WINDOWS ? MATTE : o.made });
  }
  /** A straight bar from a to b. */
  beam(a, b, thick, color, o) {
    const way = unit(sub(b, a));
    const u = unit(cross(Math.abs(way[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], way)).map(v => (v * thick) / 2);
    const v = unit(cross(way, u)).map(k => (k * thick) / 2);
    const ring = p => by(2, -1, -1, 1, -1, 1, 1, -1, 1).map(([i, j]) => p.map((k, n) => k + u[n] * i + v[n] * j));
    const A = ring(a);
    const B = ring(b);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      this.face([A[i], A[j], B[j], B[i]], color, o);
    }
    return this.face(B, color, o);
  }
  /** A ball with few corners, for the crown of a tree. */
  ball(x, y, z, r, h, color, o) {
    const rows = by(2, 0, 0, 0.82, 0.27, 0.98, 0.57, 0.6, 0.86, 0, 1);
    const at = (i, j) => {
      const t = ((i + (j % 2) / 2) / 7) * 2 * Math.PI;
      return [x + Math.cos(t) * rows[j][0] * r, y + rows[j][1] * h, z - Math.sin(t) * rows[j][0] * r];
    };
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 7; i++) {
        const k = j % 2;
        if (j < 3) this.face([at(i, j), at(i + 1, j), at(i + k, j + 1)], color, o);
        if (j > 0) this.face([at(i + 1, j), at(i + 1 + k, j + 1), at(i + k, j + 1)], color, o);
      }
    return this;
  }
  /** All of another shape, turned and moved. */
  put(other, x = 0, y = 0, z = 0, turn = 0) {
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    const first = this.points.length;
    for (const p of other.points) {
      const q = [...p];
      [q[0], q[1], q[2]] = [c * p[0] + s * p[2] + x, p[1] + y, c * p[2] - s * p[0] + z];
      [q[3], q[5]] = [c * p[3] + s * p[5], c * p[5] - s * p[3]];
      this.points.push(q);
    }
    for (const i of other.corners) this.corners.push(first + i);
    return this;
  }
  /** As the graphics card wants it: 32 bytes for each corner. */
  pack() {
    const bytes = new ArrayBuffer(this.points.length * 32);
    const f = new Float32Array(bytes);
    const small = new Int8Array(bytes);
    const whole = new Uint8Array(bytes);
    this.points.forEach((p, i) => {
      f.set(p.slice(0, 3), i * 8);
      for (let k = 0; k < 3; k++) small[i * 32 + 12 + k] = Math.round(p[3 + k] * 127);
      for (let k = 0; k < 3; k++) whole[i * 32 + 16 + k] = p[6 + k];
      for (let k = 0; k < 3; k++) whole[i * 32 + 20 + k] = p[9 + k];
      f[i * 8 + 6] = p[12];
      f[i * 8 + 7] = p[13];
    });
    return { bytes, index: new Uint32Array(this.corners) };
  }
}

// The town

const C = {
  stone: '#a3b6bc',
  coping: '#c6d3d6',
  wet: '#4f6a72',
  joint: '#5f7880',
  asphalt: '#5d6c72',
  paint: '#dfe7e6',
  walk: '#93a2a6',
  grass: '#6f9a70',
  sand: '#b3a98f',
  leaf: '#5d9266',
  leafdark: '#437a5c',
  wood: '#8a6d52',
  iron: '#3c4c54',
  steel: '#9aabb1',
  white: '#e9ebe4',
  black: '#22292d',
  red: '#b5382f',
  redlight: '#cf5a4a',
  reddark: '#8e2b25',
  amber: '#ffc24a',
  warm: '#ffd890',
  glass: '#1b2d36',
};

function tree(m, x, y, z, s, roll) {
  const c = mix(C.leaf, C.leafdark, roll());
  m.tube(x, y, z, 0.035 * s, 0.3 * s, C.wood, { sides: 5 });
  m.ball(x, y + 0.2 * s, z, 0.26 * s, 0.44 * s, c, { made: LEAF });
  m.ball(x + 0.09 * s, y + 0.42 * s, z + 0.05 * s, 0.18 * s, 0.32 * s, mix(c, '#a9c98a', 0.18), { made: LEAF });
}
const bush = (m, x, y, z, s) => m.ball(x, y, z, 0.13 * s, 0.17 * s, C.leafdark, { made: LEAF });
function bench(m, x, z, turn) {
  const b = new Shape(m.part).box(0, 0.06, 0, 0.26, 0.02, 0.08, C.wood).box(0, 0.08, -0.04, 0.26, 0.07, 0.015, C.wood);
  for (const s of [-0.1, 0.1]) b.box(s, 0, 0, 0.02, 0.06, 0.07, C.iron);
  m.put(b, x, 0.05, z, turn);
}
/** A round dish at a place, turned to somewhere. */
function dish(m, at, way, r, color) {
  const w = unit(way);
  const u = unit(cross([0, 1, 0], w));
  const v = cross(w, u);
  const rim = i => {
    const t = (i / 12) * 2 * Math.PI;
    return at.map((k, n) => k + w[n] * r * 0.42 + (u[n] * Math.cos(t) + v[n] * Math.sin(t)) * r);
  };
  for (let i = 0; i < 12; i++) {
    m.face([at, rim(i), rim(i + 1)], mix(color, C.white, 0.5));
    m.face([at, rim(i + 1), rim(i)], color);
  }
  const end = at.map((k, n) => k + w[n] * r * 0.9);
  m.beam(at, end, 0.02, C.iron);
}

/** A thin mast on a roof. Its tip is where the lamp of the building goes. */
function mast(m, x, y, z, h, c) {
  m.beam([x, y, z], [x, y + h, z], 0.022, c.edge).box(x, y, z, 0.07, 0.03, 0.07, c.dark);
  return [x, y + h, z];
}
/** Where things come in and go out. */
function door(m, x, z, c) {
  m.box(x, 0.03, z + 0.004, 0.28, 0.27, 0.02, C.warm, { made: LAMP });
  m.box(x, 0.31, z + 0.06, 0.38, 0.03, 0.16, c.dark);
}
/** A line of light up a wall. It runs as long as somebody works in there. */
const line = (m, x, y, z, h, c) => m.box(x, y, z, 0.05, h, 0.05, c.light, { made: STRIP, cell: [1, 0.11] });
const PANE = { cell: [0.155, 0.2] };

/** Four towers, so that a town of agents does not look like a row of boxes. */
const TOWERS = [
  /** Two steps, with ribs up the walls and a garden on the lower roof. */
  (m, high, roll, c) => {
    const step = high * 0.6;
    m.box(0, 0.08, 0, 1.06, 0.27, 1.06, c.dark, { cell: [0.2, 0.27], style: TALL });
    m.box(0, 0.35, 0, 0.98, step - 0.35, 0.98, c.wall, PANE);
    for (const t of [-0.49, -0.245, 0, 0.245, 0.49])
      for (const s of [-0.5, 0.5])
        m.box(t, 0.35, s, 0.035, step - 0.33, 0.035, c.edge).box(s, 0.35, t, 0.035, step - 0.33, 0.035, c.edge);
    m.box(0, step, 0, 1.08, 0.05, 1.08, c.edge, { top: C.grass });
    for (const [x, z] of by(2, 0.43, 0.43, -0.43, 0.43, 0.43, -0.43)) bush(m, x, step + 0.04, z, 1);
    m.box(0, step + 0.05, 0, 0.7, high - step - 0.05, 0.7, c.wall, PANE);
    m.box(0, high, 0, 0.78, 0.05, 0.78, c.edge).box(0, high + 0.05, 0, 0.36, 0.15, 0.36, c.dark);
    line(m, 0.5, 0.35, 0.5, step - 0.35, c);
    return mast(m, 0, high + 0.2, 0, 0.36, c);
  },
  /** Blocks on top of each other, each a little out of line, with light between them. */
  (m, high, roll, c) => {
    const many = high > 2 ? 4 : 3;
    const h = (high - 0.08) / many;
    for (let i = 0; i < many; i++) {
      const w = [1, 0.86, 0.94, 0.76][i];
      const [x, z] = i ? [(roll() - 0.5) * 0.18, (roll() - 0.5) * 0.18] : [0, 0];
      m.box(x, 0.08 + i * h, z, w, h - 0.06, w, c.wall, i ? PANE : { cell: [0.2, 0.28], style: TALL });
      m.box(x, 0.02 + (i + 1) * h, z, w - 0.14, 0.06, w - 0.14, C.warm, { made: LAMP });
      if (i) line(m, x + w / 2, 0.08 + i * h, z + w / 2, h - 0.06, c);
    }
    m.box(0, high, 0, 0.8, 0.04, 0.8, c.edge, { top: C.grass });
    for (const [x, z] of by(2, 0.26, 0.26, -0.26, 0.2, 0.22, -0.26)) bush(m, x, high + 0.03, z, 1.2);
    m.box(-0.16, high + 0.04, -0.16, 0.3, 0.16, 0.3, c.dark);
    return mast(m, -0.16, high + 0.2, -0.16, 0.36, c);
  },
  /** A slab with bands of glass, and the stairs as a tower of their own in front of it. */
  (m, high, roll, c) => {
    const slab = high * 0.88;
    m.box(0, 0.08, -0.18, 1.12, slab - 0.08, 0.6, c.wall, { cell: [0.24, 0.2], style: BAND });
    m.box(0, slab, -0.18, 1.16, 0.05, 0.64, c.edge).box(0.2, slab + 0.05, -0.18, 0.5, 0.1, 0.3, c.dark);
    m.box(-0.26, 0.08, 0.24, 0.34, high - 0.08, 0.36, c.dark, { cell: [0.17, 0.2], style: TALL });
    m.box(-0.26, high, 0.24, 0.4, 0.05, 0.42, c.edge);
    m.box(0.28, 0.08, 0.34, 0.66, high * 0.3, 0.5, c.wall, PANE);
    m.box(0.28, high * 0.3 + 0.08, 0.34, 0.7, 0.04, 0.54, c.edge, { top: C.grass });
    bush(m, 0.42, high * 0.3 + 0.11, 0.42, 1.1);
    bush(m, 0.14, high * 0.3 + 0.11, 0.3, 0.9);
    line(m, -0.08, 0.08, 0.42, high - 0.1, c);
    return mast(m, -0.26, high + 0.05, 0.24, 0.42, c);
  },
  /** A round one under a dome. */
  (m, high, roll, c) => {
    m.tube(0, 0.08, 0, 0.58, 0.27, c.dark, { sides: 16, made: WINDOWS, style: TALL, cap: c.edge });
    const rows = Math.round((high - 0.4) / 0.2);
    m.tube(0, 0.35, 0, 0.52, high - 0.4, c.wall, { sides: 16, rows, made: WINDOWS, style: BAND });
    for (let y = 0.35; y < high; y += 0.8) m.tube(0, y - 0.02, 0, 0.555, 0.045, c.edge, { sides: 16 });
    m.tube(0, high - 0.06, 0, 0.57, 0.06, c.edge, { sides: 16 });
    m.tube(0, high, 0, 0.36, 0.14, C.warm, { sides: 12, made: LAMP });
    m.tube(0, high + 0.12, 0, 0.42, 0.16, c.dark, { sides: 12, top: 0.1 });
    for (const a of [0.4, 2.5, 4.6]) line(m, Math.cos(a) * 0.53, 0.35, Math.sin(a) * 0.53, high - 0.42, c);
    return mast(m, 0, high + 0.26, 0, 0.32, c);
  },
];

/**
 * Each kind of building. It stands at 0 and has 1.5 in each direction. What it gives back is the
 * place of its lamp, and over that goes its name. `c` are its colors, all made from its own one.
 */
const BUILDINGS = {
  agent(m, { size }, roll, c, more) {
    m.box(0, 0.03, 0, 1.3, 0.05, 1.3, c.edge);
    return TOWERS[more.nth % 4](m, 1.1 + size * 0.56, roll, c);
  },

  /** A hall with a roof like a saw, and a chimney that smokes as long as something is made in there. */
  works(m, { size }, roll, c, more) {
    const h = 0.56 + size * 0.11;
    const [w, d, z] = [1.36, 0.94, 0.16];
    const y = h + 0.03;
    m.box(0, 0.03, z, w, h, d, c.wall, { cell: [0.17, h / 2], style: TALL });
    m.box(0, y * 0.5, z, w + 0.03, 0.05, d + 0.03, c.edge);
    for (let i = 0; i < 4; i++) {
      const a = -w / 2 + (i * w) / 4;
      const b = a + w / 4;
      const [low, high] = [1, -1].map(s => e => [e === 0 ? a : b, y + (e === 2 ? 0.27 : 0), z + (s * d) / 2]);
      const glass = { made: WINDOWS, style: TALL, uv: by(2, 0, 0, 6, 0, 6, 1, 0, 1) };
      m.face([low(1), high(1), high(2), low(2)], c.dark, glass);
      m.face([low(0), low(2), high(2), high(0)], c.edge);
      m.face([low(0), low(1), low(2)], c.wall);
      m.face([high(1), high(0), high(2)], c.wall);
    }
    const top = h + 1.05;
    m.tube(0.44, 0.03, -0.5, 0.11, top, mix(c.wall, '#d9c8b0', 0.3), { top: 0.07, cap: C.black });
    for (const k of [0.84, 0.94]) m.tube(0.44, top * k, -0.5, 0.083, 0.06, C.red, { top: 0.081 });
    m.tube(0.14, 0.03, -0.5, 0.15, h + 0.35, c.edge, { sides: 12 });
    m.tube(0.14, h + 0.38, -0.5, 0.15, 0.08, c.edge, { sides: 12, top: 0.03 });
    m.beam([0.14, h + 0.2, -0.5], [0.44, h + 0.2, -0.5], 0.05, C.steel);
    door(m, -0.34, z + d / 2, c);
    for (const [i, color] of [C.wood, C.amber, c.base].entries())
      m.box(0.16 + i * 0.17, 0.03, z + d / 2 + 0.1, 0.13, 0.08 + roll() * 0.1, 0.12, color);
    more.smoke = [0.44, top + 0.05, -0.5];
    return [0, y + 0.34, z];
  },

  /** A warehouse with tanks, and boxes in the yard. */
  store(m, { size }, roll, c) {
    const h = 0.5 + size * 0.09;
    m.box(0, 0.03, 0.34, 1.34, h, 0.62, c.wall, { cell: [0.19, h / 2], style: BAND });
    m.roof(0, h + 0.03, 0.34, 1.34, 0.2, 0.62, c.dark, { wall: c.wall });
    for (const x of [-0.4, 0, 0.4]) m.box(x, h + 0.19, 0.34, 0.13, 0.1, 0.2, c.edge);
    door(m, 0.3, 0.65, c);
    let tip = null;
    for (const [x, z, r, t] of by(4, -0.38, -0.36, 0.3, 0.5, 0.32, -0.42, 0.25, 0.26)) {
      const e = h + t + size * 0.08;
      m.tube(x, 0.03, z, r, e, mix(c.edge, c.wall, 0.35), { sides: 18 });
      m.tube(x, 0.03 + e, z, r, 0.08, c.edge, { sides: 18, top: 0.05 });
      for (const k of [0.3, 0.62]) m.tube(x, e * k, z, r + 0.008, 0.03, c.wall, { sides: 18 });
      m.tube(x, e - 0.02, z, r + 0.05, 0.03, C.steel, { sides: 18 });
      for (let y = 0.1; y < e; y += 0.08) m.box(x + r + 0.02, y, z, 0.02, 0.015, 0.09, C.iron);
      tip ??= [x, e + 0.14, z];
    }
    m.beam([-0.1, 0.24, -0.38], [0.1, 0.24, -0.42], 0.05, C.steel);
    m.beam([-0.38, 0.3, -0.06], [-0.38, 0.3, 0.05], 0.06, C.steel);
    for (const [i, color] of [c.base, '#d99a45', '#dcdcd2', '#587d92', '#b2523c'].slice(0, size).entries())
      m.box(0.66, 0.03 + (i % 2) * 0.13, -0.5 + (i >> 1) * 0.22, 0.16, 0.12, 0.2, color);
    return tip;
  },

  /** A mast for everything that is connected from outside. */
  outside(m, { size }, roll, c) {
    const top = 1.7 + size * 0.32;
    const low = 0.4;
    m.box(-0.08, 0.03, 0.12, 0.92, 0.33, 0.78, c.wall, { cell: [0.18, 0.33], style: TALL });
    m.box(-0.08, 0.36, 0.12, 0.98, 0.05, 0.84, c.edge);
    m.box(0.58, 0.03, -0.3, 0.26, 0.18, 0.4, c.wall, { top: c.edge });
    m.box(-0.5, 0.03, -0.52, 0.34, 0.16, 0.22, c.wall);
    /** One of its four legs, at some height. */
    const at = (i, y) => {
      const [a, b] = by(2, 1, 1, 1, -1, -1, -1, -1, 1)[i % 4];
      const k = between(0.25, 0.035, (y - low) / (top - low));
      return [a * k - 0.05, y, b * k + 0.05];
    };
    let y = low;
    for (let n = 0; y < top - 0.12; n++) {
      const e = Math.min(top, y + between(0.34, 0.16, (y - low) / (top - low)));
      const paint = n % 2 ? C.white : C.redlight;
      for (let i = 0; i < 4; i++) {
        m.beam(at(i, y), at(i, e), 0.032, paint);
        m.beam(at(i, e), at(i + 1, e), 0.02, paint);
        m.beam(at(i, y), at(i + 1, e), 0.014, C.steel);
      }
      y = e;
    }
    dish(m, [0.1, top * 0.62, 0.17], [0.8, 0.25, 0.7], 0.19, c.edge);
    dish(m, [-0.14, top * 0.46, 0.2], [-0.5, 0.3, 1], 0.14, c.edge);
    dish(m, [-0.38, 0.5, 0.3], [0.3, 1, 0.8], 0.17, c.edge);
    return mast(m, -0.05, y, 0.05, 0.16, c);
  },

  /** A house with a garden. */
  people(m, { size }, roll, c) {
    const h = 0.42 + size * 0.07;
    const wall = mix('#e2d6c4', c.base, 0.12);
    const pane = { cell: [0.2, 0.22] };
    m.box(-0.08, 0.03, -0.1, 0.92, h, 0.66, wall, pane);
    m.roof(-0.08, h + 0.03, -0.1, 0.92, 0.36, 0.66, c.roof, { wall });
    m.box(0.26, 0.03, 0.26, 0.38, h - 0.04, 0.34, wall, pane);
    m.roof(0.26, h - 0.01, 0.26, 0.38, 0.2, 0.34, c.roof, { turn: true, wall });
    m.box(-0.34, h + 0.1, -0.2, 0.13, 0.42, 0.13, mix(c.base, '#5c3a30', 0.4));
    m.box(-0.34, h + 0.52, -0.2, 0.16, 0.03, 0.16, C.coping);
    m.box(-0.2, 0.03, 0.235, 0.14, 0.22, 0.02, C.warm, { made: LAMP });
    m.box(-0.2, 0.27, 0.28, 0.26, 0.025, 0.14, c.roof);
    m.box(-0.2, 0.032, 0.52, 0.13, 0.008, 0.56, C.sand, { made: GROUND });
    for (const s of [-1, 1]) m.box(s * 0.72, 0.03, 0, 0.07, 0.13, 1.36, C.leafdark, { made: LEAF });
    for (const [x, z, w] of by(3, -0.5, 0.7, 0.36, 0.3, 0.7, 0.78, 0, -0.7, 1.5))
      m.box(x, 0.03, z, w, 0.13, 0.07, C.leafdark, { made: LEAF });
    tree(m, -0.52, 0.03, 0.44, 1.05, roll);
    tree(m, 0.5, 0.03, -0.5, 1.2, roll);
    bench(m, 0.14, 0.56, 0.2);
    return [-0.34, h + 0.62, -0.2];
  },
};
const colors = base => ({
  base,
  wall: mix(base, '#8fa5ad', 0.34),
  dark: mix(base, '#22343d', 0.62),
  edge: mix(base, '#dfe8e8', 0.66),
  light: mix(base, '#8ff4ff', 0.5),
  roof: mix(base, '#7c3226', 0.35),
});

/** Where nothing stands there is a small park. */
function park(m, roll) {
  m.box(0, 0.03, 0, 1.56, 0.012, 1.56, C.grass, { made: GROUND });
  if (roll() < 0.5) {
    m.tube(0.1, 0.035, 0.05, 0.44, 0.03, C.coping, { sides: 14 });
    m.tube(0.1, 0.05, 0.05, 0.38, 0.018, '#2d5a66', { sides: 14 });
    m.tube(0.1, 0.06, 0.05, 0.09, 0.12, C.coping, { sides: 8 });
    m.tube(0.1, 0.18, 0.05, 0.16, 0.03, C.coping, { sides: 8, top: 0.2 });
  } else {
    m.box(0, 0.042, 0, 0.14, 0.006, 1.5, C.sand, { made: GROUND });
    m.box(0, 0.042, 0, 1.5, 0.006, 0.14, C.sand, { made: GROUND });
    m.tube(0, 0.042, 0, 0.26, 0.01, C.sand, { sides: 12 });
  }
  const near = () => (roll() - 0.5) * 0.12;
  for (const [x, z] of by(2, -0.56, -0.5, -0.58, 0.14, -0.48, 0.58, 0.58, -0.56, 0.6, 0.5, 0.14, -0.6))
    tree(m, x + near(), 0.035, z + near(), 0.8 + roll() * 0.6, roll);
  bench(m, -0.3, -0.34, 0.8);
  bench(m, 0.4, 0.62, Math.PI);
}

/** The island: its quay, the streets with their lamps, and the pier with the gate. */
function ground(m, { X, Y, rx, ry, gate }) {
  const lamps = [];
  const lamp = (x, z, turn) => {
    const s = new Shape();
    s.box(0, 0, 0, 0.05, 0.04, 0.05, C.iron).beam([0, 0.04, 0], [0, 0.5, 0], 0.02, C.iron);
    s.beam([0, 0.5, 0], [0.1, 0.53, 0], 0.018, C.iron).box(0.11, 0.5, 0, 0.07, 0.022, 0.045, C.warm, { made: LAMP });
    m.put(s, x, 0.035, z, turn);
    lamps.push([x + Math.cos(turn) * 0.11, 0.53, z - Math.sin(turn) * 0.11]);
  };
  const quay = (x0, x1, z0, z1) => {
    const [x, z, w, d] = [(x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0];
    m.box(x, SEA - 0.5, z, w, 0.62, d, C.wet, { made: GROUND });
    m.box(x, SEA + 0.1, z, w - 0.004, -SEA - 0.1, d - 0.004, C.stone, { made: GROUND, top: C.asphalt });
    for (const s of [-1, 1]) {
      for (let t = x0 + 0.4; t < x1; t += 0.4) m.box(t, SEA + 0.1, z + (s * d) / 2, 0.014, -SEA - 0.16, 0.012, C.joint);
      for (let t = z0 + 0.4; t < z1; t += 0.4) m.box(x + (s * w) / 2, SEA + 0.1, t, 0.012, -SEA - 0.16, 0.014, C.joint);
      for (let t = x0 + 0.8; t < x1 - 0.3; t += 1.6)
        m.box(t, SEA + 0.06, z + s * (d / 2 + 0.03), 0.09, 0.26, 0.05, C.black);
      for (let t = z0 + 0.8; t < z1 - 0.3; t += 1.6)
        m.box(x + s * (w / 2 + 0.03), SEA + 0.06, t, 0.05, 0.26, 0.09, C.black);
      m.box(x, -0.05, z + s * (d / 2 - 0.035), w + 0.04, 0.085, 0.11, C.coping);
      m.box(x + s * (w / 2 - 0.035), -0.05, z, 0.11, 0.085, d + 0.04, C.coping);
    }
  };
  quay(gate.x0, gate.x1, gate.z - 1.7, gate.z + 1.7);
  quay(0, X, 0, Y);
  m.box(X, -0.04, gate.z, 0.24, 0.042, 3.1, C.asphalt, { made: GROUND });

  // The blocks between the streets, with a walk and lamps around each
  const flat = (x0, x1, z0, z1, color, y = 0.005) => {
    const corners = by(2, x0, z1, x1, z1, x1, z0, x0, z0).map(([x, z]) => [x, y, z]);
    m.face(corners, color, { made: GROUND });
  };
  const lots = (a, b) => {
    const n = Math.max(1, Math.round((b - a) / 1.7));
    return Array.from({ length: n }, (_, k) => a + ((b - a) * (k + 0.5)) / n);
  };
  for (let i = 0; i + 1 < rx.length; i++)
    for (let j = 0; j + 1 < ry.length; j++) {
      const [x0, x1, z0, z1] = [rx[i] + 0.25, rx[i + 1] - 0.25, ry[j] + 0.25, ry[j + 1] - 0.25];
      m.box((x0 + x1) / 2, 0, (z0 + z1) / 2, x1 - x0, 0.035, z1 - z0, C.coping, { top: C.walk });
      for (const x of lots(x0, x1)) {
        lamp(x - 0.4, z0 + 0.04, Math.PI / 2);
        lamp(x + 0.4, z1 - 0.04, -Math.PI / 2);
      }
      for (const z of lots(z0, z1)) {
        lamp(x0 + 0.04, z + 0.4, Math.PI);
        lamp(x1 - 0.04, z - 0.4, 0);
      }
    }
  const stripes = (x, z, along) => {
    for (const t of [-0.18, -0.06, 0.06, 0.18])
      if (along) flat(x - 0.05, x + 0.05, z + t - 0.032, z + t + 0.032, C.paint, 0.007);
      else flat(x + t - 0.032, x + t + 0.032, z - 0.05, z + 0.05, C.paint, 0.007);
  };
  for (const x of rx)
    for (const z of ry) {
      if (x + 0.5 < X) stripes(x + 0.34, z, true);
      if (x > 0.5) stripes(x - 0.34, z, true);
      if (z + 0.5 < Y) stripes(x, z + 0.34, false);
      if (z > 0.5) stripes(x, z - 0.34, false);
    }
  const free = (t, list) => list.every(r => Math.abs(t - r) > 0.46);
  for (let t = 0.2; t < X; t += 0.26)
    if (free(t, rx)) for (const z of ry) flat(t - 0.06, t + 0.06, z - 0.011, z + 0.011, C.paint);
  for (let t = 0.2; t < Y; t += 0.26)
    if (free(t, ry)) for (const x of rx) flat(x - 0.011, x + 0.011, t - 0.06, t + 0.06, C.paint);
  for (let t = X - 0.3; t < gate.x1 - 0.7; t += 0.26) flat(t - 0.06, t + 0.06, gate.z - 0.011, gate.z + 0.011, C.paint);
  return lamps;
}

/** Five signs for the beam of the gate, made of bars: where each is, how wide and how high. */
const SIGNS = [
  by(4, 0, 0.06, 0.05, 0.24, 0, 0.06, 0.2, 0.05),
  by(4, 0, 0.24, 0.22, 0.05, -0.085, 0.07, 0.05, 0.2, 0.085, 0.07, 0.05, 0.2),
  by(4, 0, 0.07, 0.22, 0.05, 0, 0.16, 0.13, 0.05, 0, 0.25, 0.05, 0.05),
  by(4, -0.08, 0.07, 0.05, 0.22, 0.03, 0.16, 0.17, 0.05, 0.085, 0.07, 0.05, 0.22),
  by(4, 0, 0.07, 0.05, 0.13, 0, 0.24, 0.05, 0.05, -0.085, 0.15, 0.05, 0.05, 0.085, 0.15, 0.05, 0.05),
];
/** The gate to the other worlds: two towers, a beam with five signs, and a lamp over each. */
function portal(m, { x1, z }) {
  const x = x1 - 0.4;
  const bulbs = [];
  for (const s of [-1, 1]) {
    const t = z + s * 1.36;
    m.box(x, SEA - 0.3, t, 0.66, 2.62, 0.6, C.stone, { made: GROUND, thin: 0.06 });
    for (let y = SEA + 0.1; y < 2.1; y += 0.34)
      m.box(x, y, t, 0.668 - (y + 0.7) * 0.014, 0.014, 0.608 - (y + 0.7) * 0.014, C.joint);
    for (let y = 0.1; y < 2.1; y += 0.12) m.box(x + 0.335 - y * 0.009, y, t + s * 0.12, 0.02, 0.018, 0.13, C.iron);
    m.box(x, 2.16, t, 0.76, 0.09, 0.7, C.coping);
    m.box(x, 2.25, t, 0.46, 0.26, 0.44, C.stone, { cell: [0.15, 0.26], style: TALL });
    m.box(x, 2.51, t, 0.56, 0.05, 0.54, C.coping);
    m.tube(x, 2.56, t, 0.07, 0.12, s < 0 ? '#ff5d4a' : '#45e08a', { sides: 8, made: SIGNAL });
  }
  m.box(x, 1.47, z, 0.42, 0.04, 2.2, C.coping);
  m.box(x, 1.5, z, 0.36, 0.5, 2.2, C.stone, { made: GROUND });
  m.box(x, 2, z, 0.44, 0.05, 2.2, C.coping);
  const sign = (bars, at, side) => {
    const s = new Shape();
    s.box(0, 0, 0, 0.36, 0.36, 0.03, C.coping).box(0, 0.02, 0.008, 0.32, 0.32, 0.03, '#0c171d');
    for (const [a, b, w, h] of bars) s.box(a, b, 0.022, w, h, 0.012, C.amber, { made: SIGNAL });
    m.put(s, x + side * 0.185, 1.57, at, (side * Math.PI) / 2);
  };
  SIGNS.forEach((bars, i) => {
    const at = z - (i - 2) * 0.43;
    sign(bars, at, 1);
    sign(SIGNS[4 - i], at, -1);
    m.box(x, 2.04, at, 0.03, 0.07, 0.03, C.iron).ball(x, 2.09, at, 0.05, 0.1, C.amber, { made: SIGNAL });
    bulbs.push([x, 2.14, at]);
  });
  return { bulbs, x };
}
/** One leaf of the gate. It hangs at 0 and is 1.05 wide. */
function leaf(side) {
  const m = new Shape();
  const [w, low, h] = [1.05, SEA - 0.1, 1.46 - SEA + 0.1];
  const slab = (a, b, y, e, t, c) => m.box(0, y, (side * (a + b)) / 2, t, e, b - a, c);
  slab(0, w, low, h, 0.07, C.red);
  for (let i = 1; i < 8; i++) slab((i * w) / 8 - 0.006, (i * w) / 8 + 0.006, low, h - 0.01, 0.078, C.reddark);
  for (const k of [0.04, 0.34, 0.64, 0.92]) slab(0, w, low + k * h, 0.06, 0.1, C.redlight);
  slab(0, 0.05, low, h, 0.105, C.redlight);
  slab(w - 0.05, w, low, h, 0.105, C.redlight);
  return m;
}
/** A truck, and its load: that one has the color of the building it comes from. */
function truck() {
  const m = new Shape().box(0, 0.03, 0, 0.4, 0.035, 0.13, C.iron);
  for (const [x, z] of by(2, -0.13, -0.06, -0.13, 0.06, 0.13, -0.06, 0.13, 0.06))
    m.box(x, 0, z, 0.07, 0.06, 0.03, C.black);
  m.box(0.15, 0.05, 0, 0.1, 0.13, 0.14, C.white).box(0.168, 0.11, 0, 0.08, 0.05, 0.132, C.glass);
  for (const z of [-0.045, 0.045]) {
    m.box(0.202, 0.06, z, 0.01, 0.022, 0.03, '#fff3cf', { made: SIGNAL });
    m.box(-0.202, 0.045, z, 0.01, 0.018, 0.03, '#ff4a36', { made: LAMP });
  }
  return m;
}
function load() {
  const m = new Shape().box(-0.05, 0.065, 0, 0.27, 0.13, 0.14, '#ffffff');
  for (const x of [-0.14, -0.05, 0.04]) m.box(x, 0.064, 0, 0.012, 0.134, 0.145, '#d8d8d8');
  return m;
}
/** A boat at the quay, with a mast or with a cabin. */
function boat(sails) {
  const m = new Shape();
  const side = by(2, 0.42, 0, 0.24, 0.1, -0.1, 0.13, -0.36, 0.1, -0.36, -0.1, -0.1, -0.13, 0.24, -0.1);
  const [low, high] = by(2, 0.74, -0.06, 1, 0.1).map(([k, y]) => side.map(([x, z]) => [x * k, y, z * k]));
  high.forEach((p, i) => {
    const j = (i + 1) % high.length;
    m.face([low[j], low[i], p, high[j]], sails ? C.white : C.red);
  });
  m.face([...high].reverse(), C.wood);
  if (sails) {
    m.beam([0.04, 0.08, 0], [0.04, 0.95, 0], 0.016, C.white).beam([0.04, 0.2, 0], [-0.3, 0.2, 0], 0.014, C.white);
    return m.box(-0.13, 0.205, 0, 0.3, 0.035, 0.035, '#d9cdb4');
  }
  m.box(-0.08, 0.1, 0, 0.2, 0.12, 0.13, C.white, { cell: [0.1, 0.12], style: TALL });
  return m.box(-0.08, 0.22, 0, 0.24, 0.015, 0.16, C.red);
}

// What the graphics card does

const TOP = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DShadow;
`;
const NOISE = `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
/** From 1 at a down to 0 at b. */
float fall(float a, float b, float x) { return 1. - smoothstep(a, b, x); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
`;
/** Everything solid. uState has for each building: how many windows are lit, how dark it is, pointed at, at work. */
const SOLID_V = `${TOP}
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec4 aColor;
layout(location=3) in vec4 aKind;
layout(location=4) in vec2 aUv;
layout(location=5) in vec4 iPlace;
layout(location=6) in vec4 iTint;
uniform mat4 uView;
uniform vec4 uState[${MOST}];
uniform float uTime, uMirror;
out vec3 vPos;
out vec3 vNormal;
out vec3 vColor;
out vec2 vUv;
flat out vec4 vKind;
flat out vec4 vState;
void main() {
  vec3 p = aPos * iTint.w;
  if (aKind.x == ${LEAF}.) p.xz += vec2(sin(uTime * 1.1 + p.x * 3. + p.z), cos(uTime * .9 + p.z * 3.)) * p.y * .02;
  float c = cos(iPlace.w), s = sin(iPlace.w);
  p = vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x) + iPlace.xyz;
  vNormal = vec3(c * aNormal.x + s * aNormal.z, aNormal.y, c * aNormal.z - s * aNormal.x);
  vPos = p;
  vColor = pow(aColor.rgb * iTint.rgb, vec3(2.2));
  vKind = aKind;
  vState = uState[int(aKind.y)];
  vUv = aUv;
  if (uMirror > .5) p.y = ${(2 * SEA).toFixed(3)} - p.y;
  gl_Position = uView * vec4(p, 1.);
}`;
const SOLID_F = `${TOP}
in vec3 vPos;
in vec3 vNormal;
in vec3 vColor;
in vec2 vUv;
flat in vec4 vKind;
flat in vec4 vState;
uniform vec3 uEye, uSun, uSunColor, uAmbient, uGround, uSky, uFog;
uniform vec4 uLit;
uniform mat4 uShade;
uniform sampler2DShadow uShadow;
uniform sampler2D uLights;
uniform float uTime, uMirror, uNight, uSoft, uFar, uLooks;
${NOISE}
out vec4 oColor;
const vec2 PLACES[4] = vec2[4](vec2(-.125, -.375), vec2(.375, -.125), vec2(-.375, .125), vec2(.125, .375));
float shadow(vec3 p, vec3 n) {
  vec3 c = (uShade * vec4(p + n * .02, 1.)).xyz * .5 + .5;
  if (min(c.x, c.y) < 0. || max(max(c.x, c.y), c.z) > 1.) return 1.;
  if (uSoft < .5) return texture(uShadow, vec3(c.xy, c.z - .0008));
  float s = 0.;
  for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++) s += texture(uShadow, vec3(c.xy + (vec2(i, j) - 1.5) / 1900., c.z - .001));
  return s / 16.;
}
void main() {
  if (uMirror > .5 && vPos.y < ${SEA}) discard;
  vec3 n = normalize(vNormal), a = vColor, glow = vec3(0);
  float m = vKind.x, h = vPos.y, lit = vState.x, live = 1. - vState.y;
  if (m == ${WINDOWS}.) {
    // One cell of uv is one window, and each of them knows by itself when its light goes on. From
    // afar it is hardly wider than a pixel, so each pixel looks at four places. In the water one is enough.
    int looks = uMirror > .5 ? 1 : int(uLooks);
    float part = 1. / float(looks);
    vec4 edge = vKind.z < .5 ? vec4(.22, .78, .24, .8) : vKind.z < 1.5 ? vec4(.03, .97, .3, .84) : vec4(.1, .9, .05, .95);
    vec2 dx = dFdx(vUv), dy = dFdy(vUv), px = fwidth(vUv) * (looks > 1 ? .4 : .75) + 1e-4;
    vec3 back = reflect(normalize(vPos - uEye), n), wall = a;
    vec3 glass = mix(vec3(.03, .05, .065), uSky * (.5 + .5 * max(back.y, 0.)), mix(.55, .1, uNight));
    a = vec3(0);
    for (int i = 0; i < looks; i++) {
      vec2 uv = looks > 1 ? vUv + dx * PLACES[i].x + dy * PLACES[i].y : vUv, w = fract(uv), id = floor(uv);
      vec2 low = smoothstep(edge.xz - px, edge.xz + px, w), high = 1. - smoothstep(edge.yw - px, edge.yw + px, w);
      float in_ = low.x * low.y * high.x * high.y, r = hash(id * 1.37 + vKind.y * .731), on = step(r, lit), kind = fract(r * 17.3);
      vec3 warm = mix(vec3(1., .6, .22), vec3(1., .83, .55), kind);
      // Where somebody works there are screens, and a screen is never quite still.
      if (kind > .84) warm = vec3(.45, .9, .95) * (1. - .25 * vState.w * step(.5, hash(id + floor(uTime * 3. + r * 9.))));
      a += mix(wall, mix(glass, warm * .62, on * (1. - uNight)), in_) * part;
      glow += warm * in_ * on * mix(.12, .5 + .7 * fract(r * 41.), uNight) * part;
    }
  } else if (m == ${LAMP}.) glow = a * mix(.25, 2.6, uNight) * (vKind.y > .5 ? smoothstep(0., .2, lit) * live : 1.);
  else if (m == ${SIGNAL}.) glow = a * 2.6;
  else if (m == ${GROUND}.) a *= .88 + .24 * (noise(vPos.xz * 9.) * .5 + noise(vPos.xz * 31.) * .5);
  else if (m == ${LEAF}.) a *= .8 + .45 * noise(vPos.xz * 7. + h * 5.);
  else if (m == ${STRIP}.) {
    // A line of light that runs up the wall as long as there is work.
    float run = fract(floor(vUv.y) / 9. - uTime * .55), y = fract(vUv.y), e = fwidth(vUv.y) * .6 + 1e-4;
    float dot_ = smoothstep(.18 - e, .18 + e, y) * fall(.82 - e, .82 + e, y);
    glow = a * dot_ * mix(.1, .12 + 2.4 * smoothstep(.45, 1., run), vState.w) * live * mix(.5, 1., uNight);
  }
  // What stops with something else loses its color, not only its light.
  a = mix(mix(vec3(dot(a, vec3(.3, .6, .1))), a, .25) * .42, a, live) * (1. + .3 * vState.z);
  float ndl = max(dot(n, uSun), 0.), sh = ndl > 0. ? shadow(vPos, n) : 0.;
  float ao = n.y > .5 ? 1. : mix(.62, 1., smoothstep(-.05, .8, h));
  vec3 l = texture(uLights, (vPos.xz + n.xz * .12 - uLit.xy) / uLit.zw).rgb * exp(-max(h - .35, 0.) * 2.1);
  vec3 c = a * (uSunColor * ndl * sh + mix(uGround, uAmbient, n.y * .5 + .5) * ao + l) + glow;
  c = mix(c, uFog, smoothstep(uFar, uFar * 3., length(vPos - uEye)));
  oColor = vec4(c, 1.);
}`;
/** The same things seen from the sun: only how far away they are counts. */
const DEPTH_F = `${TOP}
void main() {}`;

/** The water: what stands above it, upside down and broken by the waves, and long thin strokes. */
const WATER_V = `${TOP}
layout(location=0) in vec3 aPos;
uniform mat4 uView;
out vec3 vPos;
void main() { vPos = aPos; gl_Position = uView * vec4(aPos, 1.); }`;
const WATER_F = `${TOP}
in vec3 vPos;
uniform vec3 uEye, uDeep, uWater, uFog, uSky, uSunColor, uAmbient;
uniform vec4 uLit;
uniform vec2 uScreen;
uniform sampler2D uMirrorMap, uLights;
uniform float uTime, uReal, uFar, uNight;
${NOISE}
out vec4 oColor;
void main() {
  vec3 v = uEye - vPos;
  float d = length(v);
  v /= d;
  vec2 to = normalize(-v.xz), side = vec2(-to.y, to.x), p = vPos.xz;
  vec2 q = vec2(dot(p, side), dot(p, to)) * 3.4;
  float w1 = noise(q * vec2(.55, 1.5) + uTime * vec2(.13, .22)), w2 = noise(q * vec2(1.3, 4.1) + uTime * vec2(-.21, .34));
  float w = (w1 - .5) * .65 + (w2 - .5) * .5;
  vec3 r = vec3(0);
  if (uReal > .5) {
    vec2 uv = gl_FragCoord.xy / uScreen;
    for (int i = 0; i < 6; i++) {
      float j = noise(q * vec2(.9, 5.5) + vec2(float(i) * 7.3, uTime * .5)) - .5;
      r += texture(uMirrorMap, uv + vec2(w * .25 + j * .5, ((float(i) + .5) / 6. - .35) * .9 + w) * vec2(.006, .022)).rgb;
    }
    r /= 6.;
  } else r = uSky * mix(.5, .22, uNight);
  float f = .2 + .8 * pow(1. - max(v.y, 0.), 2.4);
  vec3 c = mix(uDeep, uWater, clamp(w * .8 + .5, 0., 1.) * .6 + .1);
  c = mix(c, r, clamp(f * 1.1 + .16, 0., .9));
  vec2 cell = vec2(q.x * .36, q.y * 1.15), id = floor(cell), at = fract(cell) - .5;
  float r0 = hash(id), wide = .18 + .24 * hash(id + 7.), live = .5 + .5 * sin(uTime * (.35 + r0 * .5) + r0 * 40.);
  float line = fall(.5, 1., length(vec2((at.x - (r0 - .5) * .4) / wide, (at.y - (hash(id + 3.) - .5) * .5) / .07)));
  // Far away they would be thinner than a point, so there are none.
  line *= step(.6, r0) * live * fall(.12, .2, fwidth(q.y));
  c += (uAmbient * .5 + uSunColor * .09) * line * .55;
  c += texture(uLights, (p - uLit.xy) / uLit.zw).rgb * (.05 + .28 * smoothstep(.45, .8, w1)) * uWater * 2.;
  c = mix(c, uFog, smoothstep(uFar, uFar * 3., d));
  oColor = vec4(c, 1.);
}`;

/** Light on the ground, drawn from straight above: round under a lamp, a cone in front of a truck. */
const LIGHT_V = `${TOP}
layout(location=0) in vec4 iAt;
layout(location=1) in vec4 iColor;
uniform vec4 uLit;
out vec2 vAt;
out vec4 vColor;
void main() {
  vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1., p = q * iAt.z;
  float c = cos(iAt.w), s = sin(iAt.w), x = (q.x + .92) * iAt.z, y = q.y * iAt.z * .6;
  vAt = q;
  vColor = iColor;
  if (iColor.w > .5) p = vec2(c * x + s * y, c * y - s * x);
  gl_Position = vec4((iAt.xy + p - uLit.xy) / uLit.zw * 2. - 1., 0., 1.);
}`;
const LIGHT_F = `${TOP}
${NOISE}
in vec2 vAt;
in vec4 vColor;
out vec4 oColor;
void main() {
  float x = vAt.x * .5 + .5, k = pow(max(1. - length(vAt), 0.), 1.7);
  if (vColor.w > .5) k = fall(0., 1., abs(vAt.y) / (.14 + x * .8)) * fall(.1, 1., x) * smoothstep(-.02, .08, x) * 1.5;
  oColor = vec4(vColor.rgb * k, 1.);
}`;
/** What only glows, always turned to whoever looks. 0 a halo, 1 a lamp, 2 a ring that grows, 3 smoke. */
const GLOW_V = `${TOP}
layout(location=0) in vec4 iAt;
layout(location=1) in vec4 iColor;
uniform mat4 uView;
uniform vec3 uRight, uUp;
uniform float uMirror;
out vec2 vAt;
flat out vec4 vColor;
void main() {
  vAt = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
  vColor = iColor;
  vec3 p = iAt.xyz + (uRight * vAt.x + uUp * vAt.y) * iAt.w;
  if (uMirror > .5) p.y = ${(2 * SEA).toFixed(3)} - p.y;
  gl_Position = uView * vec4(p, 1.);
}`;
const GLOW_F = `${TOP}
${NOISE}
in vec2 vAt;
flat in vec4 vColor;
out vec4 oColor;
void main() {
  float d = length(vAt), s = vColor.w;
  float k = s < .5 ? pow(max(1. - d, 0.), 2.4) : s < 1.5 ? fall(.72, 1., d) : s < 2.5 ? fall(0., .1, abs(d - .88)) : pow(max(1. - d, 0.), 1.2);
  oColor = vec4(vColor.rgb * k, 0.);
}`;
/** Lines along the streets, from one building to the others that stand on it. */
const WAY_V = `${TOP}
layout(location=0) in vec3 aPos;
layout(location=1) in vec4 aColor;
layout(location=2) in vec2 aAlong;
uniform mat4 uView;
out vec4 vColor;
out vec2 vAlong;
void main() { vColor = aColor; vAlong = aAlong; gl_Position = uView * vec4(aPos, 1.); }`;
const WAY_F = `${TOP}
${NOISE}
in vec4 vColor;
in vec2 vAlong;
uniform float uTime;
out vec4 oColor;
void main() {
  float run = smoothstep(.15, .5, abs(fract(vAlong.x * 2.2 - uTime * .9) - .5)), edge = fall(.55, 1., abs(vAlong.y));
  oColor = vec4(vColor.rgb * vColor.a * edge * (.3 + .9 * run), 0.);
}`;

/** One triangle over everything, for what is done with a whole picture. */
const PLATE_V = `${TOP}
out vec2 vUv;
void main() { vUv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(vUv * 2. - 1., 0., 1.); }`;
const COPY_F = `${TOP}
in vec2 vUv;
uniform sampler2D uMap;
uniform vec2 uStep;
uniform float uCut;
out vec4 oColor;
void main() {
  vec3 c = vec3(0);
  for (int i = 0; i < 4; i++) c += max(texture(uMap, vUv + (vec2(i & 1, i >> 1) - .5) * uStep).rgb - uCut, 0.);
  oColor = vec4(c * .25, 1.);
}`;
const BLUR_F = `${TOP}
in vec2 vUv;
uniform sampler2D uMap;
uniform vec2 uStep;
out vec4 oColor;
void main() {
  vec3 c = texture(uMap, vUv).rgb * .227;
  c += (texture(uMap, vUv + uStep * 1.385).rgb + texture(uMap, vUv - uStep * 1.385).rgb) * .316;
  c += (texture(uMap, vUv + uStep * 3.231).rgb + texture(uMap, vUv - uStep * 3.231).rgb) * .0703;
  oColor = vec4(c, 1.);
}`;
/** The finished picture: the glow of the lamps over it, and the light brought into what a screen can show. */
const LAST_F = `${TOP}
in vec2 vUv;
uniform sampler2D uMap, uGlow1, uGlow2;
uniform float uNight, uTime;
${NOISE}
out vec4 oColor;
void main() {
  vec3 c = texture(uMap, vUv).rgb + texture(uGlow1, vUv).rgb * .3 + texture(uGlow2, vUv).rgb * .36;
  c = c * (1. + c * .12) / (1. + c * .62);
  c = mix(vec3(dot(c, vec3(.3, .6, .1))), c, 1.12);
  c = pow(max(c, 0.), vec3(1. / 2.2));
  vec2 o = vUv - .5;
  c *= 1. - dot(o, o) * mix(.14, .5, uNight);
  c += (hash(vUv * 917. + fract(uTime)) - .5) / 255.;
  oColor = vec4(c, 1.);
}`;
const PROGRAMS = {
  solid: [SOLID_V, SOLID_F],
  depth: [SOLID_V, DEPTH_F],
  water: [WATER_V, WATER_F],
  light: [LIGHT_V, LIGHT_F],
  glow: [GLOW_V, GLOW_F],
  way: [WAY_V, WAY_F],
  copy: [PLATE_V, COPY_F],
  blur: [PLATE_V, BLUR_F],
  last: [PLATE_V, LAST_F],
};

// The picture

/** How much goes into a picture. It starts with the most, and a slow computer gets less. */
const LEVELS = [
  { dpr: 1, samples: 0, looks: 1, mirror: 0, glow: 0, soft: 0, shade: 1024 },
  { dpr: 1.5, samples: 4, looks: 4, mirror: 0.35, glow: 1, soft: 0, shade: 2048 },
  { dpr: 2, samples: 4, looks: 4, mirror: 0.5, glow: 1, soft: 1, shade: 2048 },
];
const NIGHT = {
  sun: unit([-0.35, 0.8, 0.5]),
  color: [0.13, 0.2, 0.32],
  ambient: [0.06, 0.1, 0.14],
  ground: [0.024, 0.04, 0.052],
  sky: [0.022, 0.094, 0.135],
  deep: [0.0012, 0.0095, 0.016],
  water: [0.005, 0.034, 0.05],
  fog: [0.003, 0.02, 0.031],
};
const DAY = {
  sun: unit([0.25, 0.72, 0.62]),
  color: [2.15, 1.9, 1.52],
  ambient: [0.42, 0.55, 0.65],
  ground: [0.22, 0.24, 0.24],
  sky: [0.56, 0.78, 0.86],
  deep: [0.03, 0.19, 0.26],
  water: [0.07, 0.38, 0.46],
  fog: [0.24, 0.53, 0.61],
};
const LIGHTS = { working: [0.1, 0.78, 0.36], waiting: [1, 0.48, 0.04], broken: [1, 0.12, 0.07] };
const LIT = { working: 0.76, quiet: 0.17, waiting: 0.42, broken: 0 };
const AMBER = [1, 0.66, 0.3];

/** Where somebody stands who looks at the middle from this side. */
const side = ({ yaw, pitch }) => [Math.cos(pitch) * Math.sin(yaw), Math.sin(pitch), Math.cos(pitch) * Math.cos(yaw)];
/** Matrices, column after column, as the graphics card wants them. */
const look = (eye, at) => {
  const z = unit(sub(eye, at));
  const x = unit(cross([0, 1, 0], z));
  const axes = [x, cross(z, x), z];
  const o = new Float32Array(16);
  axes.forEach((a, r) => {
    for (let c = 0; c < 3; c++) o[c * 4 + r] = a[c];
    o[12 + r] = -dot(a, eye);
  });
  o[15] = 1;
  return o;
};
const times = (a, b) => {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
};
const goes = (m, [x, y, z]) => [0, 1, 2, 3].map(r => m[r] * x + m[4 + r] * y + m[8 + r] * z + m[12 + r]);

export class Town {
  #gl;
  #size = [0, 0];
  #sheets = null;
  #parts = [];
  #states = new Map();
  #cam = { ...HOME, near: 0 };
  #goal = { ...HOME, near: 0 };
  #flight = null;
  #night = null;
  #time = 0;
  #gaps = [];
  #tries = 0;
  #since = 0;
  /** What the mouse points at. */
  over = null;
  /** How much goes into each picture, as in LEVELS. */
  level = 2;

  /** @param {HTMLCanvasElement} canvas one that nobody has drawn on yet */
  constructor(canvas) {
    this.canvas = canvas;
    this.#gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false });
    if (!this.#gl) throw new Error('This browser does not draw in 3D.');
    this.#begin();
  }

  /** What the graphics card has to keep. When it was needed elsewhere it forgets that, and this runs once more. */
  #begin() {
    const gl = this.#gl;
    this.deep = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');
    this.programs = {};
    for (const [name, parts] of Object.entries(PROGRAMS)) {
      const p = gl.createProgram();
      parts.forEach((text, i) => {
        const s = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER);
        gl.shaderSource(s, text);
        gl.compileShader(s);
        gl.attachShader(p, s);
      });
      gl.linkProgram(p);
      this.programs[name] = { p, at: null };
    }
    this.#sheets = this.old = null;
    this.empty = gl.createVertexArray();
    this.lights = this.#sprites();
    this.glows = this.#sprites();
    this.ways = { ...this.#list([3, 4, 2]), n: 0 };
    this.shapes = [];
    this.town = null;
    this.trucks = this.#shape(truck());
    this.loads = this.#shape(load());
    this.leaves = [this.#shape(leaf(1)), this.#shape(leaf(-1))];
    this.boats = [this.#shape(boat(true)), this.#shape(boat(false))];
    const sea = new Float32Array([-90, SEA, 90, 90, SEA, 90, 90, SEA, -90, -90, SEA, 90, 90, SEA, -90, -90, SEA, -90]);
    this.sea = this.#list([3], sea).vao;
    this.black = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.black);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
  }
  /** Waits until the graphics card knows all programs. It throws when the card cannot draw with them. */
  async ready() {
    const gl = this.#gl;
    const aside = gl.getExtension('KHR_parallel_shader_compile');
    for (const { p } of Object.values(this.programs)) {
      while (aside && !gl.getProgramParameter(p, aside.COMPLETION_STATUS_KHR))
        await new Promise(r => setTimeout(r, 20));
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    }
  }
  /** After the graphics card was away. */
  again() {
    this.#begin();
    this.#key = '';
    if (this.plan) this.build(this.#parts, this.plan);
  }

  #list(parts, data = null) {
    const gl = this.#gl;
    const vao = gl.createVertexArray();
    const buffer = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    if (data) gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    let at = 0;
    parts.forEach((n, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, parts.reduce((a, b) => a + b) * 4, at);
      at += n * 4;
    });
    gl.bindVertexArray(null);
    return { vao, buffer };
  }
  #sprites() {
    const gl = this.#gl;
    const list = { ...this.#list([4, 4]), data: [], add: (...v) => list.data.push(...v) };
    gl.bindVertexArray(list.vao);
    for (const i of [0, 1]) gl.vertexAttribDivisor(i, 1);
    gl.bindVertexArray(null);
    return list;
  }
  #shape(shape) {
    const gl = this.#gl;
    const { bytes, index } = shape.pack();
    const vao = gl.createVertexArray();
    const buffers = [gl.createBuffer(), gl.createBuffer()];
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers[0]);
    gl.bufferData(gl.ARRAY_BUFFER, bytes, gl.STATIC_DRAW);
    const kinds = [
      [3, gl.FLOAT, false, 0],
      [4, gl.BYTE, true, 12],
      [4, gl.UNSIGNED_BYTE, true, 16],
      [4, gl.UNSIGNED_BYTE, false, 20],
      [2, gl.FLOAT, false, 24],
    ];
    kinds.forEach(([n, type, whole, at], i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, n, type, whole, 32, at);
    });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers[1]);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    const s = { vao, buffers, count: index.length, places: [] };
    this.shapes.push(s);
    return s;
  }

  /**
   * city.js says where the lots and the streets are, each time something changes. The town is built
   * anew only when there is another building, or a larger one. What is lit comes with draw().
   */
  build(parts, plan) {
    const key = JSON.stringify([plan.X, plan.Y, parts.map(p => [p.id, p.kind, p.size, p.paint])]);
    this.#parts = parts;
    if (key !== this.#key) this.#raise(parts, plan);
    this.#key = key;
    for (const p of parts) Object.assign(p, this.#places.get(p.id));
  }
  #key = '';
  #places = new Map();
  #raise(parts, plan) {
    const gl = this.#gl;
    const { X, Y, rx, ry, parks, pier } = plan;
    const gate = { x0: X - 0.2, x1: X + pier, z: Math.min(1.9, Y / 2 + 0.4) };
    const m = new Shape();
    this.#view = null;
    this.#places.clear();
    this.plan = { ...plan, gate };
    this.lamps = ground(m, { X, Y, rx, ry, gate });
    Object.assign(gate, portal(m, gate));
    parts.forEach((p, i) => {
      const own = new Shape(i + 1);
      const c = colors(p.paint);
      const yard = { agent: C.walk, works: '#87969b', store: '#87969b', outside: C.grass, people: C.grass }[p.kind];
      const out = p.road > p.y ? 1 : -1;
      m.box(p.x, 0.02, p.y, 1.56, 0.012, 1.56, yard, { made: GROUND });
      if (p.kind !== 'people') m.box(p.x + 0.52, 0.022, p.y + out * 0.72, 0.3, 0.014, 0.3, C.asphalt, { made: GROUND });
      if (p.kind === 'agent' || p.kind === 'outside') tree(m, p.x - 0.68, 0.03, p.y + 0.66, 0.8, dice(p.id));
      const here = ([x, y, z]) => [x + p.x, y, z + p.y];
      const more = { nth: parts.slice(0, i).filter(q => q.kind === p.kind).length };
      const tip = here(BUILDINGS[p.kind](own, p, dice(p.id), c, more));
      this.#places.set(p.id, { tip, smoke: more.smoke ? here(more.smoke) : null });
      m.put(own, p.x, 0, p.y);
    });
    for (const p of parks) {
      const own = new Shape();
      park(own, dice(`park ${p.x} ${p.y}`));
      m.put(own, p.x, 0, p.y);
    }
    if (this.town) {
      this.shapes.splice(this.shapes.indexOf(this.town), 1);
      this.town.buffers.forEach(b => gl.deleteBuffer(b));
      gl.deleteVertexArray(this.town.vao);
    }
    this.town = this.#shape(m);
    this.town.places = [[0, 0, 0, 0, 1, 1, 1, 1]];
    this.lit = [-3, -3, X + pier + 7, Y + 7];
    const tips = [...this.#places.values()].map(p => p.tip);
    const high = Math.max(2.7, ...tips.map(p => p[1])) + 0.2;
    const corner = (x0, x1, z0, z1, y) => by(2, x0, z0, x0, z1, x1, z0, x1, z1).map(([x, z]) => [x, y, z]);
    this.corners = [
      ...corner(0, X, 0, Y, SEA - 0.1),
      ...corner(X, X + pier, gate.z - 1.7, gate.z + 1.7, SEA - 0.1),
      ...corner(gate.x - 0.3, gate.x + 0.3, gate.z - 1.6, gate.z + 1.6, 2.75),
      ...tips,
    ];
    this.box = [SEA, high].flatMap(y => corner(-0.3, X + pier + 0.2, -0.3, Y + 0.3, y));
    for (const id of this.#states.keys()) if (!parts.some(p => p.id === id)) this.#states.delete(id);
  }

  /** How large the picture is, in the pixels of the page. */
  size(w, h) {
    if (this.#size[0] === w && this.#size[1] === h) return;
    this.#size = [w, h];
    this.#sheets = null;
  }
  #set() {
    const gl = this.#gl;
    const level = LEVELS[this.level];
    const k = Math.min(level.dpr, devicePixelRatio || 1);
    const [W, H] = this.#size.map(v => Math.max(2, Math.round(v * k)));
    const part = q => [Math.max(2, Math.round(W * q)), Math.max(2, Math.round(H * q))];
    for (const s of Object.values(this.old ?? {}))
      if (s) {
        gl.deleteFramebuffer(s.frame);
        if (s.map) gl.deleteTexture(s.map);
        for (const b of s.buffers ?? []) gl.deleteRenderbuffer(b);
      }
    this.canvas.width = W;
    this.canvas.height = H;
    const many = this.#many(W, H, level.samples);
    this.old = this.#sheets = {
      many,
      full: this.#sheet(W, H, !many),
      lit: this.#sheet(512, 512),
      shade: this.#shade(level.shade),
      mirror: level.mirror ? this.#sheet(...part(level.mirror), true) : null,
      a: level.glow ? this.#sheet(...part(0.25)) : null,
      b: level.glow ? this.#sheet(...part(0.25)) : null,
      c: level.glow ? this.#sheet(...part(0.1)) : null,
      d: level.glow ? this.#sheet(...part(0.1)) : null,
    };
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  #sheet(w, h, depth = false) {
    const gl = this.#gl;
    const s = { w, h, frame: gl.createFramebuffer(), map: gl.createTexture(), buffers: [] };
    gl.bindTexture(gl.TEXTURE_2D, s.map);
    gl.texStorage2D(gl.TEXTURE_2D, 1, this.deep ? gl.RGBA16F : gl.RGBA8, w, h);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, s.frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, s.map, 0);
    if (depth) {
      s.buffers = [gl.createRenderbuffer()];
      gl.bindRenderbuffer(gl.RENDERBUFFER, s.buffers[0]);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, s.buffers[0]);
    }
    return s;
  }
  /** One that keeps several colors for each point, for smooth edges. Not every card can do that. */
  #many(w, h, wanted) {
    const gl = this.#gl;
    const kind = this.deep ? gl.RGBA16F : gl.RGBA8;
    const samples = Math.min(wanted, gl.getInternalformatParameter(gl.RENDERBUFFER, kind, gl.SAMPLES)?.[0] ?? 0);
    if (!samples) return null;
    const s = { w, h, frame: gl.createFramebuffer(), buffers: [gl.createRenderbuffer(), gl.createRenderbuffer()] };
    gl.bindFramebuffer(gl.FRAMEBUFFER, s.frame);
    s.buffers.forEach((b, i) => {
      gl.bindRenderbuffer(gl.RENDERBUFFER, b);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, i ? gl.DEPTH_COMPONENT24 : kind, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, i ? gl.DEPTH_ATTACHMENT : gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, b);
    });
    return s;
  }
  #shade(size) {
    const gl = this.#gl;
    const s = { w: size, h: size, frame: gl.createFramebuffer(), map: gl.createTexture() };
    gl.bindTexture(gl.TEXTURE_2D, s.map);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, size, size);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, s.frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, s.map, 0);
    gl.drawBuffers([gl.NONE]);
    return s;
  }

  // From where one looks

  /** From this side: how far away one has to be to see all of it, and how it comes into the middle. */
  #fit(from, points, [left, right, top, low]) {
    const e = side(from);
    const r = unit(cross([0, 1, 0], e));
    const u = cross(e, r);
    const at = [0, 1, 2].map(i => (Math.min(...points.map(p => p[i])) + Math.max(...points.map(p => p[i]))) / 2);
    const seen = points.map(p => sub(p, at)).map(d => [dot(d, r), dot(d, u), dot(d, e)]);
    const tan = Math.tan(FOV / 2);
    const wide = tan * (this.#size[0] / this.#size[1]);
    let dist = 30;
    let x = [0, 0];
    let y = [0, 0];
    for (let i = 0; i < 14; i++) {
      const all = k => seen.map(p => p[k] / (dist - p[2]) / (k ? tan : wide));
      x = [Math.min(...all(0)), Math.max(...all(0))];
      y = [Math.min(...all(1)), Math.max(...all(1))];
      dist *= Math.max((x[1] - x[0]) / (2 - left - right), (y[1] - y[0]) / (2 - top - low));
    }
    return { at, dist, shift: [(left - right - x[0] - x[1]) / 2, (low - top - y[0] - y[1]) / 2] };
  }
  #camera() {
    const { X, pier, gate } = this.plan;
    const [W, H] = this.#size;
    const { yaw, pitch, near } = this.#cam;
    const key = [W, H, yaw.toFixed(4), pitch.toFixed(4), near.toFixed(4), this.town.count].join();
    if (this.#view?.key === key) return this.#view;
    // Over the towers there has to be room for their names, or on a phone for the headline.
    const room = W < 560 ? [0.05, 0.05, 0.2, 0.06] : [0.05, 0.05, 80 / H, 0.05];
    let from = { yaw, pitch };
    let { at, dist, shift } = this.#fit(from, this.corners, room);
    dist = Math.max(dist, this.#fit(HOME, this.corners, room).dist);
    if (near > 0) {
      const front = { yaw: Math.PI / 2, pitch: 0.07 };
      const posts = [-1.5, 1.5].flatMap(s => [SEA, 2.7].map(y => [X + pier, y, gate.z + s]));
      const close = this.#fit(front, posts, [0.1, 0.1, 0.06, 0.06]);
      const k = soft(Math.min(1, near));
      from = { yaw: between(yaw, front.yaw, k), pitch: between(pitch, front.pitch, k) };
      at = at.map((v, i) => between(v, close.at[i], k));
      shift = shift.map((v, i) => between(v, close.shift[i], k));
      dist = between(dist, close.dist, k) * (1 - 0.72 * soft(Math.max(0, near - 1)));
    }
    const e = side(from);
    const eye = at.map((v, i) => v + e[i] * dist);
    const right = unit(cross([0, 1, 0], e));
    const f = 1 / Math.tan(FOV / 2);
    const [n, far] = [Math.max(0.3, dist * 0.2), dist + 120];
    const p = new Float32Array(16);
    [p[0], p[5], p[8], p[9], p[11]] = [(f * H) / W, f, -shift[0], -shift[1], -1];
    [p[10], p[14]] = [(far + n) / (n - far), (2 * far * n) / (n - far)];
    this.#view = { key, view: times(p, look(eye, at)), eye, right, up: cross(e, right), dist, W, H, f, shift, e };
    return this.#view;
  }
  #view = null;
  /** From where one looks. It is another object as soon as that has changed. */
  get view() {
    return this.#view;
  }
  /** Whether it is on its way to the gate, or back. */
  get flies() {
    return this.#cam.near > 0.02;
  }
  /** Where a place of the town is in the picture. */
  at(x, y, z) {
    const { view, W, H } = this.#camera();
    const q = goes(view, [x, y, z]);
    return [(q[0] / q[3] / 2 + 0.5) * W, (0.5 - q[1] / q[3] / 2) * H];
  }
  /** What lies under a point of the picture: the id of a building, the gate, or nothing. */
  pick(px, py) {
    const { eye, right, up, e, W, H, f, shift } = this.#camera();
    const a = (((px / W) * 2 - 1 - shift[0]) * W) / H / f;
    const b = (1 - (py / H) * 2 - shift[1]) / f;
    const way = [0, 1, 2].map(i => right[i] * a + up[i] * b - e[i]);
    const hit = (low, high) => {
      let [near, far] = [0, 1e9];
      for (let i = 0; i < 3; i++) {
        const t = [(low[i] - eye[i]) / way[i], (high[i] - eye[i]) / way[i]].sort((p, q) => p - q);
        [near, far] = [Math.max(near, t[0]), Math.min(far, t[1])];
      }
      return far >= near ? near : Infinity;
    };
    const { gate } = this.plan;
    let best = [hit([gate.x - 0.4, SEA, gate.z - 1.7], [gate.x + 0.4, 2.7, gate.z + 1.7]), GATE];
    for (const p of this.#parts) {
      const wide = { people: 0.7, works: 0.68, store: 0.68 }[p.kind] ?? 0.58;
      const d = hit([p.x - wide, 0, p.y - wide], [p.x + wide, p.tip[1] - (p.kind === 'works' ? 0 : 0.3), p.y + wide]);
      if (d < best[0]) best = [d, p.id];
    }
    return best[0] < Infinity ? best[1] : null;
  }
  /** Turns it, by so many pixels of a drag or, without a second number, by so much of a circle. */
  turn(dx, dy = null) {
    if (this.flies) return;
    if (dy === null) this.#goal.yaw += dx;
    else {
      this.#goal.yaw -= dx * 0.0062;
      this.#goal.pitch = Math.min(1.3, Math.max(0.24, this.#goal.pitch + dy * 0.005));
    }
  }
  /** It comes from a little further away, once, the first time somebody sees it. */
  arrive() {
    Object.assign(this.#cam, { yaw: HOME.yaw - 0.75, pitch: 0.86 });
  }
  /** Flies to the gate and through it, or back again. */
  enter(into, seconds = 1.9) {
    this.#flight = { from: this.#cam.near, to: into ? 2 : 0, t: 0, seconds };
    if (!into) for (const c of [this.#cam, this.#goal]) Object.assign(c, HOME);
    // Not once around the whole town first, after somebody turned it.
    const round = Math.round((this.#goal.yaw - Math.PI / 2) / (2 * Math.PI)) * 2 * Math.PI;
    for (const c of [this.#cam, this.#goal]) c.yaw -= round;
  }

  // What goes on

  #part(id) {
    return this.#parts.find(p => p.id === id);
  }
  /** The way of a truck: out of its lot, on the right side of the streets, and round at the corners. */
  #way(move) {
    const { way } = this.plan;
    const key = `${move.key} ${this.town.count}`;
    if (move.way?.key === key) return move.way;
    const [a, b] = [move.from, move.to].map(id => this.#part(id)).map(p => ({ ...p, x: p.x + 0.52 }));
    const yard = p => [p.x, p.road > p.y ? p.y + 0.62 : p.y - 0.62];
    const raw = [yard(a), ...way(a, b), yard(b)];
    const points = raw.filter((p, i) => !i || Math.hypot(p[0] - raw[i - 1][0], p[1] - raw[i - 1][1]) > 0.01);
    const ways = points.slice(1).map((p, i) => unit([p[0] - points[i][0], p[1] - points[i][1], 0]));
    // Each corner moves to the right of both streets that meet there.
    const lane = points.map((p, i) => {
      const [u, v] = [ways[i - 1] ?? ways[i], ways[i] ?? ways[i - 1]];
      const both = Math.abs(dot(u, v)) > 0.5 ? [v] : [u, v];
      return both.reduce((q, d) => [q[0] - d[1] * 0.12, q[1] + d[0] * 0.12], p);
    });
    const line = [lane[0]];
    for (let i = 1; i < lane.length - 1; i++) {
      const r = 0.17;
      const before = [lane[i][0] - ways[i - 1][0] * r, lane[i][1] - ways[i - 1][1] * r];
      const after = [lane[i][0] + ways[i][0] * r, lane[i][1] + ways[i][1] * r];
      for (let k = 0; k <= 6; k++) {
        const t = k / 6;
        line.push([0, 1].map(n => (1 - t) ** 2 * before[n] + 2 * t * (1 - t) * lane[i][n] + t * t * after[n]));
      }
    }
    line.push(lane.at(-1));
    const long = [0];
    for (let i = 1; i < line.length; i++)
      long.push(long[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
    move.way = { key, line, long, all: long.at(-1) };
    return move.way;
  }
  /** Where a truck is now. At both ends it waits for a moment in the yard. */
  #drives(move) {
    const { line, long, all } = this.#way(move);
    const [load, rest] = [0.7, 1.2];
    const t = move.at % (all + load + rest);
    const d = Math.min(all, Math.max(0, t - load));
    let i = 1;
    while (i < line.length - 1 && long[i] < d) i++;
    const k = (d - long[i - 1]) / (long[i] - long[i - 1] || 1);
    const [a, b] = [line[i - 1], line[i]];
    const size = Math.min(1, t / 0.25, Math.max(0, (all + load + 0.7 - t) / 0.25));
    return { x: between(a[0], b[0], k), z: between(a[1], b[1], k), turn: Math.atan2(a[1] - b[1], b[0] - a[0]), size };
  }
  /** Lines along the streets to everything that stops with the one that was pressed, and from what it needs itself. */
  #lines(open, gone) {
    const key = `${open} ${[...gone].join()} ${this.town.count}`;
    if (this.ways.key === key) return;
    const gl = this.#gl;
    const out = [];
    const wide = 0.045;
    const draw = (a, b, color, off) => {
      const points = [[a.x, a.y], ...this.plan.way(a, b), [b.x, b.y]];
      let along = 0;
      for (let i = 1; i < points.length; i++) {
        const [[x0, z0], [x1, z1]] = [points[i - 1], points[i]];
        const l = Math.hypot(x1 - x0, z1 - z0);
        if (l < 0.01) continue;
        const [u, v] = [(x1 - x0) / l, (z1 - z0) / l];
        for (const [k, s] of by(2, 0, -1, 0, 1, 1, 1, 0, -1, 1, 1, 1, -1)) {
          const t = k * (l + 2 * wide) - wide;
          const q = s * wide + off;
          out.push(x0 + u * t + v * q, 0.055, z0 + v * t - u * q, ...color, 1, along + k * l, s);
        }
        along += l;
      }
    };
    const from = this.#part(open);
    if (from) for (const id of from.needs) draw(this.#part(id), from, [1, 0.7, 0.24], 0.06);
    if (from) for (const id of gone) draw(from, this.#part(id), [1, 0.2, 0.1], -0.06);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.ways.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(out), gl.DYNAMIC_DRAW);
    Object.assign(this.ways, { key, n: out.length / 9 });
  }

  /**
   * One picture. `seconds` have passed since the last one, 0 when nothing should move.
   *
   * @returns {boolean} whether something is still on its way: a light that goes on, or the view
   */
  draw(seconds, { moves, open, gone, night }) {
    const gl = this.#gl;
    if (!this.town || !this.#size[0] || gl.isContextLost()) return false;
    if (!this.#sheets) this.#set();
    const jump = seconds === 0;
    const ease = k => (jump ? 1 : 1 - Math.exp(-seconds * k));
    // Not for ever, because the graphics card does not count as exactly as that.
    this.#time = (this.#time + Math.min(0.1, seconds)) % 7200;
    let busy = false;
    const go = (from, to, k) => {
      const v = between(from, to, ease(k));
      if (Math.abs(v - to) < 0.002) return to;
      busy = true;
      return v;
    };

    this.#night = go(this.#night ?? (night ? 1 : 0), night ? 1 : 0, 3.2);
    const f = this.#flight;
    if (f) {
      f.t = jump ? f.seconds : Math.min(f.seconds, f.t + seconds);
      this.#cam.near = between(f.from, f.to, f.t / f.seconds);
      if (f.t >= f.seconds) this.#flight = null;
      busy = true;
    }
    for (const k of ['yaw', 'pitch']) this.#cam[k] = go(this.#cam[k], this.#goal[k], this.#time < 4 ? 1.9 : 7);
    const states = new Float32Array(MOST * 4);
    states[0] = 0.5;
    this.#parts.forEach((p, i) => {
      const off = gone.has(p.id);
      const now = this.#states.get(p.id) ?? [0, 0, 0, 0];
      const goal = [
        off ? 0 : LIT[p.state],
        off ? 1 : p.state === 'broken' ? 0.45 : 0,
        this.over === p.id || open === p.id ? 1 : 0,
        p.state === 'working' && !off ? 1 : 0,
      ];
      const next = now.map((v, k) => go(v, goal[k], [2.4, 4, 12, 3][k]));
      this.#states.set(p.id, next);
      states.set(next, (i + 1) * 4);
    });

    const n = this.#night;
    const l = Object.fromEntries(Object.keys(DAY).map(k => [k, DAY[k].map((v, i) => between(v, NIGHT[k][i], n))]));
    l.sun = unit(l.sun);
    this.#things(n, moves, gone, states);
    this.#lines(open, gone);
    this.#paint(this.#camera(), l, n, states);
    this.#measure(seconds);
    return busy;
  }
  /** Everything that moves or shines gets its place. */
  #things(n, moves, gone, states) {
    const { X, Y, gate } = this.plan;
    const t = this.#time;
    const pool = (x, z, r, c, k) => this.lights.add(x, z, r, 0, c[0] * k, c[1] * k, c[2] * k, 0);
    const halo = (x, y, z, r, c, k, kind = 0) => this.glows.add(x, y, z, r, c[0] * k, c[1] * k, c[2] * k, kind);
    this.lights.data.length = this.glows.data.length = 0;
    this.trucks.places = [];
    this.loads.places = [];
    for (const m of moves) {
      if (gone.has(m.from) || gone.has(m.to)) continue;
      const { x, z, turn, size } = this.#drives(m);
      if (size <= 0) continue;
      const c = mix(this.#part(m.from).paint, '#ffffff', 0.16).map(v => v / 255);
      this.trucks.places.push([x, 0.012, z, turn, 1, 1, 1, size * 1.3]);
      this.loads.places.push([x, 0.012, z, turn, ...c, size * 1.3]);
      if (n < 0.05) continue;
      const [u, v] = [Math.cos(turn), -Math.sin(turn)];
      this.lights.add(x + u * 0.18, z + v * 0.18, 0.62, turn, 2.2 * n * size, 1.9 * n * size, 1.35 * n * size, 1);
      halo(x + u * 0.22, 0.09, z + v * 0.22, 0.11, [1, 0.88, 0.62], 0.7 * n * size);
    }
    for (const [x, y, z] of this.lamps) {
      if (n < 0.02) break;
      pool(x, z, 0.82, AMBER, 1.15 * n);
      halo(x, y, z, 0.15, AMBER, 0.5 * n);
    }
    this.#parts.forEach((p, i) => {
      const [lit, dim] = states.slice((i + 1) * 4);
      if (n > 0.02) pool(p.x, p.y, 1.15, AMBER, 0.75 * n * lit);
      const live = p.state === 'working' && dim < 0.5;
      for (let k = 0; live && p.smoke && k < 6; k++) {
        const a = (t / 3.4 + k / 6) % 1;
        const [x, y, z] = p.smoke;
        const much = between(0.34, 0.085, n) * (1 - a) * Math.min(1, a * 6);
        halo(x + a * 0.34, y + a * 0.95, z - a * 0.1, 0.09 + a * 0.24, [0.9, 0.97, 1], much, 3);
      }
      for (let k = 0; live && p.kind === 'outside' && k < 3; k++) {
        const a = (t / 2.6 + k / 3) % 1;
        halo(...p.tip, 0.1 + a * 0.75, [0.35, 0.95, 0.9], (1 - a) ** 2 * between(0.4, 0.34, n), 2);
      }
      const c = LIGHTS[p.state];
      if (!c || dim > 0.9) return;
      const beat =
        p.state === 'waiting' ? (0.55 + 0.45 * Math.cos(t * 3.1)) * (1 - dim) : p.state === 'broken' ? 1 : 1 - dim;
      const [x, y, z] = p.tip;
      halo(x, y + 0.035, z, 0.045, c, 1.5 * beat, 1);
      halo(x, y + 0.035, z, p.state === 'working' ? 0.24 : 0.42, c, between(0.5, 0.95, n) * beat);
    });
    // The gate: its lamps, its two lights, and what shines through when it opens
    const near = this.#cam.near;
    const wide = soft(Math.min(1, Math.max(0, (near - 0.55) / 0.9)));
    for (const [x, y, z] of gate.bulbs) halo(x, y, z, 0.2, AMBER, between(0.25, 0.75, n));
    halo(gate.x, 2.62, gate.z - 1.36, 0.3, [1, 0.25, 0.18], between(0.3, 0.8, n));
    halo(gate.x, 2.62, gate.z + 1.36, 0.3, [0.2, 1, 0.5], between(0.3, 0.7, n));
    pool(gate.x + 1, gate.z, 1.5, AMBER, 0.9 * n);
    pool(gate.x - 0.9, gate.z, 1.3, AMBER, 0.9 * n);
    for (let y = -0.25; y < 1.5; y += 0.34)
      halo(gate.x, y, gate.z, 0.22 + wide * 1.9, [1, 0.6, 0.26], between(0.1, 0.2, n) + wide * 0.22);
    this.leaves.forEach((s, i) => {
      const side = i ? -1 : 1;
      s.places = [[gate.x, 0, gate.z - side * 1.06, side * wide * -1.5, 1, 1, 1, 1]];
    });
    const bob = k => SEA + 0.02 + Math.sin(t * 1.1 + k) * 0.012;
    this.boats[0].places = [[X * 0.28, bob(0), Y + 0.34, 0.06, 1, 1, 1, 1]];
    this.boats[1].places = [[X * 0.55, bob(2), Y + 0.32, Math.PI - 0.05, 1, 1, 1, 1]];
  }

  // Drawing

  #use(name, values) {
    const gl = this.#gl;
    const o = this.programs[name];
    if (!o.at) {
      if (!gl.getProgramParameter(o.p, gl.LINK_STATUS)) throw new Error(`${name}: ${gl.getProgramInfoLog(o.p)}`);
      o.at = {};
      for (let i = 0; i < gl.getProgramParameter(o.p, gl.ACTIVE_UNIFORMS); i++) {
        const { name: n, type } = gl.getActiveUniform(o.p, i);
        o.at[n.replace('[0]', '')] = { at: gl.getUniformLocation(o.p, n), type };
      }
    }
    gl.useProgram(o.p);
    for (const [k, u] of Object.entries(o.at)) {
      const v = values[k];
      if (u.type === gl.FLOAT) gl.uniform1f(u.at, v);
      else if (u.type === gl.FLOAT_VEC2) gl.uniform2fv(u.at, v);
      else if (u.type === gl.FLOAT_VEC3) gl.uniform3fv(u.at, v);
      else if (u.type === gl.FLOAT_VEC4) gl.uniform4fv(u.at, v);
      else if (u.type === gl.FLOAT_MAT4) gl.uniformMatrix4fv(u.at, false, v);
      else gl.uniform1i(u.at, v);
    }
  }
  #on(s) {
    const gl = this.#gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, s?.frame ?? null);
    gl.viewport(0, 0, s?.w ?? this.canvas.width, s?.h ?? this.canvas.height);
  }
  #map(unit, map) {
    const gl = this.#gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, map);
  }
  #solids() {
    const gl = this.#gl;
    for (const s of this.shapes) {
      if (!s.places.length) continue;
      gl.bindVertexArray(s.vao);
      for (const [x, y, z, turn, r, g, b, size] of s.places) {
        gl.vertexAttrib4f(5, x, y, z, turn);
        gl.vertexAttrib4f(6, r, g, b, size);
        gl.drawElements(gl.TRIANGLES, s.count, gl.UNSIGNED_INT, 0);
      }
    }
  }
  #flat(list, name, values) {
    const gl = this.#gl;
    const n = list.data.length / 8;
    if (!n) return;
    gl.bindVertexArray(list.vao);
    this.#use(name, values);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
  }
  #plate(name, from, values, to) {
    const gl = this.#gl;
    this.#on(to);
    this.#map(0, from);
    this.#use(name, { uMap: 0, ...values });
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  /** From the sun: the smallest box in which the whole town fits. */
  #sun(way) {
    const middle = [0, 1, 2].map(i => (this.box[0][i] + this.box.at(-1)[i]) / 2);
    const from = middle.map((m, i) => m + way[i] * 30);
    const v = look(from, middle);
    const seen = this.box.map(p => goes(v, p));
    const [x, y, z] = [0, 1, 2].map(i => [
      Math.min(...seen.map(p => p[i])) - 0.2,
      Math.max(...seen.map(p => p[i])) + 0.2,
    ]);
    const o = new Float32Array(16);
    o[15] = 1;
    [x, y, z].forEach(([a, b], i) => {
      const s = i === 2 ? -1 : 1;
      o[i * 5] = (2 * s) / (b - a);
      o[12 + i] = (-s * (a + b)) / (b - a);
    });
    return times(o, v);
  }

  #paint(v, l, n, states) {
    const gl = this.#gl;
    const s = this.#sheets;
    const level = LEVELS[this.level];
    for (const list of [this.lights, this.glows]) {
      gl.bindBuffer(gl.ARRAY_BUFFER, list.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(list.data), gl.DYNAMIC_DRAW);
    }
    const all = {
      uView: v.view,
      uEye: v.eye,
      uRight: v.right,
      uUp: v.up,
      uFar: v.dist * 1.25,
      uSun: l.sun,
      uSunColor: l.color,
      uAmbient: l.ambient,
      uGround: l.ground,
      uSky: l.sky,
      uDeep: l.deep,
      uWater: l.water,
      uFog: l.fog,
      uNight: n,
      uTime: this.#time,
      uState: states,
      uLit: this.lit,
      uShade: this.#sun(l.sun),
      uSoft: level.soft,
      uLooks: level.looks,
      uMirror: 0,
      uShadow: 0,
      uLights: 1,
      uMirrorMap: 2,
      uReal: level.mirror ? 1 : 0,
      uScreen: [this.canvas.width, this.canvas.height],
    };
    const clear = (color, what) => {
      gl.clearColor(...color, 1);
      gl.clear(what);
    };
    const both = gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT;

    // The light of all lamps, as a map from above
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    this.#on(s.lit);
    clear([0, 0, 0], gl.COLOR_BUFFER_BIT);
    this.#flat(this.lights, 'light', all);
    gl.disable(gl.BLEND);

    // The shadows
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    this.#on(s.shade);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.5, 2);
    this.#use('depth', { ...all, uView: all.uShade });
    this.#solids();
    gl.disable(gl.POLYGON_OFFSET_FILL);

    // What the water shows, upside down
    this.#map(1, s.lit.map);
    this.#map(2, this.black);
    this.#map(0, s.shade.map);
    if (s.mirror) {
      const above = between(0.5, 0.22, n);
      this.#on(s.mirror);
      clear([l.sky[0] * above, l.sky[1] * above, l.sky[2] * above], both);
      gl.frontFace(gl.CW);
      this.#use('solid', { ...all, uMirror: 1, uSoft: 0 });
      this.#solids();
      gl.frontFace(gl.CCW);
      this.#shine(all, 1);
      this.#map(2, s.mirror.map);
      gl.activeTexture(gl.TEXTURE0);
    }

    // The picture itself
    this.#on(s.many ?? s.full);
    clear(l.fog, both);
    this.#use('solid', all);
    this.#solids();
    this.#use('water', all);
    gl.disable(gl.CULL_FACE);
    gl.bindVertexArray(this.sea);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    if (this.ways.n) {
      gl.enable(gl.BLEND);
      gl.depthMask(false);
      gl.bindVertexArray(this.ways.vao);
      this.#use('way', all);
      gl.drawArrays(gl.TRIANGLES, 0, this.ways.n);
      gl.disable(gl.BLEND);
      gl.depthMask(true);
    }
    this.#shine(all, 0);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    if (s.many) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, s.many.frame);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, s.full.frame);
      gl.blitFramebuffer(0, 0, s.full.w, s.full.h, 0, 0, s.full.w, s.full.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    }

    // The glow around what is bright
    if (s.a) {
      const blur = (from, to, k) => {
        this.#plate('blur', from.map, { uStep: [k / from.w, 0] }, to);
        this.#plate('blur', to.map, { uStep: [0, k / from.h] }, from);
      };
      this.#plate('copy', s.full.map, { uStep: [2 / s.full.w, 2 / s.full.h], uCut: between(1.25, 0.75, n) }, s.a);
      for (const k of [1, 2]) blur(s.a, s.b, k);
      this.#plate('copy', s.a.map, { uStep: [1.5 / s.a.w, 1.5 / s.a.h], uCut: 0 }, s.c);
      for (const k of [1, 2]) blur(s.c, s.d, k);
    }
    this.#map(1, s.a?.map ?? this.black);
    this.#map(2, s.c?.map ?? this.black);
    this.#plate('last', s.full.map, { uGlow1: 1, uGlow2: 2, uNight: n, uTime: this.#time }, null);
  }
  #shine(all, mirror) {
    const gl = this.#gl;
    gl.disable(gl.CULL_FACE);
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    this.#flat(this.glows, 'glow', { ...all, uMirror: mirror });
    gl.disable(gl.BLEND);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
  }

  /** A slow computer draws less. Later it tries once or twice whether more goes after all. */
  #measure(seconds) {
    const gap = seconds * 1000;
    if (!gap || gap > 3000) return;
    this.#gaps.push(gap);
    const list = this.#gaps.slice(2).sort((a, b) => a - b);
    const middle = list[list.length >> 1];
    if (list.length < (middle > 200 ? 4 : middle > 70 ? 12 : 60)) return;
    this.#gaps = [];
    const less = middle > 46 && this.level > 0;
    const more = middle < 36 && this.level < 2 && this.#time - this.#since > 20 && this.#tries++ < 2;
    if (!less && !more) return;
    this.level += less ? -1 : 1;
    this.#since = this.#time;
    this.#sheets = null;
  }
}
