import type { Workspace, Article, Idea, Life } from "./model.ts";
import { parseDraft, parseWorkspace } from "./schema.ts";

// Keep the last approved object unless its identity was explicitly selected.
// Selection never promotes objects reached by following a relation.
export function selectWorkspace(
  base: Workspace,
  working: Workspace,
  ids: string[],
): Workspace {
  const selected = new Set(ids);
  if (!selected.size) throw Error("请选择上线内容");
  const prior = parseWorkspace(base),
    draft = parseDraft(working);
  const site = selected.delete("site") ? draft.site : prior.site;
  const books = draft.books.map((book, i) =>
    selected.delete(book.id) ? book : prior.books[i],
  );
  function merge<T extends Article | Idea | Life>(old: T[], now: T[]): T[] {
    const result = new Map(
      old.filter((a) => a.visibility === "public").map((a) => [a.id, a]),
    );
    for (const item of now) {
      if (!selected.delete(item.id)) continue;
      item.visibility = "public";
      result.set(item.id, item);
    }
    return [...result.values()];
  }
  const articles = merge(prior.articles, draft.articles);
  const lives = merge(prior.lives, draft.lives);
  const ideas = merge(prior.ideas, draft.ideas);
  if (selected.size) throw Error("未知上线对象 " + [...selected].join(", "));
  const articleIds = new Set(articles.map((a) => a.id));
  const lifeIds = new Set(lives.map((a) => a.id));
  const ideaIds = new Set(ideas.map((a) => a.id));
  for (const b of books)
    for (const ch of b.chapters) {
      ch.items = ch.items.filter((item) => {
        if (item.kind === "entry") return articleIds.has(item.articleId);
        item.items = item.items.filter((p) => articleIds.has(p.articleId));
        return item.items.length > 0;
      });
    }
  for (const idea of ideas) {
    if (idea.lifeId && !lifeIds.has(idea.lifeId)) delete idea.lifeId;
    idea.parentIds = idea.parentIds.filter((id) => ideaIds.has(id));
  }
  const used = new Set<string>();
  for (const a of articles) {
    a.ideas = a.ideas.filter((i) => ideaIds.has(i.ideaId));
    for (const b of a.blocks) {
      if (b.kind === "figure") used.add(b.assetId);
      if (b.kind === "demo") used.add(b.fallbackId);
    }
  }
  const assets = new Map(prior.assets.map((a) => [a.id, a]));
  for (const a of draft.assets) {
    const previous = assets.get(a.id);
    if (previous && previous.digest !== a.digest)
      throw Error("素材标识不能被复用 " + a.id);
    assets.set(a.id, previous ?? a);
  }
  return parseWorkspace({
    version: "1",
    site,
    books,
    articles,
    lives,
    ideas,
    assets: [...assets.values()].filter((a) => used.has(a.id)),
  });
}
