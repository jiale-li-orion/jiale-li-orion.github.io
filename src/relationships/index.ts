import type {
  BookId,
  Entry,
  Placement,
  PublicChapter,
  PublicGraph,
  PublicSection,
  Thought,
  Volume,
} from "../domain/model.ts";

export interface Position {
  placement: Placement;
  volume: Volume;
  chapter: PublicChapter;
  section?: PublicSection;
  entry: Entry;
}
export type ReadingPosition = Position;
export interface Index {
  byArticle: Map<string, Entry>;
  articleIndex: Map<string, number>;
  byThought: Map<string, Thought>;
  byPosition: Map<string, Position>;
  byChapter: Map<string, Position[]>;
  byBook: Map<BookId, Position[]>;
  order: Map<BookId, Position[]>;
  placements: Map<string, Position[]>;
  children: Map<string, Thought[]>;
  ideasByLife: Map<string, Thought[]>;
  articlesByIdea: Map<string, Entry[]>;
  incoming: Map<string, Entry[]>;
  pages: Entry[][];
  monthFirst: Map<string, { page: number; entry: Entry }>;
}
export type GraphIndex = Index;
export const pageSize = 5;
const cache = new WeakMap<PublicGraph, Index>();

// Only explicit prose links count, never titles, escaped code or same-article anchors.
// The renderer supplies targets directly, so graph logic never needs a DOM parser.
export function buildIndex(
  graph: PublicGraph,
  targets: ReadonlyMap<string, ReadonlySet<string>>,
): Index {
  const { articles, ideas } = graph;
  const byArticle = new Map(articles.map((a) => [a.id, a]));
  const articleIndex = new Map(articles.map((a, i) => [a.id, i]));
  const byThought = new Map(ideas.map((t) => [t.id, t]));
  const byPosition = new Map<string, Position>();
  const byChapter = new Map<string, Position[]>();
  const byBook = new Map<BookId, Position[]>();
  const placements = new Map<string, Position[]>(
    articles.map((a) => [a.id, []]),
  );
  const children = new Map<string, Thought[]>(ideas.map((t) => [t.id, []]));
  const ideasByLife = new Map<string, Thought[]>(
    graph.lives.map((l) => [l.id, []]),
  );
  const articlesByIdea = new Map<string, Entry[]>(ideas.map((t) => [t.id, []]));
  const incoming = new Map<string, Entry[]>(articles.map((a) => [a.id, []]));
  const pages: Entry[][] = [];
  const monthFirst = new Map<string, { page: number; entry: Entry }>();
  for (const volume of graph.volumes) {
    const order: Position[] = [];
    byBook.set(volume.id, order);
    for (const chapter of volume.chapters) {
      const positions: Position[] = [];
      byChapter.set(chapter.id, positions);
      function append(placement: Placement, section?: PublicSection) {
        const entry = byArticle.get(placement.articleId);
        if (!entry) throw Error("Broken public placement " + placement.id);
        const pos = {
          placement,
          volume,
          chapter,
          entry,
          ...(section ? { section } : {}),
        };
        byPosition.set(placement.id, pos);
        placements.get(entry.id)?.push(pos);
        positions.push(pos);
        order.push(pos);
      }
      for (const item of chapter.items) {
        if (item.kind === "entry") append(item);
        else for (const p of item.items) append(p, item);
      }
    }
  }
  for (const node of ideas) {
    if (node.lifeId) ideasByLife.get(node.lifeId)?.push(node);
    for (const id of node.parentIds) children.get(id)?.push(node);
  }
  for (let i = 0; i < articles.length; i += pageSize)
    pages.push(articles.slice(i, i + pageSize));
  articles.forEach((entry, i) => {
    const key = entry.date.slice(0, 7);
    if (!monthFirst.has(key))
      monthFirst.set(key, { page: Math.floor(i / pageSize) + 1, entry });
    for (const relation of entry.ideas)
      articlesByIdea.get(relation.ideaId)?.push(entry);
    for (const id of targets.get(entry.id) ?? [])
      if (id !== entry.id) incoming.get(id)?.push(entry);
  });
  const result = {
    byArticle,
    articleIndex,
    byThought,
    byPosition,
    byChapter,
    byBook,
    order: byBook,
    placements,
    children,
    ideasByLife,
    articlesByIdea,
    incoming,
    pages,
    monthFirst,
  };
  cache.set(graph, result);
  return result;
}
export function indexGraph(graph: PublicGraph): Index {
  return cache.get(graph) ?? buildIndex(graph, new Map());
}
