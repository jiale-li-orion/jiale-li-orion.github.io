import type { Locale, PublicGraph } from "../domain/model.ts";
import { indexGraph } from "../relationships/index.ts";
export type Page =
  "home" | "latest" | "library" | "chapter" | "trajectory" | "ideas" | "read";
export interface Route {
  page: Page;
  locale: Locale;
  path: string;
  bookId?: string;
  id?: string;
  number?: number;
}
export function routes(g: PublicGraph): Route[] {
  const locale = g.locale;
  const list: Route[] = [
    { page: "home", path: "", locale },
    { page: "library", path: "library/", locale },
    { page: "trajectory", path: "trajectory/", locale },
    { page: "ideas", path: "trajectory/ideas/", locale },
    { page: "latest", path: "latest/", locale, number: 1 },
  ];
  for (let i = 2; i <= indexGraph(g).pages.length; i++)
    list.push({
      page: "latest",
      path: "latest/page/" + i + "/",
      locale,
      number: i,
    });
  for (const book of g.volumes) {
    const path = "library/" + book.id + "/";
    list.push({ page: "library", locale, path, bookId: book.id });
    for (const c of book.chapters)
      list.push({
        page: "chapter",
        locale,
        path: path + c.id + "/",
        bookId: book.id,
        id: c.id,
      });
  }
  for (const entry of g.articles)
    list.push({
      page: "read",
      path: "read/" + entry.id + "/",
      locale,
      id: entry.id,
    });
  return list;
}
export const routePath = (r: Route) =>
  (r.locale === "zh" ? "zh/" : "") + r.path;
