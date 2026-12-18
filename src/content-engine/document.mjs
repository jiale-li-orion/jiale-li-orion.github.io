import { volumeIds } from "./catalog.mjs";
import { figures, isFigure, checkFigures } from "../contracts/figures.mjs";
import { importSection } from "./legacy.mjs";
import { parse, parseDocument, stringify } from "yaml";
import { md } from "./markup.mjs";
import math from "katex";
export const present = (b) => isFigure(b) || Boolean(b.text.trim());

export const templates = {
  research: {
    label: "研究问题",
    section: "research",
    titles: [
      "问题从哪里来",
      "已有方法的局限",
      "我的假设",
      "如何验证",
      "仍然未知",
    ],
    en: [
      "Motivation",
      "Limitations",
      "Hypothesis",
      "Evaluation",
      "Open questions",
    ],
  },
  engineering: {
    label: "工程项目",
    section: "engineering",
    titles: ["目标与约束", "我的工作", "关键决策", "验证与结果"],
    en: ["Constraints", "My contribution", "Design choices", "Evaluation"],
  },
  note: {
    label: "技术笔记",
    section: "writing",
    titles: ["现象", "最小例子", "机制", "适用边界"],
    en: ["Observation", "Minimal example", "Mechanism", "Limits"],
  },
  essay: { label: "随笔", section: "writing", titles: [""], en: [""] },
  experiment: {
    label: "实验记录",
    section: "writing",
    titles: ["问题与预期", "实验设置", "对照与观察", "结论与下一步"],
    en: ["Question", "Setup", "Observations", "Next steps"],
  },
};
export const kinds = {
  text: "正文",
  list: "列表",
  markdown: "Markdown",
  callout: "重点",
  quote: "引用",
  equation: "公式",
  code: "代码",
  table: "表格",
  image: "图片",
  link: "链接",
  ...Object.fromEntries(
    Object.entries(figures).map(([key, def]) => [key, def.label]),
  ),
};
const parts = (text) =>
  text.replaceAll("\r\n", "\n").match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
export function local(a, key, zh) {
  return (zh ? a[key + "Zh"] : a[key]) || a[key] || a[key + "Zh"] || "";
}
export function validLink(value) {
  if (typeof value !== "string" || /[\s\\\u0000-\u001f]/.test(value))
    return false;
  if (/^\/(?!\/)/.test(value)) return true;
  try {
    return /^https?:\/\//i.test(value) && Boolean(new URL(value).hostname);
  } catch {
    return false;
  }
}

function readBlocks(raw) {
  if (!raw?.trim()) return [];
  const text = raw.trim();
  if (text.startsWith("<!-- orion-block ")) {
    return text
      .split(/^<!-- orion-block /m)
      .slice(1)
      .map((s) => {
        const i = s.indexOf(" -->");
        if (i < 0) throw Error("内容块标记不完整");
        return {
          ...JSON.parse(s.slice(0, i)),
          text: s
            .slice(i + 4)
            .replace(/^\n/, "")
            .trimEnd(),
        };
      });
  }
  const lines = text.split("\n"),
    headings = md
      .parse(text, {})
      .filter(
        (t) =>
          t.type === "heading_open" &&
          t.tag === "h2" &&
          t.level === 0 &&
          lines[t.map[0]].startsWith("## "),
      );
  const blocks = [];
  let start = 0,
    title = "";
  for (const h of headings) {
    const at = h.map[0];
    if (at > start || title)
      blocks.push({
        type: "markdown",
        title,
        text: lines.slice(start, at).join("\n").trim(),
      });
    title = lines[at].slice(3).trim();
    start = at + 1;
  }
  blocks.push({
    type: "markdown",
    title,
    text: lines.slice(start).join("\n").trim(),
  });
  return blocks.flatMap((b) => importSection(b, md));
}
export function decode(name, raw) {
  if (!name.endsWith(".md")) return parse(raw);
  const m = parts(raw);
  if (!m) throw Error(name + " 缺少文稿头");
  const meta = parse(m[1]),
    [a, b] = m[2].split(/^<!-- zh -->[ \t]*$/m);
  const onlyZh =
    !meta.template &&
    b === undefined &&
    !meta.titleZh &&
    /[\u3400-\u9fff]/.test(meta.title);
  if (onlyZh)
    for (const k of ["title", "tag", "summary"])
      if (meta[k] && !meta[k + "Zh"]) {
        meta[k + "Zh"] = meta[k];
        delete meta[k];
      }
  return {
    ...meta,
    blocks: readBlocks(onlyZh ? "" : a),
    blocksZh: readBlocks(onlyZh ? a : b),
  };
}
function writeBlocks(blocks) {
  return blocks
    .map(({ text = "", ...props }) => {
      if (/^<!-- (?:zh -->|orion-block )/m.test(text))
        throw Error("请不要在正文行首使用系统保留的分隔注释");
      const header = JSON.stringify(props)
        .replaceAll(">", "\\u003e")
        .replaceAll("<", "\\u003c");
      return (
        "<!-- orion-block " +
        header +
        " -->" +
        (text.trimEnd() ? "\n" + text.trimEnd() : "")
      );
    })
    .join("\n\n");
}
export function encode(name, data, old) {
  validate(name, data);
  const prev = old ? decode(name, old) : null,
    eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  if (eq(prev, data)) return old;
  if (!name.endsWith(".md")) {
    if (name === "site.yml" && old) {
      const doc = parseDocument(old);
      for (const [k, v] of Object.entries(data))
        if (!eq(prev[k], v)) doc.set(k, v);
      return doc.toString({ lineWidth: 0 });
    }
    return stringify(data, { lineWidth: 0 });
  }
  const { blocks, blocksZh, ...meta } = data;
  const body =
    prev &&
    eq(prev.blocks, blocks) &&
    eq(prev.blocksZh, blocksZh) &&
    !(
      prev.blocksZh.length &&
      !prev.blocks.length &&
      !parts(old)[2].includes("<!-- zh -->")
    )
      ? parts(old)[2]
      : writeBlocks(blocks) +
        (blocksZh.length ? "\n\n<!-- zh -->\n" + writeBlocks(blocksZh) : "") +
        "\n";
  return "---\n" + stringify(meta, { lineWidth: 0 }) + "---\n" + body;
}
export function validate(name, data) {
  const need = (ok, msg) => {
    if (!ok) throw Error(name + " · " + msg);
  };
  const title = (x) => need(!!local(x, "title", false).trim(), "请填写标题");
  if (name === "site.yml") {
    need(data.name?.trim() && data.brand?.trim(), "姓名和站点名不能为空");
    need(!data.github || validLink(data.github), "GitHub 链接请填写完整网址");
    need(
      !data.cv || /^[a-z0-9_-][\w.-]*\.pdf$/i.test(data.cv),
      "请选择 PDF 简历",
    );
    for (const p of data.publications || []) {
      title(p);
      need(!p.url || validLink(p.url), "请检查论文链接");
    }
    return;
  }
  if (name === "timeline.yml") {
    for (const e of data) {
      title(e);
      need(e.date?.trim(), "请填写经历日期");
      need(
        !e.path ||
          (volumeIds.includes(e.path.split("/")[0]) &&
            /^[a-z0-9-]+\/[a-z0-9-]+$/.test(e.path)),
        "请重新选择关联内容",
      );
    }
    return;
  }
  title(data);
  need(
    /^\d{4}-(0[1-9]|1[012])(-\d\d)?$/.test(data.date) &&
      !isNaN(Date.parse(data.date)) &&
      new Date(data.date).toISOString().startsWith(data.date),
    "日期应为 YYYY-MM 或 YYYY-MM-DD",
  );
  need(
    ["public", "draft"].includes(data.status) &&
      volumeIds.includes(data.section),
    "栏目或公开状态无效",
  );
  need(
    !data.template || templates[data.template]?.section === data.section,
    "模板与栏目不符",
  );
  for (const group of [data.blocks, data.blocksZh]) {
    need(Array.isArray(group), "缺少内容块");
    try {
      checkFigures(group);
    } catch (err) {
      need(false, err.message);
    }
  }
  const all = [...data.blocks, ...data.blocksZh];
  for (const url of [data.paperUrl, data.codeUrl, data.demoUrl])
    need(!url || validLink(url), "请检查资源链接");
  for (const b of all) {
    need(
      [b.title, b.caption, b.note].every(
        (x) => x === undefined || typeof x === "string",
      ),
      "标题、图注和旁注必须是文字",
    );
    if (b.note?.trim())
      need(b.type === "text" && b.text?.trim(), "旁注需要对应正文");
    for (const ref of b.refs || [])
      need(
        !ref.url ||
          (ref.caption?.trim() &&
            validLink(ref.url) &&
            b.text.includes(ref.caption)),
        "正文链接请填写有效网址，并确保链接文字出现在正文中。清空网址可去掉链接。",
      );

    need(
      Object.hasOwn(kinds, b.type) && typeof b.text === "string",
      "内容块类型或文字有误",
    );
    if (b.type === "link" && b.text)
      need(validLink(b.text), "链接请填写完整网址或站内路径");
    if (b.type === "image" && b.text)
      need(
        /^\/media\/[a-z0-9_-][\w.-]*\.(png|webp|avif|gif|jpg|jpeg)$/i.test(
          b.text,
        ),
        "请选择图片素材",
      );
    if (b.type === "equation" && b.text)
      try {
        math.renderToString(b.text, { trust: false, throwOnError: true });
      } catch {
        need(false, "请检查公式语法，直接填 LaTeX，不需要美元符号");
      }
  }
  need(data.status === "draft" || all.some(present), "公开前请填写正文");
}
