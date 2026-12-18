import fs from "node:fs";
import path from "node:path";
import { items, preview } from "../src/content-engine/content.mjs";
const out =
  process.env.ORION_PROOF === "1"
    ? ".local/atelier-data/proof"
    : preview
      ? ".local/preview"
      : "dist";
const refs = new Set();
const pages = fs
  .readdirSync(out, { recursive: true })
  .filter((x) => x.endsWith(".html"));
const check = (ok, detail) => {
  if (!ok) throw Error(detail);
};
check(pages.length === 2 * (items.length + 6), "Duplicate URL or missing page");
for (const file of pages) {
  const text = fs.readFileSync(path.join(out, file), "utf8");
  for (const [, ref] of text.matchAll(/\b(?:src|href)="([^"]*)"/g)) {
    if (
      !ref ||
      ref.startsWith("#") ||
      /^(https?:|mailto:|tel:|data:|\/\/)/i.test(ref)
    )
      continue;
    const name = decodeURIComponent(
      new URL(ref, "https://local/" + file).pathname,
    );
    check(
      !name.split("/").includes("..") && !name.includes("\\"),
      "Invalid link " + name,
    );
    if (name.startsWith("/media/")) {
      check(
        /^\/media\/[a-zA-Z0-9_-][a-zA-Z0-9._-]*\.(?:png|jpg|jpeg|webp|avif|gif|pdf|mp3|mp4)$/i.test(
          name,
        ),
        "Invalid media path " + name,
      );
      refs.add(name);
    } else
      check(
        fs.existsSync(out + name + (name.endsWith("/") ? "index.html" : "")),
        file + " → " + name,
      );
  }
}
for (const name of refs) {
  const from = "content" + name;
  check(
    fs.realpathSync(from) === path.resolve(from) && fs.lstatSync(from).isFile(),
    "Unsafe file " + name,
  );
  fs.mkdirSync(out + "/media", { recursive: true });
  fs.copyFileSync(from, out + name);
}
check(fs.existsSync(out + "/.nojekyll"), "Missing .nojekyll");
const index = JSON.parse(fs.readFileSync(out + "/search.json", "utf8"));
check(
  index.length === items.length &&
    index.every((a) => items.some((b) => a.path === b.path)),
  "Invalid index",
);
console.log(
  pages.length + " pages, " + refs.size + " media, internal links OK",
);
