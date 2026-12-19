import test from "node:test";
import assert from "node:assert/strict";
import { defaults } from "../src/design-system/appearance.mjs";
import { createForecast } from "../src/graphics/figures/space/forecast.js";
import {
  sampler,
  flow,
  slices,
} from "../src/graphics/figures/space/particle-flow.mjs";
import { observeFrames } from "../src/browser/animation-frames.js";

test("transferred field samples match direct evaluation through seeks, changes and missed deadlines", (t) => {
  const jobs = [];
  let terminated = 0;
  class DeferredWorker {
    postMessage(data, transfer) {
      const { key, tick, buffer, side, t, values } = structuredClone(data, {
        transfer,
      });
      jobs.push(() => {
        if (values) {
          this.v = values;
          this.compute = sampler(values, side);
        }
        this.compute(buffer, this.v, t);
        this.onmessage({ data: { key, tick, buffer } });
      });
    }
    terminate() {
      terminated++;
    }
  }
  const original = globalThis.Worker;
  globalThis.Worker = DeferredWorker;
  t.after(() => {
    if (original) globalThis.Worker = original;
    else delete globalThis.Worker;
  });
  const forecast = createForecast();
  const v = { ...defaults, density: 10, resolution: 32 };
  const altered = { ...v, curve: 151, depth: 200 };
  const runs = [-1, 1].map((side) => {
    const grid = flow(v, side);
    return { direct: slices(grid, side), predicted: slices(grid, side) };
  });
  function compare(values, time) {
    for (const { predicted, direct } of runs) {
      const step = predicted(values, time, forecast);
      assert.deepEqual(step, direct(values, time));
    }
    assert.ok(jobs.length <= 4);
  }
  function finish() {
    while (jobs.length) jobs.shift()();
  }
  compare(v, 0);
  finish();
  compare(v, 0.125);
  assert.equal(forecast.hits, 2);
  compare(altered, 0.25);
  compare(altered, 35);
  finish();
  compare(altered, 35);
  finish();
  compare(altered, 35.08);
  compare(v, 0);
  finish();
  compare(v, 0.125);
  forecast.dispose();
  assert.equal(terminated, 2);
});

test("a 60 Hz scene preserves its cadence on a 144 Hz display and resets on resume", (t) => {
  let callback, visible;
  const environment = {
    matchMedia: () => ({ matches: false }),
    IntersectionObserver: class {
      constructor(f) {
        visible = f;
      }
      observe() {}
      disconnect() {}
    },
    requestAnimationFrame: (f) => {
      callback = f;
      return 1;
    },
    cancelAnimationFrame: () => {},
    document: new EventTarget(),
  };
  for (const [k, v] of Object.entries(environment)) {
    const prev = Object.getOwnPropertyDescriptor(globalThis, k);
    Object.defineProperty(globalThis, k, { configurable: true, value: v });
    t.after(() => {
      if (prev) Object.defineProperty(globalThis, k, prev);
      else delete globalThis[k];
    });
  }
  const deltas = [];
  const { stop } = observeFrames({}, (delta) => deltas.push(delta));
  visible([{ isIntersecting: true }]);
  for (let i = 0; i < 144; i++) callback((i * 1000) / 144);
  assert.equal(deltas.length, 60);
  visible([{ isIntersecting: false }]);
  callback(1000);
  visible([{ isIntersecting: true }]);
  callback(5000);
  assert.equal(deltas.at(-1), 0);
  stop();
});
