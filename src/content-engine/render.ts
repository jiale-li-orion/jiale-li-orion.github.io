import type { MarkdownIt, Token } from "markdown-it";
import type {
  Article,
  Asset,
  Demo,
  Entry,
  Figure,
  Locale,
  RenderBlock,
  SideNote,
} from "../domain/model.ts";
import { mediaUrl } from "../contracts/links.ts";
import { language, localized, sourceHash, type Fields } from "./translation.ts";
import { parameters } from "../contracts/figures.ts";
import { type References, resolveLinks, visit } from "./links.ts";
import { parser, plainText } from "./markdown.ts";

function checkedTokens(md: MarkdownIt, text: string, refs: References) {
  const tokens = md.parse(text, {});
  resolveLinks(tokens, refs);
  return tokens;
}

export function richText(text: string, refs: References): string {
  if (!text.trim()) return "";
  const md = parser();
  const tokens = checkedTokens(md, text, refs);
  visit(tokens, (t) => {
    if (t.type === "note" || t.type === "definition")
      throw Error("脚注仅可用于文章正文");
  });
  return md.renderer.render(tokens, md.options, {}).trim();
}

function articleLanguage(article: Article, locale: Locale) {
  const fields: Fields = [
    ["title", article.title],
    ["summary", article.summary],
  ];
  for (const b of article.blocks) {
    if (b.kind === "md") fields.push(["content", b.content]);
    else fields.push(["caption", b.caption], ["alt", b.alt]);
  }
  return language(article.sourceLang, locale, fields);
}
function mediaBlock(
  block: Demo | Figure,
  assets: Map<string, Asset>,
  ordinal: number,
  locale: Locale,
  get: ReturnType<typeof localized>,
  md: MarkdownIt,
  preview: boolean,
): RenderBlock {
  const asset = assets.get(
    block.kind === "figure" ? block.assetId : block.fallbackId,
  );
  if (!asset) throw Error(block.id + " · 缺少图片或演示后备图");
  const escape = md.utils.escapeHtml;
  const alt = get(block.alt).trim();
  if (!alt && !preview) throw Error(block.id + ".alt · 请填写图义");
  const caption = escape(get(block.caption).trim());
  const label = locale === "zh" ? "图 " : "Fig. ";
  const html =
    '<figure><img loading="lazy" alt="' +
    escape(alt) +
    '" src="' +
    mediaUrl(asset) +
    '"><figcaption>' +
    label +
    ordinal +
    (caption ? "　" + caption : "") +
    "</figcaption></figure>";
  const demo =
    block.kind === "demo"
      ? {
          widget: block.component,
          params: parameters(block.component, block.params),
        }
      : {};
  return { id: block.id, kind: block.kind, html, notes: [], ...demo };
}

function attachNotes(
  md: MarkdownIt,
  definitions: Map<string, string>,
  refs: References,
  article: string,
) {
  let ordinal = 0;
  const used = new Set<string>();
  const prefix =
    article.length > 44
      ? sourceHash("en", "note", article).slice(0, 24)
      : article;
  return {
    gather(tokens: Token[]) {
      const notes: SideNote[] = [];
      let depth = 0;
      visit(tokens, (t) => {
        if (t.type === "link_open") depth++;
        if (t.type === "link_close") depth--;
        if (t.type !== "note") return;
        const def = definitions.get(t.info);
        if (!def) throw Error("脚注缺少定义 [^" + t.info + "]");
        if (depth) throw Error("脚注不能位于链接内部");
        used.add(t.info);
        const note = checkedTokens(md, def, refs);
        visit(note, (child) => {
          if (child.type === "definition" || child.type === "note")
            throw Error("不支持嵌套脚注");
        });
        const key = prefix + "-" + ++ordinal;
        const id = "note-" + key;
        notes.push({
          id,
          html: md.renderer.render(note, md.options, {}).trim(),
        });
        // This is the only injected token. Both identifier parts are validated.
        t.type = "html_inline";
        t.content =
          '<sup><a class="fn" id="ref-' +
          key +
          '" href="#' +
          id +
          '" role="doc-noteref">' +
          ordinal +
          "</a></sup>";
      });
      return notes;
    },
    finish() {
      for (const key of definitions.keys())
        if (!used.has(key)) throw Error("脚注没有对应的引用 [^" + key + "]");
    },
  };
}

export function renderEntry(
  article: Article,
  refs: References,
  assets: Map<string, Asset>,
  ideas: Set<string>,
  preview: boolean,
): Entry {
  const lang = articleLanguage(article, refs.locale);
  const get = localized(article.sourceLang, lang);
  const md = parser(!preview);
  const tokensById = new Map<string, Token[]>();
  const definitions = new Map<string, string>();
  // A definition may occur later than the lead. Resolve over the entire article
  // once, then slice the rendered blocks for the feed.
  for (const b of article.blocks) {
    if (b.kind !== "md") continue;
    const tokens = checkedTokens(md, get(b.content), refs);
    for (const token of tokens)
      if (token.type === "definition") {
        if (definitions.has(token.info))
          throw Error("脚注定义重复 [^" + token.info + "]");
        definitions.set(token.info, token.content);
      }
    tokensById.set(
      b.id,
      tokens.filter((t) => t.type !== "definition"),
    );
  }
  const footnotes = attachNotes(md, definitions, refs, article.id);
  const blocks: RenderBlock[] = [];
  let figure = 0;
  let summary = get(article.summary).trim();
  for (const b of article.blocks) {
    if (b.kind !== "md") {
      blocks.push(
        mediaBlock(b, assets, ++figure, refs.locale, get, md, preview),
      );
      continue;
    }
    const tokens = tokensById.get(b.id);
    if (!tokens?.length) continue;
    if (tokens.some((t) => t.type === "heading_open" && t.tag === "h1"))
      throw Error(b.id + " · 一级标题已由文章标题提供，请从二级标题开始");
    const first = tokens[0];
    const notes = footnotes.gather(tokens);
    const block: RenderBlock = {
      id: b.id,
      kind: b.kind,
      html: md.renderer.render(tokens, md.options, {}).trim(),
      notes,
    };
    if (first.type === "heading_open") {
      block.heading =
        plainText(tokens[1]?.children ?? []) || tokens[1]?.content.trim();
      if (!block.heading) throw Error(b.id + " · 标题为空");
      block.level = Number(first.tag.slice(1));
    } else if (!summary && first.type === "paragraph_open") {
      summary = plainText(tokens[1]?.children ?? [])
        .replace(/(?:https?:\/\/|www\.)\S+/gi, "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 300);
    }
    blocks.push(block);
  }
  footnotes.finish();
  if (!blocks.length && preview)
    blocks.push({
      id: "draft",
      kind: "md",
      html:
        refs.locale === "zh"
          ? "<p>本地草稿，尚无正文。</p>"
          : "<p>Local draft. No text yet.</p>",
      notes: [],
    });
  const actual = new Set(blocks.map((b) => b.id));
  const body = blocks.find((b) => !b.heading);
  if (!body && !preview) throw Error("请填写实际正文，不能只有标题");
  const title = get(article.title).trim();
  if (!title && !preview) throw Error("请填写标题");
  const links = article.ideas.filter((link) => ideas.has(link.ideaId));
  for (const link of links)
    if (link.blockId && !actual.has(link.blockId))
      throw Error("关联的段落不能为空");
  return {
    id: article.id,
    lang,
    title: title || (refs.locale === "zh" ? "未命名" : "Untitled"),
    date: article.date,
    ...(summary ? { summary } : {}),
    blocks,
    leadLast:
      article.leadEnd && actual.has(article.leadEnd)
        ? article.leadEnd
        : (body?.id ?? blocks.at(-1)?.id ?? ""),
    links: article.links,
    ideas: links,
  };
}

// Interactive views add their own figure number. Keep the descriptive caption
// available without serializing a second copy in the public graph.
export function demoCaption(block: RenderBlock): string {
  const match = block.html.match(
    /<figcaption>(?:Fig\. |图 )\d+(?:　(.*?))?<\/figcaption>/s,
  );
  return (match?.[1] ?? "")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&amp;", "&");
}
