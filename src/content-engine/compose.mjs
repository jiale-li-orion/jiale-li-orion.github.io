import { md, esc } from "./markup.mjs";
import { present } from "./document.mjs";
import { figures, isFigure, parameters } from "../contracts/figures.mjs";
import math from "katex";
import hljs from "highlight.js/lib/common";
const paragraphs = (t, ref = "") =>
  t
    .split(/\n\s*\n/)
    .map(
      (p, i, all) =>
        "<p>" +
        esc(p).replaceAll("\n", "<br>") +
        (i === all.length - 1 ? ref : "") +
        "</p>",
    )
    .join("");
function blockHTML(b, { ref, heading }) {
  const t = b.text.trim(),
    caption = b.caption
      ? "<figcaption>" + esc(b.caption) + "</figcaption>"
      : "";
  switch (b.type) {
    case "markdown":
      const tokens = md.parse(t, {});
      for (const [i, token] of tokens.entries()) {
        if (token.type === "heading_open" && token.tag === "h2") {
          const text =
            tokens[i + 1]?.children?.map((child) => child.content).join("") ||
            tokens[i + 1]?.content ||
            "";
          token.attrSet("id", heading(text));
        }
      }
      return md.renderer.render(tokens, md.options, {});
    case "list":
      return (
        "<ul>" +
        t
          .split("\n")
          .filter((v) => v.trim())
          .map((v) => "<li>" + esc(v) + "</li>")
          .join("") +
        "</ul>"
      );
    case "text": {
      const links = (b.refs || [])
        .filter((r) => r.url)
        .map((r) => ({ ...r, idx: t.indexOf(r.caption) }))
        .sort((a, b) => a.idx - b.idx);
      if (!links.length) return paragraphs(t, ref);
      let html = "",
        offset = 0;
      for (const r of links) {
        if (r.idx < offset) continue;
        html +=
          esc(t.slice(offset, r.idx)) +
          '<a href="' +
          esc(r.url) +
          '">' +
          esc(r.caption) +
          "</a>";
        offset = r.idx + r.caption.length;
      }
      return (
        "<p>" +
        (html + esc(t.slice(offset)))
          .replace(/\n\s*\n/g, "</p><p>")
          .replaceAll("\n", "<br>") +
        ref +
        "</p>"
      );
    }
    case "callout":
      return '<div class="observation">' + paragraphs(t) + "</div>";
    case "quote":
      return (
        "<blockquote>" +
        paragraphs(t) +
        (b.caption ? "<cite>" + esc(b.caption) + "</cite>" : "") +
        "</blockquote>"
      );
    case "equation":
      return (
        "<figure>" +
        math.renderToString(t, {
          displayMode: true,
          trust: false,
          throwOnError: false,
        }) +
        caption +
        "</figure>"
      );
    case "code": {
      const code = hljs.getLanguage(b.language || "")
        ? hljs.highlight(b.text, { language: b.language }).value
        : esc(b.text);
      return (
        "<figure><pre><code>" + code + "</code></pre>" + caption + "</figure>"
      );
    }
    case "image":
      return (
        '<figure><img loading="lazy" src="' +
        esc(t) +
        '" alt="' +
        esc(b.caption || b.title) +
        '">' +
        caption +
        "</figure>"
      );
    case "link":
      return (
        '<p><a class="reference" href="' +
        esc(t) +
        '">' +
        esc(b.caption || t) +
        " ↗</a></p>"
      );
    case "table": {
      const rows = t
        .split("\n")
        .map((row) =>
          row.split(t.includes("\t") ? "\t" : "|").map((x) => x.trim()),
        );
      const cells = (row, tag) =>
        "<tr>" +
        row
          .map(
            (c, i) =>
              "<" +
              tag +
              (["right", "center"].includes(b.align?.[i])
                ? ' class="align-' + b.align[i] + '"'
                : "") +
              ">" +
              esc(c) +
              "</" +
              tag +
              ">",
          )
          .join("") +
        "</tr>";
      return (
        "<figure><table><thead>" +
        cells(rows[0], "th") +
        "</thead><tbody>" +
        rows
          .slice(1)
          .map((r) => cells(r, "td"))
          .join("") +
        "</tbody></table>" +
        caption +
        "</figure>"
      );
    }
  }
}

function localizedBlocks(item, zh) {
  const primary = (zh ? item.blocksZh : item.blocks).filter(present);
  return primary.length
    ? primary
    : (zh ? item.blocks : item.blocksZh).filter(present);
}
// One ordered representation. Routing, filenames and DOM selectors have no role here.
export function composeDocument(item, zh = false) {
  const headings = [],
    parts = [];
  let ordinal = 0,
    notes = 0;
  function heading(text) {
    const id = "sec-" + (headings.length + 1);
    headings.push({ id, text });
    return id;
  }
  for (const b of localizedBlocks(item, zh)) {
    if (b.title)
      parts.push({ kind: "heading", id: heading(b.title), text: b.title });
    if (isFigure(b)) {
      const caption = b.caption?.trim() || figures[b.type].caption[Number(zh)];
      parts.push({
        kind: "figure",
        type: b.type,
        id: b.id,
        params: parameters(b),
        number: String(++ordinal).padStart(2, "0"),
        caption,
      });
      continue;
    }
    const note = b.note?.trim() ? { text: b.note, number: ++notes } : null;
    const ref = note
      ? '<button type="button" class="fn" aria-controls="note-' +
        notes +
        '" aria-describedby="note-' +
        notes +
        '">' +
        notes +
        "</button>"
      : "";
    parts.push({ kind: "html", html: blockHTML(b, { ref, heading }), note });
  }
  return { parts, headings };
}
// Text-only consumers never import browser code or generate a live control.
export function render(item, zh) {
  return composeDocument(item, zh)
    .parts.map((part) => {
      if (part.kind === "heading")
        return '<h2 id="' + part.id + '">' + esc(part.text) + "</h2>";
      if (part.kind === "figure")
        return (
          "<figure><figcaption>" + esc(part.caption) + "</figcaption></figure>"
        );
      return (
        part.html +
        (part.note ? "<aside>" + esc(part.note.text) + "</aside>" : "")
      );
    })
    .join("\n");
}
