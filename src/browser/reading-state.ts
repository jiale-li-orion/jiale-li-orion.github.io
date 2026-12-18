import type { BookId, Progress } from "../domain/model.ts";
const memory = new Map<string, string>();
export function setting(key: string, value?: string): string | null {
  const id = [
    "orion",
    document.body.dataset.space,
    document.body.dataset.base,
    "1",
    key,
  ].join(":");
  try {
    if (value !== undefined) localStorage.setItem(id, value);
    return localStorage.getItem(id);
  } catch {
    if (value !== undefined) memory.set(id, value);
    return memory.get(id) ?? null;
  }
}
export const bookmark = (book: BookId) => setting("book:" + book);
export function progress(articleId: string): Progress | null {
  try {
    const data = JSON.parse(setting("read:" + articleId) ?? "null");
    if (
      data?.articleId === articleId &&
      typeof data.blockId === "string" &&
      Number.isFinite(data.within) &&
      Number.isFinite(data.fraction)
    )
      return data;
  } catch {
    /* Invalid local preferences never prevent reading. */
  }
  return null;
}
const reference = () => Math.min(190, innerHeight * 0.25);
const scrollRange = () =>
  Math.max(1, document.documentElement.scrollHeight - innerHeight);
function blockAt(y: number) {
  const blocks = document.querySelectorAll<HTMLElement>(
    "[data-article] [data-block]",
  );
  let low = 0,
    high = blocks.length;
  while (low < high) {
    const i = (low + high) >>> 1;
    if (blocks[i].getBoundingClientRect().top <= y) low = i + 1;
    else high = i;
  }
  return blocks[Math.max(0, low - 1)];
}
export function locationMark() {
  const articleId =
    document.querySelector<HTMLElement>("[data-article]")?.dataset.article;
  if (!articleId) return;
  const block = blockAt(reference());
  const rect = block?.getBoundingClientRect();
  if (!block?.dataset.block || !rect) return;
  return {
    articleId,
    blockId: block.dataset.block,
    within: (reference() - rect.top) / Math.max(1, rect.height),
    fraction: scrollY / scrollRange(),
    at: new Date().toISOString(),
  };
}
export function remember(mark: Progress) {
  if (scrollY < 20) return;
  setting(
    "read:" + mark.articleId,
    JSON.stringify({
      ...mark,
      within: Math.max(0, Math.min(1, mark.within)),
      fraction: Math.min(1, Math.max(0, mark.fraction)),
    }),
  );
  const row = document.querySelector<HTMLElement>(
    ".via-panel:not([hidden])[data-book]",
  );
  if (row?.dataset.book)
    setting("book:" + row.dataset.book, row.dataset.trail?.split(":")[1]);
}
export function jump(mark: Progress) {
  const b = document.getElementById("b-" + mark.blockId);
  const rect = b?.getBoundingClientRect();
  if (!rect) document.getElementById("relocated")?.removeAttribute("hidden");
  const y =
    rect && mark.fraction < 0.997
      ? scrollY + rect.top + rect.height * mark.within - reference()
      : mark.fraction * scrollRange();
  scrollTo({ top: y, behavior: "instant" });
}
