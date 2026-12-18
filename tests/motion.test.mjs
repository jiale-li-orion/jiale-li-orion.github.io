import test from "node:test";
import assert from "node:assert/strict";
import {
  check,
  defaults,
  styleSheet,
  changes,
  ease,
} from "../src/design-system/appearance.mjs";
import { tracks, clip } from "../src/design-system/motion.mjs";

test("motion, rendering and typography controls leave unrelated rules untouched", () => {
  assert.equal(
    styleSheet({ renderer: "Canvas", pitch: 15, duration: 655 }),
    ":root{}",
  );
  assert.equal(
    styleSheet({ entryGap: 36 }),
    ".leaves .leaf{margin-bottom:36px}",
  );
  assert.equal(styleSheet({ blue: "#333333" }), ":root{--blue:#333333}");
});
test("each timed curve keeps exact poses at key offsets", () => {
  const settings = tracks();
  const t = settings[1];
  t.start = 120;
  t.length = 200;
  t.keys.splice(1, 0, [35, 80]);
  for (const mode of ["Bezier", "Spring", "Linear", "Inherit"]) {
    t.curve = mode;
    const trackData = JSON.stringify(settings);
    const v = check({ trackData });
    assert.deepEqual(changes(v), { trackData });
    const { timing, frames } = clip(
      { role: 1 },
      tracks(v.trackData)[1],
      v,
      ease[v.easing],
    );
    assert.equal(timing.delay, 120 + defaults.delay);
    assert.equal(timing.duration, 2 * defaults.duration);
    assert.deepEqual(
      frames.map((f) => f.offset),
      [0, 0.35, 1],
    );
    assert.equal(frames[1].opacity, 0.8);
    assert.equal(frames.at(-1).opacity, 1);
    if (mode === "Spring") assert.match(frames[0].easing, /^linear\(/);
  }
});
test("invalid timing, easing and duplicate key positions are rejected before applying", () => {
  for (const bad of [
    { curve: "url(unsafe)" },
    { start: -1 },
    { length: 0 },
    { control: [1, 0, 3, 1] },
    { decay: 1 },
    {
      keys: [
        [0, 0],
        [0, 50],
        [100, 100],
      ],
    },
    {
      keys: [
        [0, 0],
        [50, 200],
        [100, 100],
      ],
    },
    {
      keys: [
        [0, 0],
        [100, 90],
      ],
    },
  ]) {
    const t = tracks();
    Object.assign(t[0], bad);
    assert.throws(() => check({ trackData: JSON.stringify(t) }));
  }
  for (const raw of [
    null,
    [],
    undefined,
    "null",
    "[{}]",
    "{}",
    "too long".repeat(600),
  ])
    assert.throws(() => check({ trackData: raw }));
});
