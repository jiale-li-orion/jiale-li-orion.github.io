import type { Locale } from "../domain/model.ts";

const base = (import.meta.env?.BASE_URL || "/").replace(/\/?$/, "/");
export function url(locale: Locale, path = ""): string {
  return base + (locale === "zh" ? "zh/" : "") + path.replace(/^\//, "");
}
export const t = (locale: Locale, en: string, zh: string) =>
  locale === "zh" ? zh : en;
export const latestUrl = (locale: Locale, page: number) =>
  url(locale, page > 1 ? "latest/page/" + page + "/" : "latest/");
export const day = (
  date: string,
  locale: Locale,
  opts: Intl.DateTimeFormatOptions = {
    month: "short",
    day: "2-digit",
    year: "numeric",
  },
) =>
  new Intl.DateTimeFormat(locale === "zh" ? "zh-CN" : "en-US", {
    ...opts,
    timeZone: "UTC",
  }).format(new Date(date));
export function internal(html: string) {
  return base === "/"
    ? html
    : html.replace(/\b(href|src)="\/(?!\/)/g, '$1="' + base);
}
