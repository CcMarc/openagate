/**
 * Open a Gate: the starter city in three dimensions
 *
 * city.js loads this file by itself when it lies in the same folder. Without it, and in browsers
 * that do not draw in 3D, the city is drawn flat. Nothing else changes: the same city.json, the
 * same lights, the same gate.
 *
 * Who wants other buildings looks at BUILDINGS: each kind is one function that puts boxes, roofs,
 * tubes and beams together. The first part of this file makes shapes, the second the town, the
 * third is what the graphics card does, and the last one draws. There is no picture and no model in
 * it: bricks, tiles, leaves and waves are all worked out.
 *
 * @requires    A browser with WebGL 2. No packages
 * @author      Marcopolo
 * @copyright   2027
 * @license     MIT License - https://github.com/CcMarc/openagate/blob/main/LICENSE.md
 * @version     1.7.0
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
/** Where the garage of a building stands beside it. */
const YARD = 0.56;
/** So many people walk around at most, and so many gulls fly. They mean nothing: with 0 there are none. */
const PEOPLE = 44;
const GULLS = 7;
const TURN = Math.PI * 2;

/**
 * Nobody goes through anybody: the ground is divided into small squares, and only one can hold a
 * square. A truck is twice as long as HALF, and its way is measured in steps.
 */
const SQUARE = 0.07;
const HALF = 0.27;
const STEP = 0.05;
const square = (x, z) => (Math.round(x / SQUARE) + 99) * 4096 + Math.round(z / SQUARE) + 99;

/** What lies under the mouse when it is not a building. */
export const GATE = Symbol('the gate');

const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a, b) => a.map((v, i) => v - b[i]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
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
const by = (n, list) => Array.from({ length: list.length / n }, (_, i) => list.slice(i * n, (i + 1) * n));
const known = new Map();
const rgb = c => {
  if (Array.isArray(c)) return c;
  if (!known.has(c))
    known.set(
      c,
      [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)),
    );
  return known.get(c);
};
const mix = (a, b, k) => {
  const y = rgb(b);
  return rgb(a).map((v, i) => Math.round(between(v, y[i], k)));
};
/** So many steps around a circle, and what comes of each. */
const around = (n, make) => Array.from({ length: n }, (_, i) => make((i / n) * TURN, i));

// Shapes

/** What something is made of. The program for everything solid knows what to do with each. */
const MATTE = 0;
const WINDOWS = 1;
const LAMP = 2;
const SIGNAL = 3;
const GROUND = 4;
const LEAF = 5;
const STRIP = 6;
const STONE = 7;
const BRICK = 8;
const TILES = 9;
const ASPHALT = 10;
const GRASS = 11;
const METAL = 12;
const WOOD = 13;
const RIBS = 14;
const SKIN = 15;
const WING = 16;
const CARDS = 17;
const GLASS = 18;
/** How rough each of them is, from a mirror to chalk. */
const ROUGH = [0.55, 0.7, 0.4, 0.4, 0.9, 0.95, 0.4, 0.88, 0.9, 0.8, 0.92, 1, 0.36, 0.75, 0.5, 0.9, 0.7, 0.88, 0.08];
/** These have a drawing of their own, and that must not run around an edge. */
const DRAWN = [WINDOWS, STRIP];
/** How windows look, when they are not small ones in a wall: bands of glass, or from the floor to the ceiling. */
const BAND = 1;
const TALL = 2;
/** What is white like this takes the color of the one it belongs to: a load, or a coat. */
const OWN = '#ffffff';

/**
 * The same shapes again with fewer corners: for shadows, for what the water shows, and for slow
 * computers. Round things get fewer sides then, and what is very thin is left out.
 */
let coarse = false;
const few = (n, least) => (coarse ? Math.max(least, Math.round(n * 0.45)) : n);

/** So many numbers for each corner: place, direction, color, part, what it is, look, chance, uv, bend and how rough. */
const EACH = 17;

class Shape {
  n = 0;
  many = 0;
  /** How many walls with windows there are. Each has its own ones, so none is lit like another. */
  walls = 0;
  /** What is flat and has holes, like leaves, is drawn in another way. So it is kept apart. */
  #flat = null;

  /**
   * @param {number} part which building this is, so that it gets its light. 0 for everything else
   * @param {number} room for how many corners there is room at first. It grows by itself
   */
  constructor(part = 0, room = 96) {
    this.part = part;
    this.corners = new Float32Array(room * EACH);
    this.faces = new Uint32Array(room * 2);
  }
  get leaves() {
    return (this.#flat ??= new Shape(this.part, this.corners.length / EACH / 3));
  }
  #room(corners, faces) {
    if ((this.n + corners) * EACH > this.corners.length) {
      const more = new Float32Array(Math.max(this.corners.length * 2, (this.n + corners) * EACH));
      more.set(this.corners);
      this.corners = more;
    }
    if (this.many + faces > this.faces.length) {
      const more = new Uint32Array(Math.max(this.faces.length * 2, this.many + faces));
      more.set(this.faces);
      this.faces = more;
    }
  }
  #corner(p, n, c, o, u = 0, v = 0, bend = 0) {
    const a = this.corners;
    const i = this.n * EACH;
    for (let k = 0; k < 3; k++) {
      a[i + k] = p[k];
      a[i + 3 + k] = n[k];
      a[i + 6 + k] = c[k];
    }
    a[i + 9] = this.part;
    a[i + 10] = o.made;
    a[i + 11] = o.style ?? 0;
    a[i + 12] = o.chance ?? 0;
    a[i + 13] = u;
    a[i + 14] = v;
    a[i + 15] = bend;
    a[i + 16] = o.rough ?? ROUGH[o.made];
    return this.n++;
  }
  #three(a, b, c) {
    this.faces[this.many++] = a;
    this.faces[this.many++] = b;
    this.faces[this.many++] = c;
  }

  /**
   * A flat face, its corners counterclockwise for whoever looks at it. `ns` gives each corner a
   * direction of its own, so that the light runs around what is round.
   */
  face(list, color, { made = MATTE, uv = null, n = null, ns = null, bends = null, ...o } = {}) {
    this.#room(list.length, list.length * 3);
    const first = this.n;
    const c = rgb(color);
    const way = n ?? (ns ? null : unit(cross(sub(list[1], list[0]), sub(list.at(-1), list[0]))));
    const all = { ...o, made };
    list.forEach((p, i) => this.#corner(p, ns ? ns[i] : way, c, all, uv?.[i][0], uv?.[i][1], bends?.[i]));
    for (let i = 2; i < list.length; i++) this.#three(first, first + i - 1, first + i);
    return this;
  }
  /** Corners that are there already, as a face that one sees from where `n` points to. */
  #join(list, n) {
    const at = i => this.corners.subarray(list[i] * EACH, list[i] * EACH + 3);
    const [a, b, c] = [at(0), at(1), at(2)];
    const good = dot(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]), n) >= 0;
    for (let i = 2; i < list.length; i++)
      if (good) this.#three(list[0], list[i - 1], list[i]);
      else this.#three(list[0], list[i], list[i - 1]);
  }

  /**
   * A box that stands on y. With a cell its sides are full of windows of that size. Nothing that
   * was made by people has a razor for an edge, so all of them are broken a little: `edge`.
   */
  box(x, y, z, w, h, d, color, o = {}) {
    const { cell = null, top = color, thin = 0, made = cell ? WINDOWS : MATTE, under = false, lid = true, ...more } = o;
    const small = Math.min(w, h, d);
    const e = coarse || small < 0.018 ? 0 : (o.edge ?? Math.min(0.011, small * 0.16));
    const ring = (k, v) =>
      by(2, [-1, 1, 1, 1, 1, -1, -1, -1]).map(([a, b]) => [x + (a * w * k) / 2, v, z + (b * d * k) / 2]);
    const P = [...ring(1, y), ...ring(1 - thin, y + h)];
    this.#room(48, 132);
    const sides = [];
    /** One side: its four corners, and which side lies behind each of its edges. */
    const side = (at, near, c, o, uv) => {
      const q = at.map(i => P[i]);
      const [across, up] = [sub(q[1], q[0]), sub(q[3], q[0])];
      const n = unit(cross(across, up));
      const [u, v] = [unit(across), unit(up)];
      const [wide, high] = [Math.hypot(...across), Math.hypot(...up)];
      const [low, right, above, left] = near.map(i => (e && (i < 4 || (i === 4 ? lid : under)) ? e : 0));
      const moved = by(2, [left, low, -right, low, -right, -above, left, -above]);
      const points = q.map((p, i) => add(add(p, u, moved[i][0]), v, moved[i][1]));
      const ids = points.map((p, i) => {
        const [s, t] = [(i === 1 || i === 2) + moved[i][0] / wide, (i > 1) + moved[i][1] / high];
        return this.#corner(p, n, c, o, uv[0] + s * uv[1], t * uv[2]);
      });
      this.#three(ids[0], ids[1], ids[2]);
      this.#three(ids[0], ids[2], ids[3]);
      // Where there is a drawing on it, the broken edge gets corners without one.
      const plain = { ...o, made: MATTE, style: 0 };
      const rim = e && DRAWN.includes(o.made) ? points.map(p => this.#corner(p, n, c, plain)) : ids;
      sides.push({ n, rim: Object.fromEntries(at.map((i, k) => [i, rim[k]])) });
    };
    const c = rgb(color);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      const u = cell ? Math.max(1, Math.round((i % 2 ? d : w) / cell[0])) : 1;
      const v = cell ? Math.max(1, Math.round(h / cell[1])) : 1;
      const a = cell ? 8 * (this.walls++ % 20) : 0;
      side([i, j, 4 + j, 4 + i], [5, j, 4, (i + 3) % 4], c, { ...more, made }, [a, u, v]);
    }
    const flat = { ...more, made: DRAWN.includes(made) ? MATTE : made, style: 0 };
    if (lid) side([4, 5, 6, 7], [0, 1, 2, 3], rgb(top), flat, [0, 1, 1]);
    else sides.push(null);
    if (under) side([3, 2, 1, 0], [2, 1, 0, 3], c, flat, [0, 1, 1]);
    if (!e) return this;
    const join = (list, a, b) => {
      if (list.some(i => !sides[i])) return;
      const n = list.reduce((s, i) => add(s, sides[i].n), [0, 0, 0]);
      if (list.length > 2)
        this.#join(
          list.map(i => sides[i].rim[a]),
          n,
        );
      else this.#join([sides[list[0]].rim[a], sides[list[0]].rim[b], sides[list[1]].rim[b], sides[list[1]].rim[a]], n);
    };
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      join([i, j], j, 4 + j);
      join([i, 4], 4 + i, 4 + j);
      join([i, 5], i, j);
      join([i, j, 4], 4 + j);
      join([i, j, 5], j);
    }
    return this;
  }
  /** A roof with a ridge along x, or along z when it is turned. */
  roof(x, y, z, w, h, d, color, o = {}) {
    const { turn = false, over = 0.05, wall = color, thick = 0.02, made = TILES, skin = MATTE, ...more } = o;
    const [a, b] = turn ? [d / 2, w / 2] : [w / 2, d / 2];
    const to = (u, e, v) => (turn ? [x + v, e, z - u] : [x + u, e, z + v]);
    const [A, B] = [a + over, b + over];
    const low = y - (over * h) / b;
    const rim = mix(color, '#20282c', 0.3);
    for (const s of [1, -1]) {
      const f = [to(-A * s, low, B * s), to(A * s, low, B * s), to(A * s, y + h, 0), to(-A * s, y + h, 0)];
      const up = ([p, q, r]) => [p, q + thick, r];
      this.face(f.map(up), color, { made, ...more });
      // From the side one sees that it is not as thin as paper.
      this.face([f[0], f[1], up(f[1]), up(f[0])], rim);
      this.face([f[1], f[2], up(f[2]), up(f[1])], rim).face([f[3], f[0], up(f[0]), up(f[3])], rim);
      this.face([to(a * s, y, b * s), to(a * s, y, -b * s), to(a * s, y + h, 0)], wall, { made: skin });
    }
    return this.rod(to(-A, y + h + thick, 0), to(A, y + h + thick, 0), 0.014, rim);
  }
  /** Something round that stands on y. With a top of 0 it ends in a point. */
  tube(x, y, z, r, h, color, o = {}) {
    const { sides = 10, top = r, rows = 1, cap = color, lid = true, flat = sides < 6, made = MATTE, ...more } = o;
    const wide = Math.max(r, top);
    const each = flat ? 1 : Math.ceil(few(wide > 0.3 ? 36 : wide > 0.1 ? 20 : wide > 0.03 ? 12 : 8, 5) / sides);
    const n = made === WINDOWS || flat || !coarse ? sides * each : few(sides, 5);
    const long = Math.hypot(h, r - top);
    const at = (i, q, e) => [x + Math.cos((i / n) * TURN) * q, e, z - Math.sin((i / n) * TURN) * q];
    const way = i =>
      unit([(Math.cos((i / n) * TURN) * h) / long, (r - top) / long, (-Math.sin((i / n) * TURN) * h) / long]);
    const a = 8 * (this.walls % 20);
    if (made === WINDOWS) this.walls += Math.ceil(sides / 8);
    for (let i = 0; i < n; i++) {
      const j = i + 1;
      const [u, v] = [a + i / each, a + j / each];
      const ns = flat ? null : [way(i), way(j), way(j), way(i)];
      const how = { ...more, made, ns, n: way(i + 0.5), uv: by(2, [u, 0, v, 0, v, rows, u, rows]) };
      if (top) this.face([at(i, r, y), at(j, r, y), at(j, top, y + h), at(i, top, y + h)], color, how);
      else this.face([at(i, r, y), at(j, r, y), at(i, 0, y + h)], color, { ...how, ns: null });
    }
    if (!lid || !top) return this;
    const ring = Array.from({ length: n }, (_, i) => at(i, top, y + h));
    return this.face(ring, cap, { ...more, made: DRAWN.includes(made) ? MATTE : made });
  }
  /** Something turned on a lathe: its outline from below to above, as radius and height. */
  lathe(x, y, z, line, color, { sides = 24, sharp = 50, ...o } = {}) {
    const n = few(sides, 7);
    const first = this.n;
    const at = (i, [r, e]) => [x + Math.cos((i / n) * TURN) * r, y + e, z - Math.sin((i / n) * TURN) * r];
    for (let j = 1; j < line.length; j++)
      for (let i = 0; i < n; i++) {
        const [a, b] = [line[j - 1], line[j]];
        const list = [at(i, a), at(i + 1, a), at(i + 1, b), at(i, b)];
        if (!a[0]) list.splice(1, 1);
        else if (!b[0]) list.pop();
        this.face(list, color, o);
      }
    return this.soften(first, sharp);
  }
  /** A thin round bar from a to b: pipes, rails, ropes. */
  rod(a, b, r, color, o) {
    return this.pipe([a, b], r, color, o);
  }
  /** A round bar that follows a line with corners: the arm of a lamp, a gutter, a railing. */
  pipe(line, r, color, { sides = r > 0.02 ? 10 : 6, closed = false, ...o } = {}) {
    if (coarse && r < 0.006) return this;
    const n = few(sides, 3);
    const many = line.length;
    const ways = line.map((_, i) =>
      unit(
        sub(
          line[closed ? (i + 1) % many : Math.min(many - 1, i + 1)],
          line[closed ? (i + many - 1) % many : Math.max(0, i - 1)],
        ),
      ),
    );
    let u = unit(cross(Math.abs(ways[0][1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], ways[0]));
    const rings = line.map((p, i) => {
      u = unit(add(u, ways[i], -dot(u, ways[i])));
      const v = cross(ways[i], u);
      const d = around(n, t =>
        add(
          u.map(k => k * Math.cos(t)),
          v,
          Math.sin(t),
        ),
      );
      return { d, p: d.map(k => add(p, k, r)) };
    });
    for (let i = 0; i < (closed ? many : many - 1); i++)
      for (let j = 0; j < n; j++) {
        const [A, B, k] = [rings[i], rings[(i + 1) % many], (j + 1) % n];
        this.face([A.p[j], A.p[k], B.p[k], B.p[j]], color, { ...o, ns: [A.d[j], A.d[k], B.d[k], B.d[j]] });
      }
    if (closed || r < 0.01) return this;
    return this.face([...rings[0].p].reverse(), color, o).face(rings.at(-1).p, color, o);
  }
  /** A railing along a line on the floor: posts, and two bars between them. */
  rail(line, high, color, { every = 0.1, r = 0.0042, closed = false, ...o } = {}) {
    const ends = closed ? [...line, line[0]] : line;
    for (const k of coarse ? [] : [0.55, 1])
      this.pipe(
        line.map(p => add(p, [0, high * k, 0])),
        k === 1 ? r : r * 0.7,
        color,
        { sides: 5, closed, ...o },
      );
    for (let i = 1; i < ends.length && !coarse; i++) {
      const way = sub(ends[i], ends[i - 1]);
      const n = Math.max(1, Math.round(Math.hypot(...way) / every));
      for (let k = i > 1 ? 1 : 0; k <= n; k++) {
        const p = add(ends[i - 1], way, k / n);
        this.rod(p, add(p, [0, high, 0]), r * 0.8, color, { sides: 4, ...o });
      }
    }
    return this;
  }
  /** A straight bar from a to b. Thin ones are round. */
  beam(a, b, thick, color, { square = thick > 0.035, ...o } = {}) {
    if (!square) return this.rod(a, b, thick / 2, color, o);
    const way = unit(sub(b, a));
    const u = unit(cross(Math.abs(way[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], way)).map(v => (v * thick) / 2);
    const v = unit(cross(way, u)).map(k => (k * thick) / 2);
    const ring = p => by(2, [-1, -1, 1, -1, 1, 1, -1, 1]).map(([i, j]) => add(add(p, u, i), v, j));
    const [A, B] = [ring(a), ring(b)];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      this.face([A[i], A[j], B[j], B[i]], color, o);
    }
    return this.face(B, color, o).face(A.reverse(), color, o);
  }
  /**
   * A skin over a row of rings, each with as many points as the others: a hull, a body, a wing. The
   * color may be a function of the ring and the point. Rings that are `open` have a beginning and
   * an end, and then the order of their points says which side is the outer one.
   */
  loft(rings, color, { open = false, ends = true, sharp = 60, ...o } = {}) {
    const first = this.n;
    const n = rings[0].length;
    const tone = typeof color === 'function' ? color : () => color;
    let inside = false;
    if (!open) {
      const all = rings.flat();
      const middle = all.reduce((s, p) => add(s, p, 1 / all.length), [0, 0, 0]);
      let full = 0;
      for (let j = 1; j < rings.length; j++)
        for (let i = 0; i < n; i++) {
          const a = sub(rings[j - 1][i], middle);
          full += dot(a, cross(sub(rings[j - 1][(i + 1) % n], middle), sub(rings[j][i], middle)));
        }
      inside = full < 0;
    }
    for (let j = 1; j < rings.length; j++)
      for (let i = 0; i < (open ? n - 1 : n); i++) {
        const k = (i + 1) % n;
        const list = [rings[j - 1][i], rings[j - 1][k], rings[j][k], rings[j][i]];
        const good = list.filter((p, t) => Math.hypot(...sub(p, list[(t + 3) % 4])) > 1e-5);
        if (good.length > 2) this.face(inside ? good.reverse() : good, tone(j - 1, i), o);
      }
    this.soften(first, sharp);
    if (!ends || open) return this;
    const [a, b] = [[...rings[0]], [...rings.at(-1)]];
    this.face(inside ? a : a.reverse(), tone(0, 0), o);
    return this.face(inside ? b.reverse() : b, tone(rings.length - 2, 0), o);
  }
  /** A ball, or an egg. `lump` gives it bumps: how far out it goes for each direction. */
  ball(x, y, z, r, h, color, { sides = r > 0.05 ? 12 : 8, rows = r > 0.05 ? 8 : 6, lump = () => 1, ...o } = {}) {
    if (coarse && r < 0.01) return this;
    const [n, m] = [few(sides, 5), few(rows, 4)];
    const first = this.n;
    const at = (i, j) => {
      const e = (j / m - 0.5) * Math.PI;
      const d = [Math.cos((i / n) * TURN) * Math.cos(e), Math.sin(e), -Math.sin((i / n) * TURN) * Math.cos(e)];
      const k = lump(d);
      return [x + d[0] * r * k, y + h / 2 + (d[1] * h * k) / 2, z + d[2] * r * k];
    };
    for (let j = 0; j < m; j++)
      for (let i = 0; i < n; i++) {
        const list = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
        if (j === 0) list.splice(1, 1);
        else if (j === m - 1) list.pop();
        this.face(list, color, o);
      }
    return this.soften(first, 180);
  }

  /** Lets the light run over the edges between faces that meet at less than so many degrees. */
  soften(first, degrees) {
    const limit = Math.cos((degrees * Math.PI) / 180) - 1e-6;
    const a = this.corners;
    const places = new Map();
    for (let i = first * EACH; i < this.n * EACH; i += EACH) {
      const key = [0, 1, 2].reduce((n, k) => n * 131072 + Math.round(a[i + k] * 4e3) + 65536, 0);
      const list = places.get(key);
      if (list) list.push(i);
      else places.set(key, [i]);
    }
    for (const list of places.values()) {
      if (list.length < 2) continue;
      const ways = list.map(i => [a[i + 3], a[i + 4], a[i + 5]]);
      list.forEach((i, k) => {
        const sum = ways.reduce((s, w) => (dot(w, ways[k]) >= limit ? add(s, w) : s), [0, 0, 0]);
        [a[i + 3], a[i + 4], a[i + 5]] = unit(sum);
      });
    }
    return this;
  }
  /** Says how far everything from `first` on bends, when something bends it: a wing, a leg, a leaf. */
  bend(how, first = 0) {
    const a = this.corners;
    for (let i = first * EACH; i < this.n * EACH; i += EACH) a[i + 15] = how([a[i], a[i + 1], a[i + 2]]);
    return this;
  }
  /** All of another shape, turned, moved, larger or smaller, and with another color laid over its own. */
  put(other, x = 0, y = 0, z = 0, turn = 0, size = 1, color = null) {
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    this.#room(other.n, other.many);
    const [from, to] = [other.corners, this.corners];
    const o = this.n * EACH;
    to.set(from.subarray(0, other.n * EACH), o);
    for (let i = 0; i < other.n * EACH; i += EACH) {
      const k = o + i;
      to[k] = (c * from[i] + s * from[i + 2]) * size + x;
      to[k + 1] = from[i + 1] * size + y;
      to[k + 2] = (c * from[i + 2] - s * from[i]) * size + z;
      to[k + 3] = c * from[i + 3] + s * from[i + 5];
      to[k + 5] = c * from[i + 5] - s * from[i + 3];
      to[k + 9] = from[i + 9] || this.part;
      if (color) for (let n = 0; n < 3; n++) to[k + 6 + n] = (from[i + 6 + n] * color[n]) / 255;
    }
    for (let i = 0; i < other.many; i++) this.faces[this.many + i] = this.n + other.faces[i];
    this.n += other.n;
    this.many += other.many;
    if (other.#flat) this.leaves.put(other.#flat, x, y, z, turn, size, color);
    return this;
  }
  /** As the graphics card wants it: 32 bytes for each corner. */
  pack() {
    const bytes = new ArrayBuffer(this.n * 32);
    const f = new Float32Array(bytes);
    const small = new Int8Array(bytes);
    const whole = new Uint8Array(bytes);
    const a = this.corners;
    for (let i = 0, p = 0; i < this.n; i++, p += EACH) {
      const [q, b] = [i * 8, i * 32];
      [f[q], f[q + 1], f[q + 2], f[q + 6], f[q + 7]] = [a[p], a[p + 1], a[p + 2], a[p + 13], a[p + 14]];
      for (let k = 0; k < 3; k++) small[b + 12 + k] = Math.round(a[p + 3 + k] * 127);
      small[b + 15] = Math.round(a[p + 15] * 127);
      for (let k = 0; k < 3; k++) whole[b + 16 + k] = a[p + 6 + k];
      whole[b + 19] = Math.round(a[p + 16] * 255);
      // What it is, which building, how it looks, and its chance.
      [whole[b + 20], whole[b + 21], whole[b + 22], whole[b + 23]] = [a[p + 10], a[p + 9], a[p + 11], a[p + 12]];
    }
    return { bytes, index: this.faces.slice(0, this.many) };
  }
}

// The town

const C = {
  stone: '#a9b4b4',
  coping: '#cdd3cf',
  wet: '#4f6468',
  asphalt: '#555f64',
  paint: '#e4e6df',
  walk: '#aeb3ac',
  yard: '#9aa09b',
  grass: '#6d8f4e',
  sand: '#b9ab8a',
  leaf: '#76964b',
  leafdark: '#527a45',
  wood: '#8d6a4a',
  iron: '#353f44',
  steel: '#9fadb1',
  white: '#e9eae4',
  black: '#1e2428',
  red: '#b0352b',
  reddark: '#7f241d',
  amber: '#ffc24a',
  warm: '#ffd890',
  glass: '#22343d',
  brick: '#9c5a42',
};
/** What a building is painted with. All of it comes from its own color. */
const colors = base => ({
  base,
  wall: mix(base, '#8fa0a5', 0.36),
  dark: mix(base, '#243138', 0.66),
  edge: mix(base, '#dfe3df', 0.76),
  light: mix(base, '#8ff4ff', 0.5),
  roof: mix(base, '#8a3d2c', 0.55),
});

/** What stands around many times is made once, and then only put in its places. */
const kept = new Map();
const one = (name, make) => {
  const key = `${name} ${coarse}`;
  if (!kept.has(key)) kept.set(key, make(dice(name)));
  return kept.get(key);
};

/**
 * A card with leaves on it. The light on it is the light on the whole crown, so `round` says for
 * each of its corners which way it looks.
 */
function card(m, at, way, size, round, roll, shade) {
  const n = unit(way);
  const a = roll() * TURN;
  const side = unit(cross(Math.abs(n[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0], n));
  const u = add(
    side.map(k => k * Math.cos(a)),
    cross(n, side),
    Math.sin(a),
  );
  const v = cross(n, u);
  const k = size / 2;
  const list = by(2, [-k, -k, k, -k, k, k, -k, k]).map(([i, j]) => add(add(at, u, i), v, j));
  const l = roll() < 0.6 ? 0 : 0.5;
  const uv = by(2, [l + 0.004, 0.99, l + 0.496, 0.99, l + 0.496, 0.01, l + 0.004, 0.01]);
  const bends = [0.3, 0.7, 0.7, 0.3];
  m.leaves.face(list, [shade, shade, shade], { made: CARDS, uv, ns: list.map(round), bends });
}
/** A crown of leaves. Most of them lie near the outside, and deep inside it is dark. */
function crown(m, y, wide, tall, many, size, roll) {
  const lumps = around(5, () => [roll() * 2 - 1, roll() * 1.3 - 0.4, roll() * 2 - 1]);
  const lump = d => 0.84 + 0.2 * lumps.reduce((s, q) => s + Math.max(0, dot(d, q)) ** 3, 0);
  const round = p => unit([p[0] / wide, (p[1] - y) / tall + 0.25, p[2] / wide]);
  m.leaves.ball(0, y - tall * 0.6, 0, wide * 0.66, tall * 1.2, '#7f8768', { made: LEAF, lump });
  const n = coarse ? many * 0.4 : many;
  for (let i = 0; i < n; i++) {
    const e = 1 - ((i + 0.5) / n) * 1.8;
    const r = Math.sqrt(Math.max(0, 1 - e * e));
    const t = i * 2.4 + roll() * 0.5;
    const d = [Math.cos(t) * r, e, Math.sin(t) * r];
    const k = lump(d) * (0.66 + roll() * 0.3);
    const way = [d[0] + roll() - 0.5, d[1] * 0.8 + roll() - 0.3, d[2] + roll() - 0.5];
    const shade = 255 * (0.66 + 0.34 * Math.min(1, Math.max(0, (k - 0.5) * 1.8 + e * 0.4)));
    const at = [d[0] * k * wide, y + d[1] * k * tall, d[2] * k * wide];
    card(m, at, way, size * (0.85 + roll() * 0.35) * (coarse ? 1.5 : 1), round, roll, shade);
  }
}
const green = roll => mix(mix(C.leaf, C.leafdark, roll()), '#b5b04a', roll() * 0.25);
/** A tree in one of three ways. With s = 1 it is about as high as a house. */
function tree(m, x, y, z, s, roll) {
  const i = Math.floor(roll() * 3);
  const made = one(`tree ${i}`, r => {
    const t = new Shape();
    const [high, wide, tall] = by(3, [0.3, 0.25, 0.25, 0.36, 0.2, 0.31, 0.26, 0.28, 0.2])[i];
    const bow = [(r() - 0.5) * 0.06, (r() - 0.5) * 0.06];
    const at = k => [bow[0] * Math.sin(k * 2.4), high * k * 1.25, bow[1] * Math.sin(k * 2.9)];
    const bark = { made: WOOD, rough: 0.95 };
    const ring = k => around(8, a => add(at(k), [Math.cos(a), 0, -Math.sin(a)], 0.024 * (k ? 1 - k * 0.6 : 1.6)));
    t.loft([0, 0.12, 0.4, 0.7, 1].map(ring), '#7a6a59', bark);
    for (let k = 0; k < 6; k++) {
      const a = k * 2.4 + r();
      const from = at(0.5 + k * 0.08);
      const to = add(from, [Math.cos(a) * wide * 0.66, high * 0.34, -Math.sin(a) * wide * 0.66]);
      t.rod(from, to, 0.0075, '#7a6a59', { sides: 5, ...bark });
    }
    crown(t, high + tall * 0.42, wide, tall, 62, 0.19, r);
    return t;
  });
  m.put(made, x, y, z, roll() * TURN, s, green(roll));
}
/** A bush, round and low. */
function bush(m, x, y, z, s, roll = dice(`${x} ${z}`)) {
  const made = one('bush', r => {
    const t = new Shape();
    crown(t, 0.045, 0.1, 0.085, 22, 0.11, r);
    return t;
  });
  m.put(made, x, y, z, roll() * TURN, s, green(roll));
}
/** A hedge from a to b, cut every spring. */
function hedge(m, [x0, z0], [x1, z1]) {
  const long = Math.hypot(x1 - x0, z1 - z0);
  const roll = dice(`${x0} ${z0}`);
  const t = new Shape();
  t.leaves.box(0, 0, 0, long, 0.1, 0.05, '#7f8768', { made: LEAF });
  const n = Math.round((long / 0.055) * (coarse ? 0.5 : 1));
  for (let i = 0; i < n; i++)
    for (const s of [-1, 0, 1]) {
      const at = [(((i + roll()) / n) * 2 - 1) * (long / 2), s ? 0.05 + roll() * 0.03 : 0.1, s * 0.026];
      const way = [roll() - 0.5, s ? 0.4 : 1, s + (roll() - 0.5) * 0.6];
      card(t, at, way, 0.085, () => unit([0, s ? 0.5 : 1, s]), roll, 205 + roll() * 50);
    }
  m.put(t, (x0 + x1) / 2, 0.03, (z0 + z1) / 2, Math.atan2(z0 - z1, x1 - x0), 1, mix(C.leaf, C.leafdark, 0.55));
}

function bench(m, x, z, turn) {
  const made = one('bench', () => {
    const t = new Shape();
    for (const k of [-0.022, 0, 0.022]) t.box(0, 0.046, k, 0.2, 0.007, 0.017, C.wood, { made: WOOD, edge: 0.002 });
    for (const k of [0.066, 0.086]) t.box(0, k, -0.034 - k * 0.1, 0.2, 0.014, 0.006, C.wood, { made: WOOD });
    for (const s of [-0.075, 0.075])
      t.pipe(
        [
          [s, 0, 0.026],
          [s, 0.044, 0.026],
          [s, 0.044, -0.028],
          [s, 0.1, -0.046],
        ],
        0.0042,
        C.iron,
      ).rod([s, 0.044, -0.028], [s, 0, -0.034], 0.0042, C.iron);
    return t;
  });
  m.put(made, x, 0.035, z, turn);
}
/** A lamp for the street. Its light comes from 0.11 in front of it. */
function streetlamp(m, x, z, turn) {
  const made = one('lamp', () => {
    const t = new Shape();
    const line = by(3, [0, 0.03, 0, 0, 0.44, 0, 0.012, 0.487, 0, 0.044, 0.514, 0, 0.085, 0.52, 0]);
    t.tube(0, 0, 0, 0.018, 0.045, C.iron, { top: 0.011 }).pipe(line, 0.0062, C.iron);
    t.box(0.108, 0.511, 0, 0.066, 0.013, 0.032, C.iron, { edge: 0.004 });
    return t.box(0.11, 0.506, 0, 0.05, 0.006, 0.024, C.warm, { made: LAMP, under: true, edge: 0 });
  });
  m.put(made, x, 0.035, z, turn);
}
/** A round dish at a place, turned to somewhere, on an arm of its own. */
function dish(m, at, way, r, color) {
  const w = unit(way);
  const u = unit(cross([0, 1, 0], w));
  const v = cross(w, u);
  const ring = k =>
    around(few(20, 9), t => add(add(add(at, w, r * 0.42 * k * k), u, Math.cos(t) * r * k), v, Math.sin(t) * r * k));
  const rings = [0.05, 0.35, 0.7, 1].map(ring);
  const first = m.n;
  m.loft(
    rings.map(q => [...q, q[0]]),
    color,
    { open: true, rough: 0.4 },
  );
  m.loft(
    rings.map(q => [...q, q[0]].reverse()),
    mix(color, C.white, 0.6),
    { open: true, rough: 0.4 },
  );
  m.soften(first, 60).pipe(rings[3], 0.006, C.steel, { closed: true });
  const end = add(at, w, r * 0.95);
  for (const i of [0, 1, 2]) m.rod(rings[2][Math.floor((i * rings[2].length) / 3)], end, 0.0035, C.iron);
  m.ball(end[0], end[1] - 0.016, end[2], 0.014, 0.032, '#dfe3df').rod(at, add(at, w, -0.07), 0.012, C.iron);
}

/** A thin mast on a roof. Its tip is where the lamp of the building goes. */
function mast(m, x, y, z, h, c) {
  m.box(x, y, z, 0.06, 0.022, 0.06, c.dark).tube(x, y, z, 0.011, h * 0.55, c.edge, { top: 0.008 });
  m.rod([x, y + h * 0.5, z], [x, y + h, z], 0.0055, c.edge);
  for (const t of [0.5, 2.6, 4.7])
    m.rod([x + Math.cos(t) * 0.1, y, z + Math.sin(t) * 0.1], [x, y + h * 0.54, z], 0.0022, C.iron);
  return [x, y + h, z];
}
/** Where people come in: a step, two doors of glass, and a roof on thin posts. */
function door(m, x, z, c, w = 0.26) {
  m.box(x, 0.03, z + 0.055, w + 0.12, 0.018, 0.13, C.coping, { made: GROUND });
  m.box(x, 0.048, z + 0.002, w, 0.19, 0.016, C.warm, { made: LAMP, edge: 0 });
  for (const k of [-0.5, 0, 0.5]) m.box(x + k * w, 0.048, z + 0.008, 0.012, 0.2, 0.02, c.dark, { edge: 0 });
  m.box(x, 0.24, z + 0.06, w + 0.1, 0.016, 0.15, c.dark, { under: true, edge: 0.004 });
  for (const s of [-1, 1])
    m.rod([x + (s * w) / 2, 0.048, z + 0.115], [x + (s * w) / 2, 0.24, z + 0.115], 0.005, C.steel);
}
/** A line of light up a wall. It runs as long as somebody works in there. */
const line = (m, x, y, z, h, c) => m.box(x, y, z, 0.034, h, 0.034, c.light, { made: STRIP, cell: [1, 0.11] });
/** A ladder on a wall that looks along x. */
function ladder(m, x, y0, y1, z, color = C.iron) {
  for (const s of [-0.03, 0.03]) m.rod([x, y0, z + s], [x, y1, z + s], 0.0045, color, { sides: 5 });
  for (let y = y0 + 0.03; y < y1 - 0.02 && !coarse; y += 0.045)
    m.rod([x, y, z - 0.03], [x, y, z + 0.03], 0.003, color, { sides: 4 });
}
/** A flat roof: a wall around it, and the machines every large house has up there. */
function roof(m, x, y, z, w, d, c, units = 3) {
  m.box(x, y, z, w, 0.016, d, c.edge, { top: '#868d89', under: true });
  for (const s of [-1, 1]) {
    m.box(x, y + 0.016, z + (s * (d - 0.026)) / 2, w, 0.036, 0.026, c.edge, { edge: 0.005 });
    m.box(x + (s * (w - 0.026)) / 2, y + 0.016, z, 0.026, 0.036, d - 0.052, c.edge, { edge: 0.005 });
  }
  for (const [i, [a, b]] of by(2, [0.28, 0.26, -0.28, 0.28, 0.27, -0.27, -0.27, -0.28]).entries()) {
    if (i >= units) break;
    const [u, v] = [x + a * w, z + b * d];
    m.box(u, y + 0.016, v, 0.12, 0.066, 0.09, '#b3bbb9', { rough: 0.45 });
    m.tube(u, y + 0.082, v, 0.034, 0.01, '#6c777b', { sides: 14, cap: '#1b2125' });
    m.rod([u + 0.05, y + 0.05, v], [x, y + 0.05, v], 0.006, C.steel, { made: METAL });
  }
}
/** A terrace: grass, bushes, and a railing so that nobody falls down. */
function terrace(m, x, y, z, w, d, c, places, roll) {
  m.box(x, y, z, w, 0.026, d, c.edge, { under: true });
  m.box(x, y + 0.022, z, w - 0.07, 0.012, d - 0.07, C.grass, { made: GRASS, edge: 0 });
  const [a, b] = [w / 2 - 0.02, d / 2 - 0.02];
  const ring = by(2, [-a, b, a, b, a, -b, -a, -b]).map(([u, v]) => [x + u, y + 0.026, z + v]);
  m.rail(ring, 0.06, c.edge, { closed: true, every: 0.12 });
  for (const [u, v, s] of by(3, places))
    if (s > 2) tree(m, x + u, y + 0.03, z + v, s / 8, roll);
    else bush(m, x + u, y + 0.03, z + v, s, roll);
}

/** Four towers, so that a town of agents does not look like a row of boxes. */
const TOWERS = [
  /** Two steps, with ribs up the walls and a garden on the lower roof. */
  (m, high, roll, c) => {
    const step = high * 0.6;
    const ribs = (w, y, h, n) => {
      for (let i = 0; i <= n; i++)
        for (const s of [-1, 1]) {
          const t = ((i / n) * 2 - 1) * (w / 2);
          m.box(t, y, (s * (w + 0.012)) / 2, 0.016, h, 0.03, c.edge, { edge: 0.003 });
          m.box((s * (w + 0.012)) / 2, y, t, 0.03, h, 0.016, c.edge, { edge: 0.003 });
        }
    };
    m.box(0, 0.045, 0, 0.94, 0.28, 0.94, c.dark, { cell: [0.19, 0.28], style: TALL });
    for (const [x, z] of by(2, [0.48, 0.48, -0.48, 0.48, 0.48, -0.48, -0.48, -0.48]))
      m.box(x, 0.045, z, 0.06, 0.29, 0.06, c.edge, { made: GROUND });
    m.box(0, 0.325, 0, 1.06, 0.035, 1.06, c.edge, { under: true });
    m.box(0, 0.36, 0, 0.96, step - 0.36, 0.96, c.wall, { cell: [0.16, 0.2], style: TALL });
    ribs(0.96, 0.36, step - 0.36, 6);
    terrace(m, 0, step, 0, 1.06, 1.06, c, [0.42, 0.42, 1.1, -0.42, 0.42, 4.4, 0.43, -0.42, 4.1, 0.43, 0.08, 0.9], roll);
    m.box(0, step + 0.03, 0, 0.68, high - step - 0.03, 0.68, c.wall, { cell: [0.17, 0.2], style: TALL });
    ribs(0.68, step + 0.03, high - step - 0.03, 4);
    roof(m, 0, high, 0, 0.76, 0.76, c, 3);
    m.box(0.02, high + 0.016, -0.02, 0.26, 0.13, 0.26, c.dark, { made: RIBS });
    door(m, 0, 0.47, c);
    line(m, 0.49, 0.36, 0.49, step - 0.36, c);
    return mast(m, 0.02, high + 0.146, -0.02, 0.38, c);
  },
  /** Blocks on top of each other, each a little out of line, with light between them. */
  (m, high, roll, c) => {
    const many = high > 2 ? 4 : 3;
    const h = (high - 0.045) / many;
    let under = null;
    for (let i = 0; i < many; i++) {
      const w = [0.98, 0.84, 0.92, 0.74][i];
      const [x, z] = i ? [(roll() - 0.5) * 0.2, (roll() - 0.5) * 0.2] : [0, 0];
      const y = 0.045 + i * h;
      if (under) terrace(m, under[0], y - 0.03, under[1], under[2], under[2], c, [], roll);
      m.box(x, y, z, w, h - 0.07, w, c.wall, { cell: i ? [0.155, 0.2] : [0.19, 0.26], style: i ? BAND : TALL });
      for (const s of [-1, 1])
        for (const t of [-1, 1]) m.box(x + (s * w) / 2, y, z + (t * w) / 2, 0.045, h - 0.07, 0.045, c.edge);
      m.box(x, y + h - 0.075, z, w - 0.1, 0.05, w - 0.1, C.warm, { made: LAMP, edge: 0 });
      if (i) line(m, x + w / 2 + 0.01, y, z + w / 2 + 0.01, h - 0.07, c);
      if (under && under[2] > w + 0.05)
        bush(m, under[0] - under[2] / 2 + 0.06, y, under[1] + under[2] / 2 - 0.06, 0.7, roll);
      under = [x, z, w + 0.05];
    }
    terrace(
      m,
      under[0],
      high - 0.03,
      under[1],
      under[2],
      under[2],
      c,
      [0.24, 0.26, 4.2, -0.26, 0.24, 1.1, 0.27, -0.24, 1],
      roll,
    );
    const [x, z] = [under[0] - 0.14, under[1] - 0.14];
    m.box(x, high, z, 0.3, 0.15, 0.3, c.dark, { made: RIBS });
    door(m, 0.1, 0.49, c);
    return mast(m, x, high + 0.15, z, 0.38, c);
  },
  /** A slab with bands of glass and blades against the sun, and the stairs as a tower of their own. */
  (m, high, roll, c) => {
    const slab = high * 0.88;
    m.box(0, 0.045, -0.18, 1.1, slab - 0.045, 0.58, c.wall, { cell: [0.22, 0.2], style: BAND });
    const floors = Math.round((slab - 0.045) / 0.2);
    for (let i = 1; i <= floors; i++)
      m.box(0, 0.045 + (i * (slab - 0.045)) / floors - 0.012, -0.18, 1.17, 0.009, 0.65, c.edge, {
        under: true,
        edge: 0,
      });
    roof(m, 0, slab, -0.18, 1.14, 0.62, c, 4);
    m.box(-0.26, 0.045, 0.24, 0.32, high - 0.045, 0.34, c.dark, { cell: [0.16, 0.2], style: TALL });
    for (const [x, z] of by(2, [-0.42, 0.41, -0.1, 0.41]))
      m.box(x, 0.045, z, 0.04, high - 0.045, 0.04, c.edge, { made: GROUND });
    m.box(-0.26, high, 0.24, 0.38, 0.04, 0.4, c.edge, { under: true });
    m.box(0.28, 0.045, 0.34, 0.66, high * 0.3, 0.5, c.wall, { cell: [0.165, 0.2] });
    terrace(m, 0.28, high * 0.3 + 0.045, 0.34, 0.7, 0.54, c, [0.18, 0.1, 4.6, -0.16, 0.14, 1.1, -0.2, -0.1, 0.9], roll);
    door(m, 0.28, 0.59, c);
    line(m, -0.085, 0.045, 0.43, high - 0.06, c);
    return mast(m, -0.26, high + 0.04, 0.24, 0.44, c);
  },
  /** A round one under a dome of glass. */
  (m, high, roll, c) => {
    m.tube(0, 0.045, 0, 0.5, 0.29, c.dark, { sides: 16, made: WINDOWS, style: TALL, cap: c.edge });
    for (const [x, z] of around(8, a => [Math.cos(a + 0.2) * 0.56, Math.sin(a + 0.2) * 0.56]))
      m.tube(x, 0.045, z, 0.022, 0.29, c.edge, { sides: 12 });
    m.tube(0, 0.335, 0, 0.6, 0.03, c.edge, { sides: 24 });
    const rows = Math.round((high - 0.42) / 0.2);
    m.tube(0, 0.365, 0, 0.51, high - 0.42, c.wall, { sides: 16, rows, made: WINDOWS, style: BAND });
    for (let i = 1; i <= rows; i++)
      m.tube(0, 0.365 + (i * (high - 0.42)) / rows - 0.012, 0, 0.535, 0.014, c.edge, { sides: 32 });
    m.tube(0, high - 0.055, 0, 0.57, 0.05, c.edge, { sides: 24 });
    m.rail(
      around(20, a => [Math.cos(a) * 0.53, high - 0.005, Math.sin(a) * 0.53]),
      0.06,
      c.edge,
      { closed: true, every: 0.17 },
    );
    m.tube(0, high - 0.005, 0, 0.36, 0.1, C.warm, { sides: 20, made: LAMP });
    const shell = [0, 0.2, 0.4, 0.6, 0.8, 1].map(k => [
      0.4 * Math.cos((k * Math.PI) / 2),
      0.25 * Math.sin((k * Math.PI) / 2),
    ]);
    m.lathe(0, high + 0.095, 0, shell, mix(c.dark, C.glass, 0.5), { made: GLASS, rough: 0.12 });
    for (const [x, z] of around(12, a => [Math.cos(a), Math.sin(a)]))
      m.pipe(
        shell.map(([r, y]) => [x * (r + 0.004), high + 0.097 + y, z * (r + 0.004)]),
        0.006,
        c.edge,
      );
    for (const r of [0, 2])
      m.pipe(
        around(24, a => [Math.cos(a) * shell[r][0], high + 0.1 + shell[r][1], Math.sin(a) * shell[r][0]]),
        0.009,
        c.edge,
        { closed: true },
      );
    door(m, 0, 0.5, c);
    for (const a of [0.4, 2.5, 4.6]) line(m, Math.cos(a) * 0.53, 0.365, Math.sin(a) * 0.53, high - 0.43, c);
    return mast(m, 0, high + 0.34, 0, 0.34, c);
  },
];

/** A container, or a hall of sheet metal: ribs all around, and a frame that holds them. */
function crate(m, x, y, z, w, h, d, color, turn = 0) {
  const t = new Shape(m.part).box(0, 0, 0, w, h, d, color, { made: RIBS, edge: 0.005 });
  for (const s of [-1, 1])
    for (const k of [-1, 1])
      t.box((s * w) / 2, 0, (k * d) / 2, 0.012, h + 0.002, 0.012, mix(color, C.black, 0.25), { edge: 0 });
  m.put(t, x, y, z, turn);
}
/** A barrel with its two rings. */
const barrel = (m, x, y, z, color) =>
  m.lathe(
    x,
    y,
    z,
    by(
      2,
      [
        0.026, 0, 0.026, 0.022, 0.029, 0.026, 0.026, 0.03, 0.026, 0.052, 0.029, 0.056, 0.026, 0.06, 0.026, 0.082, 0.022,
        0.082, 0, 0.078,
      ],
    ),
    color,
    { sides: 14, sharp: 30, rough: 0.4 },
  );
/** A tank with its cap, a walk around the top, and a ladder that leads there. */
function tank(m, x, z, r, h, color, c) {
  m.tube(x, 0.03, z, r + 0.02, 0.035, C.stone, { sides: 24, made: GROUND });
  const line = [
    [r, 0],
    [r, h],
    [r * 0.96, h + 0.03],
    [r * 0.7, h + 0.065],
    [r * 0.3, h + 0.085],
    [0, h + 0.09],
  ];
  m.lathe(x, 0.065, z, line, color, { sides: 36, sharp: 40, made: METAL, rough: 0.42 });
  for (const k of [0.02, 0.27, 0.52, 0.77])
    m.tube(x, 0.065 + h * k, z, r + 0.005, 0.014, mix(color, c.dark, 0.3), { sides: 24 });
  m.tube(x, 0.05 + h, z, r + 0.045, 0.012, C.steel, { sides: 24 });
  const ring = around(few(18, 8), a => [x + Math.cos(a) * (r + 0.038), 0.06 + h, z + Math.sin(a) * (r + 0.038)]);
  m.rail(ring, 0.06, c.edge, { closed: true, every: 0.1 });
  ladder(m, x + r + 0.012, 0.05, h + 0.1, z);
  m.tube(x, 0.15 + h, z, 0.03, 0.03, C.steel, { sides: 12 });
  return [x, h + 0.16, z];
}

/**
 * Each kind of building. It stands at 0 and has 1.5 in each direction. What it gives back is the
 * place of its lamp, and over that goes its name. `c` are its colors, all made from its own one.
 */
const BUILDINGS = {
  agent(m, { size }, roll, c, more) {
    const t = new Shape(m.part, 3e3).box(0, 0.03, 0, 1.16, 0.015, 1.2, C.coping, { made: GROUND, edge: 0.006 });
    const [x, y, z] = TOWERS[more.nth % 4](t, 1.1 + size * 0.56, roll, c);
    // Not in the middle, because beside it stands the garage.
    m.put(t, -0.16, 0, 0);
    return [x - 0.16, y, z];
  },

  /** A hall of brick with a roof like a saw, and a chimney that smokes as long as something is made in there. */
  works(m, { size }, roll, c, more) {
    const h = 0.56 + size * 0.11;
    const [q, w, d, z] = [-0.18, 1.06, 0.9, 0.12];
    const y = h + 0.03;
    const brick = mix(c.base, C.brick, 0.42);
    m.box(q, 0.03, z, w + 0.02, 0.08, d + 0.02, C.stone, { made: STONE });
    m.box(q, 0.11, z, w, h - 0.08, d, brick, { cell: [0.177, h - 0.08], style: 3 });
    for (let i = 0; i <= 6; i++)
      for (const s of [-1, 1])
        m.box(q + (i / 3 - 1) * (w / 2), 0.11, z + (s * d) / 2, 0.036, h - 0.1, 0.028, brick, {
          made: BRICK,
          edge: 0.004,
        });
    for (let i = 0; i <= 5; i++)
      for (const s of [-1, 1])
        m.box(q + (s * w) / 2, 0.11, z + (i / 2.5 - 1) * (d / 2), 0.028, h - 0.1, 0.036, brick, {
          made: BRICK,
          edge: 0.004,
        });
    m.box(q, y - 0.045, z, w + 0.05, 0.045, d + 0.05, c.edge, { made: GROUND });
    for (let i = 0; i < 4; i++) {
      const a = q - w / 2 + (i * w) / 4;
      const b = a + w / 4;
      const [low, high] = [1, -1].map(s => e => [e === 0 ? a : b, y + (e === 2 ? 0.25 : 0), z + (s * d) / 2]);
      const glass = { made: WINDOWS, style: TALL, uv: by(2, [0, 0, 7, 0, 7, 1, 0, 1]) };
      m.face([low(1), high(1), high(2), low(2)], c.dark, glass);
      m.face([low(0), low(2), high(2), high(0)], mix(c.edge, '#8a9496', 0.4), { made: RIBS });
      m.face([low(0), low(1), low(2)], brick, { made: BRICK }).face([high(1), high(0), high(2)], brick, {
        made: BRICK,
      });
      m.rod(add(low(2), [0, 0, 0.02]), add(high(2), [0, 0, -0.02]), 0.011, c.dark);
      for (const e of [low, high]) m.rod(e(0), e(2), 0.009, c.edge).rod(e(1), e(2), 0.009, c.edge);
      m.box(b - 0.008, y, z, 0.03, 0.014, d, C.steel, { edge: 0 });
    }
    // The chimney, with rings of iron, a red band, and the steps that somebody climbs once a year
    const top = h + 1.05;
    m.box(-0.5, 0.03, -0.5, 0.28, 0.16, 0.28, brick, { made: BRICK });
    m.tube(-0.5, 0.19, -0.5, 0.105, top - 0.16, brick, { sides: 24, top: 0.068, made: BRICK });
    for (const k of [0.3, 0.5, 0.7]) m.tube(-0.5, top * k, -0.5, 0.113 - k * 0.036, 0.012, C.iron, { sides: 24 });
    for (const k of [0.84, 0.93])
      m.tube(-0.5, top * k, -0.5, 0.0795, 0.06, C.red, { sides: 24, top: 0.0775, lid: false });
    m.lathe(
      -0.5,
      top + 0.02,
      -0.5,
      by(2, [0.07, 0, 0.086, 0.012, 0.086, 0.034, 0.06, 0.036, 0.056, 0.01, 0, 0.008]),
      C.stone,
      { sides: 24, sharp: 30 },
    );
    ladder(m, -0.385, 0.2, top * 0.8, -0.5);
    // A kettle beside it, and the pipe between the two
    const kettle = by(2, [0.14, 0, 0.14, h + 0.3, 0.12, h + 0.35, 0.07, h + 0.385, 0, h + 0.395]);
    m.lathe(-0.1, 0.03, -0.5, kettle, mix(c.edge, C.steel, 0.5), { made: METAL, sides: 28, sharp: 40 });
    for (const k of [0.24, h, h + 0.24]) m.tube(-0.1, k, -0.5, 0.146, 0.014, c.dark, { sides: 24 });
    m.pipe(
      [
        [-0.1, h + 0.42, -0.5],
        [-0.1, h + 0.48, -0.5],
        [-0.13, h + 0.5, -0.5],
        [-0.44, h + 0.5, -0.5],
      ],
      0.018,
      C.steel,
      { made: METAL },
    );
    m.pipe(
      [
        [0.24, 0.03, -0.42],
        [0.24, 0.2, -0.42],
        [0.22, 0.22, -0.43],
        [0.02, 0.22, -0.47],
      ],
      0.014,
      C.red,
    );
    door(m, -0.44, z + d / 2 + 0.012, c, 0.28);
    for (const [i, x] of [-0.12, 0.06, 0.24].entries()) {
      const s = 0.1 + roll() * 0.02;
      const yard = z + d / 2 + 0.095;
      m.box(x, 0.03, yard, s + 0.02, 0.012, s + 0.02, C.wood, { made: WOOD });
      if (i === 1)
        for (const [a, b] of by(2, [-0.03, -0.03, 0.03, -0.03, 0, 0.032]))
          barrel(m, x + a, 0.042, yard + b, [c.base, C.red, '#3f6b78'][(a > 0) + (b > 0)]);
      else m.box(x, 0.042, yard, s, s * 0.8, s, mix(C.wood, '#c9a36b', 0.4), { made: WOOD });
    }
    more.smoke = [-0.5, top + 0.07, -0.5];
    return [q, y + 0.34, z];
  },

  /** A warehouse with tanks, and containers in the yard. */
  store(m, { size }, roll, c, { out }) {
    const h = 0.5 + size * 0.09;
    const [q, w, z] = [-0.18, 1.06, 0.3];
    m.box(q, 0.03, z, w + 0.02, 0.07, 0.64, C.stone, { made: STONE });
    m.box(q, 0.1, z, w, h - 0.07, 0.62, c.wall, { made: RIBS, edge: 0.006 });
    for (const s of [-1, 1]) {
      const high = { cell: [0.14, 0.13], style: TALL, edge: 0.004 };
      m.box(q, h - 0.14, z + s * 0.31, w - 0.14, 0.13, 0.012, c.edge, high);
      m.box(q + (s * w) / 2, h - 0.14, z, 0.012, 0.13, 0.5, c.edge, high);
      for (const k of [-1, 1]) m.box(q + (s * w) / 2, 0.1, z + k * 0.31, 0.03, h - 0.07, 0.03, c.edge);
    }
    m.roof(q, h + 0.03, z, w, 0.19, 0.62, c.dark, { wall: c.wall, skin: RIBS, made: RIBS });
    for (const x of [q - 0.34, q, q + 0.34]) {
      m.tube(x, h + 0.2, z, 0.034, 0.055, C.steel, { sides: 12 });
      m.lathe(x, h + 0.255, z, by(2, [0.03, 0, 0.056, 0.022, 0.058, 0.044, 0.036, 0.07, 0, 0.078]), C.steel, {
        made: METAL,
        sides: 16,
      });
    }
    for (const s of [-1, 1])
      m.pipe(
        [
          [q + s * (w / 2 + 0.02), h + 0.015, z + 0.35],
          [q + s * (w / 2 + 0.02), 0.09, z + 0.35],
        ],
        0.011,
        c.edge,
      ).rod([q - w / 2, h + 0.012, z + s * 0.367], [q + w / 2, h + 0.012, z + s * 0.367], 0.012, c.edge);
    door(m, 0.14, z + 0.314, c, 0.24);
    m.box(-0.36, 0.05, z + 0.312, 0.42, h * 0.58, 0.016, mix(c.dark, '#c8cfca', 0.3), { made: RIBS, edge: 0.004 });
    m.box(-0.36, 0.05 + h * 0.58, z + 0.33, 0.5, 0.02, 0.07, c.dark, { under: true });
    const shell = mix(c.edge, c.wall, 0.25);
    const tip = tank(m, -0.44, -0.36, 0.28, h + 0.42 + size * 0.08, shell, c);
    tank(m, 0.13, -0.38, 0.22, h + 0.2 + size * 0.08, shell, c);
    m.pipe(
      [
        [-0.18, 0.2, -0.3],
        [-0.13, 0.2, -0.3],
        [-0.1, 0.2, -0.32],
        [-0.05, 0.2, -0.36],
      ],
      0.018,
      C.steel,
      { made: METAL },
    );
    m.pipe(
      [
        [-0.44, 0.28, -0.1],
        [-0.44, 0.28, -0.03],
        [-0.44, 0.28, 0],
      ],
      0.022,
      C.red,
    );
    m.pipe(
      around(12, a => [-0.115, 0.265 + Math.cos(a) * 0.03, -0.31 + Math.sin(a) * 0.03]),
      0.004,
      C.red,
      { closed: true },
    );
    for (const [i, color] of [c.base, '#c98b3a', '#d4d4ca', '#4d7186', '#a5493a'].slice(0, size).entries())
      crate(m, 0.6, 0.032 + (i % 2) * 0.122, out * ((i >> 1) * 0.21 - 0.58), 0.15, 0.12, 0.19, color);
    return tip;
  },

  /** A mast for everything that is connected from outside. */
  outside(m, { size }, roll, c, { out }) {
    const top = 1.7 + size * 0.32;
    const low = 0.4;
    m.box(-0.08, 0.03, 0.12, 0.94, 0.05, 0.8, C.stone, { made: STONE });
    m.box(-0.08, 0.08, 0.12, 0.92, 0.28, 0.78, mix(c.wall, '#c9cdc6', 0.3), { cell: [0.184, 0.28], style: TALL });
    roof(m, -0.08, 0.36, 0.12, 0.98, 0.84, c, 0);
    for (const [x, z] of by(2, [0.56, -0.42 * out, 0.56, -0.22 * out])) {
      m.box(x, 0.032, z, 0.24, 0.15, 0.15, '#b9c1be', { rough: 0.45 }).tube(x, 0.182, z, 0.05, 0.012, '#6c777b', {
        sides: 16,
        cap: '#1b2125',
      });
    }
    m.box(-0.5, 0.032, -0.52, 0.32, 0.16, 0.2, c.wall, { made: RIBS });
    /** One of its four legs, at some height. */
    const at = (i, y) => {
      const [a, b] = by(2, [1, 1, 1, -1, -1, -1, -1, 1])[i % 4];
      const k = between(0.25, 0.035, (y - low) / (top - low));
      return [a * k - 0.05, y, b * k + 0.05];
    };
    let y = low;
    for (let n = 0; y < top - 0.12; n++) {
      const e = Math.min(top, y + between(0.34, 0.16, (y - low) / (top - low)));
      const paint = n % 2 ? C.white : '#c4453a';
      for (let i = 0; i < 4; i++) {
        m.rod(at(i, y), at(i, e), 0.0115, paint, { sides: 7 }).rod(at(i, e), at(i + 1, e), 0.007, paint, { sides: 5 });
        m.rod(at(i, y), at(i + 1, e), 0.0062, paint, { sides: 5 }).rod(at(i + 1, y), at(i, e), 0.0062, paint, {
          sides: 5,
        });
      }
      y = e;
    }
    for (const k of [0.5, 0.78]) {
      const [e, half] = [low + (top - low) * k, between(0.3, 0.09, k)];
      m.box(-0.05, e, 0.05, half * 2, 0.012, half * 2, C.steel, { under: true });
      m.rail(
        by(2, [-1, 1, 1, 1, 1, -1, -1, -1]).map(([a, b]) => [a * half - 0.05, e + 0.012, b * half + 0.05]),
        0.07,
        C.steel,
        { closed: true },
      );
      // Flat ones, for telephones
      for (const [a, b] of by(2, [1, 0, -0.5, 0.87, -0.5, -0.87])) {
        const t = new Shape(m.part).box(0, 0, 0, 0.022, 0.17, 0.05, C.white, { edge: 0.006 });
        m.put(t, a * (half + 0.035) - 0.05, e + 0.03, b * (half + 0.035) + 0.05, Math.atan2(-b, a));
      }
    }
    ladder(m, 0.02, low, top - 0.1, 0.05, C.steel);
    dish(m, [0.14, top * 0.6, 0.18], [0.8, 0.2, 0.7], 0.18, c.edge);
    dish(m, [-0.17, top * 0.46, 0.22], [-0.5, 0.25, 1], 0.13, c.edge);
    dish(m, [-0.38, 0.5, 0.3], [0.3, 1, 0.8], 0.17, c.edge);
    m.tube(-0.38, 0.376, 0.3, 0.03, 0.1, C.iron, { top: 0.02, sides: 12 });
    return mast(m, -0.05, y, 0.05, 0.16, c);
  },

  /** A house with a garden. */
  people(m, { size }, roll, c, { out }) {
    const h = 0.42 + size * 0.07;
    const wall = mix('#e6dccb', c.base, 0.08);
    const pane = { cell: [0.2, 0.22], edge: 0.006 };
    const trim = '#e7e3d8';
    m.box(-0.08, 0.03, -0.1, 0.94, 0.05, 0.68, C.stone, { made: STONE });
    m.box(-0.08, 0.08, -0.1, 0.92, h - 0.05, 0.66, wall, pane);
    m.roof(-0.08, h + 0.03, -0.1, 0.92, 0.36, 0.66, c.roof, { wall, over: 0.07 });
    m.box(0.26, 0.03, 0.26, 0.4, 0.05, 0.36, C.stone, { made: STONE });
    m.box(0.26, 0.08, 0.26, 0.38, h - 0.09, 0.34, wall, pane);
    m.roof(0.26, h - 0.01, 0.26, 0.38, 0.22, 0.36, c.roof, { turn: true, wall });
    for (const s of [-1, 1])
      m.rod([-0.61, h + 0.0, -0.1 + s * 0.405], [0.45, h + 0.0, -0.1 + s * 0.405], 0.011, '#8d999c', { made: METAL });
    m.pipe(
      [
        [-0.6, h, 0.3],
        [-0.555, h - 0.05, 0.245],
        [-0.555, 0.04, 0.245],
      ],
      0.0075,
      '#8d999c',
      { made: METAL },
    );
    // Two small windows look out of the roof
    for (const x of [-0.3, -0.02]) {
      const t = new Shape(m.part).box(0, 0, 0, 0.17, 0.15, 0.2, wall, { cell: [0.17, 0.15], edge: 0.004 });
      m.put(
        t.roof(0, 0.15, 0, 0.17, 0.07, 0.2, c.roof, { turn: true, over: 0.025, wall, thick: 0.012 }),
        x,
        h + 0.08,
        0.09,
      );
    }
    m.box(-0.34, h + 0.12, -0.24, 0.12, 0.4, 0.11, C.brick, { made: BRICK, edge: 0.004 });
    m.box(-0.34, h + 0.52, -0.24, 0.15, 0.022, 0.14, C.coping, { edge: 0.005 });
    for (const s of [-0.03, 0.03])
      m.tube(-0.34 + s, h + 0.542, -0.24, 0.016, 0.05, '#8c4a38', { top: 0.014, cap: C.black });
    // The door, with a porch, two steps and a light beside it
    m.box(-0.2, 0.03, 0.3, 0.26, 0.02, 0.16, C.coping, { made: GROUND }).box(
      -0.2,
      0.05,
      0.27,
      0.22,
      0.02,
      0.1,
      C.coping,
      { made: GROUND },
    );
    m.box(-0.2, 0.07, 0.232, 0.15, 0.22, 0.018, trim).box(-0.2, 0.07, 0.238, 0.11, 0.195, 0.018, c.roof, {
      rough: 0.35,
      edge: 0.004,
    });
    m.box(-0.2, 0.225, 0.2395, 0.08, 0.03, 0.018, C.warm, { made: LAMP, edge: 0 });
    for (const s of [-1, 1]) m.tube(-0.2 + s * 0.105, 0.05, 0.345, 0.0095, 0.245, trim, { sides: 10 });
    m.roof(-0.2, 0.295, 0.3, 0.24, 0.07, 0.13, c.roof, { turn: true, over: 0.02, wall: trim, thick: 0.012 });
    // The garden: grass, stones to walk on, a hedge, two trees
    for (let i = 0; i < 6; i++)
      m.box(-0.2 + (roll() - 0.5) * 0.03, 0.032, 0.41 + i * 0.068, 0.11, 0.008, 0.052, C.coping, {
        made: GROUND,
        edge: 0.004,
      });
    hedge(m, [-0.7, -0.68], [-0.7, 0.68]);
    hedge(m, [0.7, 0.68], [0.7, -0.68]);
    hedge(m, [-0.7, 0.69], [-0.3, 0.69]);
    // Where the garage is, the hedge has a gap.
    hedge(m, [-0.1, 0.69], [out > 0 ? 0.38 : 0.7, 0.69]);
    hedge(m, [out < 0 ? 0.38 : 0.7, -0.69], [-0.7, -0.69]);
    tree(m, -0.52, 0.03, 0.46, 0.95, roll);
    tree(m, 0.5, 0.03, -0.44 * out, 1.15, roll);
    for (const [x, z, s] of by(3, [-0.5, -0.5, 1, 0.52, 0.6, out > 0 ? 0 : 0.8, 0.34, 0.5, 0.6, -0.08, 0.3, 0.5]))
      if (s) bush(m, x, 0.03, z, s, roll);
    bench(m, 0.14, 0.56, 0.15);
    for (const s of [-1, 1]) m.box(-0.2 + s * 0.085, 0.03, 0.69, 0.022, 0.13, 0.022, trim);
    return [-0.34, h + 0.64, -0.24];
  },
};

/**
 * Beside every building there is a garage, for the trucks that come and go. `out` says on which side
 * the street is. Its door is a shape of its own, because it rolls up: see DOOR.
 */
function garage(m, out, c, kind) {
  const house = kind === 'people';
  const walls = { people: ['#e6dccb', c.base, 0.08, MATTE], works: [c.base, C.brick, 0.42, BRICK] };
  const [a, b, k, made] = walls[kind] ?? [c.wall, c.wall, 0, kind === 'store' ? RIBS : GROUND];
  const [wall, o] = [mix(a, b, k), { made }];
  const at = z => out * z;
  m.box(YARD, 0.022, at(0.45), 0.25, 0.0135, 0.8, C.asphalt, { made: ASPHALT, edge: 0 });
  for (const s of [-1, 1]) m.box(YARD + s * 0.1375, 0.03, at(0.345), 0.025, 0.305, 0.57, wall, o);
  m.box(YARD, 0.03, at(0.072), 0.25, 0.305, 0.025, wall, o);
  m.box(YARD, 0.03 + DOOR.high, at(0.615), 0.25, 0.305 - DOOR.high, 0.05, c.dark, { under: true, edge: 0.003 });
  m.box(YARD, 0.32, at(0.3), 0.06, 0.012, 0.3, C.warm, { made: LAMP, under: true, edge: 0 });
  if (house) m.roof(YARD, 0.335, at(0.345), 0.3, 0.1, 0.57, c.roof, { turn: true, over: 0.03, wall, thick: 0.014 });
  else m.box(YARD, 0.335, at(0.345), 0.33, 0.032, 0.6, c.edge, { under: true, edge: 0.006 });
}
/** The door of a garage is made of slats. They go up one after the other, and behind the beam over the door. */
const DOOR = { slats: 6, high: 0.265, far: 0.605 };
const slat = () =>
  new Shape().box(0, 0, 0, 0.246, DOOR.high / DOOR.slats - 0.0015, 0.012, '#c3cac9', { edge: 0.003, rough: 0.45 });

/** Where nothing stands there is a small park, with a pond or with two paths. */
function park(m, roll) {
  m.box(0, 0.03, 0, 1.56, 0.012, 1.56, C.grass, { made: GRASS, edge: 0 });
  if (roll() < 0.5) {
    const rim = by(2, [0.45, 0, 0.45, 0.034, 0.435, 0.04, 0.39, 0.04, 0.38, 0.034, 0.38, 0.012]);
    m.lathe(0.1, 0.035, 0.05, rim, C.coping, { sides: 40, sharp: 30, made: GROUND });
    m.tube(0.1, 0.035, 0.05, 0.385, 0.022, '#22434a', { sides: 40, made: GLASS });
    const bowl = by(
      2,
      [
        0.07, 0, 0.05, 0.03, 0.035, 0.1, 0.045, 0.13, 0.15, 0.155, 0.165, 0.175, 0.15, 0.178, 0.04, 0.168, 0.02, 0.2, 0,
        0.215,
      ],
    );
    m.lathe(0.1, 0.045, 0.05, bowl, C.coping, { sides: 28, sharp: 40, made: GROUND });
  } else {
    for (const s of [0, 1])
      m.box(0, 0.04, 0, s ? 0.13 : 1.52, 0.006, s ? 1.52 : 0.13, C.sand, { made: GROUND, edge: 0 });
    m.tube(0, 0.041, 0, 0.26, 0.007, C.sand, { sides: 32, made: GROUND });
    for (let i = 0; i < 3; i++) bush(m, Math.cos(i * 2.1) * 0.08, 0.045, Math.sin(i * 2.1) * 0.08, 0.7, roll);
  }
  const near = () => (roll() - 0.5) * 0.12;
  for (const [x, z] of by(2, [-0.56, -0.5, -0.58, 0.14, -0.48, 0.58, 0.58, -0.56, 0.6, 0.5, 0.14, -0.6]))
    tree(m, x + near(), 0.035, z + near(), 0.75 + roll() * 0.5, roll);
  for (const [x, z] of by(2, [-0.3, 0.62, 0.62, 0.1, -0.62, -0.2])) bush(m, x, 0.035, z, 1, roll);
  bench(m, -0.3, -0.34, 0.8);
  bench(m, 0.4, 0.62, Math.PI);
}

/** The island: its quay, the streets with their lamps and trees, and the pier with the gate. */
function ground(m, { X, Y, rx, ry, gate }) {
  const roll = dice('the island');
  const lamps = [];
  const walks = [];
  const lamp = (x, z, turn) => {
    streetlamp(m, x, z, turn);
    lamps.push([x + Math.cos(turn) * 0.11, 0.54, z - Math.sin(turn) * 0.11]);
  };
  /** Something flat on the ground. */
  const flat = (x0, x1, z0, z1, color, y = 0.005, o = { made: GROUND }) => {
    const corners = by(2, [x0, z1, x1, z1, x1, z0, x0, z0]).map(([x, z]) => [x, y, z]);
    m.face(corners, color, { n: [0, 1, 0], ...o });
  };
  const quay = (x0, x1, z0, z1, edges) => {
    const [x, z, w, d] = [(x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0];
    m.box(x, SEA - 0.5, z, w + 0.04, 0.6, d + 0.04, C.wet, { made: STONE, edge: 0.02 });
    m.box(x, SEA + 0.1, z, w, -SEA - 0.1, d, C.stone, { made: STONE, lid: false });
    flat(x0, x1, z0, z1, C.asphalt, 0, { made: ASPHALT });
    /** Along one side: stones with a round edge, things to tie a ship to, and tires for it to lean on. */
    const along = (a, b, out) => {
      const way = sub(b, a);
      const long = Math.hypot(...way);
      const n = coarse ? 1 : Math.round(long / 0.42);
      const turn = Math.atan2(-way[2], way[0]);
      const at = k => add(a, way, k / long);
      for (let i = 0; i < n; i++) {
        const p = add(at(((i + 0.5) * long) / n), out, -0.045);
        const t = new Shape().box(0, 0, 0, long / n - 0.006, 0.075, 0.13, C.coping, { made: GROUND, edge: 0.01 });
        m.put(t, p[0], -0.045, p[2], turn);
      }
      for (let k = 0.8; k < long - 0.3; k += 1.6) {
        const p = add(at(k), out, 0.035);
        m.tube(p[0], SEA + 0.1, p[2], 0.032, 0.21, '#1a1e20', { sides: 12, rough: 0.95 });
        m.rod([p[0], SEA + 0.3, p[2]], add(at(k), [out[0] * 0.01, -0.02, out[2] * 0.01]), 0.0045, C.iron);
        const q = add(at(k + 0.8), out, -0.05);
        if (k + 0.8 > long - 0.2) continue;
        m.lathe(
          q[0],
          0.03,
          q[2],
          by(2, [0.034, 0, 0.034, 0.008, 0.02, 0.016, 0.018, 0.045, 0.03, 0.056, 0.03, 0.066, 0, 0.074]),
          C.iron,
          { sides: 14, sharp: 40 },
        );
      }
    };
    for (const [ax, az, bx, bz, ...out] of edges) along([ax, 0, az], [bx, 0, bz], [out[0], 0, out[1]]);
  };
  const [g0, g1] = [gate.z - 1.7, gate.z + 1.7];
  quay(
    X,
    gate.x1,
    g0,
    g1,
    by(6, [X, g1, gate.x1, g1, 0, 1, gate.x1, g1, gate.x1, g0, 1, 0, gate.x1, g0, X, g0, 0, -1]),
  );
  // Around the island, but not where the pier begins
  const east = Y > g1 ? [[X, Y, X, g1, 1, 0]] : [];
  quay(0, X, 0, Y, [...east, ...by(6, [0, Y, X, Y, 0, 1, X, g0, X, 0, 1, 0, X, 0, 0, 0, 0, -1, 0, 0, 0, Y, -1, 0])]);
  flat(X - 0.022, X + 0.022, g0 + 0.14, g1 - 0.14, '#454e52', 0.002, { made: METAL, rough: 0.6 });
  for (const s of [-1, 1]) {
    flat(X + 0.14, gate.x1 - 0.12, gate.z + s * 0.94 - 0.56, gate.z + s * 0.94 + 0.56, C.walk, 0.036, {
      made: GROUND,
      style: 1,
    });
    m.box((X + gate.x1) / 2, 0, gate.z + s * 0.37, gate.x1 - X - 0.2, 0.036, 0.03, C.coping, {
      made: GROUND,
      edge: 0.006,
    });
    const side = gate.z + s * 1.58;
    m.rail(
      [
        [X + 0.16, 0.036, side],
        [gate.x1 - 0.76, 0.036, side],
      ],
      0.11,
      C.iron,
      { every: 0.11, r: 0.006 },
    );
    lamp(X + 0.42, gate.z + s * 0.5, (s * Math.PI) / 2);
    walks.push([X + 0.24, gate.x1 - 0.86, ...[0.72, 1.44].map(k => gate.z + (s < 0 ? -2.16 + k : k)), 2]);
  }
  for (const x of [X * 0.18, X * 0.78]) {
    for (const s of [-0.035, 0.035])
      m.pipe(
        [
          [x + s, SEA - 0.1, Y + 0.03],
          [x + s, 0.02, Y + 0.03],
          [x + s, 0.07, Y],
          [x + s, 0.07, Y - 0.05],
          [x + s, 0.03, Y - 0.06],
        ],
        0.006,
        '#c98b3a',
      );
    for (let y = SEA + 0.02; y < 0; y += 0.055)
      m.rod([x - 0.035, y, Y + 0.03], [x + 0.035, y, Y + 0.03], 0.004, '#c98b3a', { sides: 4 });
  }

  // The blocks between the streets, with a walk, lamps and trees around each
  const lots = (a, b) => {
    const n = Math.max(1, Math.round((b - a) / 1.7));
    return Array.from({ length: n }, (_, k) => a + ((b - a) * (k + 0.5)) / n);
  };
  for (let i = 0; i + 1 < rx.length; i++)
    for (let j = 0; j + 1 < ry.length; j++) {
      const [x0, x1, z0, z1] = [rx[i] + 0.25, rx[i + 1] - 0.25, ry[j] + 0.25, ry[j + 1] - 0.25];
      m.box((x0 + x1) / 2, 0, (z0 + z1) / 2, x1 - x0, 0.034, z1 - z0, C.coping, { made: GROUND, edge: 0.007 });
      flat(x0 + 0.022, x1 - 0.022, z0 + 0.022, z1 - 0.022, C.walk, 0.0352, { made: GROUND, style: 1 });
      walks.push([x0 + 0.09, x1 - 0.09, z0 + 0.09, z1 - 0.09, Math.round((x1 - x0 + z1 - z0) * 0.9)]);
      const pit = (x, z) => {
        m.box(x, 0.03, z, 0.1, 0.009, 0.1, '#5d4a38', { made: GROUND, edge: 0 });
        tree(m, x, 0.035, z, 0.56 + roll() * 0.14, roll);
      };
      const [xs, zs] = [lots(x0, x1), lots(z0, z1)];
      for (const [k, x] of xs.entries()) {
        lamp(x - 0.4, z0 + 0.04, Math.PI / 2);
        lamp(x + 0.4, z1 - 0.04, -Math.PI / 2);
        if (k) for (const z of [z0 + 0.055, z1 - 0.055]) pit((x + xs[k - 1]) / 2, z);
      }
      for (const [k, z] of zs.entries()) {
        lamp(x0 + 0.04, z + 0.4, Math.PI);
        lamp(x1 - 0.04, z - 0.4, 0);
        if (k) for (const x of [x0 + 0.055, x1 - 0.055]) pit(x, (z + zs[k - 1]) / 2);
      }
      // A basket, and a red post where the fire brigade gets its water
      m.tube(x1 - 0.1, 0.035, z1 - 0.32, 0.018, 0.055, '#3f5a52', { sides: 10, top: 0.02, cap: C.black });
      m.lathe(
        x0 + 0.1,
        0.035,
        z1 - 0.3,
        by(2, [0.016, 0, 0.016, 0.006, 0.01, 0.008, 0.01, 0.04, 0.014, 0.043, 0.01, 0.054, 0, 0.058]),
        C.red,
        { sides: 10, sharp: 30 },
      );
    }
  const stripes = (x, z, along) => {
    for (const t of [-0.19, -0.114, -0.038, 0.038, 0.114, 0.19])
      if (along) flat(x - 0.055, x + 0.055, z + t - 0.021, z + t + 0.021, C.paint, 0.004);
      else flat(x + t - 0.021, x + t + 0.021, z - 0.055, z + 0.055, C.paint, 0.004);
  };
  for (const x of rx)
    for (const z of ry) {
      if (x + 0.5 < X) stripes(x + 0.34, z, true);
      if (x > 0.5) stripes(x - 0.34, z, true);
      if (z + 0.5 < Y) stripes(x, z + 0.34, false);
      if (z > 0.5) stripes(x, z - 0.34, false);
      m.tube(x + 0.1, 0, z - 0.06, 0.03, 0.0035, '#4b5458', { sides: 16, made: METAL });
    }
  const free = (t, list) => list.every(r => Math.abs(t - r) > 0.46);
  for (let t = 0.2; t < X; t += 0.26)
    if (free(t, rx)) for (const z of ry) flat(t - 0.06, t + 0.06, z - 0.008, z + 0.008, C.paint, 0.003);
  for (let t = 0.2; t < Y; t += 0.26)
    if (free(t, ry)) for (const x of rx) flat(x - 0.008, x + 0.008, t - 0.06, t + 0.06, C.paint, 0.003);
  for (let t = X + 0.3; t < gate.x1 - 0.7; t += 0.26)
    flat(t - 0.06, t + 0.06, gate.z - 0.008, gate.z + 0.008, C.paint, 0.003);
  return { lamps, walks };
}

/** Five signs for the beam of the gate, made of bars: where each is, how wide and how high. */
const SIGNS = [
  by(4, [0, 0.06, 0.05, 0.24, 0, 0.06, 0.2, 0.05]),
  by(4, [0, 0.24, 0.22, 0.05, -0.085, 0.07, 0.05, 0.2, 0.085, 0.07, 0.05, 0.2]),
  by(4, [0, 0.07, 0.22, 0.05, 0, 0.16, 0.13, 0.05, 0, 0.25, 0.05, 0.05]),
  by(4, [-0.08, 0.07, 0.05, 0.22, 0.03, 0.16, 0.17, 0.05, 0.085, 0.07, 0.05, 0.22]),
  by(4, [0, 0.07, 0.05, 0.13, 0, 0.24, 0.05, 0.05, -0.085, 0.15, 0.05, 0.05, 0.085, 0.15, 0.05, 0.05]),
];
/** The gate to the other worlds: two towers, a beam with five signs, and a lamp over each. */
function portal(m, { x1, z }) {
  const x = x1 - 0.4;
  const bulbs = [];
  const square = (t, y, a, b) => by(2, [-a, b, a, b, a, -b, -a, -b]).map(([u, v]) => [x + u, y, t + v]);
  for (const s of [-1, 1]) {
    const t = z + s * 1.36;
    m.box(x, SEA - 0.3, t, 0.76, 0.5 - SEA, 0.7, C.stone, { made: STONE, thin: 0.06, edge: 0.014 });
    m.box(x, 0.19, t, 0.66, 1.93, 0.6, C.stone, { made: STONE, thin: 0.06, edge: 0.014 });
    for (const y of [0.62, 1.34])
      m.box(x, y, t, 0.675 - y * 0.02, 0.035, 0.615 - y * 0.02, C.coping, { made: GROUND, under: true });
    // Slits for light, one above the other
    for (const y of [0.34, 0.86, 1.58]) {
      m.box(x - 0.005 * y, y, t, 0.64 - y * 0.012, 0.2, 0.09, C.coping, { made: GROUND, edge: 0.006 });
      m.box(x - 0.005 * y, y + 0.03, t, 0.648 - y * 0.012, 0.14, 0.04, C.warm, { made: LAMP, edge: 0 });
    }
    ladder(m, x + 0.35, 0.04, 2.1, t + s * 0.17);
    for (const y of [0.5, 1, 1.5, 2])
      for (const k of [0.14, 0.2]) m.rod([x + 0.28, y, t + s * k], [x + 0.35, y, t + s * k], 0.004, C.iron);
    // The top: a walk that hangs over, and a room with windows all around
    for (const [a, b] of by(2, [-0.24, 1, 0, 1, 0.24, 1, -0.24, -1, 0, -1, 0.24, -1]))
      m.box(x + a, 2.06, t + b * 0.3, 0.05, 0.06, 0.09, C.stone, { made: GROUND, under: true });
    m.box(x, 2.115, t, 0.78, 0.055, 0.72, C.coping, { made: GROUND, under: true, edge: 0.01 });
    m.rail(square(t, 2.17, 0.37, 0.34), 0.085, C.iron, { closed: true, every: 0.12, r: 0.0055 });
    m.box(x, 2.17, t, 0.46, 0.06, 0.44, C.stone, { made: STONE });
    m.box(x, 2.23, t, 0.44, 0.21, 0.42, C.stone, { cell: [0.147, 0.21], style: TALL });
    for (const [a, b] of by(2, [1, 1, 1, -1, -1, 1, -1, -1]))
      m.box(x + a * 0.215, 2.23, t + b * 0.205, 0.035, 0.21, 0.035, C.coping);
    m.box(x, 2.44, t, 0.58, 0.035, 0.56, C.coping, { under: true, edge: 0.01 });
    m.tube(x, 2.475, t, 0.2, 0.05, C.stone, { sides: 24, top: 0.08 }).tube(x, 2.52, t, 0.066, 0.03, C.iron, {
      sides: 16,
    });
    m.lathe(x, 2.55, t, by(2, [0.05, 0, 0.052, 0.07, 0.04, 0.1, 0, 0.115]), s < 0 ? '#ff5d4a' : '#45e08a', {
      made: SIGNAL,
      sides: 16,
    });
    for (const a of [0.8, 2.37, 3.94, 5.5])
      m.pipe(
        [
          [0.058, 0],
          [0.058, 0.08],
          [0.03, 0.118],
          [0, 0.122],
        ].map(([r, y]) => [x + Math.cos(a) * r, 2.55 + y, t + Math.sin(a) * r]),
        0.0045,
        C.iron,
      );
  }
  // The beam, with a walk on it
  m.box(x, 1.45, z, 0.44, 0.045, 2.2, C.coping, { made: GROUND, under: true });
  m.box(x, 1.495, z, 0.36, 0.49, 2.2, C.stone, { made: STONE });
  m.box(x, 1.985, z, 0.46, 0.05, 2.2, C.coping, { made: GROUND, under: true });
  for (const a of [-0.21, 0.21])
    m.rail(
      [
        [x + a, 2.035, z - 1.02],
        [x + a, 2.035, z + 1.02],
      ],
      0.075,
      C.iron,
      { every: 0.17, r: 0.005 },
    );
  const sign = (bars, at, side) => {
    const s = new Shape();
    s.box(0, 0, 0, 0.37, 0.37, 0.03, C.iron, { made: METAL, rough: 0.5 }).box(
      0,
      0.025,
      0.008,
      0.32,
      0.32,
      0.03,
      '#0d161b',
      { rough: 0.3 },
    );
    for (const [a, b, w, h] of bars) s.box(a, b, 0.022, w, h, 0.014, C.amber, { made: SIGNAL, edge: 0.004 });
    m.put(s, x + side * 0.185, 1.56, at, (side * Math.PI) / 2);
  };
  SIGNS.forEach((bars, i) => {
    const at = z - (i - 2) * 0.43;
    sign(bars, at, 1);
    sign(SIGNS[4 - i], at, -1);
    m.tube(x, 2.035, at, 0.024, 0.045, C.iron, { sides: 12, top: 0.018 });
    m.ball(x, 2.075, at, 0.045, 0.1, C.amber, { made: SIGNAL, sides: 16, rows: 10 });
    bulbs.push([x, 2.125, at]);
  });
  return { bulbs, x };
}
/** One leaf of the gate: planks of steel in a frame, with rivets. It hangs at 0 and is 1.05 wide. */
function leaf(side) {
  const m = new Shape();
  const [w, low, h] = [1.05, SEA - 0.1, 1.45 - SEA + 0.1];
  const slab = (a, b, y, e, t, c, o) => m.box(0, y, (side * (a + b)) / 2, t, e, b - a, c, o);
  const paint = { rough: 0.42 };
  for (let i = 0; i < 8; i++)
    slab((i * w) / 8 + 0.002, ((i + 1) * w) / 8 - 0.002, low, h, 0.056, C.red, { ...paint, edge: 0.007 });
  slab(0.02, w - 0.02, low + 0.01, h - 0.02, 0.044, C.reddark);
  const rows = [0.03, 0.34, 0.64, 0.925].map(k => low + k * h);
  for (const y of rows) {
    slab(0, w, y, 0.065, 0.094, C.red, { ...paint, under: true });
    for (let i = 0; i < 12 && !coarse; i++)
      for (const s of [-1, 1])
        m.ball(s * 0.047, y + 0.025, side * (0.05 + i * 0.086), 0.0085, 0.017, C.red, { sides: 6, rows: 4, ...paint });
  }
  for (const [a, b] of by(2, [0, 0.055, w - 0.055, w])) slab(a, b, low, h, 0.1, C.red, paint);
  for (const s of [-1, 1])
    for (let i = 1; i < 3; i++)
      m.beam(
        [s * 0.036, rows[i] + 0.05, side * 0.07],
        [s * 0.036, rows[i + 1] + 0.01, side * (w - 0.07)],
        0.036,
        C.red,
        { square: true, ...paint },
      );
  for (const y of rows) m.tube(0, y - 0.01, 0, 0.036, 0.085, C.iron, { sides: 14, under: true });
  return m;
}

/** A wheel whose axle lies across. */
function wheel(m, x, y, z, r, wide) {
  const round = around(few(16, 8), t => [Math.cos(t), Math.sin(t)]);
  const ring = (k, d) => round.map(([a, b]) => [x + a * r * k, y + b * r * k, z + d]);
  const e = wide / 2;
  m.loft([ring(0.9, -e), ring(1, -e * 0.7), ring(1, e * 0.7), ring(0.9, e)], '#1a1d1f', { rough: 0.95 });
  for (const s of [-1, 1]) m.loft([ring(0.56, s * e), ring(0.5, s * (e + 0.002))], C.steel, { made: METAL });
}
/** The front of a truck or a car: its outline from the side, as wide as it is, with round edges. */
function cabin(m, line, wide, color, o = {}) {
  const middle = line.reduce((s, p) => [s[0] + p[0] / line.length, s[1] + p[1] / line.length], [0, 0]);
  const ring = (z, k) => line.map(([x, y]) => [between(middle[0], x, k), between(middle[1], y, k), z]);
  const e = wide / 2;
  return m.loft([ring(-e, 0.9), ring(-e * 0.9, 1), ring(e * 0.9, 1), ring(e, 0.9)], color, {
    rough: 0.3,
    sharp: 40,
    ...o,
  });
}
/** A truck, and its load: that one has the color of the building it comes from. */
function truck() {
  const m = new Shape().box(-0.02, 0.036, 0, 0.36, 0.018, 0.05, C.iron);
  for (const [x, z] of by(2, [-0.145, -0.053, -0.145, 0.053, -0.08, -0.053, -0.08, 0.053, 0.132, -0.053, 0.132, 0.053]))
    wheel(m, x, 0.029, z, 0.029, 0.024);
  for (const s of [-1, 1]) {
    for (const x of [-0.1125, 0.132])
      m.pipe(
        around(9, (_, i) => [
          x - Math.cos((i / 8) * Math.PI) * (x > 0 ? 0.035 : 0.068),
          0.032 + Math.sin((i / 8) * Math.PI) * 0.034,
          s * 0.055,
        ]),
        0.0035,
        C.black,
        { sides: 4 },
      );
    m.box(0.02, 0.032, s * 0.05, 0.1, 0.026, 0.022, '#8c989c', { made: METAL });
  }
  cabin(
    m,
    by(2, [0.095, 0.05, 0.198, 0.05, 0.203, 0.062, 0.202, 0.1, 0.184, 0.172, 0.17, 0.184, 0.1, 0.186, 0.094, 0.18]),
    0.138,
    '#e4e6e1',
  );
  // Glass in front and at both sides, the grille, a shade over the window, and mirrors
  const glass = { made: GLASS };
  m.face(
    by(3, [0.2035, 0.104, 0.054, 0.2035, 0.104, -0.054, 0.1865, 0.168, -0.05, 0.1865, 0.168, 0.05]),
    C.glass,
    glass,
  );
  for (const s of [-1, 1]) {
    const side = by(3, [0.13, 0.108, 0.0705, 0.19, 0.108, 0.0705, 0.176, 0.162, 0.0705, 0.13, 0.162, 0.0705]).map(p => [
      p[0],
      p[1],
      p[2] * s,
    ]);
    m.face(s > 0 ? side : side.reverse(), C.glass, glass);
    m.rod([0.19, 0.15, s * 0.066], [0.2, 0.15, s * 0.084], 0.0028, C.black).box(
      0.2,
      0.118,
      s * 0.085,
      0.01,
      0.036,
      0.014,
      C.black,
      { edge: 0.003 },
    );
    m.box(0.203, 0.062, s * 0.046, 0.006, 0.014, 0.026, '#fff3cf', { made: SIGNAL, edge: 0 });
    m.box(-0.201, 0.045, s * 0.045, 0.006, 0.012, 0.026, '#ff4a36', { made: LAMP, edge: 0 });
  }
  for (let i = 0; i < 4; i++) m.box(0.203, 0.064 + i * 0.01, 0, 0.005, 0.004, 0.058, C.black, { edge: 0 });
  m.box(0.2, 0.03, 0, 0.018, 0.022, 0.136, '#40494d').box(0.182, 0.176, 0, 0.03, 0.006, 0.12, '#40494d', {
    edge: 0.002,
  });
  return m.rod([0.088, 0.06, -0.058], [0.088, 0.19, -0.058], 0.0065, '#8c989c', { made: METAL });
}
function load() {
  const m = new Shape().box(-0.055, 0.056, 0, 0.27, 0.132, 0.136, OWN, { made: RIBS, edge: 0.005 });
  for (const s of [-1, 1])
    for (const k of [-1, 1]) m.box(-0.055 + s * 0.135, 0.056, k * 0.068, 0.01, 0.134, 0.01, '#e2e2e2', { edge: 0 });
  return m;
}
/**
 * A hull, from the stern to the bow: how far along, how wide, how deep and how high it is there.
 * The rows are where its color changes, from the keel up.
 */
function hull(m, line, rows) {
  const ring = ([x, wide, low, high]) =>
    Array.from({ length: 13 }, (_, i) => {
      const k = Math.abs(i / 6 - 1);
      return [x, between(low, high, k ** 1.7), Math.sign(6 - i) * wide * k ** 0.62];
    });
  const rings = line.map(ring);
  const tone = (j, i) => rows[Math.min(rows.length - 1, Math.floor(Math.abs(i - 5.5)))];
  m.loft(rings, tone, { open: true, rough: 0.32, sharp: 70 });
  // A strip of wood along the edge, where it touches the quay
  for (const i of [0, 12])
    m.pipe(
      rings.map(r => r[i]),
      0.0065,
      C.wood,
      { made: WOOD },
    );
  return m.face(
    [...rings.map(r => add(r[12], [0, -0.014, 0])), ...rings.map(r => add(r[0], [0, -0.014, 0])).reverse()],
    '#a98a63',
    { made: WOOD },
  );
}
/** A boat at the quay, with a mast or with a house on it. */
function boat(sails) {
  const m = new Shape();
  const line = by(
    4,
    [
      -0.37, 0.07, -0.02, 0.09, -0.3, 0.095, -0.06, 0.088, -0.16, 0.118, -0.09, 0.083, 0, 0.126, -0.1, 0.085, 0.14,
      0.11, -0.095, 0.094, 0.26, 0.078, -0.07, 0.108, 0.36, 0.036, -0.03, 0.125, 0.42, 0.003, 0.03, 0.14,
    ],
  );
  if (sails) {
    const [top, boom] = [0.98, 0.2];
    hull(m, line, [C.reddark, C.reddark, C.white, C.white, '#2f5f78', C.white]);
    cabin(m, by(2, [-0.03, 0.07, 0.19, 0.08, 0.15, 0.125, -0.02, 0.135]), 0.13, C.white);
    for (const s of [-1, 1])
      for (const x of [0.03, 0.09]) m.box(x, 0.097, s * 0.064, 0.032, 0.016, 0.004, C.glass, { made: GLASS, edge: 0 });
    m.box(-0.2, 0.06, 0, 0.2, 0.012, 0.11, C.wood, { made: WOOD }).tube(0.05, 0.08, 0, 0.0085, top - 0.08, '#d9dcd8', {
      top: 0.005,
      sides: 8,
    });
    m.rod([0.05, boom, 0], [-0.31, boom - 0.01, 0], 0.007, '#d9dcd8');
    // The sail lies on its boom, tied up
    const fold = by(
      3,
      [
        0.03, 0.012, 0.01, 0, 0.03, 0.019, -0.08, 0.026, 0.018, -0.18, 0.021, 0.015, -0.26, 0.014, 0.011, -0.3, 0.006,
        0.005,
      ],
    );
    m.loft(
      fold.map(([x, h, w]) =>
        around(8, a => [x, boom + 0.006 + h + Math.sin(a) * h, Math.cos(a) * w * (1 + 0.1 * Math.sin(x * 90))]),
      ),
      '#e7e1d0',
      { made: SKIN },
    );
    for (const x of [-0.04, -0.13, -0.22])
      m.pipe(
        around(8, a => [x, boom + 0.022 + Math.sin(a) * 0.028, Math.cos(a) * 0.022]),
        0.003,
        '#2f5f78',
        { closed: true },
      );
    for (const [x, y, z] of by(3, [0.41, 0.13, 0, -0.36, 0.085, 0, 0.03, 0.08, 0.118, 0.03, 0.08, -0.118]))
      m.rod([0.05, top - 0.03, 0], [x, y, z], 0.0016, C.steel, { sides: 3 });
    return m
      .rod([-0.36, 0.09, 0], [-0.27, 0.13, 0], 0.005, C.wood)
      .rod([0.05, 0.62, -0.05], [0.05, 0.62, 0.05], 0.003, '#d9dcd8');
  }
  hull(m, line, ['#3c2724', '#3c2724', C.red, C.red, C.red, C.white]);
  m.box(-0.08, 0.07, 0, 0.19, 0.07, 0.15, C.white, { edge: 0.01 });
  m.box(-0.07, 0.14, 0, 0.14, 0.075, 0.13, C.white, { cell: [0.047, 0.075], style: TALL, edge: 0.006 });
  m.box(-0.07, 0.215, 0, 0.18, 0.013, 0.17, C.red, { under: true });
  m.tube(-0.15, 0.14, 0, 0.018, 0.12, C.iron, { top: 0.015, sides: 12, cap: C.black }).tube(
    -0.06,
    0.228,
    0,
    0.0055,
    0.16,
    C.white,
  );
  m.rod([-0.06, 0.34, -0.035], [-0.06, 0.34, 0.035], 0.003, C.white).ball(-0.06, 0.38, 0, 0.009, 0.02, '#fff3cf', {
    made: LAMP,
  });
  m.tube(0.18, 0.08, 0, 0.028, 0.022, C.iron, { sides: 14 })
    .rod([0.18, 0.1, 0], [0.34, 0.24, 0], 0.005, '#c98b3a')
    .rod([0.34, 0.24, 0], [0.34, 0.16, 0], 0.0016, C.iron);
  for (const x of [-0.24, -0.06, 0.12])
    for (const s of [-1, 1])
      m.pipe(
        around(12, a => [
          x + Math.cos(a) * 0.022,
          0.05 + Math.sin(a) * 0.022,
          s * (x > 0 ? 0.118 : x < -0.2 ? 0.112 : 0.132),
        ]),
        0.008,
        '#1a1d1f',
        { closed: true },
      );
  return m;
}

/** Around a line from the front to the back: a body, as wide and as high as it is there. */
const oval = (x, y, wide, up, down, n = 10) =>
  around(n, t => [x, y + Math.sin(t) * (Math.sin(t) > 0 ? up : down), -Math.cos(t) * wide]);
/** A gull: gray above, white below, black at the tips. Its wings have two joints, and the program bends them. */
function gull() {
  const m = new Shape();
  const o = { made: WING };
  const [white, gray, black] = ['#f3f4f1', '#9aa6ac', '#262b2e'];
  const body = by(
    5,
    [
      0.137, 0.014, 0.009, 0.007, 0.008, 0.112, 0.018, 0.022, 0.02, 0.019, 0.078, 0.01, 0.022, 0.02, 0.022, 0.02, 0,
      0.034, 0.028, 0.035, -0.04, 0.002, 0.031, 0.025, 0.03, -0.095, 0.007, 0.018, 0.013, 0.013, -0.115, 0.009, 0.014,
      0.008, 0.007,
    ],
  );
  m.loft(
    body.map(b => oval(...b)),
    (j, i) => (j > 2 && j < 5 && i > 0 && i < 4 ? gray : white),
    o,
  );
  m.loft([oval(0.134, 0.013, 0.007, 0.006, 0.006, 6), oval(0.17, 0.006, 0.002, 0.002, 0.003, 6)], '#e9a93a', o);
  const fan = [-1, -0.5, 0, 0.5, 1].map(k => [
    [-0.1, 0.009, k * 0.013],
    [-0.172 + Math.abs(k) * 0.012, 0.008, k * 0.046],
  ]);
  for (let i = 0; i < 4; i++) {
    const list = [fan[i][0], fan[i + 1][0], fan[i + 1][1], fan[i][1]];
    m.face(list, white, o).face([...list].reverse(), white, o);
  }
  // From the shoulder to the tip: how far out, the front edge, the back edge, and how thick
  const wing = by(
    4,
    [
      0.018, 0.05, -0.046, 0.012, 0.1, 0.067, -0.047, 0.011, 0.17, 0.075, -0.039, 0.009, 0.24, 0.056, -0.05, 0.006,
      0.315, 0.017, -0.062, 0.005, 0.37, -0.024, -0.071, 0.004, 0.413, -0.072, -0.083, 0.002,
    ],
  );
  for (const s of [-1, 1]) {
    const first = m.n;
    const rings = wing.map(([z, lead, trail, thick]) => {
      const p = (k, y) => [lead - (lead - trail) * k, 0.008 + y, z * s];
      const hump = 0.014 * Math.min(1, (lead - trail) / 0.1);
      return [
        p(0, 0),
        p(0.3, thick * 0.8 + hump),
        p(0.7, thick * 0.3 + hump * 0.55),
        p(1, 0),
        p(0.5, hump * 0.5 - thick * 0.2),
      ];
    });
    m.loft(rings, (j, i) => (j > 3 ? black : i < 3 ? gray : white), { ...o, sharp: 75 });
    m.bend(([, , z]) => s * Math.max(0.02, Math.abs(z) / 0.42), first);
  }
  return m;
}
/** Somebody in the street, in one of four ways. Legs and arms swing from where they hang. */
function person(n) {
  const m = new Shape();
  const o = { made: SKIN };
  const [skin, hair] = [
    ['#e0b18c', '#8a5a3c', '#c58c64', '#edc6a4'][n],
    ['#2e231c', '#1b1a1c', '#8d8a86', '#b8935a'][n],
  ];
  const trousers = ['#2b3440', '#4a5560', '#3b3a3c', '#5b4b3c'][n];
  const disc = (x, y, z, wide, deep, k = 8) => around(k, t => [x + Math.cos(t) * deep, y, z - Math.sin(t) * wide]);
  const limb = (line, color, swing) => {
    const first = m.n;
    const [top, low] = [line[0][1], line.at(-1)[1]];
    m.loft(
      line.map(([x, y, z, r]) => disc(x, y, z, r, r * 1.12, 7)),
      color,
      o,
    );
    m.bend(([, y]) => swing * Math.min(1, Math.max(0, (top - y) / (top - low))), first);
  };
  for (const s of [-1, 1]) {
    limb(
      by(4, [0, 0.155, s * 0.0165, 0.0195, 0.002, 0.085, s * 0.0165, 0.0155, -0.001, 0.014, s * 0.0165, 0.0112]),
      trousers,
      s,
    );
    limb(
      by(4, [0, 0.24, s * 0.042, 0.0125, 0.002, 0.19, s * 0.0485, 0.0115, 0.01, 0.125, s * 0.05, 0.009]),
      OWN,
      -s * 0.6,
    );
    let first = m.n;
    m.box(0.008, 0, s * 0.0165, 0.046, 0.017, 0.022, '#1d1c1d', { ...o, edge: 0.005 }).bend(() => s, first);
    first = m.n;
    m.ball(0.012, 0.108, s * 0.05, 0.0085, 0.022, skin, o).bend(() => -s * 0.66, first);
  }
  const coat =
    n % 2 ? by(3, [0.1, 0.038, 0.027, 0.172, 0.033, 0.023]) : by(3, [0.13, 0.035, 0.0245, 0.172, 0.0345, 0.0235]);
  const trunk = [
    ...coat,
    ...by(3, [0.205, 0.039, 0.0255, 0.233, 0.0425, 0.024, 0.247, 0.035, 0.02, 0.256, 0.014, 0.013]),
  ];
  m.loft(
    trunk.map(([y, w, d]) => disc(-0.001, y, 0, w, d, 12)),
    OWN,
    { ...o, sharp: 80 },
  );
  m.tube(0.001, 0.25, 0, 0.0115, 0.02, skin, o).ball(0.003, 0.262, 0, 0.0195, 0.05, skin, o);
  m.ball(-0.0045, 0.272, 0, 0.0212, 0.045, hair, o);
  if (n === 2)
    m.lathe(0.002, 0.292, 0, by(2, [0.038, 0, 0.038, 0.003, 0.022, 0.006, 0.0195, 0.026, 0, 0.03]), '#3c3a35', {
      sides: 14,
      ...o,
    });
  if (n === 0) m.box(-0.034, 0.172, 0, 0.026, 0.06, 0.046, '#385f6b', { edge: 0.009, ...o });
  return m;
}

/**
 * The leaves of all trees, painted once on one sheet: a full bunch and a loose one. They are nearly
 * white, because every tree brings its own green.
 */
function leaves() {
  const S = 512;
  const roll = dice('leaves');
  const sheet = Object.assign(document.createElement('canvas'), { width: S * 2, height: S });
  const c = sheet.getContext('2d');
  const tone = (light, warm) => `hsl(${92 - warm * 34} ${10 + warm * 26}% ${light}%)`;
  for (const [x0, many] of by(2, [0, 200, S, 105]))
    for (let i = 0; i < many; i++) {
      // The first ones lie behind and are dark, the last ones are in the light.
      const k = i / many;
      const r = Math.sqrt(roll()) * S * 0.39 * (0.72 + 0.28 * k);
      const t = roll() * TURN;
      const long = 46 + roll() * 28;
      const wide = long * (0.3 + roll() * 0.1);
      const [light, warm] = [38 + k * 44 + roll() * 10, roll()];
      c.save();
      c.translate(x0 + S / 2 + Math.cos(t) * r, S / 2 + Math.sin(t) * r);
      c.rotate(t + Math.PI / 2 + (roll() - 0.5) * 1.9);
      c.beginPath();
      c.moveTo(0, 0);
      c.bezierCurveTo(wide, -long * 0.25, wide * 0.8, -long * 0.72, 0, -long);
      c.bezierCurveTo(-wide * 0.8, -long * 0.72, -wide, -long * 0.25, 0, 0);
      const g = c.createLinearGradient(-wide, 0, wide, 0);
      for (const [at, more] of by(2, [0, -9, 0.49, -2, 0.51, 7, 1, 2])) g.addColorStop(at, tone(light + more, warm));
      c.fillStyle = g;
      c.fill();
      c.restore();
    }
  return sheet;
}

// What the graphics card does

const TOP = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DShadow;
/** From nothing at a to one at b. a may be the larger one, and for a smoothstep that is not promised. */
float soft(float a, float b, float x) {
  float t = clamp((x - a) / (b - a), 0., 1.);
  return t * t * (3. - 2. * t);
}
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
`;
/** From near a surface has bumps. What the water shows has none, and on a slow computer nothing has. */
const FINE = `${TOP}const bool near = true;\n`;
const PLAIN = `${TOP}const bool near = false;\n`;

/**
 * Chance, for stones, leaves and waves. The card works it out once, on a sheet that begins again after
 * 32 steps. r: four waves together, gb: how steep they are, a: the widest of them alone.
 */
const GRAIN_F = `${TOP}
in vec2 vUv;
out vec4 oColor;
float dice(ivec2 p, int n, uint s) {
  uvec2 q = uvec2(p & (n - 1));
  uint h = q.x * 374761393u + q.y * 668265263u + s * 2246822519u;
  h = (h ^ (h >> 13u)) * 1274126177u;
  return float((h ^ (h >> 16u)) & 65535u) / 65535.;
}
vec3 wave(vec2 p, int n, uint s) {
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p), u = f * f * f * (f * (f * 6. - 15.) + 10.), du = 30. * f * f * (f * (f - 2.) + 1.);
  float a = dice(i, n, s), b = dice(i + ivec2(1, 0), n, s), c = dice(i + ivec2(0, 1), n, s), d = dice(i + 1, n, s);
  vec2 steep = du * (vec2(b - a, c - a) + (a - b - c + d) * u.yx);
  return vec3(a + (b - a) * u.x + (c - a) * u.y + (a - b - c + d) * u.x * u.y, steep);
}
void main() {
  vec2 p = vUv * 32.;
  vec3 a = wave(p, 32, 1u), b = wave(p * 2., 64, 2u), c = wave(p * 4., 128, 3u), d = wave(p * 8., 256, 4u);
  vec2 steep = a.yz * .5 + b.yz * .54 + c.yz * .6 + d.yz * .64;
  oColor = vec4(a.x * .5 + b.x * .27 + c.x * .15 + d.x * .08, steep / 8. + .5, a.x);
}`;

/** How light comes back from a surface: a little from its skin, which shines, and the rest from what is below. */
const LIGHT = `
uniform vec3 uSun, uSunColor, uAmbient, uGround, uSky, uHorizon, uFog;
uniform float uNight, uTime, uFar;
vec3 sky(vec3 d) {
  float s = max(dot(d, uSun), 0.);
  return mix(uHorizon, uSky, pow(clamp(d.y * 1.9, 0., 1.), .62)) + uSunColor * (pow(s, 6.) * .05 + pow(s, 64.) * .1);
}
/** How much of what is around shines on something that is so rough and seen so flat (Karis, 2014). */
vec2 gloss(float rough, float nv) {
  vec4 r = rough * vec4(-1., -.0275, -.572, .022) + vec4(1., .0425, 1.04, -.04);
  return vec2(-1.04, 1.04) * (min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y) + r.zw;
}
/** The spot the sun leaves on it (GGX). */
float spot(float nh, float nl, float nv, float rough) {
  float a = rough * rough, d = nh * nh * (a * a - 1.) + 1., k = (rough + 1.) * (rough + 1.) * .125;
  return a * a / (d * d) * .25 / ((nl * (1. - k) + k) * (nv * (1. - k) + k));
}
`;

/** Everything solid. uState has for each building: how many windows are lit, how dark it is, pointed at, at work. */
const SOLID_V = `${TOP}
layout(location=0) in vec3 aPos;
layout(location=1) in vec4 aNormal; // the last one: how far this corner bends
layout(location=2) in vec4 aColor; // the last one: how rough it is
layout(location=3) in vec4 aKind; // what it is made of, which building, how it looks, its chance
layout(location=4) in vec2 aUv;
layout(location=5) in vec4 iPlace; // where it stands, and how it is turned
layout(location=6) in vec4 iTint; // a color of its own, and how large it is
layout(location=7) in vec4 iMove; // a step, how much it moves, how far it leans, how steep it flies
uniform mat4 uView;
uniform vec4 uState[${MOST}];
uniform float uTime, uMirror;
out vec3 vPos;
out vec3 vNormal;
out vec4 vColor;
out vec2 vUv;
flat out vec4 vKind;
flat out vec4 vState;
mat2 spin(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
void main() {
  vec3 p = aPos, n = aNormal.xyz;
  float m = aKind.x, bend = aNormal.w;
  if (m == ${WING}.) {
    // A gull. Each wing has two joints, and the outer one comes a little later. Then it leans into its turn.
    float beat = iMove.x, much = iMove.y, s = sign(bend), arm = .14 + .6 * sin(beat) * much;
    float hand = arm - .2 - .1 * (1. - much) + .66 * sin(beat - 1.05) * much;
    if (s != 0.) {
      const float JOINT = .17;
      mat2 a = spin(arm), b = spin(hand);
      vec2 q = vec2(p.z * s, p.y), k = vec2(n.z * s, n.y);
      if (q.x > JOINT) { q = a * vec2(JOINT, 0) + b * (q - vec2(JOINT, 0)); k = b * k; } else { q = a * q; k = a * k; }
      p.zy = q * vec2(s, 1);
      n.zy = k * vec2(s, 1);
    }
    p.y += sin(beat + 3.6) * .018 * much;
    p.xy = spin(iMove.w) * p.xy;
    n.xy = spin(iMove.w) * n.xy;
    p.zy = spin(iMove.z) * p.zy;
    n.zy = spin(iMove.z) * n.zy;
  } else if (m == ${SKIN}.) {
    // Somebody who walks: legs and arms swing from where they hang.
    float k = sin(iMove.x) * bend * iMove.y;
    p.x += k;
    p.y += abs(k) * .12;
  } else if (m == ${CARDS}. || m == ${LEAF}.) {
    p.x += bend * (sin(uTime * 1.2 + p.x * 1.7 + p.z) * .008 + sin(uTime * 3.1 + p.y * 9. + p.z * 7.) * .003);
    p.z += bend * cos(uTime * 1.4 + p.z * 1.9 + p.x) * .006;
  }
  float c = cos(iPlace.w), s = sin(iPlace.w);
  p = vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x) * iTint.w + iPlace.xyz;
  vNormal = vec3(c * n.x + s * n.z, n.y, c * n.z - s * n.x);
  vPos = p;
  // What is white takes the color of whom it belongs to.
  vec3 own = mix(aColor.rgb, iTint.rgb, step(.999, min(aColor.r, min(aColor.g, aColor.b))));
  vColor = vec4(pow(own, vec3(2.2)), aColor.a);
  vKind = aKind;
  vState = uState[int(aKind.y)];
  vUv = aUv;
  if (uMirror > .5) p.y = ${(2 * SEA).toFixed(3)} - p.y;
  gl_Position = uView * vec4(p, 1.);
}`;
const SOLID_F = `
in vec3 vPos;
in vec3 vNormal;
in vec4 vColor;
in vec2 vUv;
flat in vec4 vKind;
flat in vec4 vState;
uniform vec3 uEye;
uniform vec4 uLit;
uniform mat4 uShade;
uniform sampler2DShadow uShadow;
uniform sampler2D uLights, uGrain, uLeaves;
uniform float uMirror, uSoft, uLooks, uCover, uDot;
${LIGHT}
out vec4 oColor;

// How a place changes from one point to the next is asked once, right at the beginning. Further down
// each material goes its own way, and there a card that has to ask would work out all of them.
vec3 posx, posy;
vec2 uvx, uvy, px = vec2(0);
float far_ = 0.;
/** Sets how much of a pattern one point covers, and how blurred the sheet of chance has to be for that. */
void pattern(vec2 x, vec2 y) {
  px = abs(x) + abs(y);
  far_ = 4. + .5 * log2(max(abs(x.x * y.y - x.y * y.x), .25 * max(dot(x, x), dot(y, y))) + 1e-12);
}
vec4 chance(vec2 q, float s, vec2 o) { return textureLod(uGrain, (q * s + o) * .03125, far_ + log2(s)); }
/** One wave of it, s times as fine and moved by o, or four together, or how steep those are. */
float noise(vec2 q, float s, vec2 o) { return chance(q, s, o).a; }
float many(vec2 q, float s, vec2 o) { return chance(q, s, o).r; }
vec2 steep(vec2 q, float s, vec2 o) { return chance(q, s, o).gb * 8. - 4.; }
/** How much of a point a line covers that is so wide (half) and so far away. */
float line(float e, float half_, float w) { w = max(w, 1e-5); return clamp((half_ - e) / w + .5, 0., 1.) * min(1., 2. * half_ / w); }
/** From one down to nothing, the more of a pattern one point covers. */
float fine(vec2 w) { return soft(.6, .22, max(w.x, w.y)); }
float fine(float w) { return soft(.6, .22, w); }
/** Places on a surface: along it and up it. */
int side_ = 0;
vec2 skin(vec3 n) {
  vec3 l = abs(n);
  side_ = l.y > .75 ? 0 : l.x > l.z ? 1 : 2;
  if (side_ == 0) { pattern(posx.xz, posy.xz); return vPos.xz; }
  if (side_ == 1) { pattern(posx.zy, posy.zy); return vPos.zy; }
  pattern(posx.xy, posy.xy);
  return vPos.xy;
}
/** The direction of a surface that gets higher like this along its two ways. */
vec3 lean(vec3 n, vec2 g) {
  vec3 w = side_ == 0 ? vec3(g.x, 0., g.y) : side_ == 1 ? vec3(0., g.y, g.x) : vec3(g, 0.);
  return normalize(n - w + n * dot(n, w));
}
/** How steep the round edge of a stone is. w says where in it one is, from 0 to 1. */
vec2 rim(vec2 w, vec2 size, float wide, float up) {
  wide = max(wide, 1.5 * max(px.x, px.y));
  vec2 e = min(w, 1. - w) * size;
  float t = clamp(min(e.x, e.y) / wide, 0., 1.), k = 6. * t * (1. - t) / wide * up;
  return e.x < e.y ? vec2(w.x < .5 ? k : -k, 0.) : vec2(0., w.y < .5 ? k : -k);
}
/** Bricks in their mortar. x: how dark this one is, y: how much mortar. And how steep that is. */
vec2 brick(vec2 q, out vec2 up) {
  const vec2 SIZE = vec2(.062, .0215);
  vec2 c = q / SIZE;
  c.x += .5 * mod(floor(c.y), 2.);
  vec2 id = floor(c), w = c - id, e = min(w, 1. - w) * SIZE;
  up = rim(w, SIZE, .004, .0024) * fine(px / SIZE * 2.4);
  return vec2(mix(1., .8 + .36 * hash(id), fine(px / SIZE * 1.2)), max(line(e.x, .002, px.x), line(e.y, .002, px.y)));
}
float shadow(vec3 p, vec3 n) {
  vec3 c = (uShade * vec4(p + n * uDot * 1.6, 1.)).xyz * .5 + .5;
  if (min(c.x, c.y) < 0. || max(max(c.x, c.y), c.z) > 1.) return 1.;
  c.z -= .0009;
  if (uSoft < .5) return textureLod(uShadow, c, 0.);
  float s = 0., t = 1.25 / float(textureSize(uShadow, 0).x);
  for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++) s += textureLod(uShadow, c + vec3((vec2(i, j) - 1.5) * t, 0.), 0.);
  return s / 16.;
}
/** What one sees through a window: the back of a room, its sides, its ceiling, and what stands in it. */
vec3 room(vec2 w, vec3 d, float r) {
  vec3 deep = vec3(step(0., d.x), step(0., d.y), .9 + r), k = (deep - vec3(w, 0.)) / (d + sign(d) * 1e-4);
  float t = min(min(k.x, k.y), k.z);
  vec3 q = vec3(w, 0.) + d * t, wall = mix(vec3(.84, .72, .52), vec3(.6, .68, .66), fract(r * 9.7));
  if (t == k.y) wall = d.y > 0. ? vec3(.9) : vec3(.4, .26, .16);
  vec3 lamp = vec3(.5, .86, deep.z * .5) - q;
  float u = q.x * 3. + r * 5.;
  if (t == k.z) wall *= 1. - .6 * step(q.y, .22 + .3 * hash(vec2(floor(u), r))) * step(.12, fract(u));
  return wall * (.2 + .1 / (.06 + dot(lamp, lamp)));
}
const vec2 PLACES[4] = vec2[4](vec2(-.125, -.375), vec2(.375, -.125), vec2(-.375, .125), vec2(.125, .375));

void main() {
  if (uMirror > .5 && vPos.y < ${SEA}) discard;
  posx = dFdx(vPos); posy = dFdy(vPos); uvx = dFdx(vUv); uvy = dFdy(vUv);
  vec3 n = normalize(vNormal), a = vColor.rgb, glow = vec3(0), v = normalize(uEye - vPos);
  float m = vKind.x, h = vPos.y, rough = vColor.a, lit = vState.x, live = 1. - vState.y;
  float metal = 0., through = 0., cover = 1., shine = 0., hole = 1., sky_ = 0.;
  if (m == ${CARDS}. && !gl_FrontFacing) n = -n;
  if (m == ${WINDOWS}.) {
    // One cell of uv is one window, and each of them knows by itself when its light goes on.
    vec4 edge = vKind.z < .5 ? vec4(.24, .76, .25, .8) : vKind.z < 1.5 ? vec4(.03, .97, .3, .86) : vKind.z < 2.5 ? vec4(.07, .93, .05, .95) : vec4(.19, .81, .2, .86);
    float det = uvx.x * uvy.y - uvx.y * uvy.x, house = step(vKind.z, .5), hall = step(2.5, vKind.z);
    vec3 t = (posx * uvy.y - posy * uvx.y) / (det + 1e-12 * sign(det)), b = (posy * uvx.x - posx * uvy.x) / (det + 1e-12 * sign(det));
    // The way one looks, in windows: sideways, up, and into the wall.
    vec3 d = vec3(-dot(v, t) / dot(t, t), -dot(v, b) / dot(b, b), dot(v, n) / max(length(b), 1e-4));
    vec2 wide = abs(uvx) + abs(uvy);
    // From afar a window is hardly wider than a point, so each point looks at four places.
    int looks = int(uLooks);
    float part = 1. / float(looks), open_ = 0., dark = 0.;
    vec2 e = wide * (looks > 1 ? .4 : .75) + 1e-4;
    vec3 wall = a, in_ = vec3(0);
    float deep = near ? mix(.1, .05, step(.5, vKind.z)) : 0.;
    for (int i = 0; i < looks; i++) {
      vec2 uv = looks > 1 ? vUv + uvx * PLACES[i].x + uvy * PLACES[i].y : vUv, w = fract(uv), id = floor(uv);
      vec2 low = smoothstep(edge.xz - e, edge.xz + e, w), high = 1. - smoothstep(edge.yw - e, edge.yw + e, w);
      float k = low.x * low.y * high.x * high.y, r = hash(id * 1.37 + vKind.y * .731), on = step(r, lit), kind = fract(r * 17.3);
      if (k < .001) continue;
      // The glass lies a little behind the wall, and between it there are bars.
      vec2 g = w + d.xy / max(d.z, .2) * deep * step(wide.x, .2), o = (g - edge.xz) / (edge.yw - edge.xz);
      vec2 po = e / (edge.yw - edge.xz), in2 = smoothstep(-po, po, o) * (1. - smoothstep(1. - po, 1. + po, o));
      float jamb = 1. - in2.x * in2.y;
      vec2 bar = house * vec2(.5, .66) + hall * vec2(.5, .33);
      float frame = max(1. - soft(.05, .05 + po.x, min(o.x, 1. - o.x)), 1. - soft(.04, .04 + po.y, min(o.y, 1. - o.y)));
      if (bar.x > 0.) frame = max(frame, max(1. - soft(.02, .02 + po.x, abs(o.x - bar.x)), 1. - soft(.018, .018 + po.y, abs(o.y - bar.y))));
      vec3 warm = mix(mix(vec3(1., .58, .21), vec3(1., .82, .54), kind), vec3(1., .86, .6), .5 - .5 * uNight);
      // Where somebody works there are screens, and a screen is never quite still.
      if (kind > .84) warm = vec3(.42, .88, .95) * (1. - .25 * vState.w * step(.5, hash(id + floor(uTime * 3. + r * 9.))));
      vec3 back = near && wide.x < .34 ? room(clamp(g, 0., 1.), d, fract(r * 31.)) : vec3(.55);
      vec3 paint = mix(vec3(.66, .67, .63), vec3(.12, .15, .17), step(.5, vKind.z));
      vec3 glass = mix(back * mix(.07, .16, uNight), paint, frame);
      in_ += mix(wall, mix(glass, wall * .5, jamb), k) * part;
      open_ += k * (1. - frame) * (1. - jamb) * part;
      glow += back * warm * on * k * (1. - frame * .9) * (1. - jamb) * mix(1.15, 1.5 + 1.1 * fract(r * 41.), uNight) * part;
      dark += k * (1. - frame) * (1. - jamb) * (1. - on) * part;
    }
    a = open_ > 0. || in_ != vec3(0) ? in_ : wall;
    rough = mix(rough, .07, open_);
    // By day a window without a light shows more of the sky than of the room behind it.
    shine = .07 * open_ + .2 * (1. - uNight) * dark;
    sky_ = open_;
    hole = 1. - .2 * open_;
    if (near && open_ < .5) {
      vec2 q = skin(n), up = vec2(0);
      if (hall > .5) { vec2 k = brick(q, up); a = mix(a * k.x, vec3(.34, .31, .27), k.y * .7 * (1. - open_)); }
      a *= .9 + .2 * many(q, 7., vec2(0));
      n = lean(n, (up + steep(q, 9., vec2(0)) * .03) * (1. - open_));
    }
  } else if (m == ${LAMP}.) {
    glow = a * mix(.25, 2.8, uNight) * (vKind.y > .5 ? soft(0., .2, lit) * live : 1.);
    rough = .2;
  } else if (m == ${SIGNAL}.) { glow = a * mix(1.2, 2.8, uNight); rough = .2; }
  else if (m == ${GROUND}.) {
    // Concrete with stains and a little sand in it, or plates that lie beside each other.
    vec2 q = skin(n);
    float f = many(q, 1.7, vec2(0)), g = many(q, 9., vec2(5));
    a *= .78 + .28 * f + .16 * g;
    if (near) n = lean(n, steep(q, 9., vec2(5)) * .04 + steep(q, 31., vec2(0)) * .03);
    if (vKind.z > .5) {
      const vec2 SIZE = vec2(.098);
      vec2 c = q / SIZE;
      c.x += .5 * mod(floor(c.y), 2.);
      vec2 id = floor(c), w = c - id, e = min(w, 1. - w) * SIZE;
      a *= mix(1., .86 + .26 * hash(id), fine(px / SIZE));
      a *= 1. - .4 * max(line(e.x, .0022, px.x), line(e.y, .0022, px.y));
      if (near) n = lean(n, rim(w, SIZE, .006, .002) * fine(px / SIZE * 3.));
    }
    float sea = soft(-.02 + .1 * f, -.3, h) * (1. - step(.5, abs(n.y)));
    a = mix(a, a * vec3(.3, .36, .28), sea);
  } else if (m == ${LEAF}.) { a *= .7 + .5 * noise(vPos.xz + h, 9., vec2(0)); through = .3; }
  else if (m == ${STRIP}.) {
    // A line of light that runs up the wall as long as there is work.
    float run = fract(floor(vUv.y) / 9. - uTime * .55), y = fract(vUv.y), e = (abs(uvx.y) + abs(uvy.y)) * .6 + 1e-4;
    float dot_ = soft(.18 - e, .18 + e, y) * soft(.82 + e, .82 - e, y);
    glow = a * dot_ * mix(.1, .12 + 2.4 * soft(.45, 1., run), vState.w) * live * mix(.6, 1.1, uNight);
  } else if (m == ${STONE}.) {
    // Cut stones, each row moved by half a stone. Every one has its own shade.
    const vec2 SIZE = vec2(.27, .125);
    vec2 q = skin(n), c = q / SIZE;
    float row = floor(c.y);
    c.x += row * .5 + .17 * hash(vec2(row, 3.));
    vec2 id = floor(c), w = c - id, e = min(w, 1. - w) * SIZE;
    float f = many(q, 7., id), gap = max(line(e.x, .0035, px.x), line(e.y, .0035, px.y));
    a *= mix(1., .8 + .28 * hash(id), fine(px / SIZE * 1.2)) * (.84 + .3 * f) * (1. - .5 * gap);
    if (near) n = lean(n, rim(w, SIZE, .02, .009) * fine(px / SIZE * 4.) + steep(q, 7., id) * .06 + steep(q, 25., vec2(0)) * .04);
    float sea = soft(-.14 + .2 * f, -.42, h);
    a = mix(a, a * vec3(.26, .32, .22), sea);
    rough = mix(rough, .4, sea);
  } else if (m == ${BRICK}.) {
    vec2 q = skin(n), up, k = brick(q, up);
    a = mix(a * k.x * (.86 + .26 * many(q, 4., vec2(0))), vec3(.34, .31, .27), k.y * .7);
    if (near) n = lean(n, up + steep(q, 14., vec2(0)) * .03);
  } else if (m == ${TILES}.) {
    // Tiles: rows across the roof, each one over the one below it, and round.
    const vec2 SIZE = vec2(.042, .05);
    vec2 q = skin(n) / SIZE;
    q.x += floor(q.y) * .5;
    vec2 id = floor(q), w = q - id;
    float k = fine(px / SIZE * 1.3);
    a *= mix(1., .72 + .5 * hash(id), .35 + .5 * k) * (.8 + .36 * many(vPos.xz, 3.4, vec2(0))) * (1. - .45 * soft(.25, .0, w.y) * k);
    if (near) n = lean(n, vec2(cos(w.x * 3.1416) * .5, -.16) * k);
  } else if (m == ${ASPHALT}.) {
    // Stones in tar, worn where wheels run, mended here and there.
    vec2 q = skin(n);
    float f = many(q, 1.1, vec2(0)), mended = soft(.66, .68, textureLod(uGrain, (floor(q * vec2(1.3, 1.7)) * 3.1 + .5) * .03125, 0.).a);
    a *= (.8 + .28 * f + .18 * (many(q, 3.4, vec2(11)) - .5)) * (1. - .2 * mended) * (.94 + .14 * noise(q, 70., vec2(0)) * fine(px * 70.));
    if (near) n = lean(n, steep(q, 33., vec2(0)) * .06);
  } else if (m == ${GRASS}.) {
    vec2 q = skin(n);
    float f = many(q, .9, vec2(0)), g = many(q, 4., vec2(4)), s = noise(q, 21., vec2(0)) * .6 + noise(q, 60., vec2(0)) * .4;
    a *= (.66 + .36 * f + .3 * g) * (.78 + .44 * s) * mix(vec3(1.), vec3(1.18, 1.06, .7), soft(.5, .72, noise(q, 1.7, vec2(9))));
    if (near) n = lean(n, steep(q, 4., vec2(4)) * .1 + steep(q, 27., vec2(0)) * .11);
  } else if (m == ${METAL}.) {
    metal = .85;
    vec2 q = skin(n);
    a *= .85 + .3 * many(q, 6., vec2(0));
    rough = clamp(rough + .25 * (noise(q, 13., vec2(0)) - .5), .12, .9);
  } else if (m == ${WOOD}.) {
    vec2 q = skin(n) / vec2(1., .042);
    float board = floor(q.y), w = q.y - board, g = noise(q * vec2(1., 3.), 5., vec2(board * 7.3, 0.));
    a *= (.74 + .3 * hash(vec2(board, 5.))) * (.78 + .44 * g) * (1. - .5 * soft(.07, .0, min(w, 1. - w)) * fine(px.y / .042 * 2.));
  } else if (m == ${RIBS}.) {
    // Sheet metal: it goes in and out along the wall, flat above and below.
    vec2 q = skin(n);
    float f = fract((side_ == 0 ? q.x : q.x) / .031), k = fine(px.x / .031 * .9);
    float rib = soft(.08, .24, f) - soft(.56, .72, f), slope = soft(.08, .16, f) * soft(.24, .16, f) - soft(.56, .64, f) * soft(.72, .64, f);
    float dirt = many(q, 5., vec2(vKind.y));
    a *= (.9 + .18 * dirt) * (1. - .16 * (1. - rib) * k);
    a = mix(a, vec3(.19, .085, .04), soft(.68, .86, dirt + .08 * noise(q * vec2(3., .3), 9., vec2(2))) * .45);
    if (near) n = lean(n, vec2(slope * .9 * k, 0.));
  } else if (m == ${WING}.) through = .2;
  else if (m == ${GLASS}.) { a *= .5; shine = .04; }
  else if (m == ${CARDS}.) {
    vec4 t = textureGrad(uLeaves, vUv, uvx, uvy);
    // From far away the picture gets blurred and thin. This keeps as much of it as there is from near.
    float l = .5 * log2(max(dot(uvx, uvx), dot(uvy, uvy)) * 262144. + 1e-9);
    float cut = mix(1.1, .42, soft(.05, .3, abs(dot(normalize(cross(posx, posy)), v))));
    cover = clamp((t.a * (1. + max(l, 0.) * .22) - cut) / clamp(.45 * exp2(l), .12, .8) + .5, 0., 1.);
    if (cover < (uCover > .5 ? .06 : .5)) discard;
    a *= t.rgb / max(t.a, .25) * 1.25;
    through = .5;
  }
  // What stops with something else loses its color, not only its light.
  a = mix(mix(vec3(dot(a, vec3(.3, .6, .1))), a, .25) * .42, a, live) * (1. + .3 * vState.z);

  float nv = max(dot(n, v), .03), ndl = dot(n, uSun), nl = max(ndl, 0.), sh = nl > 0. || through > 0. ? shadow(vPos, n) : 0.;
  // Corners near the ground get less of the sky.
  float ao = (n.y > .5 ? 1. : mix(.66, 1., soft(-.05, .7, h))) * hole;
  vec3 up_ = mix(uGround, uAmbient, n.y * .5 + .5);
  vec3 l = textureLod(uLights, (vPos.xz + n.xz * .12 - uLit.xy) / uLit.zw, 0.).rgb * exp(-max(h - .35, 0.) * 1.9);
  vec3 base = a * (1. - metal), f0 = mix(vec3(.04 + shine), a, metal);
  vec3 c = base * (uSunColor * nl * sh + up_ * ao + l);
  // Light that goes through a leaf or a feather comes out on the other side.
  if (through > 0.) c += base * uSunColor * sh * through * (max(-ndl, 0.) + .08);
  vec3 r = reflect(-v, n), hv = normalize(v + uSun);
  // Who looks down on a window should see the street in it. The sky looks better.
  r.y = mix(r.y, abs(r.y), sky_);
  vec2 g = gloss(rough, nv);
  vec3 around = mix(r.y > 0. ? sky(r) : mix(uHorizon, uGround * 2., min(-r.y * 3., 1.)), up_ * 1.15, soft(.15, .8, rough)) + l * .2;
  c += around * (f0 * g.x + g.y) * ao * mix(1., soft(-.35, .35, r.y + n.y * .5), .8);
  if (nl > 0.) c += uSunColor * sh * nl * spot(max(dot(n, hv), 0.), nl, nv, max(rough, .09)) * (f0 + (1. - f0) * pow(1. - max(dot(hv, v), 0.), 5.));
  c = mix(c + glow, uFog, soft(uFar, uFar * 3., length(vPos - uEye)));
  oColor = vec4(min(c, vec3(24.)), cover);
}`;
/** The same things seen from the sun: only how far away they are counts. Leaves have holes. */
const DEPTH_F = `${TOP}
in vec2 vUv;
flat in vec4 vKind;
uniform sampler2D uLeaves;
void main() { if (vKind.x == ${CARDS}. && texture(uLeaves, vUv).a < .4) discard; }`;

/** The water: waves of three sizes, what stands above it upside down and broken by them, and foam where it meets stone. */
const WATER_V = `${TOP}
layout(location=0) in vec3 aPos;
uniform mat4 uView;
out vec3 vPos;
void main() { vPos = aPos; gl_Position = uView * vec4(aPos, 1.); }`;
const WATER_F = `${TOP}
in vec3 vPos;
uniform vec3 uEye, uDeep, uWater;
uniform vec4 uLit, uIsland, uPier;
uniform vec2 uScreen;
uniform sampler2D uMirrorMap, uLights, uGrain;
uniform float uReal;
${LIGHT}
out vec4 oColor;
float noise(vec2 p) { return texture(uGrain, p * .03125).a; }
/** How close the edge of something is that stands in the water: one right at it, and nothing a little further out. */
float shore(vec2 p, vec4 box) { return soft(.34, 0., length(max(abs(p - box.xy) - box.zw, 0.))); }
void main() {
  vec3 v = uEye - vPos;
  float d = length(v), dot_ = d / uScreen.y * .41, rough = .05, crest = 0., size = .5;
  v /= d;
  vec2 p = vPos.xz, g = vec2(0), q = p * vec2(1., 1.5), way = vec2(.5, .3);
  const mat2 TURN = mat2(.64, .77, -.77, .64);
  // Each sheet of waves is finer than the last one and runs another way. What is too fine to see makes the water dull.
  for (int i = 0; i < 3; i++) {
    vec4 w = texture(uGrain, (q * size + way * uTime * (.3 + .16 * float(i))) * .03125);
    vec2 k = (w.gb * 8. - 4.) * vec2(1., 1.5) * .024;
    g += i == 0 ? k : i == 1 ? transpose(TURN) * k : transpose(TURN * TURN) * k;
    rough += .018 * soft(.15, .9, dot_ * size * 3.);
    crest += (w.r - .5) * (i == 0 ? .9 : i == 1 ? .42 : .2);
    q = TURN * q;
    way = vec2(-way.y, way.x) * 1.1;
    size *= 2.9;
  }
  vec3 n = normalize(vec3(-g.x, 1., -g.y)), r = reflect(-v, n);
  r.y = abs(r.y);
  float nv = max(dot(n, v), .02), f = .025 + .975 * pow(1. - nv, 5.) / (1. + 5. * rough);
  vec3 around = sky(r), above = around;
  if (uReal > .5) {
    // The steeper a wave, the further away is what one sees in it. Lamps are drawn long by that.
    vec2 uv = gl_FragCoord.xy / uScreen, to = normalize(-v.xz), o = vec2(dot(g, vec2(-to.y, to.x)), dot(g, to)) * vec2(.55, .9);
    float j = hash(gl_FragCoord.xy + fract(uTime) * 61.), wide = (.012 + rough * .4) * (.5 + 9. / (9. + d));
    above = vec3(0);
    for (int i = 0; i < 6; i++) {
      float u = (float(i) + j) / 3. - 1.;
      vec4 s = textureLod(uMirrorMap, uv + o * .12 + vec2(0., u * abs(u) * wide), 0.);
      above += (min(s.rgb, vec3(9.)) + around * (1. - s.a)) / 6.;
    }
  }
  vec3 l = texture(uLights, (p - uLit.xy) / uLit.zw).rgb, body = mix(uDeep, uWater, clamp(.2 + crest * .5, 0., 1.)) + l * uWater * .5;
  // More of the mirror than water really has, because one looks down on it here.
  vec3 c = mix(body, above, clamp(f * 1.2 + .07, 0., .96)), hv = normalize(v + uSun);
  float nl = max(dot(n, uSun), 0.);
  c += uSunColor * spot(max(dot(n, hv), 0.), max(nl, .05), nv, max(sqrt(rough) * .55, .12)) * nl * .04;
  float s = max(shore(p, uIsland), shore(p, uPier));
  vec2 k = p + g * 1.6 + vec2(sin(uTime * .31), cos(uTime * .27)) * .06;
  float net = (1. - abs(2. * noise(k * 5.) - 1.)) * .5 + (1. - abs(2. * noise(k * 11. + 3.) - 1.)) * .32 + (1. - abs(2. * noise(k * 24. + 7.) - 1.)) * .18;
  s *= s * (.84 + .16 * sin(uTime * .9 + p.x + p.y * .8));
  c = mix(c, uAmbient * .85 + uSunColor * (.3 + .3 * nl) + l * .5, soft(1. - s * .42, 1.12 - s * .32, net) * s * .8);
  oColor = vec4(mix(c, uFog, soft(uFar, uFar * 3., d)), 1.);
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
in vec2 vAt;
in vec4 vColor;
out vec4 oColor;
void main() {
  float x = vAt.x * .5 + .5, k = pow(max(1. - length(vAt), 0.), 1.7);
  if (vColor.w > .5) k = soft(1., 0., abs(vAt.y) / (.14 + x * .8)) * soft(1., .1, x) * soft(-.02, .08, x) * 1.5;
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
  // The water draws every lamp long and thin, so it needs more of its light.
  vColor = iColor * vec4(vec3(1. + 2. * uMirror), 1.);
  vec3 p = iAt.xyz + (uRight * vAt.x + uUp * vAt.y) * iAt.w;
  if (uMirror > .5) p.y = ${(2 * SEA).toFixed(3)} - p.y;
  gl_Position = uView * vec4(p, 1.);
}`;
const GLOW_F = `${TOP}
in vec2 vAt;
flat in vec4 vColor;
out vec4 oColor;
void main() {
  float d = length(vAt), s = vColor.w, e = max(1. - d, 0.);
  // A lamp is small and bright, and the air around it glows a little.
  float k = s < .5 ? e * e * e * .7 + .03 * e / (d * d + .03) : s < 1.5 ? soft(1., .72, d) : s < 2.5 ? soft(.1, 0., abs(d - .88)) : e * sqrt(e) * (.7 + .3 * hash(floor(vAt * 3.)));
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
in vec4 vColor;
in vec2 vAlong;
uniform float uTime;
out vec4 oColor;
void main() {
  float run = soft(.15, .5, abs(fract(vAlong.x * 2.2 - uTime * .9) - .5));
  oColor = vec4(vColor.rgb * vColor.a * soft(1., .55, abs(vAlong.y)) * (.3 + .9 * run), 0.);
}`;

/** One triangle over everything, for what is done with a whole picture. */
const PLATE_V = `${TOP}
out vec2 vUv;
void main() { vUv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(vUv * 2. - 1., 0., 1.); }`;
/**
 * Dark corners: around each point twelve others are looked at, and what stands closer to the eye than
 * the surface itself would covers a part of its sky. For half of the points each way.
 */
const DARK_F = `${TOP}
in vec2 vUv;
uniform sampler2D uMap;
uniform vec4 uLens; // near, far, and how wide and high one sees at a distance of one
uniform vec2 uShift;
out vec4 oColor;
const float REACH = .3;
/** The place of one point of the picture, as the eye sees it. */
vec3 at(ivec2 t, vec2 size) {
  t = clamp(t, ivec2(0), ivec2(size) - 1);
  float z = texelFetch(uMap, t, 0).r * 2. - 1., d = 2. * uLens.x * uLens.y / (uLens.y + uLens.x - z * (uLens.y - uLens.x));
  return vec3(((vec2(t) + .5) / size * 2. - 1. - uShift) * uLens.zw * d, -d);
}
void main() {
  vec2 size = vec2(textureSize(uMap, 0));
  ivec2 c = ivec2(gl_FragCoord.xy) * 2;
  vec3 p = at(c, size), l = at(c - ivec2(1, 0), size), r = at(c + ivec2(1, 0), size), b = at(c - ivec2(0, 1), size), t = at(c + ivec2(0, 1), size);
  // The direction of the surface, from the closer one of its neighbors on each side.
  vec3 x = abs(r.z - p.z) < abs(p.z - l.z) ? r - p : p - l, y = abs(t.z - p.z) < abs(p.z - b.z) ? t - p : p - b, n = normalize(cross(x, y));
  float turn = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))) * 6.2832, sum = 0.;
  vec2 wide = min(REACH / uLens.zw / -p.z * .5, vec2(.2));
  for (int i = 0; i < 12; i++) {
    float a = turn + float(i) * 2.4;
    vec3 d = at(c + ivec2(vec2(cos(a), sin(a)) * (float(i) + .5) / 12. * wide * size), size) - p;
    float q = length(d);
    sum += max(dot(d, n) - .0025 * -p.z, 0.) / (q + .01) * soft(1., .35, q / REACH);
  }
  oColor = vec4(clamp(1. - sum * .19, 0., 1.), fract(-p.z), floor(-p.z) / 255., 1.);
}`;
/** The same again, smooth wherever the surface is the same. */
const CALM_F = `${TOP}
in vec2 vUv;
uniform sampler2D uMap;
out vec4 oColor;
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy), most = textureSize(uMap, 0) - 1;
  vec3 m = texelFetch(uMap, c, 0).rgb;
  float d = m.b * 255. + m.g, sum = m.r, all = 1.;
  for (int i = -2; i < 2; i++) for (int j = -2; j < 2; j++) {
    vec3 s = texelFetch(uMap, clamp(c + ivec2(i, j), ivec2(0), most), 0).rgb;
    float w = max(0., 1. - abs(s.b * 255. + s.g - d) * 4.);
    sum += s.r * w;
    all += w;
  }
  oColor = vec4(vec3(sum / all), 1.);
}`;
const COPY_F = `${TOP}
in vec2 vUv;
uniform sampler2D uMap;
uniform vec2 uStep;
uniform float uCut;
out vec4 oColor;
void main() {
  vec3 c = vec3(0);
  for (int i = 0; i < 4; i++) {
    vec3 s = texture(uMap, vUv + (vec2(i & 1, i >> 1) - .5) * uStep).rgb;
    float m = max(s.r, max(s.g, s.b));
    c += uCut > 0. ? s * max(m - uCut, 0.) / (m + .25 * m * m + 1e-3) : s;
  }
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
/** The finished picture: corners darker, the glow of the lamps over it, and the light brought into what a screen can show. */
const LAST_F = `${TOP}
in vec2 vUv;
uniform sampler2D uMap, uGlow1, uGlow2, uDark;
uniform float uNight, uTime, uCorners;
out vec4 oColor;
/** As film does it: dark stays dark, and what is too bright becomes white slowly (after Hill, 2016). */
vec3 film(vec3 c) {
  c = mat3(.59719, .076, .0284, .35458, .90834, .13383, .04823, .01566, .83777) * c;
  c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .432951) + .238081);
  return clamp(mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * c, 0., 1.);
}
void main() {
  vec3 c = texture(uMap, vUv).rgb;
  // Lamps do not get darker in a corner.
  float dark = mix(1., texture(uDark, vUv).r, uCorners * soft(2.4, .9, max(c.r, max(c.g, c.b))));
  c *= mix(vec3(1), vec3(dark, dark * .5 + dark * dark * .5, dark), .5) * mix(1., dark, .6);
  c += texture(uGlow1, vUv).rgb * .26 + texture(uGlow2, vUv).rgb * .34;
  c = pow(film(c * mix(1.12, 1.3, uNight)), vec3(1. / 2.2));
  vec2 o = vUv - .5;
  c *= 1. - dot(o, o) * mix(.14, .36, uNight);
  c += (hash(vUv * 917. + fract(uTime)) - .5) / 200.;
  oColor = vec4(c, 1.);
}`;
const PROGRAMS = {
  solid: [SOLID_V, FINE + SOLID_F],
  plain: [SOLID_V, PLAIN + SOLID_F],
  depth: [SOLID_V, DEPTH_F],
  grain: [PLATE_V, GRAIN_F],
  water: [WATER_V, WATER_F],
  light: [LIGHT_V, LIGHT_F],
  glow: [GLOW_V, GLOW_F],
  way: [WAY_V, WAY_F],
  dark: [PLATE_V, DARK_F],
  calm: [PLATE_V, CALM_F],
  copy: [PLATE_V, COPY_F],
  blur: [PLATE_V, BLUR_F],
  last: [PLATE_V, LAST_F],
};

// The picture

/**
 * How much goes into a picture. It starts with the most, and a slow computer gets less. The first one
 * is for a computer without a graphics card: simple shapes in a small picture.
 */
const LEVELS = [
  { dpr: 0.7, samples: 0, looks: 1, mirror: 0, glow: 0, soft: 0, dark: 0, fine: 0, shade: 512 },
  { dpr: 1, samples: 0, looks: 1, mirror: 0, glow: 0, soft: 0, dark: 0, fine: 0, shade: 1024 },
  { dpr: 1.5, samples: 4, looks: 4, mirror: 0.4, glow: 1, soft: 1, dark: 1, fine: 1, shade: 2048 },
  { dpr: 2, samples: 4, looks: 4, mirror: 0.5, glow: 1, soft: 1, dark: 1, fine: 1, shade: 3072 },
];
const NIGHT = {
  sun: unit([-0.35, 0.8, 0.5]),
  color: [0.14, 0.22, 0.35],
  ambient: [0.056, 0.096, 0.14],
  ground: [0.022, 0.037, 0.05],
  sky: [0.009, 0.026, 0.044],
  horizon: [0.02, 0.07, 0.1],
  deep: [0.002, 0.012, 0.019],
  water: [0.009, 0.04, 0.056],
  fog: [0.003, 0.02, 0.031],
};
const DAY = {
  sun: unit([0.25, 0.72, 0.62]),
  color: [2.35, 2.1, 1.7],
  ambient: [0.38, 0.5, 0.64],
  ground: [0.2, 0.21, 0.2],
  sky: [0.12, 0.31, 0.58],
  horizon: [0.5, 0.72, 0.84],
  deep: [0.02, 0.11, 0.155],
  water: [0.06, 0.29, 0.35],
  fog: [0.2, 0.46, 0.55],
};
const LIGHTS = { working: [0.1, 0.78, 0.36], waiting: [1, 0.48, 0.04], broken: [1, 0.12, 0.07] };
const LIT = { working: 0.76, quiet: 0.17, waiting: 0.42, broken: 0 };
const AMBER = [1, 0.66, 0.3];
/** Lets the page go on for a moment, when this here has taken a while already. */
let since = 0;
const breath = async () => {
  if (performance.now() - since < 9) return;
  await new Promise(r => setTimeout(r));
  since = performance.now();
};
/** What people wear. */
const COATS = ['#b8483a', '#3d6f8e', '#d9a441', '#5d7a52', '#e3ded2', '#39424c', '#8c4f6d', '#c77b45'];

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
  /** The picture the card is at work on, how long each of the last ones took, and when it may begin again. */
  #sent = null;
  #took = [];
  #rest = 0;
  #owed = 0;
  /** No graphics card: then the computer does all of it itself. */
  #alone = false;
  #busy = false;
  #tries = 0;
  #since = 0;
  /** What the mouse points at. */
  over = null;
  /** How much goes into each picture, as in LEVELS. */
  level = LEVELS.length - 1;

  /** @param {HTMLCanvasElement} canvas one that nobody has drawn on yet */
  constructor(canvas) {
    this.canvas = canvas;
    this.#gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false });
    if (!this.#gl) throw new Error('This browser does not draw in 3D.');
    // A computer without a graphics card says so.
    const gl = this.#gl;
    const who = gl.getExtension('WEBGL_debug_renderer_info');
    const name = gl.getParameter(who ? who.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
    this.#alone = /swiftshader|llvmpipe|software|basic render/i.test(name);
    if (this.#alone) this.level = 0;
    this.#begin();
  }

  /** What the graphics card has to keep. When it was needed elsewhere it forgets that, and this runs once more. */
  #begin() {
    const gl = this.#gl;
    this.deep = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');
    this.sharp = gl.getExtension('EXT_texture_filter_anisotropic');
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
    this.#sheets = this.old = this.grain = this.#sent = null;
    this.corners = null;
    this.empty = gl.createVertexArray();
    this.lights = this.#sprites();
    this.glows = this.#sprites();
    this.ways = { ...this.#list([3, 4, 2]), n: 0 };
    this.shapes = [];
    this.town = null;
    const sea = new Float32Array([-90, SEA, 90, 90, SEA, 90, 90, SEA, -90, -90, SEA, 90, 90, SEA, -90, -90, SEA, -90]);
    this.sea = this.#list([3], sea).vao;
    this.black = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.black);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    this.foliage = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.foliage);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, leaves());
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  }
  /**
   * Makes everything that moves, piece by piece, so that the page never stands still for it. Then it
   * waits until the graphics card knows all programs, and throws when the card cannot draw with them.
   */
  async ready() {
    const gl = this.#gl;
    const make = async how => {
      await breath();
      return this.#shape(...this.#both(how));
    };
    const all = async list => {
      const done = [];
      for (const how of list) done.push(await make(how));
      return done;
    };
    [this.trucks, this.loads, this.slats, this.gulls] = await all([truck, load, slat, gull]);
    this.doors = await all([1, -1].map(i => () => leaf(i)));
    this.boats = await all([true, false].map(sails => () => boat(sails)));
    this.people = await all([0, 1, 2, 3].map(i => () => person(i)));
    const aside = gl.getExtension('KHR_parallel_shader_compile');
    for (const { p } of Object.values(this.programs)) {
      while (aside && !gl.getProgramParameter(p, aside.COMPLETION_STATUS_KHR))
        await new Promise(r => setTimeout(r, 20));
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    }
  }
  /** After the graphics card was away. */
  async again() {
    this.#begin();
    this.#key = '';
    await this.ready();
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
  /** Something with few corners, and with all of them. A computer without a graphics card never needs those. */
  #both(make) {
    coarse = true;
    const lite = make();
    coarse = false;
    return [lite, this.level ? make() : lite];
  }
  /**
   * Both of them on the graphics card. Each of the `places` is twelve numbers: where it is, how it is
   * turned, its color, how large it is, and four for what moves in it.
   */
  #shape(lite, fine = lite) {
    const gl = this.#gl;
    const places = [];
    const hold = (how, leafy) => {
      const s = { leafy, places, move: gl.createBuffer(), buffers: [] };
      s.lite = this.#hold(how(lite), s);
      s.fine = fine === lite ? s.lite : this.#hold(how(fine), s);
      this.shapes.push(s);
      return s;
    };
    const s = hold(m => m, false);
    if (fine.leaves.many) s.leaves = hold(m => m.leaves, true);
    return s;
  }
  #hold(shape, { move, buffers }) {
    const gl = this.#gl;
    const { bytes, index } = shape.pack();
    const vao = gl.createVertexArray();
    const [corners, faces] = [gl.createBuffer(), gl.createBuffer()];
    buffers.push(corners, faces);
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, corners);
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
    gl.bindBuffer(gl.ARRAY_BUFFER, move);
    for (const i of [0, 1, 2]) {
      gl.enableVertexAttribArray(5 + i);
      gl.vertexAttribPointer(5 + i, 4, gl.FLOAT, false, 48, i * 16);
      gl.vertexAttribDivisor(5 + i, 1);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, faces);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, count: index.length };
  }
  #drop(s) {
    const gl = this.#gl;
    this.shapes.splice(this.shapes.indexOf(s), 1);
    for (const b of [s.move, ...s.buffers]) gl.deleteBuffer(b);
    for (const m of [s.fine, s.lite]) gl.deleteVertexArray(m.vao);
    if (s.leaves) this.#drop(s.leaves);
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
  #roads = new Map();
  #drivers = new Map();
  #fresh = true;
  #raise(parts, { X, Y, pier, ...rest }) {
    const gate = { x0: X, x1: X + pier, z: Math.min(1.9, Y / 2 + 0.4) };
    const plan = { X, Y, pier, ...rest, gate };
    this.#view = null;
    for (const list of [this.#places, this.#roads, this.#drivers]) list.clear();
    this.#fresh = true;
    this.plan = plan;
    this.built = (this.built ?? 0) + 1;
    // At first with few corners. That takes a moment only, and the others come one building at a time.
    const lite = new Shape(0, 9e3);
    coarse = true;
    const work = this.#houses(lite, parts, plan);
    while (!work.next().done);
    coarse = false;
    this.#stand(lite);
    if (this.level) this.#finish(lite, parts, plan);
    this.lit = [-3, -3, X + pier + 7, Y + 7];
    const tips = [...this.#places.values()].map(p => p.tip);
    const high = Math.max(2.7, ...tips.map(p => p[1])) + 0.2;
    const corner = (x0, x1, z0, z1, y) => by(2, [x0, z0, x0, z1, x1, z0, x1, z1]).map(([x, z]) => [x, y, z]);
    this.edge = [
      ...corner(0, X, 0, Y, SEA - 0.1),
      ...corner(X, X + pier, gate.z - 1.7, gate.z + 1.7, SEA - 0.1),
      ...corner(gate.x - 0.3, gate.x + 0.3, gate.z - 1.6, gate.z + 1.6, 2.75),
      ...tips,
    ];
    this.box = [SEA, high].flatMap(y => corner(-0.3, X + pier + 0.2, -0.3, Y + 0.3, y));
    this.#settle();
    for (const id of this.#states.keys()) if (!parts.some(p => p.id === id)) this.#states.delete(id);
  }
  async #finish(lite, parts, plan) {
    const m = new Shape(0, 3e4);
    const work = this.#houses(m, parts, plan);
    while (!work.next().done) {
      await breath();
      if (this.plan !== plan || this.#gl.isContextLost()) return;
    }
    this.#stand(lite, m);
    this.changed?.();
  }
  #stand(lite, fine) {
    if (this.town) this.#drop(this.town);
    this.town = this.#shape(lite, fine);
    this.town.places.push([0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0]);
  }
  /** The island, the gate, and then one building after the other. */
  *#houses(m, parts, plan) {
    const { gate } = plan;
    Object.assign(this, ground(m, plan));
    yield;
    Object.assign(gate, portal(m, gate));
    for (const [i, p] of parts.entries()) {
      yield;
      const own = new Shape(i + 1, 3e3);
      const yard = { agent: C.walk, works: C.yard, store: C.yard }[p.kind];
      const out = p.road > p.y ? 1 : -1;
      m.box(p.x, 0.02, p.y, 1.56, 0.012, 1.56, yard ?? C.grass, { made: yard ? GROUND : GRASS, edge: 0 });
      if (p.kind === 'agent' || p.kind === 'outside') tree(m, p.x - 0.67, 0.03, p.y + 0.64, 0.66, dice(`${p.id} tree`));
      const here = ([x, y, z]) => [x + p.x, y, z + p.y];
      const c = colors(p.paint);
      const more = { out, nth: parts.slice(0, i).filter(q => q.kind === p.kind).length };
      const tip = here(BUILDINGS[p.kind](own, p, dice(p.id), c, more));
      garage(own, out, c, p.kind);
      const door = this.#places.get(p.id)?.door ?? { open: 0, wanted: false };
      this.#places.set(p.id, { tip, out, door, smoke: more.smoke ? here(more.smoke) : null });
      m.put(own, p.x, 0, p.y);
    }
    for (const p of plan.parks) {
      yield;
      const own = new Shape(0, 3e3);
      park(own, dice(`park ${p.x} ${p.y}`));
      m.put(own, p.x, 0, p.y);
    }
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
    const k = level.dpr < 1 ? level.dpr : Math.min(level.dpr, devicePixelRatio || 1);
    const [W, H] = this.#size.map(v => Math.max(2, Math.round(v * k)));
    const part = q => [Math.max(2, Math.round(W * q)), Math.max(2, Math.round(H * q))];
    for (const s of Object.values(this.old ?? {}))
      if (s) {
        gl.deleteFramebuffer(s.frame);
        for (const m of [s.map, s.deep]) if (m) gl.deleteTexture(m);
        for (const b of s.buffers ?? []) gl.deleteRenderbuffer(b);
      }
    this.canvas.width = W;
    this.canvas.height = H;
    const many = this.#many(W, H, level.samples);
    const some = (on, q) => (on ? this.#sheet(...part(q)) : null);
    this.old = this.#sheets = {
      many,
      full: this.#sheet(W, H, !many || level.dark),
      lit: this.#sheet(512, 512),
      shade: this.#deep(level.shade, level.shade, true),
      mirror: level.mirror ? this.#sheet(...part(level.mirror), true) : null,
      a: some(level.glow, 0.25),
      b: some(level.glow, 0.25),
      c: some(level.glow, 0.1),
      d: some(level.glow, 0.1),
      e: some(level.dark, 0.5),
      f: some(level.dark, 0.5),
    };
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    // Patterns stay sharp where one looks along the ground. A slow computer has no time for that.
    this.grain ??= this.#chance();
    gl.bindTexture(gl.TEXTURE_2D, this.grain);
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MIN_FILTER,
      level.fine ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR_MIPMAP_NEAREST,
    );
    if (this.sharp) gl.texParameteri(gl.TEXTURE_2D, this.sharp.TEXTURE_MAX_ANISOTROPY_EXT, level.fine ? 4 : 1);
  }
  #sheet(w, h, depth = false, levels = 1, deep = this.deep) {
    const gl = this.#gl;
    const s = { w, h, frame: gl.createFramebuffer(), map: gl.createTexture(), deep: null };
    gl.bindTexture(gl.TEXTURE_2D, s.map);
    gl.texStorage2D(gl.TEXTURE_2D, levels, deep ? gl.RGBA16F : gl.RGBA8, w, h);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, s.frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, s.map, 0);
    if (depth) {
      const d = this.#deep(w, h, false);
      gl.deleteFramebuffer(d.frame);
      gl.bindFramebuffer(gl.FRAMEBUFFER, s.frame);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, d.map, 0);
      s.deep = d.map;
    }
    return s;
  }
  /** How far away each point is. For a shadow the card compares that by itself. */
  #deep(w, h, compare) {
    const gl = this.#gl;
    const s = { w, h, frame: gl.createFramebuffer(), map: gl.createTexture() };
    gl.bindTexture(gl.TEXTURE_2D, s.map);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, w, h);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D, k, compare ? gl.LINEAR : gl.NEAREST);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    if (compare) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, s.frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, s.map, 0);
    gl.drawBuffers([gl.NONE]);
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
  /** The sheet of chance for all surfaces. The card draws it itself, once. */
  #chance() {
    const gl = this.#gl;
    const s = this.#sheet(512, 512, false, 10, null);
    for (const k of [gl.DEPTH_TEST, gl.BLEND, gl.CULL_FACE]) gl.disable(k);
    this.#plate('grain', this.black, {}, s);
    this.#map(0, s.map);
    gl.generateMipmap(gl.TEXTURE_2D);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.REPEAT);
    gl.deleteFramebuffer(s.frame);
    return s.map;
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
    const key = [W, H, yaw.toFixed(4), pitch.toFixed(4), near.toFixed(4), this.built].join();
    if (this.#view?.key === key) return this.#view;
    // Over the towers there has to be room for their names, or on a phone for the headline.
    const room = W < 560 ? [0.05, 0.05, 0.2, 0.06] : [0.05, 0.05, 80 / H, 0.05];
    let from = { yaw, pitch };
    let { at, dist, shift } = this.#fit(from, this.edge, room);
    dist = Math.max(dist, this.#fit(HOME, this.edge, room).dist);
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
    const lens = [n, far, W / H / f, 1 / f];
    this.#view = { key, view: times(p, look(eye, at)), eye, right, up: cross(e, right), dist, W, H, f, shift, e, lens };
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
      const [wide, left] = { agent: [0.58, 0.16], outside: [0.58, 0] }[p.kind] ?? [0.7, 0];
      const high = p.tip[1] - (p.kind === 'works' ? 0 : 0.3);
      const d = hit([p.x - left - wide, 0, p.y - wide], [p.x - left + wide, high, p.y + wide]);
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
    const round = Math.round((this.#goal.yaw - Math.PI / 2) / TURN) * TURN;
    for (const c of [this.#cam, this.#goal]) c.yaw -= round;
  }

  // What goes on

  #part(id) {
    return this.#parts.find(p => p.id === id);
  }
  /**
   * The way of a truck: out of one garage, on the right side of the streets, round at the corners, and
   * into the other one. In short steps it knows which squares of ground a truck needs there, and
   * whether one may stop. In a crossing and in front of a garage one may not.
   */
  #way({ from, to }) {
    const key = `${from} ${to}`;
    if (this.#roads.has(key)) return this.#roads.get(key);
    const { rx, ry, way } = this.plan;
    const [a, b] = [from, to].map(id => this.#part(id)).map(p => ({ ...p, x: p.x + YARD }));
    const home = p => [p.x, p.y + p.out * 0.345];
    const raw = [home(a), ...way(a, b), home(b)];
    const points = raw.filter((p, i) => !i || Math.hypot(p[0] - raw[i - 1][0], p[1] - raw[i - 1][1]) > 0.01);
    const ways = points.slice(1).map((p, i) => unit([p[0] - points[i][0], p[1] - points[i][1], 0]));
    const last = points.length - 1;
    // Each corner moves to the right of the streets that meet there. Into a garage one drives in the middle.
    const lane = points.map((p, i) => {
      if (!i || i === last) return p;
      const [u, v] = [i > 1 ? ways[i - 1] : null, i < last - 1 ? ways[i] : null];
      const streets = u && v && Math.abs(dot(u, v)) > 0.5 ? [v] : [u, v].filter(Boolean);
      return streets.reduce((q, d) => [q[0] - d[1] * 0.12, q[1] + d[0] * 0.12], p);
    });
    const line = [[0, 1].map(n => lane[0][n] - ways[0][n] * HALF), lane[0]];
    for (let i = 1; i < last; i++) {
      const r = 0.2;
      const [before, after] = [ways[i - 1].map(v => -v * r), ways[i].map(v => v * r)];
      for (let k = 0; k <= 6; k++) {
        const t = k / 6;
        line.push([0, 1].map(n => lane[i][n] + (1 - t) ** 2 * before[n] + t * t * after[n]));
      }
    }
    line.push(
      lane[last],
      [0, 1].map(n => lane[last][n] + ways.at(-1)[n] * HALF),
    );
    const long = [0];
    for (let i = 1; i < line.length; i++)
      long.push(long[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
    const all = long.at(-1);
    /** Where one is after so much of it, and which way it goes on. */
    const on = s => {
      let i = 1;
      while (i < line.length - 1 && long[i] < s) i++;
      const [p, q, l] = [line[i - 1], line[i], long[i] - long[i - 1] || 1];
      const k = (s - long[i - 1]) / l;
      return [between(p[0], q[0], k), between(p[1], q[1], k), (q[0] - p[0]) / l, (q[1] - p[1]) / l];
    };
    const near = (list, v) => list.some(r => Math.abs(v - r) < 0.52);
    // From where to where each corner goes: two points come before the first one, and each has seven.
    const corners = Array.from({ length: last - 1 }, (_, i) => [long[2 + i * 7], long[8 + i * 7]]);
    const steps = Array.from({ length: Math.floor(all / STEP) + 1 }, (_, i) => {
      const [x, z, u, v] = on(i * STEP);
      const yard = i * STEP < corners[0][1] + 0.3 || i * STEP > corners.at(-1)[0] - 0.3;
      const mouth = this.#parts.some(p => Math.abs(x - p.x - YARD) < 0.42 && Math.abs(z - p.road) < 0.3);
      const busy = yard || mouth || (near(rx, x) && near(ry, z));
      return { x, z, u, v, busy, wide: [0, 0], squares: [] };
    });
    // Once along the whole way: how far the truck reaches to the left and to the right of it in each step
    for (let s = HALF; s < all - HALF; s += STEP) {
      const { x, z, turn } = this.#truck(on, s);
      const [u, v] = [Math.cos(turn), -Math.sin(turn)];
      for (const [a, b] of by(2, [1, 1, 1, -1, 0.5, 1, 0.5, -1, 0, 1, 0, -1, -0.5, 1, -0.5, -1, -1, 1, -1, -1])) {
        const [px, pz] = [x + u * a * HALF - v * b * 0.085, z + v * a * HALF + u * b * 0.085];
        const i = Math.round((s + a * HALF) / STEP);
        const near = steps.slice(Math.max(0, i - 4), i + 5);
        const q = near.reduce((p, q) => (Math.hypot(q.x - px, q.z - pz) < Math.hypot(p.x - px, p.z - pz) ? q : p));
        const off = (pz - q.z) * q.u - (px - q.x) * q.v;
        q.wide = [Math.min(q.wide[0], off), Math.max(q.wide[1], off)];
      }
    }
    for (const q of steps) {
      const [a, b] = q.wide;
      const n = Math.max(1, Math.ceil((b - a) / 0.06));
      q.squares = Array.from({ length: n + 1 }, (_, k) => a + ((b - a) * k) / n).map(k =>
        square(q.x - q.v * k, q.z + q.u * k),
      );
    }
    const road = { on, all, steps };
    this.#roads.set(key, road);
    return road;
  }
  /** Where a truck is, from one axle to the other, so that it turns like a truck and not like a picture of one. */
  #truck(on, s) {
    const [back, front] = [on(s - 0.16), on(s + 0.16)];
    const turn = Math.atan2(back[1] - front[1], front[0] - back[0]);
    return { x: (back[0] + front[0]) / 2, z: (back[1] + front[1]) / 2, turn };
  }
  /**
   * One truck goes on. It holds the squares below it and a few in front, and only what nobody else
   * holds can be added. So they wait for each other and for people, and nobody drives through anybody.
   */
  #go(d, taken, passed, stop) {
    const [home, goal] = [d.from, d.to].map(id => this.#part(id));
    const { all, steps } = this.#way(d);
    const body = Math.ceil((2 * HALF) / STEP);
    const end = steps.length - 1;
    const free = (a, b) => {
      for (let i = a; i <= b; i++) if (steps[i].squares.some(q => (taken.get(q) ?? d) !== d)) return false;
      return true;
    };
    const take = (a, b) => {
      for (let i = a; i <= b; i++) for (const q of steps[i].squares) taken.set(q, d);
      d.last = b;
    };
    if (d.last < 0) {
      // It begins behind a closed door, when nobody else is in that garage or on the way to the other one.
      d.rest -= passed;
      const same = [...this.#drivers.values()].some(o => o.last >= 0 && o.to === d.to);
      if (stop || same || d.rest > 0 || home.door.open > 0.05 || !free(0, body)) return;
      Object.assign(d, { s: HALF, v: 0, waits: 0 });
      take(0, body);
    }
    const want = Math.min(end, Math.ceil((d.s + HALF + 0.35) / STEP));
    while (d.last < want && !stop) {
      let to = d.last + 1;
      // A crossing it takes as a whole, up to where it stands behind it. Otherwise it waits in front of it.
      if (steps[to].busy) for (let out = 0; to < end && out <= body;) out = steps[++to].busy ? 0 : out + 1;
      if (!free(d.last + 1, to)) break;
      take(d.last + 1, to);
    }
    const left = all - HALF - d.s;
    let room = (d.last === end ? all : d.last * STEP) - HALF - d.s;
    // Who cannot get out for a while closes the door again, and lets the other one in first.
    const inside = d.s < HALF + 0.01;
    if (d.s < HALF + 0.8 && !(inside && d.waits > 12)) home.door.wanted = true;
    if (d.last === end && left < 1.9 && left > 0.01) goal.door.wanted = true;
    if (inside && home.door.open < 0.95) room = 0;
    if (goal.door.open < 0.95) room = Math.min(room, left - 0.6);
    const fast = stop ? 0 : Math.min(1.1, Math.max(0, room) * 4);
    d.v = Math.max(0, d.v + Math.max(-5 * passed, Math.min(1.5 * passed, fast - d.v)));
    d.s += Math.min(Math.max(0, room), d.v * passed);
    d.waits = d.v < 0.03 ? d.waits + passed : 0;
    // It has arrived as soon as the door is closed behind it. Who has waited for very long begins again.
    const there = left <= 0.01 && goal.door.open < 0.03;
    const back = inside ? d.waits > 12 && home.door.open < 0.03 : d.waits > 50 && !stop;
    if (there || back) Object.assign(d, { last: -1, rest: 1 + d.roll() * 2, waits: 0 });
  }
  /** Everything that moves by itself goes on for a moment. */
  #live(moves, gone, passed) {
    const taken = new Map();
    const drivers = this.#drivers;
    for (const { key, from, to } of moves)
      if (!drivers.has(key) && this.#part(from) && this.#part(to)) {
        const roll = dice(key);
        drivers.set(key, { key, from, to, roll, s: 0, v: 0, last: -1, rest: roll() * 2.5, waits: 0 });
      }
    // What is not in the file any more still arrives, and then it is gone.
    for (const d of drivers.values()) if (d.last < 0 && !moves.some(m => m.key === d.key)) drivers.delete(d.key);
    for (const w of this.walkers) for (const q of w.squares) taken.set(q, w);
    for (const d of drivers.values())
      for (let i = Math.max(0, Math.floor((d.s - HALF) / STEP)); i <= d.last; i++)
        for (const q of this.#way(d).steps[i].squares) taken.set(q, d);
    for (const p of this.#parts) p.door.wanted = false;
    for (const d of [...drivers.values()].sort((a, b) => b.waits - a.waits))
      this.#go(d, taken, passed, gone.has(d.from) || gone.has(d.to));
    for (const { door } of this.#parts)
      door.open = Math.min(1, Math.max(0, door.open + (door.wanted ? 1.5 : -1.2) * passed));
    for (const w of this.walkers) {
      // Nobody overtakes, and nobody steps in front of a truck.
      const gap = ((((w.next.at - w.at) * w.way) % w.long) + w.long) % w.long;
      const ahead = [0.09, 0.14, 0.18].map(k => this.#walk(w, w.at + w.way * k));
      const stop = (w.next !== w && gap < 0.13) || ahead.some(({ x, z }) => taken.get(square(x, z))?.key);
      w.pace += ((stop ? 0 : 1) - w.pace) * Math.min(1, passed * 9);
      const far = passed * w.pace * (0.15 + 0.03 * Math.sin(this.#time * 0.11 + w.step));
      w.at = (w.at + w.way * far + w.long) % w.long;
      w.step += far * 42;
      this.#here(w);
    }
    for (const g of this.flock) {
      // A few beats, and then it glides for a while.
      g.at += passed * g.way * (0.42 / g.r);
      g.much = soft(Math.min(1, Math.max(0, Math.sin(this.#time * 0.5 + g.r * 9) * 1.6 + 0.35)));
      g.beat += passed * 9 * (0.3 + g.much);
    }
  }
  /** Where somebody is now, and the squares around that. */
  #here(w) {
    Object.assign(w, this.#walk(w, w.at));
    w.squares = [-0.06, 0, 0.06].flatMap(a => [-0.06, 0, 0.06].map(b => square(w.x + a, w.z + b)));
  }

  /** Who is about in the town: people on the walks around the blocks, and gulls over the water. */
  #settle() {
    const { X, Y, gate } = this.plan;
    const roll = dice('who lives here');
    // In a large city there are not more people than one can see.
    const share = Math.min(1, PEOPLE / this.walks.reduce((s, w) => s + w[4], 0));
    this.walkers = this.walks.flatMap(([x0, x1, z0, z1, most]) => {
      const n = Math.round(most * share);
      const long = 2 * (x1 - x0 + z1 - z0);
      const way = roll() < 0.5 ? 1 : -1;
      const all = Array.from({ length: n }, (_, i) => ({
        ...{ x0, x1, z0, z1, long, way, step: roll() * TURN, kind: Math.floor(roll() * 4) },
        ...{
          at: ((i + roll() * 0.6) / n) * long,
          coat: rgb(COATS[Math.floor(roll() * COATS.length)]).map(v => v / 255),
        },
        pace: 1,
      }));
      for (const [i, w] of all.entries()) {
        w.next = all[(i + (way > 0 ? 1 : n - 1)) % n];
        this.#here(w);
      }
      return all;
    });
    this.flock = Array.from({ length: GULLS }, (_, i) => {
      const near = i < 4;
      return {
        x: near ? gate.x1 + 2 : X * 0.3,
        z: near ? gate.z + 1.4 : Y + 1.2,
        ...{ r: 0.7 + roll() * 0.8, flat: 0.55 + roll() * 0.3, y: 1 + i * 0.16 + roll() * 0.3 },
        ...{ at: roll() * TURN, way: roll() < 0.5 ? 1 : -1, beat: roll() * TURN },
      };
    });
  }
  /** Where somebody is who has gone so far around a block. Corners are taken round. */
  #walk({ x0, x1, z0, z1, long }, at) {
    const on = s => {
      let d = ((s % long) + long) % long;
      const [w, h] = [x1 - x0, z1 - z0];
      if (d < w) return [x0 + d, z0];
      if ((d -= w) < h) return [x1, z0 + d];
      if ((d -= h) < w) return [x1 - d, z1];
      return [x0, z1 - d + w];
    };
    const [a, b] = [on(at - 0.07), on(at + 0.07)];
    return { x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, turn: Math.atan2(a[1] - b[1], b[0] - a[0]) };
  }

  /** Lines along the streets to everything that stops with the one that was pressed, and from what it needs itself. */
  #lines(open, gone) {
    const key = `${open} ${[...gone].join()} ${this.built}`;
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
        for (const [k, s] of by(2, [0, -1, 0, 1, 1, 1, 0, -1, 1, 1, 1, -1])) {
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
   * One picture. `seconds` have passed since the last one, 0 when nothing should move. While the card
   * is still at work on the last picture it gets no new one. A computer that has no card rests after
   * each picture for longer than that took, so that there is time for the page too.
   *
   * @returns {boolean} whether something is still on its way: a light that goes on, or the view
   */
  draw(seconds, { moves, open, gone, night }) {
    const gl = this.#gl;
    if (!this.town || !this.#size[0] || gl.isContextLost()) return false;
    this.#owed += seconds;
    if (this.#waits(seconds)) return this.#busy;
    if (!this.#sheets) this.#set();
    const jump = seconds === 0;
    const passed = jump ? 0 : this.#owed;
    this.#owed = 0;
    const ease = k => (jump ? 1 : 1 - Math.exp(-passed * k));
    // Not for ever, because the graphics card does not count as exactly as that.
    this.#time = (this.#time + Math.min(0.25, passed)) % 7200;
    let busy = false;
    const go = (from, to, k) => {
      const v = between(from, to, ease(k));
      if (Math.abs(v - to) < 0.002) return to;
      busy = true;
      return v;
    };

    // Before anybody looks for the first time half a minute goes by, so that the streets are not empty.
    for (let i = 0; this.#fresh && i < 300; i++) this.#live(moves, gone, 0.1);
    this.#fresh = false;
    if (passed) this.#live(moves, gone, Math.min(0.1, passed));
    this.#night = go(this.#night ?? (night ? 1 : 0), night ? 1 : 0, 3.2);
    const f = this.#flight;
    if (f) {
      f.t = jump ? f.seconds : Math.min(f.seconds, f.t + passed);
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
    this.#things(n, states);
    this.#lines(open, gone);
    this.#paint(this.#camera(), l, n, states);
    if (this.#sent) gl.deleteSync(this.#sent.sync);
    this.#sent = { sync: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), at: performance.now() };
    gl.flush();
    this.#busy = busy;
    return busy;
  }
  /** Whether the card still has to do with the last picture, or may rest after it. */
  #waits(seconds) {
    const gl = this.#gl;
    const now = performance.now();
    if (this.#sent) {
      // Never for ever: some browsers forget to say that it is done.
      const late = now - this.#sent.at;
      if (gl.getSyncParameter(this.#sent.sync, gl.SYNC_STATUS) !== gl.SIGNALED && late < 3000) return seconds > 0;
      gl.deleteSync(this.#sent.sync);
      this.#sent = null;
      this.#rest = this.#alone ? now + Math.min(late * 1.3, 900) : 0;
      if (seconds) this.#measure(late);
    }
    return seconds > 0 && now < this.#rest;
  }
  /** A slow computer draws less. Later it tries once or twice whether more goes after all. */
  #measure(took) {
    this.#took.push(took);
    const list = this.#took.slice(2).sort((a, b) => a - b);
    const middle = list[list.length >> 1];
    if (list.length < (middle > 200 ? 4 : middle > 70 ? 12 : 60)) return;
    this.#took = [];
    const less = middle > 46 && this.level > 0;
    const more =
      middle < 36 &&
      !this.#alone &&
      this.level < LEVELS.length - 1 &&
      this.#time - this.#since > 20 &&
      this.#tries++ < 2;
    if (!less && !more) return;
    this.level += less ? -1 : 1;
    this.#since = this.#time;
    this.#sheets = null;
  }

  /** Everything that moves or shines gets its place. */
  #things(n, states) {
    const { X, Y, gate } = this.plan;
    const t = this.#time;
    const pool = (x, z, r, c, k) => this.lights.add(x, z, r, 0, c[0] * k, c[1] * k, c[2] * k, 0);
    const halo = (x, y, z, r, c, k, kind = 0) => this.glows.add(x, y, z, r, c[0] * k, c[1] * k, c[2] * k, kind);
    this.lights.data.length = this.glows.data.length = 0;
    for (const s of [this.trucks, this.loads, this.slats, this.gulls, ...this.people, ...this.doors, ...this.boats])
      s.places.length = 0;
    for (const d of this.#drivers.values()) {
      if (d.last < 0) continue;
      const { on, all } = this.#way(d);
      const { x, z, turn } = this.#truck(on, d.s);
      // Over the curb it goes up a little.
      const curb = Math.min(d.s - HALF, all - HALF - d.s);
      const y = between(0.0355, 0.005, soft(Math.min(1, Math.max(0, (curb - 0.36) / 0.22))));
      const c = mix(this.#part(d.from).paint, '#ffffff', 0.16).map(v => v / 255);
      this.trucks.places.push([x, y, z, turn, 1, 1, 1, 1.3, 0, 0, 0, 0]);
      this.loads.places.push([x, y, z, turn, ...c, 1.3, 0, 0, 0, 0]);
      const [u, v] = [Math.cos(turn), -Math.sin(turn)];
      if (d.v < 0.5 && d.s > HALF + 0.1)
        for (const s of [-0.058, 0.058])
          halo(x - u * 0.27 + v * s, y + 0.065, z - v * 0.27 - u * s, 0.05, [1, 0.16, 0.08], 0.5);
      if (n < 0.05) continue;
      this.lights.add(x + u * 0.25, z + v * 0.25, 0.62, turn, 2.2 * n, 1.9 * n, 1.35 * n, 1);
      for (const s of [-0.06, 0.06])
        halo(x + u * 0.27 + v * s, y + 0.085, z + v * 0.27 - u * s, 0.07, [1, 0.88, 0.62], 0.6 * n);
    }
    for (const { x, y, out, door } of this.#parts)
      for (let i = 0; i < DOOR.slats; i++) {
        const up = Math.min((i / DOOR.slats + door.open) * DOOR.high, DOOR.high - 0.002);
        this.slats.places.push([x + YARD, 0.03 + up, y + out * DOOR.far, 0, 1, 1, 1, 1, 0, 0, 0, 0]);
      }
    for (const w of this.walkers) {
      const turn = w.turn + (w.way > 0 ? 0 : Math.PI);
      const y = 0.035 + Math.abs(Math.cos(w.step)) * 0.0022 * w.pace;
      this.people[w.kind].places.push([w.x, y, w.z, turn, ...w.coat, 0.42, w.step, 0.055 * w.pace, 0, 0]);
    }
    for (const g of this.flock) {
      const [x, z] = [Math.cos(g.at) * g.r, Math.sin(g.at) * g.r * g.flat];
      const y = g.y + Math.sin(t * 0.4 + g.r * 9) * 0.14;
      const way = Math.atan2(-Math.cos(g.at) * g.flat * g.way, -Math.sin(g.at) * g.way);
      this.gulls.places.push([g.x + x, y, g.z + z, way, 1, 1, 1, 0.36, g.beat, g.much, g.way * 0.4, 0.06]);
    }
    for (const [x, y, z] of this.lamps) {
      if (n < 0.02) break;
      pool(x, z, 0.8, AMBER, 1.15 * n);
      halo(x, y, z, 0.13, AMBER, 0.5 * n);
    }
    this.#parts.forEach((p, i) => {
      const [lit, dim] = states.slice((i + 1) * 4);
      if (n > 0.02) pool(p.x, p.y, 1.15, AMBER, 0.6 * n * lit);
      const live = p.state === 'working' && dim < 0.5;
      for (let k = 0; live && p.smoke && k < 6; k++) {
        const a = (t / 3.4 + k / 6) % 1;
        const [x, y, z] = p.smoke;
        const much = between(0.34, 0.085, n) * (1 - a) * Math.min(1, a * 6);
        halo(x + a * 0.34, y + a * 0.95, z - a * 0.1, 0.07 + a * 0.24, [0.9, 0.97, 1], much, 3);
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
      halo(x, y + 0.02, z, 0.04, c, 1.5 * beat, 1);
      halo(x, y + 0.02, z, p.state === 'working' ? 0.24 : 0.42, c, between(0.5, 0.95, n) * beat);
    });
    // The gate: its lamps, its two lights, and what shines through when it opens
    const near = this.#cam.near;
    const wide = soft(Math.min(1, Math.max(0, (near - 0.55) / 0.9)));
    for (const [x, y, z] of gate.bulbs) halo(x, y, z, 0.18, AMBER, between(0.25, 0.75, n));
    halo(gate.x, 2.61, gate.z - 1.36, 0.28, [1, 0.25, 0.18], between(0.3, 0.8, n));
    halo(gate.x, 2.61, gate.z + 1.36, 0.28, [0.2, 1, 0.5], between(0.3, 0.7, n));
    pool(gate.x + 1, gate.z, 1.5, AMBER, 0.9 * n);
    pool(gate.x - 0.9, gate.z, 1.3, AMBER, 0.9 * n);
    for (let y = -0.25; y < 1.5 && wide > 0; y += 0.34)
      halo(gate.x, y, gate.z, 0.22 + wide * 1.9, [1, 0.6, 0.26], wide * between(0.32, 0.42, n));
    this.doors.forEach((s, i) => {
      const side = i ? -1 : 1;
      s.places.push([gate.x, 0, gate.z - side * 1.06, side * wide * -1.5, 1, 1, 1, 1, 0, 0, 0, 0]);
    });
    const bob = k => SEA + 0.02 + Math.sin(t * 1.1 + k) * 0.012;
    this.boats[0].places.push([X * 0.28, bob(0), Y + 0.26, 0.05, 1, 1, 1, 1, 0, 0, 0, 0]);
    this.boats[1].places.push([X * 0.55, bob(2), Y + 0.26, Math.PI - 0.04, 1, 1, 1, 1, 0, 0, 0, 0]);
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
  /** All shapes. Leaves come last, because one sees them from both sides and through them. */
  #solids(how) {
    const gl = this.#gl;
    for (const leafy of [false, true]) {
      if (leafy) gl.disable(gl.CULL_FACE);
      for (const s of this.shapes) {
        if (s.leafy !== leafy || !s.places.length || !s[how].count) continue;
        gl.bindVertexArray(s[how].vao);
        gl.drawElementsInstanced(gl.TRIANGLES, s[how].count, gl.UNSIGNED_INT, 0, s.places.length);
      }
    }
    gl.enable(gl.CULL_FACE);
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
  /** From the sun: the smallest box in which the whole town fits, and how wide that is. */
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
    return { shade: times(o, v), wide: Math.max(x[1] - x[0], y[1] - y[0]) };
  }

  #paint(v, l, n, states) {
    const gl = this.#gl;
    const s = this.#sheets;
    const level = LEVELS[this.level];
    const { X, Y, gate } = this.plan;
    const send = (buffer, data) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW);
    };
    for (const list of [this.lights, this.glows]) send(list.buffer, list.data);
    for (const q of this.shapes) send(q.move, q.places.flat());
    const sun = this.#sun(l.sun);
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
      uHorizon: l.horizon,
      uDeep: l.deep,
      uWater: l.water,
      uFog: l.fog,
      uNight: n,
      uTime: this.#time,
      uState: states,
      uLit: this.lit,
      uIsland: [X / 2, Y / 2, X / 2, Y / 2],
      uPier: [(gate.x0 + gate.x1) / 2, gate.z, (gate.x1 - gate.x0) / 2, 1.7],
      uShade: sun.shade,
      uDot: sun.wide / level.shade,
      uSoft: level.soft,
      uLooks: level.looks,
      uCover: s.many ? 1 : 0,
      uMirror: 0,
      uShadow: 0,
      uLights: 1,
      uMirrorMap: 2,
      uGrain: 3,
      uLeaves: 4,
      uReal: level.mirror ? 1 : 0,
      uScreen: [this.canvas.width, this.canvas.height],
    };
    const clear = (color, what) => {
      gl.clearColor(...color);
      gl.clear(what);
    };
    const both = gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT;

    // The light of all lamps, as a map from above
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    this.#on(s.lit);
    clear([0, 0, 0, 1], gl.COLOR_BUFFER_BIT);
    this.#flat(this.lights, 'light', all);
    gl.disable(gl.BLEND);

    // The shadows
    this.#map(3, this.grain);
    this.#map(4, this.foliage);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    this.#on(s.shade);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.5, 2);
    this.#use('depth', { ...all, uView: sun.shade });
    this.#solids('lite');
    gl.disable(gl.POLYGON_OFFSET_FILL);

    // What the water shows, upside down. Where nothing stands, it shows the sky.
    this.#map(1, s.lit.map);
    this.#map(2, this.black);
    this.#map(0, s.shade.map);
    if (s.mirror) {
      this.#on(s.mirror);
      clear([0, 0, 0, 0], both);
      gl.frontFace(gl.CW);
      this.#use('plain', { ...all, uMirror: 1, uSoft: 0, uLooks: 1, uCover: 0 });
      this.#solids('lite');
      gl.frontFace(gl.CCW);
      this.#shine(all, 1);
      this.#map(2, s.mirror.map);
      gl.activeTexture(gl.TEXTURE0);
    }

    // The picture itself
    this.#on(s.many ?? s.full);
    clear([...l.fog, 1], both);
    this.#use(level.fine ? 'solid' : 'plain', all);
    if (s.many) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    this.#solids(level.fine ? 'fine' : 'lite');
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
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
      const copy = what => gl.blitFramebuffer(0, 0, s.full.w, s.full.h, 0, 0, s.full.w, s.full.h, what, gl.NEAREST);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, s.many.frame);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, s.full.frame);
      copy(gl.COLOR_BUFFER_BIT);
      if (level.dark && this.corners !== false) copy(gl.DEPTH_BUFFER_BIT);
    }
    // Some cards do not hand out how far away each point is. Then corners stay as bright as the rest.
    if (level.dark) this.corners ??= gl.getError() === gl.NO_ERROR;
    const dark = level.dark && this.corners;
    if (dark) {
      this.#plate('dark', s.full.deep, { uLens: v.lens, uShift: v.shift }, s.e);
      this.#plate('calm', s.e.map, {}, s.f);
    }

    // The glow around what is bright
    if (s.a) {
      const blur = (from, to, k) => {
        this.#plate('blur', from.map, { uStep: [k / from.w, 0] }, to);
        this.#plate('blur', to.map, { uStep: [0, k / from.h] }, from);
      };
      this.#plate('copy', s.full.map, { uStep: [2 / s.full.w, 2 / s.full.h], uCut: between(1.3, 0.8, n) }, s.a);
      for (const k of [1, 2]) blur(s.a, s.b, k);
      this.#plate('copy', s.a.map, { uStep: [1.5 / s.a.w, 1.5 / s.a.h], uCut: 0 }, s.c);
      for (const k of [1, 2]) blur(s.c, s.d, k);
    }
    this.#map(1, s.a?.map ?? this.black);
    this.#map(2, s.c?.map ?? this.black);
    this.#map(3, dark ? s.f.map : this.black);
    const end = { uGlow1: 1, uGlow2: 2, uDark: 3, uCorners: dark ? 1 : 0, uNight: n, uTime: this.#time };
    this.#plate('last', s.full.map, end, null);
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
}
