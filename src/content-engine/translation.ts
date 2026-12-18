import { createHash } from "node:crypto";
import type { Copy, Locale } from "../domain/model.ts";

export function sourceHash(lang: Locale, role: string, text: string): string {
  return createHash("sha256")
    .update(JSON.stringify([lang, role, text.replace(/\r\n?/g, "\n")]))
    .digest("hex");
}
export type Fields = Array<[string, Copy | undefined]>;
export function language(
  source: Locale,
  target: Locale,
  fields: Fields,
): Locale {
  if (source === target) return source;
  const ready = fields.every(([role, copy]) => {
    if (!copy?.source.trim()) return true;
    const tr = copy.translation;
    return (
      tr?.state === "approved" &&
      tr.text.trim() &&
      tr.basedOn === sourceHash(source, role, copy.source)
    );
  });
  return ready ? target : source;
}
export function localized(source: Locale, lang: Locale) {
  return (copy?: Copy): string => {
    if (!copy?.source.trim()) return "";
    return source === lang
      ? copy.source
      : (copy.translation?.text ?? copy.source);
  };
}
