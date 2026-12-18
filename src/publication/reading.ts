import type { Entry, PublicGraph, Thought, Volume } from "../domain/model.ts";
import { indexGraph, pageSize, type Position } from "../relationships/index.ts";
import { url, day, t, latestUrl } from "../site/links.ts";

export interface Target {
  title: string;
  href: string;
  current?: boolean;
  label?: string;
}
export interface Trail {
  key: string;
  breadcrumb: Target[];
  caption: string;
  nearby: Target[];
  next: Target[];
  end: Target;
  book?: Volume;
}

export function readingModel(graph: PublicGraph, article: Entry) {
  const l = graph.locale,
    tr = (en: string, zh: string) => t(l, en, zh);
  const {
    byThought,
    children,
    articleIndex,
    byChapter,
    placements,
    articlesByIdea,
    incoming,
  } = indexGraph(graph);
  const { articles } = graph;
  const current = articleIndex.get(article.id) ?? 0;
  const page = (i: number) => Math.floor(i / pageSize) + 1;
  const latest = tr("Latest", "最新");
  const latestLink = (i: number): Target => {
    const a = articles[i];
    return {
      title: a.title,
      href: url(l, "read/" + a.id + "/?via=latest&page=" + page(i)),
      current: i === current,
      label: day(a.date, l, { day: "2-digit", month: "short" }),
    };
  };
  const backLatest = {
    title: tr("Back to Latest", "回到最新"),
    href: latestUrl(l, page(current)) + "#a-" + article.id,
  };
  const timeline: Trail = {
    key: "latest",
    breadcrumb: [
      { title: latest, href: backLatest.href },
      {
        title: day(article.date, l, { month: "long", year: "numeric" }),
        href: backLatest.href,
      },
    ],
    caption:
      latest +
      "　" +
      String(current + 1).padStart(2, "0") +
      " / " +
      String(articles.length).padStart(2, "0"),
    nearby: articles
      .slice(Math.max(0, current - 1), current + 3)
      .map((a) => latestLink(articleIndex.get(a.id) ?? 0)),
    next:
      current + 1 < articles.length
        ? [
            {
              ...latestLink(current + 1),
              label:
                tr("Next in Latest", "下一篇") +
                "   ·   " +
                day(articles[current + 1].date, l),
            },
          ]
        : [],
    end: backLatest,
  };
  const positionLink = (p: Position): Target => ({
    title: p.entry.title,
    href: url(
      l,
      "read/" + p.entry.id + "/?via=library&position=" + p.placement.id,
    ),
    current: p.entry.id === article.id,
  });
  function bookPath(p: Position): Trail {
    const { volume, chapter, section, placement } = p;
    const home = url(l, "library/" + volume.id + "/");
    const at = volume.chapters.indexOf(chapter);
    const list = byChapter.get(chapter.id) ?? [];
    const i = list.indexOf(p),
      following = volume.chapters[at + 1];
    const end = {
      title: tr("Back to volume", "回到本卷"),
      href: home + "#c-" + chapter.id,
    };
    const next = list[i + 1]
      ? [
          {
            ...positionLink(list[i + 1]),
            label: tr("Next in chapter", "本章下一篇"),
          },
        ]
      : following
        ? [
            {
              title: following.title,
              label: tr("Next chapter", "下一章"),
              href: home + following.id + "/",
            },
          ]
        : [];
    return {
      key: "library:" + placement.id,
      book: volume,
      breadcrumb: [
        { title: tr("Library", "藏书"), href: url(l, "library/") },
        {
          title: tr(
            volume.id[0].toUpperCase() + volume.id.slice(1),
            { research: "研究", engineering: "工程", writing: "写作" }[
              volume.id
            ],
          ),
          href: home,
        },
        {
          title: chapter.title,
          href: home + chapter.id + "/#p-" + placement.id,
        },
      ],
      caption: section?.title ?? chapter.title,
      nearby: list.slice(Math.max(i - 3, 0), i + 4).map(positionLink),
      next,
      end,
    };
  }
  const toThought = (n: Thought): Target => ({
    title: n.title,
    href: url(l, "trajectory/ideas/#i-" + n.id),
  });
  function ideaPath(n: Thought): Trail {
    const parents = n.parentIds.flatMap((id) => byThought.get(id) ?? []),
      after = children.get(n.id) ?? [];
    const next = after.map((node) => {
      const works = articlesByIdea.get(node.id) ?? [];
      const work =
        works.length === 1 && works[0].id !== article.id ? works[0] : undefined;
      const block = work?.ideas.find(
        (link) => link.ideaId === node.id,
      )?.blockId;
      return {
        title: node.title,
        label: tr("What followed", "后续想法") + "   ·   " + day(node.date, l),
        href: work
          ? url(
              l,
              "read/" +
                work.id +
                "/?via=ideas&idea=" +
                node.id +
                (block ? "#b-" + block : ""),
            )
          : toThought(node).href,
      };
    });
    return {
      key: "ideas:" + n.id,
      breadcrumb: [
        { title: tr("Trajectory", "轨迹"), href: url(l, "trajectory/") },
        { ...toThought(n), title: tr("Ideas", "想法") },
      ],
      caption: tr("Idea thread", "思想脉络"),
      nearby: [...parents, n, ...after].map((m) => ({
        ...toThought(m),
        current: m.id === n.id,
      })),
      next,
      end: { ...toThought(n), title: tr("Back to Ideas", "回到想法") },
    };
  }
  return {
    page: page(current),
    trails: [
      timeline,
      ...(placements.get(article.id) ?? []).map(bookPath),
      ...article.ideas.flatMap(({ ideaId }) => {
        const n = byThought.get(ideaId);
        return n ? [ideaPath(n)] : [];
      }),
    ],
    references: incoming.get(article.id) ?? [],
    backLatest,
  };
}
