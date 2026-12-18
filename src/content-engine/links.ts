import type { Token } from "markdown-it";
import type { Locale } from "../domain/model.ts";
import { validExternalLink } from "../contracts/links.ts";

export type References = {
  locale: Locale;
  anchors: Map<string, Set<string>>;
  targets: Set<string>;
  current?: string;
};
function resolve(raw: string, refs: References): string {
  if (validExternalLink(raw)) return raw;
  // Only stable manuscript links and their localized public spelling are
  // portable between Reader, Latest and previews.
  const target = decodeURIComponent(raw);
  const match =
    /^(?:orion:article\/|\/(?:zh\/)?read\/)([a-z][a-z0-9_-]*)\/?(?:#b-([a-z][a-z0-9_-]*))?$/.exec(
      target,
    );
  const local = /^#b-([a-z][a-z0-9_-]*)$/.exec(target);
  const id = match?.[1] ?? (local ? refs.current : undefined);
  const block = match?.[2] ?? local?.[1];
  const available = id && refs.anchors.get(id);
  if (!id || !available || (block && !available.has(block)))
    throw Error("链接目标不存在、未公开或格式不受支持");
  refs.targets.add(id);
  return (
    (refs.locale === "zh" ? "/zh/" : "/") +
    "read/" +
    id +
    "/" +
    (block ? "#b-" + block : "")
  );
}
export function visit(tokens: Token[], fn: (t: Token) => void) {
  for (const token of tokens) {
    fn(token);
    if (token.children) visit(token.children, fn);
  }
}
export function resolveLinks(tokens: Token[], refs: References) {
  let inLink = false,
    visible = false;
  visit(tokens, (t) => {
    if (t.type === "image") throw Error("请使用本地图片块，填写图义描述");
    if (t.type === "link_open") {
      t.attrSet("href", resolve(String(t.attrGet("href")), refs));
      inLink = true;
      visible = false;
    } else if (t.type === "link_close") {
      if (!visible) throw Error("链接文字不能为空");
      inLink = false;
    } else if (inLink && t.content.trim()) visible = true;
  });
}
