import MarkdownIt, { type Token } from "markdown-it";
import { katex } from "@mdit/plugin-katex";
import hljs from "highlight.js/lib/common";

// One parser per article keeps KaTeX macros from crossing article boundaries.
// Note definitions use block rules, so fences and indented code remain literal.
export function parser(strict = true) {
  const md = new MarkdownIt({
    html: false,
    highlight: (source, lang) =>
      hljs.getLanguage(lang)
        ? hljs.highlight(source, { language: lang }).value
        : "",
  }).use(katex, {
    throwOnError: strict,
    trust: false,
    maxExpand: 1000,
    maxSize: 20,
  });
  // Surface malformed or disallowed URLs to the publication validator instead
  // of silently downgrading the author's link to a line of plain text.
  if (strict) {
    const permitted = md.validateLink.bind(md);
    md.validateLink = (url) => {
      if (!permitted(url)) throw Error("请使用安全链接");
      return true;
    };
  }
  md.disable("reference");
  md.block.ruler.before(
    "paragraph",
    "definition",
    (state, start, end, silent) => {
      if (state.level !== 0 || state.sCount[start] >= 4) return false;
      const first = state.getLines(start, start + 1, 0, false);
      const match = /^ {0,3}\[\^([^\s\]]+)\]:[ \t]*(.*)$/.exec(first);
      if (!match) return false;
      if (silent) return true;
      let line = start + 1;
      while (line < end && (state.isEmpty(line) || state.sCount[line] >= 4))
        line++;
      const token = state.push("definition", "", 0);
      token.map = [start, line];
      token.info = match[1];
      token.content = (
        match[2] +
        "\n" +
        state.getLines(start + 1, line, 4, false)
      ).trim();
      state.line = line;
      return true;
    },
    { alt: ["paragraph"] },
  );
  md.inline.ruler.before("link", "note", (state, silent) => {
    if (!state.src.startsWith("[^", state.pos)) return false;
    const match = /^\[\^([^\s\]]+)\]/.exec(state.src.slice(state.pos));
    if (!match) return false;
    if (!silent) state.push("note", "", 0).info = match[1];
    state.pos += match[0].length;
    return true;
  });
  md.renderer.rules.definition = () => "";
  md.renderer.rules.note = () => {
    throw Error("脚注未解析");
  };
  return md;
}

function parts(source: string, tokens: Token[]): string[] {
  const lines = source.split("\n");
  const starts = tokens.flatMap((t) =>
    t.level === 0 && t.map && t.type !== "definition" ? [t.map[0]] : [],
  );
  if (!starts.length) return source.trim() ? [source] : [];
  starts[0] = 0;
  return starts.map((start, i) =>
    lines
      .slice(start, starts[i + 1])
      .join("\n")
      .replace(/^\n+|\n+$/g, ""),
  );
}

export function splitMarkdown(text: string): string[] {
  const source = text.replace(/\r\n?/g, "\n");
  return parts(source, parser(false).parse(source, {}));
}
export function typeset(text: string) {
  const md = parser(false);
  const source = text.replace(/\r\n?/g, "\n");
  const tokens = md.parse(source, {});
  // The editing surface never follows a pasted link or loads a pasted image.
  md.renderer.rules.image = (ts, i) => md.utils.escapeHtml(ts[i].content);
  md.renderer.rules.link_open = () => "<span>";
  md.renderer.rules.link_close = () => "</span>";
  md.renderer.rules.note = (ts, i) =>
    "<sup>" + md.utils.escapeHtml(ts[i].info) + "</sup>";
  return {
    blocks: parts(source, tokens),
    html: md.renderer.render(tokens, md.options, {}),
  };
}

export function plainText(tokens: Token[]): string {
  return tokens
    .map((t) =>
      t.type === "text" || t.type === "code_inline"
        ? t.content
        : t.type === "softbreak" || t.type === "hardbreak"
          ? " "
          : t.children
            ? plainText(t.children)
            : "",
    )
    .join("")
    .trim();
}
