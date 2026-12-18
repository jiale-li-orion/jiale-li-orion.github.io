import type { BookId, Locale } from "../../domain/model.ts";
import type { ReadingPosition } from "../../relationships/index.ts";
import { url, t } from "../../site/links.ts";

export const binding = {
  research: { index: 0, number: "I", title: "Research" },
  engineering: { index: 1, number: "II", title: "Engineering" },
  writing: { index: 2, number: "III", title: "Writing" },
} satisfies Record<BookId, { index: number; number: string; title: string }>;

export function chapterLabel(ordinal: number): string {
  const values: [number, string][] = [
    [1000, "M"],
    [900, "CM"],
    [500, "D"],
    [400, "CD"],
    [100, "C"],
    [90, "XC"],
    [50, "L"],
    [40, "XL"],
    [10, "X"],
    [9, "IX"],
    [5, "V"],
    [4, "IV"],
    [1, "I"],
  ];
  let label = "";
  for (const [size, symbol] of values) {
    while (ordinal >= size) {
      label += symbol;
      ordinal -= size;
    }
  }
  return label;
}
export function count(locale: Locale, n: number) {
  return t(
    locale,
    String(n).padStart(2, "0") + " " + (n === 1 ? "entry" : "entries"),
    n + " 篇",
  );
}
export function readAt(locale: Locale, { placement }: ReadingPosition) {
  return (
    url(locale, "read/" + placement.articleId + "/") +
    "?via=library&position=" +
    placement.id
  );
}
export function recentEntries(positions: ReadingPosition[], n = 2) {
  return positions
    .toSorted(
      (a, b) =>
        b.entry.date.localeCompare(a.entry.date) ||
        a.entry.id.localeCompare(b.entry.id),
    )
    .slice(0, n);
}
