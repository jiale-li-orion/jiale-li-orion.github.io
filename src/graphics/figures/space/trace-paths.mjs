import { controlPoints } from "./control-points.mjs";
import {
  current,
  overlap,
  blend,
  ease,
  bounds,
  shellDepth,
} from "./field-geometry.mjs";

const { sin, cos, PI } = Math;
const lift = (v, k = 0) =>
  controlPoints(v, k).map(([x, y], i) => [
    x - 350,
    230 - y,
    [0.6, 1.35, 1.25, 0.48][i] * v.depth,
  ]);
const plus = (a, b, f = 1) => a.map((x, i) => x + f * b[i]);
const diff = (a, b) => plus(a, b, -1);
const cubic = ([a, b, c, d], s) =>
  a.map((x, i) => {
    const r = 1 - s;
    return (
      r * r * r * x +
      3 * r * r * s * b[i] +
      3 * r * s * s * c[i] +
      s * s * s * d[i]
    );
  });
const join = (a, b, da, db, t) =>
  cubic([a, plus(a, da, 1 / 3), plus(b, db, -1 / 3), b], t);

const crossing = 0.5;
function clock(x) {
  return 0.963 + x + 0.095 * sin(1.72 * x) + 0.053 * sin(2.41 * x);
}
export function instant(v, phase) {
  let x = phase - 0.963;
  for (let i = 0; i < 5; i++) {
    const slope =
      1 + 0.095 * 1.72 * cos(1.72 * x) + 0.053 * 2.41 * cos(2.41 * x);
    x -= (clock(x) - phase) / slope;
  }
  return x * v.arc;
}

function launch(v, k) {
  const [a, b, c, d] = lift(v, k);
  const start = plus(a, [-83, -39, -1.18 * v.depth]);
  const end = plus(d, [27, -46, -0.2 * v.depth]);
  // Retain the editable tangents while tempering their length at a
  // transition from the rapid crossing to the slow, outer excursion.
  const entry = plus(start, [
    52 + 0.39 * (b[0] + 40),
    58 + 0.48 * (b[1] + 58),
    0.95 * v.depth,
  ]);
  const exit = plus(end, [
    -57 + 0.37 * (c[0] - d[0] + 15),
    -46 + 0.32 * (c[1] - 71),
    -0.17 * v.depth,
  ]);
  return [start, entry, exit, end];
}
const bump = (u, mid) => ease(u / mid) * ease((1 - u) / (1 - mid));
function expedition(v, k) {
  const controls = launch(v, k);
  const waypoint = overlap(v, instant(v, k * 5 + crossing));
  const offset = diff(waypoint, cubic(controls, crossing));
  const seed = k * 2.39996322973;
  const home = [
    -190 + 29 * cos(seed),
    96 + 22 * cos(1.6 * seed),
    -0.37 * v.depth,
  ];
  const out = [-169, -118, 0.64 * v.depth];
  const [next, tangent] = launch(v, k + 1);
  const back = (r) =>
    join(
      home,
      next,
      out,
      diff(tangent, next).map((x) => x * 3),
      r,
    );
  return { controls, offset, home, out, back, seed };
}

// Bring the extreme paths tangent to the edge instead of clipping them.
// Leave the inner volume (including the crossing) unchanged.
function enclose(p, t, v) {
  const angle = bounds.angle(t),
    c = cos(angle),
    s = sin(angle);
  const [x, y, z] = p;
  const r = Math.hypot(
    (x * c + y * s) / bounds.a,
    (y * c - x * s) / bounds.b,
    z / (shellDepth(v) || 1),
  );
  if (r <= 0.845) return p;
  const k = (0.845 + 0.119 * Math.tanh((r - 0.845) / 0.119)) / r;
  return [x * k, y * k, z * k];
}

// Five connected legs per expedition. The launch cubic is editable. Its
// endpoint velocities also constrain the adjoining arcs, including across
// expeditions. The clock is monotone, so the path can be replayed backwards.
export function flight(v, t, plan = (k) => expedition(v, k)) {
  const phase = clock(t / v.arc);
  const k = Math.floor(phase / 5),
    u = phase - 5 * k;
  const { controls, offset, home, out, back, seed } = plan(k);
  const flip = sin(seed + 0.52);
  const z = v.depth;
  const [, , c, d] = controls;
  const far = [256 + 22 * sin(seed), 46 + 35 * sin(1.4 * seed), -0.52 * z];
  const down = [-29, -188, 0.57 * z];
  let p;
  if (u <= 1) {
    const weight = bump(u, crossing);
    p = plus(cubic(controls, u), offset, weight);
    p[1] +=
      10 * sin(2 * PI * u) * sin(PI * u) ** 2 +
      5 * sin(6 * PI * u) * sin(PI * u) ** 2;
  } else if (u <= 2) {
    p = join(
      d,
      far,
      diff(d, c).map((x) => 3 * x),
      down,
      u - 1,
    );
  } else if (u <= 3) {
    const r = u - 2;
    const path = current(v, t, 1).orbit(0.58);
    const entry = path(-0.18 + flip * 0.18);
    const tangent = diff(path(-0.29 + flip * 0.18), entry).map((x) => x * 12);
    const drift = path(-0.18 + flip * 0.18 - 1.72 * r);
    p = blend(join(far, entry, down, tangent, r), drift, ease(r / 0.76));
  } else if (u <= 4) {
    const r = u - 3;
    const path = current(v, t, 1).orbit(0.58);
    const start = path(-1.9 + flip * 0.18);
    const drift = path(-1.9 + flip * 0.18 - 1.72 * r);
    p = blend(
      drift,
      join(start, home, [-275, -260 * flip, z], out, r),
      ease(r / 0.32),
    );
  } else {
    const r = u - 4;
    p = back(r);
  }
  // The secondary streamline leaves and rejoins the primary with zero
  // relative velocity. It is revealed only as the probe advances.
  const split = u < 2 ? (u - 0.322) / 0.372 : (u - 3.09) / 0.78;
  const amount = split > 0 && split < 1 ? ease(sin(PI * split) ** 2) : 0;
  const fork =
    u < 2
      ? [-11 - 6 * flip, 12 + 6 * flip, -0.54 * z]
      : [14 + 13 * flip, -20, 0.57 * z];
  const branch = amount ? enclose(plus(p, fork, amount), t, v) : null;
  return { p: enclose(p, t, v), branch, amount, phase: u, k };
}

function steer(p, lens, camera) {
  if (!lens.gain) return p;
  const [x, y, z] = camera.project(...p),
    dx = lens.x - x,
    dy = lens.y - y;
  const w = lens.gain * 0.39 * Math.exp(-(dx * dx + dy * dy) / 11600);
  return w < 0.001 ? p : camera.unproject(x + dx * w, y + dy * w, z);
}

// Bounded, fixed-time history. Identical snapshots at 30 Hz, 120 Hz or
// arbitrary playhead positions, without integrating from the beginning.
export function trace() {
  let prior;
  const history = new Map(),
    plans = new Map();
  return function sample(v, t, camera, pointer, flat = false) {
    if (prior !== v) {
      history.clear();
      plans.clear();
      prior = v;
    }
    const plan = (k) => {
      if (!plans.has(k)) plans.set(k, expedition(v, k));
      return plans.get(k);
    };
    const main = [],
      branch = [];
    if (flat) {
      // Orthographic edit plane: keep the exact editable cubic in front.
      const controls = lift(v).map(([x, y]) => [x, y, v.focal * 0.9]);
      for (let i = 0; i <= 80; i++)
        main.push({ p: cubic(controls, i / 80), alpha: 0.9, width: 1 });
      return { main, branch, head: controls[3], discovery: 0, phase: 0 };
    }
    const period = v.arc / 78,
      end = t / period;
    const count = Math.ceil(110 + v.tail * 2.25);
    const last = Math.ceil(end) - 1;
    for (const j of history.keys())
      if (j < last - count || j > last) history.delete(j);
    function append(sample, age) {
      const a = ease(1 - age / count);
      const live = ease(1 - age / (6 + v.tail * 1.8));
      const alpha = a * (0.18 + 0.82 * ease(1 - age / (count * 0.85)));
      const p = steer(sample.p, pointer, camera);
      main.push({ p, alpha, width: 0.54 + 0.36 * a + 0.42 * live });
      branch.push({
        p: sample.branch ? steer(sample.branch, pointer, camera) : p,
        alpha: alpha * 0.97 * ease(sample.amount * 6),
        width: 0.84,
      });
    }
    for (let j = last - count + 1; j <= last; j++) {
      if (!history.has(j)) history.set(j, flight(v, j * period, plan));
      append(history.get(j), end - j);
    }
    const now = flight(v, t, plan);
    append(now, 0);
    for (const k of plans.keys())
      if (k < now.k - 1 || k > now.k) plans.delete(k);
    // The small chart is left behind at the point of encounter.
    const event = now.phase < 2.8 ? 0.963 : 3.94;
    const age = now.phase - event;
    const discovery = ease(1 + age / 0.34) * ease(1 - age / 0.69);
    const anchor = discovery
      ? flight(v, instant(v, now.k * 5 + event), plan).p
      : null;
    return {
      main,
      branch,
      head: main.at(-1).p,
      secondary: now.branch ? branch.at(-1).p : null,
      fork: now.amount,
      discovery,
      anchor,
      phase: now.phase,
    };
  };
}
