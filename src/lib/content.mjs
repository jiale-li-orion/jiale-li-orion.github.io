import { sections } from "./catalog.mjs";
export { sections } from "./catalog.mjs";
import { newest } from "./chronology.mjs";
import fs from "node:fs";
import { decode, validate, local } from "./document.mjs";
export { local } from "./document.mjs";
export const preview = process.env.ORION_PREVIEW === "1";
const overlay =
  preview && process.env.ORION_OVERLAY === "1"
    ? JSON.parse(fs.readFileSync(".local/overlay.json", "utf8"))
    : null;
function load(file) {
  const raw =
    overlay?.name === file
      ? overlay.text
      : fs.readFileSync("content/" + file, "utf8");
  const data = decode(file, raw);
  validate(file, data);
  return data;
}
export const site = load("site.yml");
export const items = ["work", "notes"]
  .flatMap((dir) => {
    const names = new Set(fs.readdirSync("content/" + dir));
    if (overlay?.name.startsWith(dir + "/"))
      names.add(overlay.name.split("/")[1]);
    return [...names]
      .filter((n) => n.endsWith(".md"))
      .map((n) => {
        if (!/^[a-z0-9-]+\.md$/.test(n)) throw Error("请检查文件名 " + n);
        const file = dir + "/" + n,
          slug = n.slice(0, -3),
          a = load(file);
        return {
          ...a,
          title: local(a, "title", false),
          summary: local(a, "summary", false),
          tag: local(a, "tag", false),
          file,
          slug,
          path: a.section + "/" + slug,
        };
      });
  })
  .filter((a) => preview || a.status === "public")
  .sort((a, b) => newest(a, b) || a.path.localeCompare(b.path));
const visible = new Set(items.map((a) => a.path));
export const timeline = load("timeline.yml")
  .filter((e) => !e.path || visible.has(e.path))
  .sort(newest);
export function paths() {
  return ["", "zh/"].flatMap((pre) =>
    ["", ...Object.keys(sections), ...items.map((a) => a.path)].map((p) => ({
      params: { path: (pre + p).replace(/\/$/, "") || undefined },
      props: { zh: !!pre, p },
    })),
  );
}
