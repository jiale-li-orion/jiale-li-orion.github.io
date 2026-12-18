/** Only recognize simple Markdown structures. Preserve rich or ambiguous syntax. */
export function importSection(section, md) {
  const { text, title } = section,
    lines = text.split("\n"),
    out = [];
  if (!text) return [section];
  let cursor = 0;
  for (const token of md
    .parse(text, {})
    .filter((t) => t.level === 0 && t.map)) {
    const [a, b] = token.map,
      raw = lines.slice(a, b).join("\n").trimEnd();
    if (lines.slice(cursor, a).some((s) => s.trim()) || a < cursor)
      return [section];
    cursor = b;
    let block = { type: "markdown", text: raw };
    if (token.type === "paragraph_open") {
      const refs = [];
      const plain = raw.replace(
        /\[([^\]\n]+)\]\(((?:https?:\/\/|\/(?!\/))[^\s()]+)\)/g,
        (_, caption, url) => {
          refs.push({ caption, url });
          return caption;
        },
      );
      if (!/[*_$<>\\\[\]\x60~&!]/.test(plain) && !plain.includes("\n")) {
        if (refs.length === 1 && plain === refs[0].caption)
          block = { type: "link", caption: plain, text: refs[0].url };
        else if (refs.every((r) => plain.split(r.caption).length === 2))
          block = {
            type: "text",
            text: plain,
            ...(refs.length ? { refs } : {}),
          };
      }
    }
    if (token.type === "math_block")
      block = { type: "equation", text: token.content.trim() };
    if (token.type === "table_open" && !/[*_$<>\\\[\]\x60~&!]/.test(raw)) {
      const rows = raw.split("\n").map((l) =>
        l
          .trim()
          .replace(/^\||\|$/g, "")
          .split("|")
          .map((s) => s.trim()),
      );
      if (rows.every((r) => r.length === rows[0].length && r.every(Boolean))) {
        const align = rows
          .splice(1, 1)[0]
          .map((s) =>
            s.endsWith(":") ? (s.startsWith(":") ? "center" : "right") : "left",
          );
        block = {
          type: "table",
          align,
          text: rows.map((r) => r.join("\t")).join("\n"),
        };
      }
    }
    if (
      token.type === "bullet_list_open" &&
      raw.split("\n").every((s) => /^- [^*_$<>\\\[\]\x60~&!]+$/.test(s))
    )
      block = { type: "list", text: raw.replace(/^- /gm, "") };
    const last = out.at(-1);
    if (
      block.type === "text" &&
      last?.type === "text" &&
      !block.refs &&
      !last.refs
    )
      last.text += "\n\n" + block.text;
    else out.push({ ...block, title: out.length ? "" : title });
  }
  return out.length && !lines.slice(cursor).some((s) => s.trim())
    ? out
    : [section];
}
