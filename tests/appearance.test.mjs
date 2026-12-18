import test from "node:test";
import assert from "node:assert/strict";
import {
  check,
  changes,
  defaults,
  ranges,
  styleSheet,
} from "../src/design-system/appearance.mjs";
import { controlPoints } from "../src/graphics/figures/space/trajectory.mjs";
test("defaults defer to the original stylesheet; deltas round-trip", () => {
  assert.deepEqual(changes(defaults), {});
  assert.equal(styleSheet({}), ":root{}");
  const delta = { split: 45, serif: "Inter", blue: "#024abc", labels: "Off" };
  assert.deepEqual(changes(check(delta)), delta);
  assert.match(styleSheet(delta), /45% minmax/);
  assert.match(styleSheet(delta), /--blue:#024abc/);
});
test("only validated appearance values can reach HTML or CSS", () => {
  for (const input of [
    null,
    [],
    "",
    { page: "#ababab;" },
    { weight: Infinity },
    { weight: NaN },
    { weight: "555" },
    { reader: 2 },
    { serif: "</style>" },
    { constructor: 0 },
    JSON.parse('{"__proto__":{}}'),
  ])
    assert.throws(() => styleSheet(input));
});
test("all permitted parameter extremes retain finite control points", () => {
  for (const side of [1, 2]) {
    const settings = check(
      Object.fromEntries(
        Object.entries(ranges).map(([k, row]) => [k, row[side]]),
      ),
    );
    for (const i of [-1, 0, 1, 10, 200]) {
      const points = controlPoints(settings, i, 17, 20);
      assert.equal(points.length, 4);
      assert.ok(points.flat().every(Number.isFinite));
    }
    assert.doesNotMatch(styleSheet(settings), /undefined|NaN/);
  }
});
