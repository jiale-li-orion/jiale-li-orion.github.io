import { render } from "../src/content-engine/compose.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  decode,
  encode,
  templates,
  validate,
} from "../src/content-engine/document.mjs";
const file = "notes/example.md";
const doc = () => ({
  status: "draft",
  section: "writing",
  date: "2026-01-01",
  titleZh: "时间与计算",
  blocks: [],
  blocksZh: [{ type: "text", title: "观察", text: "甲乙丙" }],
});
test("each template round trips in both languages, including empty sections", () => {
  for (const [template, t] of Object.entries(templates)) {
    const a = {
      ...doc(),
      section: t.section,
      template,
      blocksZh: t.titles.map((title) => ({ title, type: "text", text: "" })),
    };
    const b = decode(file, encode(file, a));
    assert.deepEqual(b, a);
    assert.equal(render(b, false), "");
    b.blocksZh[0].text = "x < y && y > z";
    assert.equal(render(b, false), render(b, true));
    assert.match(render(b, true), /x &lt; y &amp;&amp; y &gt; z/);
    b.blocks.push({ type: "text", text: "translation" });
    assert.doesNotMatch(render(b, false), /x &lt; y/);
  }
});
test("legacy text, metadata-only edits, links, fenced headings and tables", () => {
  const text =
    '---\nstatus: public\ndate: "2026-01"\ntitle: Title\nsection: writing\n---\n## One\n\n[Resource](https://example.org)\n\n| A | B |\n|---|---:|\n| 1 | 2 |\n\n~~~js\n## not a heading\n~~~\n<!-- zh -->\n## 一\n\n实测\n';
  const page = decode(file, text);
  assert.equal(encode(file, page, text), text);
  page.title = "Replacement";
  assert.equal(
    encode(file, page, text).split("\n---\n")[1],
    text.split("\n---\n")[1],
  );
  assert.deepEqual(
    page.blocks.map((b) => b.type),
    ["link", "table", "markdown"],
  );
  assert.match(render(page, false), /href="https:\/\/example.org"/);
  assert.equal(render(page, false).match(/<h2 /g).length, 1);
  page.blocksZh[0].text = "保留";
  assert.deepEqual(decode(file, encode(file, page, text)), page);
});
test("Chinese-only legacy article stays Chinese on metadata edits", () => {
  const old =
    '---\nstatus: draft\ndate: "2026-01"\ntitle: 一\nsection: writing\n---\n## 观察\n\n旧笔记';
  const d = decode(file, old);
  d.title = "One";
  assert.deepEqual(decode(file, encode(file, d, old)), d);
});
test("block data is text, asset URLs and dates are validated", () => {
  const a = doc();
  a.blocksZh = [
    { type: "code", text: "<script>alert(1)</script>" },
    { type: "equation", text: "x^2" },
    { type: "table", text: "a\tb\n1\t2" },
    { type: "quote", text: "<img>" },
  ];
  const html = render(decode(file, encode(file, a)), true);
  assert.doesNotMatch(html, /<script>|<img>/);
  assert.match(html, /katex-display/);
  assert.match(html, /<td>2<\/td>/);
  for (const block of [
    { type: "link", text: "javascript:alert(1)" },
    { type: "image", text: "/media/../secret.jpg" },
    { type: "text", text: "<!-- zh -->" },
  ]) {
    assert.throws(() => encode(file, { ...a, blocks: [block] }));
  }
  assert.throws(() => validate(file, { ...a, date: "2026-02-30" }));
  assert.throws(() => validate(file, { ...a, status: "public", blocksZh: [] }));
});
test("editing nested site lists preserves unknown configuration", () => {
  const old =
    "name: Name\nbrand: Site\npreserve: value\nfeatured: [one, two]\npublications: []\n";
  const d = decode("site.yml", old);
  d.publications.push({ title: "Paper", venue: "Venue" });
  d.featured.reverse();
  assert.deepEqual(decode("site.yml", encode("site.yml", d, old)), d);
});
