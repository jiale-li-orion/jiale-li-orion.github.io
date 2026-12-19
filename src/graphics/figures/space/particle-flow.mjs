import {
  shellDepth,
  bounds,
  ease,
  channel,
  tau,
  current,
  wind,
} from "./field-geometry.mjs";

// The seeded initial conditions are stable across page changes, frame
// rates and timeline seeks. No individual particle stores a trail.
function randomSource(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
export function counts(v) {
  const rings = Math.round(1.88 * v.density);
  const lanes = Math.round(v.density * 1.25),
    plumes = Math.round(v.density * 2.6);
  return {
    rings,
    lanes,
    plumes,
    steps: Math.max(60, Math.round(v.resolution * 1.35)),
    dots: Math.round(18432 * Math.sqrt(v.density / 32)),
  };
}

// Shared by the main thread and the look-ahead worker. No seed buffer
// or rendering state is needed to evaluate a time slice.
export function sampler(v, side) {
  const { rings, lanes, plumes, steps } = counts(v);
  const stride = steps + 1,
    rows = rings + lanes + plumes;
  const envelope = Float32Array.from(
    { length: stride },
    (_, j) => Math.sin((Math.PI * j) / steps) ** 1.5,
  );
  function sample(lines, v, t) {
    const shape = current(v, t, side);
    const angle = bounds.angle(t),
      c = Math.cos(angle),
      s = Math.sin(angle);
    const depth = Math.max(1, shellDepth(v));
    const bridge = ease(1 - v.spread / 55);
    for (let row = 0; row < rows; row++) {
      const open = row >= rings;
      const plume = row >= rings + lanes;
      const r = (row + 0.5) / rings;
      const lane = (row - rings + 0.5) / lanes;
      const vIndex = (row - rings - lanes + 0.5) / plumes;
      const at = plume ? wind(v, shape, vIndex) : open ? null : shape.orbit(r);
      const grain = 1 + 0.31 * Math.sin(row * 13.71);
      const phase = r * 5 + shape.time;
      const opacity = plume
        ? grain *
          (0.54 + 0.27 * Math.cos(vIndex * 21 + shape.time)) *
          Math.sin(Math.PI * vIndex) ** 0.58
        : open
          ? bridge * grain * 0.67 * Math.sin(Math.PI * lane) ** 0.62
          : grain * 0.76 * ease((1 - r) / 0.62);
      for (let j = 0; j <= steps; j++) {
        const u = j / steps,
          theta = tau * u,
          i = (row * stride + j) * 4;
        if (plume) {
          at(u, lines, i);
          const pulse =
            0.77 + 0.23 * Math.cos(13 * u - 3.4 * shape.time + vIndex * 6);
          // Dissolve the wind and its tracers at the moving horizon.
          const x = lines[i],
            y = lines[i + 1];
          const radial =
            ((c * x + s * y) / bounds.a) ** 2 +
            ((c * y - s * x) / bounds.b) ** 2;
          // Let loose ends turn along the shell as the available depth falls.
          lines[i + 2] *= 1 - 0.68 * ease((radial - 0.36) / 0.65);
          const r2 = radial + (lines[i + 2] / depth) ** 2;
          lines[i + 3] =
            opacity *
            pulse *
            ease(u / 0.23) *
            ease((1 - u) / 0.26) *
            ease((0.99 - r2) / 0.3);
        } else if (open) {
          channel(v, t, u, lane, side, lines, i);
          lines[i + 3] = opacity * envelope[j];
        } else {
          at(theta, lines, i);
          // Strands dissolve into stippling on their lee side.
          const shade =
            0.58 +
            0.42 * Math.sin(theta + phase + 0.64 * Math.sin(3 * theta - phase));
          lines[i + 3] = opacity * (0.12 + 0.88 * shade);
        }
      }
    }
  }
  return sample;
}

// One shared sampling grid for the strands, particle transport and
// reduced Canvas renderer. The fourth component is local ink coverage.
export function flow(v, side, low = false) {
  const { rings, lanes, plumes, steps, dots } = counts(v);
  const count = low ? Math.min(2700, dots) : dots;
  const stride = steps + 1,
    rows = rings + lanes + plumes;
  const length = rows * stride * 4;
  const lines = low ? new Float32Array(length) : null,
    particles = low ? new Float32Array(count * 4) : null;
  const sample = sampler(v, side);
  const seeds = new Float32Array(count * 8),
    random = randomSource(71345 + side);
  for (let i = 0; i < count; i++) {
    const k = i * 8;
    const open = random() < 0.245;
    const row = open
      ? rings + Math.floor(random() * (lanes + plumes))
      : Math.floor(Math.sqrt(random()) * rings);
    const r = (row + 0.5) / rings;
    const jitter = open ? 5 : (0.45 + 11 * r * r) * (0.25 + random());
    seeds[k] = row;
    seeds[k + 1] = random();
    // Differential rotation. Inner tracers move faster than outer ones.
    seeds[k + 2] =
      (open ? 0.103 : (-side * 0.094) / (0.7 + r)) * (0.72 + random() * 0.56);
    seeds[k + 3] = (random() + random() - 1) * jitter * 1.6;
    seeds[k + 4] = (random() + random() - 1) * jitter;
    seeds[k + 5] = (random() + random() - 1) * jitter * 2;
    seeds[k + 6] = 0.14 + 0.86 * random() ** 3;
    seeds[k + 7] = random() * tau;
  }
  // Interpolate the same snapshots on Canvas to avoid evaluating every
  // trigonometric orbit at the display refresh rate.
  const timeline = low ? slices({ length, sample }, side) : null;
  function advance({ v, t, forecast }) {
    const {
      buffers: [a, b],
      fraction,
    } = timeline(v, t, forecast);
    for (let i = 0; i < length; i++)
      lines[i] = a.data[i] + fraction * (b.data[i] - a.data[i]);
    for (let k = 0, i = 0; i < particles.length; i += 4, k += 8) {
      const row = seeds[k],
        open = row >= rings;
      const phase = seeds[k + 1] + t * seeds[k + 2];
      const u = phase + 0.028 * Math.sin(tau * phase + seeds[k + 7]);
      const s = (u - Math.floor(u)) * steps,
        j = Math.floor(s),
        f = s - j;
      const idx = (row * stride + j) * 4;
      for (let d = 0; d < 3; d++) {
        const p = lines[idx + d];
        particles[i + d] = p + (lines[idx + d + 4] - p) * f + seeds[k + 3 + d];
      }
      const r = (row + 0.5) / rings;
      const coverage = open
        ? Math.sqrt(Math.max(0, lines[idx + 3] * (1 - f) + lines[idx + 7] * f))
        : (0.44 + 0.75 * r) * ease((1 - r) / 0.27);
      particles[i + 3] = coverage * seeds[k + 6];
    }
  }
  return {
    lines,
    particles,
    steps,
    rows,
    advance,
    seeds,
    rings,
    length,
    sample,
  };
}

// The field deforms much more slowly than a tracer moves. Keep two
// surrounding samples, offset by half a tick between regions. A seek
// regenerates at most two slices, without integrating from frame zero.
export function slices(grid, side) {
  const buffers = [0, 1].map(() => ({
    data: new Float32Array(grid.length),
    tick: null,
    revision: 0,
  }));
  let key;
  return (v, t, forecast) => {
    const params = [
      v.density,
      v.resolution,
      v.curve,
      v.ratioA,
      v.ratioB,
      v.depth,
      v.surfaceA,
      v.surfaceB,
      v.spread,
    ].join("/");
    if (params !== key) {
      key = params;
      for (const b of buffers) b.tick = null;
    }
    const offset = side < 0 ? 0 : 0.5;
    // Tighter curls sweep across the core faster. Keep both time slices
    // close enough for the same subpixel tolerance at high curvature.
    const rate = Math.max(8, Math.ceil(8 * (v.curve / 100) ** 1.52));
    const time = t * rate + offset,
      tick = Math.floor(time);
    for (let i = tick; i <= tick + 1; i++) {
      const buffer = buffers[i & 1];
      if (buffer.tick !== i) {
        const prediction = forecast?.take(side, params, i, buffer.data);
        if (prediction) buffer.data = prediction;
        else grid.sample(buffer.data, v, (i - offset) / rate);
        buffer.tick = i;
        buffer.revision++;
      }
    }
    forecast?.plan(side, params, tick, offset, rate, v, grid.length);
    return { buffers, fraction: tick & 1 ? tick + 1 - time : time - tick };
  };
}
