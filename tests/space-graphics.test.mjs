import test from "node:test";
import assert from "node:assert/strict";
import { defaults, ranges } from "../src/design-system/appearance.mjs";
import {
  current,
  overlap,
  camera,
  tau,
  bounds,
  shell,
  shellDepth,
} from "../src/graphics/figures/space/field-geometry.mjs";
import {
  flight,
  instant,
  trace,
} from "../src/graphics/figures/space/trace-paths.mjs";
import { controlPoints } from "../src/graphics/figures/space/control-points.mjs";

import { transmission } from "../src/graphics/figures/space/opacity-map.mjs";
import {
  counts,
  flow,
  slices,
} from "../src/graphics/figures/space/particle-flow.mjs";
const idle = { x: 350, y: 230, gain: 0 };
function close(a, b, eps = 1e-6) {
  assert.ok(Math.abs(a - b) < eps, `${a} differs from ${b}`);
}
test("orbit seams close, particle seeds are stable, the particles keep moving", () => {
  for (const side of [-1, 1]) {
    const grid = flow(defaults, side),
      cpu = flow(defaults, side, true);
    assert.equal(grid.seeds.length / 8, 18432);
    assert.deepEqual(grid.seeds.subarray(0, cpu.seeds.length), cpu.seeds);
    for (const v of [
      defaults,
      { ...defaults, curve: 200, ratioA: 0.55, ratioB: 1.45 },
      { ...defaults, curve: 0, surfaceA: "Ring", surfaceB: "Fold" },
    ]) {
      const shape = current(v, 18, side);
      for (const r of [0.1, 0.23, 0.6, 0.85, 0.99]) {
        const at = shape.orbit(r);
        at(0).forEach((x, i) => close(x, at(tau)[i]));
      }
      cpu.advance({ v, t: 18 });
      assert.ok(cpu.lines.every(Number.isFinite));
      const points = cpu.particles.slice();
      assert.ok(points.every(Number.isFinite));
      cpu.advance({ v, t: 18.1 });
      assert.notDeepEqual(cpu.particles, points);
      cpu.advance({ v, t: 18 });
      assert.deepEqual(cpu.particles, points);
    }
  }
});
test("open winds fade at both ends and at the turning horizon", () => {
  const { rings, lanes, steps } = counts(defaults);
  for (const side of [-1, 1]) {
    const grid = flow(defaults, side, true);
    const { lines } = grid;
    for (const t of [0, 9, 24, 67]) {
      grid.advance({ v: defaults, t });
      const angle = bounds.angle(t),
        c = Math.cos(angle),
        s = Math.sin(angle);
      let visible = 0,
        outside = 0;
      for (let row = rings + lanes; row < grid.rows; row++) {
        const start = 4 * row * (steps + 1);
        close(lines[start + 3], 0);
        close(lines[start + 4 * steps + 3], 0);
        for (let i = start; i <= start + 4 * steps; i += 4) {
          const x = lines[i],
            y = lines[i + 1],
            ink = lines[i + 3];
          if (
            Math.hypot(
              (c * x + s * y) / bounds.a,
              (c * y - s * x) / bounds.b,
            ) >= 1
          ) {
            close(ink, 0);
            outside++;
          }
          if (ink > 0.1) visible++;
        }
      }
      assert.ok(visible > steps && outside > 0);
    }
  }
});
test("GPU flow samples survive seeks and changes and approximate the live field", () => {
  for (const side of [-1, 1]) {
    const grid = flow(defaults, side),
      sample = slices(grid, side);
    const ref = new Float32Array(grid.length);
    for (const t of [0, 0.02, 0.7, 0.75, 14.25, 366, 0.02]) {
      for (const v of [
        defaults,
        { ...defaults, spread: 46, curve: 154 },
        { ...defaults, curve: 200 },
      ]) {
        const {
          buffers: [a, b],
          fraction,
        } = sample(v, t);
        grid.sample(ref, v, t);
        let error = 0;
        for (let i = 0; i < ref.length; i++) {
          const mix = a.data[i] + fraction * (b.data[i] - a.data[i]);
          error = Math.max(error, Math.abs(mix - ref[i]));
        }
        assert.ok(error < 0.12, "flow interpolation error " + error);
        const revisions = [a.revision, b.revision];
        sample({ ...v, yaw: 35 }, t);
        assert.deepEqual([a.revision, b.revision], revisions);
      }
    }
  }
});
test("the probe passes through the common channel and branches before reuniting", () => {
  for (let trip = 0; trip < 10; trip++) {
    const at = (u) => instant(defaults, trip * 5 + u);
    const t = at(0.5),
      { p, branch } = flight(defaults, t);
    p.forEach((x, i) => close(x, overlap(defaults, t)[i]));
    assert.ok(branch);
    assert.equal(flight(defaults, at(0.75)).branch, null);
  }
});
test("position and velocity agree across the joins, splits and reunions", () => {
  const step = 0.00001;
  for (const v of [
    defaults,
    { ...defaults, arc: 2, depth: 240, spread: 60, curve: 200 },
  ]) {
    for (const u of [
      0, 0.322, 0.5, 0.694, 1, 1.275, 2, 3, 3.09, 3.87, 4, 4.63, 5, 10,
    ]) {
      const t = instant(v, u);
      const [a, b, c] = [t - step, t, t + step].map((time) => flight(v, time));
      for (const get of [(s) => s.p, (s) => s.branch ?? s.p]) {
        for (let j = 0; j < 3; j++) {
          close(
            (get(b)[j] - get(a)[j]) / step,
            (get(c)[j] - get(b)[j]) / step,
            0.05,
          );
        }
      }
    }
  }
});

test("trails replay deterministically after a jump and stay inside their envelope", () => {
  const sample = trace();
  const v = { ...defaults, tail: ranges.tail[2] };
  const visit = (t) => sample(v, t, camera(v, t), idle);
  const first = visit(1.7);
  assert.ok(first.branch.some((x) => x.alpha > 0));
  assert.ok(first.discovery > 0);
  assert.deepEqual(first.anchor, visit(2).anchor);
  assert.notDeepEqual(first.head, visit(2).head);
  for (const t of [0, 11, 23, 52, 76.23, 167, 246, 508, 1201]) {
    const { main, branch } = visit(t);
    assert.ok(main.length <= 256);
    assert.equal(branch.length, main.length);
    for (let j = 0; j < branch.length; j++) {
      const time =
        j === main.length - 1
          ? t
          : ((Math.ceil((78 * t) / v.arc) - main.length + 1 + j) * v.arc) / 78;
      const a = bounds.angle(time),
        s = Math.sin(a),
        c = Math.cos(a);
      for (const {
        p: [x, y, z],
        alpha,
      } of [main[j], branch[j]]) {
        assert.ok(Number.isFinite(z) && alpha >= 0 && alpha <= 1);
        assert.ok(
          Math.hypot(
            (x * c + y * s) / bounds.a,
            (y * c - x * s) / bounds.b,
            z / shellDepth(v),
          ) < 0.965,
        );
      }
    }
  }
  assert.deepEqual(visit(1.7), first);
  assert.notDeepEqual(visit(instant(v, 1)).head, visit(instant(v, 6)).head);
});

test("camera projection is invertible and the edit plane matches the SVG curve", () => {
  const v = { ...defaults, zoom: 108, yaw: 31, pitch: -26, focal: 620 };
  for (const projection of ["Orthographic", "Perspective"]) {
    const view = camera({ ...v, camera: projection }, 12.4, 0.72, 0.19);
    for (const p of [
      [33, 7, -18],
      [30, 40, 142],
      [-163, 97, 15],
    ]) {
      const q = view.unproject(...view.project(...p));
      p.forEach((x, i) => close(q[i], x));
    }
  }
  const flat = camera(v, 0, 1, 1, true);
  const { main, branch } = trace()(v, 0, flat, idle, true);
  assert.equal(branch.length, 0);
  const controls = controlPoints(v, 0);
  for (const [i, u] of [
    [0, 0],
    [40, 0.5],
    [80, 1],
  ]) {
    const p = flat.project(...main[i].p),
      r = 1 - u;
    for (let j = 0; j < 2; j++) {
      const x = [r ** 3, 3 * u * r * r, 3 * u * u * r, u ** 3].reduce(
        (sum, w, k) => sum + w * controls[k][j],
        0,
      );
      const mid = j ? 230 : 350;
      close(p[j], mid + ((x - mid) * v.zoom) / 100);
    }
  }
});
test("the projected rim is tangent, stays framed and retains volume in profile", () => {
  for (const yaw of [-90, -63, -8, 0, 48, 90]) {
    for (const pitch of [-40, 0, 34]) {
      for (const depth of [105, 240]) {
        const v = {
          ...defaults,
          drift: 0,
          zoom: 108,
          yaw,
          pitch,
          focal: 620,
          depth,
          camera: "Perspective",
        };
        const t = 2.7,
          view = camera(v, t),
          { rim } = shell(v, t, view);
        const angle = bounds.angle(t),
          s = Math.sin(angle),
          c = Math.cos(angle);
        const unit = ([x, y, z]) => [
          (x * c + y * s) / bounds.a,
          (y * c - x * s) / bounds.b,
          z / shellDepth(v),
        ];
        const eye = unit(view.unproject(350, 230, v.focal));
        const xs = [];
        for (let i = 0; i < 96; i++) {
          const p = rim((tau * i) / 96);
          const r = unit(p);
          close(Math.hypot(...r), 1);
          close(
            r.reduce((sum, d, j) => sum + d * eye[j], 0),
            1,
          );
          const [x, y] = view.project(...p);
          assert.ok(x >= 7.99 && x <= 692.01 && y >= 7.99 && y <= 452.01);
          xs.push(x);
        }
        assert.ok(Math.max(...xs) - Math.min(...xs) > 240);
      }
    }
  }
});
test("foreground ink attenuates a probe behind it and changes sides with the camera", () => {
  const map = transmission(),
    grid = { steps: 2, rows: 1 };
  const strand = new Float32Array([0, 0, 85, 1, 0, 0, 85, 1, 0, 0, 85, 1]);
  const v = { ...defaults, drift: 0, camera: "Orthographic" };
  for (const yaw of [0, Math.PI]) {
    map.clear();
    map.accumulate(camera(v, 0, yaw), grid, strand);
    map.resolve(v);
    assert.equal(map.at(350, 230, 145), 1);
    assert.equal(map.at(180, 230, 0), 1);
    if (yaw === 0) assert.ok(map.at(350, 230, 0) < 0.7);
    else assert.equal(map.at(350, 230, 0), 1);
  }
  map.clear();
  map.resolve(v);
  assert.equal(map.at(350, 230, -90), 1);
});
