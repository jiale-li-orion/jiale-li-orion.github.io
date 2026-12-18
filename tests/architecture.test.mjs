import assert from "node:assert/strict";
import fs from "node:fs";
import { isBuiltin } from "node:module";
import path from "node:path";
import test from "node:test";

test("static dependencies resolve without cycles or workbench leaks", () => {
  const edges = new Map();
  const pure = new Set([
    "contracts",
    "domain",
    "content-engine",
    "relationships",
  ]);
  for (const file of fs.readdirSync("src", { recursive: true })) {
    if (!/\.(?:astro|m?[jt]s|css)$/.test(file)) continue;
    const owner = file.split(path.sep)[0];
    const code = fs.readFileSync(path.join("src", file), "utf8");
    const imports = [];
    for (const [, spec] of code.matchAll(
      /(?:\bfrom\s+|\bimport\s*(?:\(\s*)?|@import\s*)["']([^"']+)["']/g,
    )) {
      const error = file + " → " + spec;
      if (pure.has(owner)) {
        if (isBuiltin(spec)) assert.equal(spec, "node:crypto", error);
        assert.notEqual(spec, "three", error);
      }
      if (!spec.startsWith(".")) continue;
      const target = path.normalize(
        path.join(path.dirname(file), spec.split("?")[0]),
      );
      assert.ok(fs.existsSync(path.join("src", target)), error);
      const to = target.split(path.sep)[0];
      if (pure.has(owner)) assert.ok(pure.has(to), error);
      if (
        target === "publication/storage.ts" ||
        target === "publication/edition.ts"
      )
        assert.ok(["pages", "publication"].includes(owner), error);
      if (to === "..")
        assert.match(target, /^\.\.\/(public|node_modules)\//, error);
      imports.push(target);
    }
    edges.set(file, imports);
  }
  const complete = new Set();
  function walk(filename, route = []) {
    if (complete.has(filename)) return;
    assert.ok(!route.includes(filename), route.concat(filename).join(" → "));
    for (const ref of edges.get(filename) ?? [])
      walk(ref, route.concat(filename));
    complete.add(filename);
  }
  for (const file of edges.keys()) walk(file);
});
