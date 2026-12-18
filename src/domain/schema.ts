import { z } from "zod";
import type { Workspace } from "./model.ts";
import { validateReferences } from "./validate.ts";

export const volumeIds = ["research", "engineering", "writing"] as const;
const id = z.string().regex(/^[a-z][a-z0-9_-]{0,63}$/);
const hash = z.string().regex(/^[0-9a-f]{64}$/);
const locale = z.enum(["en", "zh"]);
const string = z.string();
const copy = z.strictObject({
  source: string,
  translation: z
    .strictObject({
      text: string,
      basedOn: hash,
      state: z.enum(["proposed", "approved"]),
    })
    .optional(),
});
const links = z.array(z.strictObject({ label: string, href: string }));
const record = {
  id,
  visibility: z.enum(["private", "draft", "public"]),
  sourceLang: locale,
  updatedAt: z.iso.datetime({ offset: true }),
};
const placement = z.strictObject({
  kind: z.literal("entry"),
  id,
  articleId: id,
});
const section = z.strictObject({
  kind: z.literal("section"),
  id,
  title: copy,
  items: z.array(placement),
});
const chapter = z.strictObject({
  id,
  title: copy,
  intro: copy.optional(),
  items: z.array(z.discriminatedUnion("kind", [placement, section])),
});
const book = z.strictObject({
  id: z.enum(volumeIds),
  sourceLang: locale,
  preface: copy.optional(),
  chapters: z.array(chapter),
});
const visual = { id, alt: copy, caption: copy.optional() };
const block = z.discriminatedUnion("kind", [
  z.strictObject({ id, kind: z.literal("md"), content: copy }),
  z.strictObject({ ...visual, kind: z.literal("figure"), assetId: id }),
  z.strictObject({
    ...visual,
    kind: z.literal("demo"),
    component: id,
    params: z.record(id, z.union([string, z.boolean(), z.number()])),
    fallbackId: id,
  }),
]);
const article = z.strictObject({
  ...record,
  date: string,
  title: copy.optional(),
  blocks: z.array(block),
  leadEnd: id.optional(),
  summary: copy.optional(),
  links,
  ideas: z.array(z.strictObject({ ideaId: id, blockId: id.optional() })),
});
const life = z.strictObject({
  ...record,
  start: string,
  end: string.optional(),
  place: copy.optional(),
  description: copy.optional(),
  title: copy,
  links,
});
const idea = z.strictObject({
  ...record,
  date: string,
  text: copy,
  title: copy.optional(),
  lifeId: id.optional(),
  parentIds: z.array(id),
  sources: links,
});
const asset = z.strictObject({
  id,
  digest: hash,
  mime: z.enum(["image/png", "image/jpeg", "image/webp", "image/avif"]),
  file: string.regex(/^[\w-][\w.-]*(?:\/[\w-][\w.-]*)*$/),
});
const schema = z.strictObject({
  version: z.literal("1"),
  site: z.strictObject({ name: string, links }),
  books: z.array(book).length(volumeIds.length),
  articles: z.array(article),
  lives: z.array(life),
  ideas: z.array(idea),
  assets: z.array(asset),
});

export function emptyWorkspace(): Workspace {
  return {
    version: "1",
    site: { name: "Orion", links: [] },
    books: volumeIds.map((id) => ({ id, sourceLang: "zh", chapters: [] })),
    articles: [],
    lives: [],
    ideas: [],
    assets: [],
  };
}

// The draft can be saved mid-sentence or while a date or URL is incomplete.
// Structural corruption and duplicate identities would make edits ambiguous.
export function parseDraft(raw: unknown): Workspace {
  const result = schema.safeParse(raw);
  if (!result.success)
    throw Error(
      result.error.issues
        .slice(0, 8)
        .map((issue) => issue.path.join(".") + " · " + issue.message)
        .join("\n"),
    );
  const w = result.data;
  const seen = new Set<string>(["site", ...volumeIds]);
  function unique(id: string, at: string, ids = seen) {
    if (ids.has(id)) throw Error(at + " · 重复或保留的标识 " + id);
    ids.add(id);
  }
  w.books.forEach((book, i) => {
    if (book.id !== volumeIds[i])
      throw Error("books." + i + " · 预期 " + volumeIds[i]);
    for (const chapter of book.chapters) {
      unique(chapter.id, book.id + ".chapters");
      for (const item of chapter.items) {
        unique(item.id, chapter.id + ".items");
        if (item.kind === "section")
          for (const p of item.items) unique(p.id, item.id + ".items");
      }
    }
  });
  for (const group of ["articles", "lives", "ideas", "assets"] as const)
    for (const obj of w[group]) unique(obj.id, group);
  for (const a of w.articles) {
    const ids = new Set<string>();
    for (const b of a.blocks) unique(b.id, a.id + ".blocks", ids);
  }
  return w;
}
export function parseWorkspace(raw: unknown): Workspace {
  const workspace = parseDraft(raw);
  validateReferences(workspace);
  return workspace;
}
