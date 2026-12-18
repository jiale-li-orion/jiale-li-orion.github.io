import { parameters } from "../contracts/figures.ts";
import type { Idea, Link, Workspace } from "./model.ts";
import { validExternalLink } from "../contracts/links.ts";

export function calendarDate(value: string, allowMonth = false): boolean {
  if (
    !/^\d{4}-\d{2}(-\d{2})?$/.test(value) ||
    (!allowMonth && value.length !== 10)
  )
    return false;
  const date = new Date(value);
  return Number.isFinite(+date) && date.toISOString().startsWith(value);
}

function check(ok: unknown, at: string, message: string): asserts ok {
  if (!ok) throw Error(at + " · " + message);
}
function checkLinks(links: Link[], at: string, contacts = true) {
  for (const [i, link] of links.entries()) {
    check(link.label.trim(), at + "." + i + ".label", "请填写链接文字");
    check(
      validExternalLink(link.href, contacts),
      at + "." + i + ".href",
      contacts
        ? "请填写 HTTP(S) 网址或单个 mailto 邮箱"
        : "来源仅支持 HTTP(S) 网址",
    );
  }
}
export function orderedIdeas(ideas: Idea[]): Idea[] {
  // Kahn's algorithm by calendar day. Within a day select the smallest ready
  // identity to keep branch order deterministic, independent of file order.
  const grouped = new Map<string, Idea[]>();
  for (const idea of ideas) {
    const group = grouped.get(idea.date) ?? [];
    group.push(idea);
    grouped.set(idea.date, group);
  }
  const ordered: Idea[] = [];
  for (const day of [...grouped.keys()].sort().reverse()) {
    const group = grouped.get(day) ?? [];
    const ids = new Set(group.map((i) => i.id));
    const pending = new Map<Idea, number>();
    const next = new Map<string, Idea[]>();
    const ready: Idea[] = [];
    function insert(node: Idea) {
      let low = 0,
        high = ready.length;
      while (low < high) {
        const mid = (low + high) >>> 1;
        if (ready[mid].id > node.id) low = mid + 1;
        else high = mid;
      }
      ready.splice(low, 0, node);
    }
    for (const idea of group) {
      const parents = idea.parentIds.filter((id) => ids.has(id));
      if (!parents.length) insert(idea);
      else pending.set(idea, parents.length);
      for (const parent of parents) {
        const list = next.get(parent) ?? [];
        list.push(idea);
        next.set(parent, list);
      }
    }
    while (ready.length) {
      const idea = ready.pop();
      if (!idea) break;
      ordered.push(idea);
      for (const child of next.get(idea.id) ?? []) {
        const count = (pending.get(child) ?? 1) - 1;
        if (!count) {
          pending.delete(child);
          insert(child);
        } else pending.set(child, count);
      }
    }
    for (const idea of pending.keys())
      throw Error(idea.id + ".parentIds · 想法来源形成循环");
  }
  return ordered;
}
export function validateReferences(w: Workspace) {
  check(w.site.name.trim(), "site.name", "请填写站点名称");
  checkLinks(w.site.links, "site.links");
  const articles = new Set(w.articles.map((a) => a.id));
  const lives = new Set(w.lives.map((l) => l.id));
  const ideas = new Map(w.ideas.map((i) => [i.id, i]));
  const assets = new Set(w.assets.map((f) => f.id));
  for (const book of w.books) {
    const placed = new Set<string>();
    for (const chapter of book.chapters) {
      for (const item of chapter.items) {
        for (const p of item.kind === "entry" ? [item] : item.items) {
          check(
            articles.has(p.articleId),
            p.id + ".articleId",
            "收录文章不存在",
          );
          check(
            !placed.has(p.articleId),
            p.id + ".articleId",
            "同卷不能重复收录",
          );
          placed.add(p.articleId);
        }
      }
    }
  }
  for (const a of w.articles) {
    check(calendarDate(a.date), a.id + ".date", "请输入有效的 YYYY-MM-DD");
    checkLinks(a.links, a.id + ".links");
    const ids = new Set(a.blocks.map((b) => b.id));
    check(
      !a.leadEnd || ids.has(a.leadEnd),
      a.id + ".leadEnd",
      "导读断点已删除，请重新选择",
    );
    const linked = new Set<string>();
    for (const link of a.ideas) {
      check(
        ideas.has(link.ideaId) && !linked.has(link.ideaId),
        a.id + ".ideas",
        "关联想法不存在或重复",
      );
      check(
        !link.blockId || ids.has(link.blockId),
        a.id + ".ideas.blockId",
        "关联段落不存在",
      );
      linked.add(link.ideaId);
    }
    if (a.visibility === "public") {
      check(a.title?.source.trim(), a.id + ".title", "公开文章需要标题");
      check(a.blocks.length, a.id + ".blocks", "公开文章需要正文");
    }
    for (const b of a.blocks) {
      if (b.kind === "md") continue;
      const at = a.id + "." + b.id;
      if (b.kind === "demo") {
        try {
          parameters(b.component, b.params);
        } catch (e) {
          throw Error(
            at + ".params · " + (e instanceof Error ? e.message : String(e)),
          );
        }
      }
      check(
        assets.has(b.kind === "figure" ? b.assetId : b.fallbackId),
        at,
        "图片或静态后备素材不存在",
      );
      if (a.visibility === "public")
        check(b.alt.source.trim(), at + ".alt", "请输入图义描述");
    }
  }
  for (const life of w.lives) {
    check(
      calendarDate(life.start, true),
      life.id + ".start",
      "经历开始日期无效",
    );
    if (life.end !== undefined) {
      check(calendarDate(life.end, true), life.id + ".end", "经历结束日期无效");
      const common = Math.min(life.start.length, life.end.length);
      check(
        life.start.slice(0, common) <= life.end.slice(0, common),
        life.id + ".end",
        "结束不能早于开始",
      );
    }
    checkLinks(life.links, life.id + ".links");
    if (life.visibility === "public")
      check(life.title.source.trim(), life.id + ".title", "请填写经历标题");
  }
  for (const idea of w.ideas) {
    check(calendarDate(idea.date), idea.id + ".date", "记录日期无效");
    check(
      !idea.lifeId || lives.has(idea.lifeId),
      idea.id + ".lifeId",
      "关联经历不存在",
    );
    checkLinks(idea.sources, idea.id + ".sources", false);
    if (idea.visibility === "public")
      check(idea.text.source.trim(), idea.id + ".text", "请输入想法");
    const seen = new Set<string>();
    for (const id of idea.parentIds) {
      const parent = ideas.get(id);
      check(
        parent && parent !== idea && !seen.has(id),
        idea.id + ".parentIds",
        "来源不能缺失、自指或重复",
      );
      check(
        parent.date <= idea.date,
        idea.id + ".parentIds",
        "来源晚于当前想法",
      );
      seen.add(id);
    }
  }
  orderedIdeas(w.ideas);
}
