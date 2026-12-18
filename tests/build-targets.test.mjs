import test from "node:test";
import assert from "node:assert/strict";
import { buildEnv } from "../scripts/build.mjs";
import { buildTarget, output, paths } from "../src/contracts/workspace.mjs";

test("only release can write dist, and nested builds cannot inherit the preview mode", () => {
  const names = [
    "proof",
    "empty",
    "preview",
    "sandbox",
    "review",
    "rehearsal",
    "fixtures",
    "release",
  ];
  const roots = new Set();
  for (const name of names) {
    const env = buildEnv(
      name,
      Object.freeze({ ORION_TARGET: "sandbox", LANG: "en" }),
    );
    const target = buildTarget(env);
    assert.equal(env.LANG, "en");
    assert.equal(!!target.preview, ["preview", "sandbox"].includes(name));
    assert.equal(
      !!target.fixture,
      ["sandbox", "rehearsal", "fixtures"].includes(name),
    );
    assert.equal(!!target.input, ["review", "rehearsal"].includes(name));
    assert.equal(target.out === "dist", name === "release");
    roots.add(target.out);
  }
  assert.equal(roots.size, names.length);
  assert.equal(output({}), "dist");
  assert.equal(output({ ORION_TARGET: "proof" }), paths.proof);
  assert.throws(() => buildEnv("invalid"));
  for (const name of ["settings", "snapshots", "local"])
    assert.ok(paths[name].startsWith(".local/state/"));
});
