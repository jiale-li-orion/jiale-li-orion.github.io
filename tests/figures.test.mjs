import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import {
  decode,
  encode,
  validate,
  kinds,
} from "../src/content-engine/document.mjs";
import { composeDocument, render } from "../src/content-engine/compose.mjs";
import { figures, parameters } from "../src/contracts/figures.mjs";
import { experiment } from "../src/graphics/figures/playback/model.mjs";
const file = "work/any-title.md";
const fig = (type, id, params = {}) => ({ type, id, text: "", params });
const doc = (blocks) => ({
  date: "2026-12",
  title: "Arbitrary",
  status: "public",
  section: "research",
  blocks,
  blocksZh: [],
});
test("each allowed figure has an editor entry, static view and browser module", () => {
  for (const [id, def] of Object.entries(figures)) {
    assert.equal(kinds[id], def.label);
    for (const basename of ["View.astro", "mount.js"])
      assert.ok(
        existsSync(
          new URL(
            "../src/graphics/figures/" + id + "/" + basename,
            import.meta.url,
          ),
        ),
      );
  }
});
test("ordered figures survive save and reopen, translation fallback, renames and reordering", () => {
  const data = doc([
    fig("playback", "first"),
    { type: "text", title: "Middle", text: "Copy" },
    fig("space", "second"),
    fig("playback", "third", { b3: "260" }),
  ]);
  const reopened = decode(file, encode(file, data));
  assert.deepEqual(data, reopened);
  const model = composeDocument(reopened, true);
  assert.deepEqual(
    model.parts.map((p) => p.kind),
    ["figure", "heading", "html", "figure", "figure"],
  );
  assert.deepEqual(
    model.parts.filter((p) => p.kind === "figure").map((p) => p.number),
    ["01", "02", "03"],
  );
  assert.equal(model.parts.at(-1).params.b3, 260);
  assert.deepEqual(
    composeDocument({ ...reopened, path: "engineering/anything" }, true),
    model,
  );
  reopened.blocks.reverse();
  assert.equal(composeDocument(reopened).parts[0].id, "third");
  reopened.blocksZh = [fig("space", "second")];
  assert.equal(composeDocument(reopened, true).parts.length, 1);
});
test("unknown components, fields, duplicate IDs and invalid inputs fail before writing", () => {
  const a = fig("playback", "a");
  for (const blocks of [
    [a, a],
    [fig("bogus", "a")],
    [fig("space", "../escape")],
    [{ ...a, src: "https://invalid" }],
    [fig("space", "a", { script: "oops" })],
    [fig("playback", "a", { period: "0" })],
    [fig("playback", "b", { a1: "bad" })],
  ]) {
    assert.throws(() => validate(file, doc(blocks)));
  }
});
test("notes, captions and headings stay attached to the owning blocks", () => {
  const data = doc([
    {
      type: "text",
      text: "one",
      note: "<script>x</script>",
      refs: [{ url: "https://example.org", caption: "one" }],
    },
    { type: "markdown", text: "## Second\n\nhello" },
    { type: "text", title: "Third", text: "x", note: "two" },
    { ...fig("space", "f"), caption: "<img>" },
  ]);
  const model = composeDocument(data);
  assert.deepEqual(model.headings, [
    { id: "sec-1", text: "Second" },
    { id: "sec-2", text: "Third" },
  ]);
  const html = render(data, false);
  assert.match(html, /aria-controls="note-1"/);
  assert.match(html, /aria-controls="note-2"/);
  assert.doesNotMatch(html, /<script>|<img>/);
  assert.match(html, /&lt;img&gt;/);
});
test("separate experiments compute their own earliest start and reset values", () => {
  const first = experiment(parameters(fig("playback", "a"))),
    second = experiment(
      parameters(fig("playback", "b", { period: "100", b3: "260" })),
    );
  assert.equal(first.a, 40);
  assert.equal(first.b(first.initial), 70);
  assert.equal(first.b(160), 10);
  assert.equal(second.b(second.initial), 60);
  assert.equal(first.b(200), first.a);
  assert.equal(first.width(first.b(first.max)), "100%");
});
