// Right-handed coordinates, in units of the 700 by 460 plate.
const { sin, cos, PI } = Math;
export const tau = 2 * PI;
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const ease = (x) => {
  x = clamp(x);
  return x * x * (3 - 2 * x);
};
export const mix = (a, b, u) => a + (b - a) * u;
export const blend = (a, b, u) => a.map((x, i) => mix(x, b[i], u));
const rad = PI / 180;
export const bounds = {
  a: 318,
  b: 182,
  angle: (t) => 0.225 + 0.032 * sin(t * 0.053),
};

// Rows of Rz*Ry*Rx, also used as columns of the inverse.
function rotation(x, y, z) {
  const a = cos(x),
    b = sin(x),
    c = cos(y),
    d = sin(y),
    e = cos(z),
    f = sin(z);
  return [
    e * c,
    e * d * b - f * a,
    e * d * a + f * b,
    f * c,
    f * d * b + e * a,
    f * d * a - e * b,
    -d,
    c * b,
    c * a,
  ];
}
export function camera(v, t, turn = 0, tilt = 0, flat = false) {
  let zoom = v.zoom / 100;
  const yaw = flat ? 0 : (v.yaw + v.drift * sin(t * 0.182 - 0.46)) * rad + turn;
  const pitch = flat
    ? 0
    : (v.pitch + v.drift * 0.57 * cos(0.238 * t + 0.22)) * rad + tilt;
  const matrix = rotation(pitch, yaw, 0);
  const perspective = !flat && v.camera === "Perspective";
  const focal = v.focal;
  const m = matrix;
  if (perspective) {
    // Bound the perspective image of the moving shell, not the flat plate.
    // For each side of the viewport the extreme ray is tangent to the
    // ellipsoid. Solve its quadratic directly to avoid sampled zoom jitter.
    const angle = bounds.angle(t),
      c = cos(angle),
      s = sin(angle);
    const axis = (i) => [
      bounds.a * (c * m[i] + s * m[i + 1]),
      bounds.b * (c * m[i + 1] - s * m[i]),
      shellDepth(v) * m[i + 2],
    ];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const z = axis(6);
    const k = 1 - dot(z, z) / (focal * focal);
    const extent = (a) => {
      const q = Math.abs(dot(a, z)) / focal;
      return (q + Math.sqrt(q * q + k * dot(a, a))) / k;
    };
    zoom = Math.min(zoom, 342 / extent(axis(0)), 222 / extent(axis(3)));
  }
  function project(x, y, z, out = []) {
    const depth = m[6] * x + m[7] * y + m[8] * z;
    const k = perspective ? (zoom * focal) / (focal - depth) : zoom;
    out[0] = 350 + k * (m[0] * x + m[1] * y + m[2] * z);
    out[1] = 230 - k * (m[3] * x + m[4] * y + m[5] * z);
    out[2] = depth;
    return out;
  }
  // Reverse projection at the probe's eye-space depth, for pointer forces.
  function unproject(x, y, z) {
    const k = (perspective ? 1 - z / focal : 1) / zoom;
    x = (x - 350) * k;
    y = (230 - y) * k;
    return [
      m[0] * x + m[3] * y + m[6] * z,
      m[1] * x + m[4] * y + m[7] * z,
      m[2] * x + m[5] * y + m[8] * z,
    ];
  }
  return { matrix, pitch, yaw, project, unproject, perspective, focal, zoom };
}

export const shellDepth = (v) => v.depth * 1.57;

// The apparent rim of an ellipsoid is the projection of its tangent
// circle in unit-sphere coordinates. The circle is offset for a finite eye.
export function shell(v, t, view) {
  const a = bounds.a,
    b = bounds.b,
    d = shellDepth(v),
    angle = bounds.angle(t);
  const c = cos(angle),
    s = sin(angle),
    m = view.matrix;
  const point = (x, y, z) => [
    c * a * x - s * b * y,
    s * a * x + c * b * y,
    d * z,
  ];
  const x = (c * m[6] + s * m[7]) / a,
    y = (c * m[7] - s * m[6]) / b,
    z = m[8] / Math.max(0.001, d);
  const length = Math.hypot(x, y, z);
  const normal = [x / length, y / length, z / length];
  const distance = view.perspective ? 1 / (length * view.focal) : 0;
  const radius = Math.sqrt(1 - distance * distance);
  // The choice of basis only sets the origin of the dash pattern.
  const axis = Math.abs(normal[1]) < 0.99 ? [0, 1, 0] : [1, 0, 0];
  const cross = ([x, y, z], [a, b, c]) => [
    y * c - z * b,
    z * a - x * c,
    x * b - y * a,
  ];
  const tangent = cross(axis, normal),
    norm = Math.hypot(...tangent);
  const u = tangent.map((e) => e / norm),
    w = cross(normal, u);
  function rim(theta) {
    const r = radius * cos(theta),
      q = radius * sin(theta);
    return point(...normal.map((e, i) => distance * e + r * u[i] + q * w[i]));
  }
  return { point, rim };
}

// Each region is a family of nested orbits in a tilted disc. The radial
// phase shift makes the lines fan out on one side and bunch on the other.
// Two counter-rotating currents carry particles in the same direction
// through the inner channel.
export function current(v, t, side) {
  const left = side < 0,
    form = left ? v.surfaceA : v.surfaceB;
  const ratio = left ? v.ratioA : v.ratioB;
  const time = t * (left ? 0.148 : 0.202);
  const bend = v.curve * 0.01 * (form === "Ring" ? 0.18 : 1);
  const angle = 0.34 + 0.04 * sin(0.53 * time + side);

  const center = [
    side * (102 + v.spread + 4 * sin(0.9 * time + side)),
    -10 - side * 37 + 4 * sin(time * 0.62),
    side * v.depth * (0.31 + 0.1 * sin(time * 0.86)),
  ];
  const twist = form === "Wave" ? 1.25 : 0.68;
  const extent = 186;
  const curl = bend * (0.82 + 0.25 * sin(0.8 * time + 2 * side));
  function orbit(r) {
    const phase = side * (r * 4.1 + time * 0.66);
    const flex = bend * (0.9 + 0.14 * sin(time + 3 * r));
    const shear = 0.26 * sin(phase + side);
    const breadth = ratio * (0.32 + 0.135 * r + 0.03 * cos(phase));
    const shift = r * r * side;
    const a = extent * r,
      lip = v.depth * 0.43 * sin(PI * r);
    return function at(u, out = [], i = 0) {
      const c = cos(u),
        s = sin(u);
      const wave = sin(2 * u + phase),
        fold = sin(3 * u - 0.54 * time + r * 4);
      const x = a * (c + 0.076 * flex * wave) - 22 * shift;
      const y =
        a *
          (breadth * s +
            flex * (0.086 * wave + 0.027 * twist * fold + shear * c * 0.32)) +
        15 * shift;
      // Tilt the two basins against one another. A raised lip rolls back
      // through the body, so a tracer changes depth twice per turn.
      const z =
        r * v.depth * (side * 0.72 * s + 0.43 * c + 0.36 * flex * wave) +
        lip * cos(2 * u - side * time + 3 * r);
      // Wind nearby trajectories around a small eddy. Its influence
      // vanishes continuously so the outer orbits keep their tilt.
      const distance = (x * x * 0.37 + y * y) / 1030;
      const alpha = (-side * curl) / (1 + distance) ** 2;
      const cx = cos(angle + alpha),
        sy = sin(angle + alpha);
      out[i] = center[0] + cx * x - sy * y;
      out[i + 1] = center[1] + sy * x + cx * y;
      out[i + 2] = center[2] + z;
      return out;
    };
  }
  return { center, orbit, side, time };
}
export const bodies = (v, t) => [current(v, t, -1), current(v, t, 1)];

// Open streamlines through the common region. Separation in the editor
// gradually removes the bridge rather than connecting distant fields.
export function channel(v, t, u, lane, side, out = [], i = 0) {
  const x = 436 * (u - 0.5);
  const s = x / 200,
    h = lane * 2 - 1;
  const a = t * 0.22 + side * 0.7;
  const turn = Math.sin(4 * s - 0.32 * t + h * 2);
  const offset =
    v.curve *
    0.01 *
    ((23 * turn + 15 * Math.sin(5 * s + a + lane)) * Math.abs(s) +
      19 * Math.sin(5 * s - a + h) * Math.sin(4 * s + side * h));
  out[i] = x;
  out[i + 1] =
    0.3 * x -
    14 +
    15 * h +
    offset +
    side * (s * s * 5 + 3) +
    9 * Math.sin(a + 5 * s + h * 1.9);
  out[i + 2] =
    v.depth *
    (h * 0.37 +
      side * 0.44 * sin(4.3 * s - t * 0.28) +
      0.29 * cos(3 * s + a + h));
  return out;
}
export const overlap = (v, t) =>
  blend(channel(v, t, 0.5, 0.5, -1), channel(v, t, 0.5, 0.5, 1), 0.5);
// Cross-field winds are open trajectories. Describe both currents in
// upstream coordinates, then turn the second one through half a turn.
// A smooth, localized rotation curls a sheaf of strands around the core.
// The travelling wave is delayed along each strand so its tip follows
// the middle instead of the entire plume swinging as one piece.
export function wind(v, shape, lane) {
  const { side, center, time } = shape,
    dir = -side;
  const style = side < 0 ? v.surfaceA : v.surfaceB;
  const strength = v.curve * 0.01 * (style === "Ring" ? 0.32 : 1);
  const swell = side < 0 ? v.ratioA : v.ratioB;
  const phase = side < 0 ? time * 1.02 + 0.39 : time * 1.21 + 0.91;
  const spin = (4.03 + 0.54 * sin(phase * 0.85)) * strength;
  const radius = 51 + 5 * cos(phase * 0.8);
  const reach =
    460 +
    26 * sin(phase * 0.58 + lane * 3.3) +
    18 * cos(lane * 14 - 0.38 * phase);
  const w = lane + 0.024 * sin(lane * 21 + 0.51 * phase);
  const tuft = sin(lane * 127.24 + side);
  const feather = cos(8 * lane + phase * 0.56) * 0.52 + 0.48 * tuft;
  const plumeOffset = 12 * feather + 13 * sin(w * 5);
  const cx = center[0] * dir,
    cy = (center[1] + 10) * dir;
  return (u, out = [], i = 0) => {
    const x = -304 + u * reach;
    const flare = ease((0.35 - u) / 0.35);
    const tip = ease((u - 0.57) / 0.43);
    const a = (x + 120) / 145;
    const spread = 0.56 + 0.44 * cos(a * 0.95);
    const swellPhase = phase - 1.53 * a + 2.9 * w;
    const wave = sin(swellPhase);
    const y =
      x * 0.32 +
      w * (130 * spread + 16 * a) -
      8 +
      strength *
        (14 * wave +
          12 * sin(3.5 * a - 0.52 * phase + w * 5) +
          8 * sin(4.7 * a - 0.8 * phase) * w +
          3 * sin(6 * a + phase - w * 3) +
          tip * (15 * feather + 5 * sin(2.8 * swellPhase)) +
          flare * (10 * tuft + 32 * cos(2 * phase - 4 * a + w * 5))) +
      (swell - 1) * 55 * w;
    const dx = x - cx,
      dy = y - cy;
    const r2 = (dx * dx * 0.63 + dy * dy) / (radius * radius);
    const angle = spin / ((1 + r2) * (1 + r2));
    const c = cos(angle),
      s = sin(angle);
    out[i] =
      dir *
      (cx +
        c * dx -
        1.12 * s * dy +
        tip * (29 * feather - 101 * w) -
        flare * plumeOffset);
    out[i + 1] =
      dir *
        (cy +
          0.86 * s * dx +
          c * dy +
          tip * (45 * w + 21 * feather) -
          27 * tip ** 3) -
      10;
    out[i + 2] =
      center[2] +
      dir *
        v.depth *
        (0.5 * wave +
          0.34 * cos(3.4 * a + 0.46 * phase) +
          0.65 * (w - 0.5) +
          (0.38 * sin(5 * w + 2 * a - phase)) / (1 + r2));
    return out;
  };
}
