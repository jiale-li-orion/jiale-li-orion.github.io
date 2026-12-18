import { renderEntry, richText } from "../content-engine/render.ts";
import { buildIndex } from "../relationships/index.ts";
import {
  localized,
  language,
  type Fields,
} from "../content-engine/translation.ts";
import { validExternalLink } from "../contracts/links.ts";
import { orderedIdeas, calendarDate } from "./validate.ts";
import { parseDraft, parseWorkspace } from "./schema.ts";
import type {
  Workspace,
  Book,
  Volume,
  PublicChapter,
  PublicItem,
  PublicGraph,
  Locale,
  Idea,
  Thought,
} from "./model.ts";

function volume(
  book: Book,
  available: Set<string>,
  locale: Locale,
  render: (s: string) => string,
  preview: boolean,
): Volume {
  // Remove hidden children before choosing the translation of the whole volume.
  const chapters = book.chapters
    .map((ch) => {
      const items: typeof ch.items = [];
      for (const item of ch.items) {
        if (item.kind === "entry") {
          if (available.has(item.articleId)) items.push(item);
        } else {
          const entries = item.items.filter((p) => available.has(p.articleId));
          if (entries.length) items.push({ ...item, items: entries });
        }
      }
      return { ...ch, items };
    })
    .filter((ch) => ch.items.length);
  const fields: Fields = [["preface", book.preface]];
  for (const ch of chapters) {
    fields.push(["title", ch.title], ["intro", ch.intro]);
    for (const s of ch.items)
      if (s.kind === "section") fields.push(["title", s.title]);
  }
  const lang = language(book.sourceLang, locale, fields);
  const get = localized(book.sourceLang, lang);
  const title = (id: string, s: string) => {
    if (!s.trim() && !preview) throw Error(id + ".title · 请填写章节标题");
    return s.trim() || (locale === "zh" ? "未命名" : "Untitled");
  };
  const preface = render(get(book.preface));
  return {
    id: book.id,
    lang,
    ...(preface ? { preface } : {}),
    chapters: chapters.map((ch): PublicChapter => {
      const intro = render(get(ch.intro));
      return {
        id: ch.id,
        title: title(ch.id, get(ch.title)),
        ...(intro ? { intro } : {}),
        items: ch.items.map((s): PublicItem =>
          s.kind === "entry"
            ? s
            : {
                id: s.id,
                kind: "section",
                title: title(s.id, get(s.title)),
                items: s.items,
              },
        ),
      };
    }),
  };
}
function monthStart(value: string) {
  return value.length === 7 ? value + "-01" : value;
}
function compareIds(a: string, b: string) {
  return a < b ? -1 : a > b ? 1 : 0;
}
function thought(
  idea: Idea,
  locale: Locale,
  lives: Set<string>,
  render: (s: string) => string,
): Thought {
  const lang = language(idea.sourceLang, locale, [
    ["text", idea.text],
    ["title", idea.title],
  ]);
  const get = localized(idea.sourceLang, lang);
  const text = get(idea.text).trim();
  const first = text.match(/^.*?(?:[。！？]|[.!?](?=\s|$)|\n|$)/)?.[0] ?? text;
  const title = get(idea.title).trim() || first.trim();
  const detail = render(
    (get(idea.title) ? text : text.slice(first.length)).trim(),
  );
  return {
    id: idea.id,
    lang,
    date: idea.date,
    title,
    ...(detail ? { detail } : {}),
    ...(idea.lifeId && lives.has(idea.lifeId) ? { lifeId: idea.lifeId } : {}),
    parentIds: idea.parentIds,
    sources: idea.sources,
  };
}
export function project(
  workspace: Workspace,
  locale: Locale,
  preview = false,
): PublicGraph {
  const w = preview ? parseDraft(workspace) : parseWorkspace(workspace);
  if (preview) {
    // Draft forms can still contain partial dates or links. Only the disposable
    // parsed copy is repaired. Never emit a raw URL from a partially filled form.
    const safeLinks = (links: Workspace["site"]["links"], mail = true) =>
      links.filter((l) => l.label.trim() && validExternalLink(l.href, mail));
    w.site.links = safeLinks(w.site.links);
    for (const item of [...w.articles, ...w.ideas]) {
      if (!calendarDate(item.date)) item.date = item.updatedAt.slice(0, 10);
      if ("links" in item) item.links = safeLinks(item.links);
      else item.sources = safeLinks(item.sources, false);
    }
    w.ideas = w.ideas.filter((i) => i.text.source.trim());
    w.lives = w.lives.filter((l) => l.title.source.trim());
    for (const l of w.lives) {
      if (!calendarDate(l.start, true)) l.start = l.updatedAt.slice(0, 7);
      if (l.end && !calendarDate(l.end, true)) delete l.end;
      l.links = safeLinks(l.links);
    }
  }
  const visible = (item: { visibility: string }) =>
    preview || item.visibility === "public";
  const articles = w.articles
    .filter(visible)
    .sort((a, b) => compareIds(b.date, a.date) || compareIds(a.id, b.id));
  const anchors = new Map(
    articles.map((a) => [a.id, new Set(a.blocks.map((b) => b.id))]),
  );
  const assets = new Map(w.assets.map((a) => [a.id, a]));
  const events = w.lives
    .filter(visible)
    .sort(
      (a, b) =>
        compareIds(monthStart(b.start), monthStart(a.start)) ||
        compareIds(a.id, b.id),
    );
  const lives = new Set(events.map((e) => e.id));
  const ideas = w.ideas.filter(visible);
  const thoughtIds = new Set(ideas.map((i) => i.id));
  const resolved = orderedIdeas(
    ideas.map((i) => ({
      ...i,
      parentIds: i.parentIds.filter((id) => thoughtIds.has(id)),
    })),
  );
  const links = new Map<string, Set<string>>();
  const render = (s: string) =>
    richText(s, { locale, anchors, targets: new Set() });
  const available = new Set(anchors.keys());
  const graph: PublicGraph = {
    locale,
    name: w.site.name,
    links: w.site.links,
    articles: articles.map((a) => {
      const targets = new Set<string>();
      links.set(a.id, targets);
      try {
        return renderEntry(
          a,
          { locale, anchors, targets, current: a.id },
          assets,
          thoughtIds,
          preview,
        );
      } catch (error) {
        throw Error(
          a.id +
            ".blocks · " +
            (error instanceof Error ? error.message : String(error)),
        );
      }
    }),
    volumes: w.books.map((b) => volume(b, available, locale, render, preview)),
    lives: events.map((e) => {
      const lang = language(e.sourceLang, locale, [
        ["title", e.title],
        ["description", e.description],
        ["place", e.place],
      ]);
      const get = localized(e.sourceLang, lang);
      const description = render(get(e.description)),
        place = get(e.place).trim();
      return {
        id: e.id,
        lang,
        title: get(e.title),
        start: e.start,
        ...(e.end ? { end: e.end } : {}),
        ...(place ? { place } : {}),
        ...(description ? { description } : {}),
        links: e.links,
      };
    }),
    ideas: resolved.map((i) => thought(i, locale, lives, render)),
  };
  buildIndex(graph, links);
  return graph;
}
