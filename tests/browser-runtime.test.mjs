import assert from "node:assert/strict";
import test from "node:test";
import { observeFrames } from "../src/browser/animation-frames.js";
import { mountInstances } from "../src/browser/figure-instances.js";

test("instance state follows a stable identity but not changed parameters", () => {
  let stopped = 0;
  function visit(config) {
    const root = { dataset: { figure: "plot", instance: "first", config } };
    const release = mountInstances("page", [root], () => (el, state) => {
      el.n = state.n = (state.n ?? 0) + 1;
      return () => stopped++;
    });
    release();
    release();
    return root.n;
  }
  assert.deepEqual([visit("1"), visit("1"), visit("2")], [1, 2, 1]);
  assert.equal(stopped, 3);
  const roots = ["first", "missing"].map((figure) => ({ dataset: { figure } }));
  assert.throws(
    () =>
      mountInstances("page", roots, (id) =>
        id === "first" ? () => () => stopped++ : null,
      ),
    /Missing figure/,
  );
  assert.equal(stopped, 4);
});
test("reduced motion draws immediately, throttles independently and sleeps off screen", (t) => {
  let intersect,
    next,
    hidden = false,
    listener;
  const draws = [];
  const globals = {
    matchMedia: () => ({ matches: true }),
    IntersectionObserver: class {
      constructor(fn) {
        intersect = fn;
      }
      observe() {}
      disconnect() {}
    },
    requestAnimationFrame(fn) {
      next = fn;
      return 1;
    },
    cancelAnimationFrame() {
      next = null;
    },
    document: {
      get hidden() {
        return hidden;
      },
      addEventListener(k, fn) {
        listener = fn;
      },
      removeEventListener() {
        listener = null;
      },
    },
  };
  for (const [key, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() =>
      previous
        ? Object.defineProperty(globalThis, key, previous)
        : delete globalThis[key],
    );
  }
  const tick = (n) => {
    const run = next;
    next = null;
    run(n);
  };
  const { stop } = observeFrames({}, (dt) => draws.push(dt));
  intersect([{ isIntersecting: true }]);
  tick(100);
  tick(120);
  tick(165);
  assert.deepEqual(draws, [0, 50]);
  intersect([{ isIntersecting: false }]);
  tick(200);
  assert.equal(next, null);
  intersect([{ isIntersecting: true }]);
  tick(300);
  hidden = true;
  tick(320);
  assert.equal(next, null);
  hidden = false;
  listener();
  tick(900);
  assert.deepEqual(draws, [0, 50, 0, 0]);
  stop();
  assert.equal(next, null);
  assert.equal(listener, null);
});
