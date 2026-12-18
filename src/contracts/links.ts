import type { Asset } from "../domain/model.ts";
export function mediaUrl(asset: Asset): string {
  const type = asset.mime.slice(6);
  return "/media/" + asset.id + "." + (type === "jpeg" ? "jpg" : type);
}
export function validExternalLink(value: string, allowMail = true): boolean {
  if (/[\s\\\u0000-\u001f]/u.test(value)) return false;
  if (allowMail && /^mailto:[^?@,;]+@[^?@,;]+$/i.test(value)) return true;
  if (!/^https?:\/\/[^/]/i.test(value)) return false;
  try {
    const url = new URL(value);
    return Boolean(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
}
