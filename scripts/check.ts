import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { parse, walkSync, ELEMENT_NODE } from "ultrahtml";
import { buildTarget } from "../src/contracts/workspace.mjs";
import { mediaUrl } from "../src/contracts/links.ts";
import type { Asset, Workspace } from "../src/domain/model.ts";
import { routePath } from "../src/publication/routes.ts";
import { assetFile, sha, source } from "../src/publication/storage.ts";

type Target = ReturnType<typeof buildTarget>;
function requireOutput(ok: unknown, detail: string): asserts ok {
  if (!ok) throw Error(detail);
}
function files(dir: string) {
  requireOutput(
    fs.realpathSync(dir) === path.resolve(dir),
    "Unexpected build root",
  );
  return fs
    .readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((name) => {
      const stat = fs.lstatSync(path.join(dir, name));
      requireOutput(
        stat.isDirectory() || stat.isFile(),
        "Unexpected path " + name,
      );
      return stat.isFile();
    });
}
const site = new URL(
  process.env.SITE_URL || "https://jiale-li-orion.github.io",
);
function scan(name: string, raw: Buffer, target: Target) {
  const text = name + "\n" + raw.toString("utf8");
  const forbidden = [
    /BEGIN (?:RSA |OPENSSH |EC )?PRIVATE KEY|ORION_TRANSLATOR_API_KEY|Orion-Design-Handoff|sourceMappingURL=/i,
    /(?:^|[\s"'`(=])(?:file:\/\/|\/home\/[^/]+\/|[A-Z]:\\Users\\|\.?\/?\.local\/|\/?workbench\/|\/studio\/)/im,
    /https?:\/\/(?:127\.0\.0\.1|localhost)(?:[:/]|$)/i,
  ];
  if (!target.preview) forbidden.push(/PRIVATE_CANARY|DRAFT_CANARY/i);
  if (!target.fixture)
    forbidden.push(/TEST_ONLY|\/atelier\/|data-space="sample"/i);
  if (!target.preview && !target.fixture)
    forbidden.push(/data-space="preview"/);
  requireOutput(
    !forbidden.some((pattern) => pattern.test(text)),
    "Private or development data in " + name,
  );
}

function references(file: string, html: string, visit: (ref: string) => void) {
  const anchors = new Set<string>();
  walkSync(parse(html), (node) => {
    if (node.type !== ELEMENT_NODE) return;
    const { id, href, src, srcset, poster } = node.attributes;
    if (id) {
      requireOutput(!anchors.has(id), file + " → duplicate anchor " + id);
      anchors.add(id);
    }
    for (const ref of [href, src, poster]) if (ref) visit(ref);
    if (srcset)
      for (const candidate of srcset.split(","))
        visit(candidate.trim().split(/\s+/)[0]);
  });
  return anchors;
}

function referencedMedia(w: Workspace, preview: boolean) {
  const assets = new Map(w.assets.map((a) => [a.id, a]));
  const approved = new Map<string, Asset>();
  for (const article of w.articles) {
    if (!preview && article.visibility !== "public") continue;
    for (const block of article.blocks) {
      if (block.kind === "md") continue;
      const asset = assets.get(
        block.kind === "demo" ? block.fallbackId : block.assetId,
      );
      requireOutput(asset, article.id + " → missing asset for " + block.id);
      approved.set(mediaUrl(asset).slice(1), asset);
    }
  }
  return approved;
}

async function installMedia(name: string, asset: Asset, target: Target) {
  const from = assetFile(asset, target.fixture);
  const buffer = fs.readFileSync(from);
  const picture = sharp(buffer, {
    failOn: "warning",
    limitInputPixels: 40000000,
  });
  const meta = await picture.metadata();
  const format =
    meta.format === "heif" && meta.compression === "av1" ? "avif" : meta.format;
  requireOutput(
    "image/" + format === asset.mime,
    "Media type mismatch " + name,
  );
  requireOutput(
    !meta.exif && !meta.xmp && !meta.iptc && (!meta.pages || meta.pages === 1),
    "Image metadata must be removed " + name,
  );
  await picture.stats(); // decoding detects truncation that header sniffing alone misses
  scan(name, buffer, target);
  const dest = path.join(target.out, name);
  if (fs.existsSync(dest)) {
    requireOutput(
      sha(fs.readFileSync(dest)) === asset.digest,
      "Unexpected media bytes " + name,
    );
    return;
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, buffer, { flag: "wx" });
}

// A route manifest alone cannot approve arbitrary output. Check exact paths,
// the actual rendered references, and the manuscript's media allowlist separately.
export async function checkOutput(
  target: Target,
  pages: string[],
  workspace: Workspace,
) {
  const { out, base } = target;
  const actual = new Set(files(out));
  requireOutput(new Set(pages).size === pages.length, "Duplicate page URL");
  const staticFiles = files("public");
  for (const name of staticFiles) {
    requireOutput(
      /^(?:\.nojekyll|mark\.svg|licenses\/[\w.-]+\.txt|bindings\/cloth\/(?:engineering|research|writing)-(?:256|512|768)\.webp)$/.test(
        name,
      ),
      "Unexpected public file " + name,
    );
  }
  const required = new Set([
    ...pages,
    ...staticFiles,
    "404.html",
    "rss.xml",
    "sitemap.xml",
    ".nojekyll",
  ]);
  if (target.catalog) required.add("entries.json");
  for (const name of required)
    requireOutput(actual.has(name), "Missing output " + name);
  const media = referencedMedia(workspace, target.preview);
  const used = new Set<string>();
  const anchors = new Map<string, Set<string>>();
  const links: Array<{ file: string; ref: string; dest: string; id: string }> =
    [];
  function follow(file: string, ref: string) {
    if (/^(mailto:|tel:|data:)/i.test(ref)) return;
    const url = new URL(ref, new URL(base + file, site));
    if (url.origin !== site.origin) {
      requireOutput(
        /^https?:$/.test(url.protocol),
        file + " → invalid URL " + ref,
      );
      return;
    }
    const pathname = decodeURIComponent(url.pathname);
    requireOutput(
      pathname.startsWith(base) &&
        !pathname.includes("\\") &&
        !pathname.split("/").includes(".."),
      file + " → outside site " + ref,
    );
    const dest =
      pathname.slice(base.length) +
      (pathname.endsWith("/") ? "index.html" : "");
    if (dest.startsWith("media/")) {
      requireOutput(media.has(dest), file + " → unapproved media " + ref);
      used.add(dest);
    } else requireOutput(actual.has(dest), file + " → missing link " + ref);
    if (url.hash && dest.endsWith(".html"))
      links.push({
        file,
        ref,
        dest,
        id: decodeURIComponent(url.hash.slice(1)),
      });
  }
  for (const name of actual) {
    const generated =
      /^_astro\/[^/]+\.[A-Za-z0-9_-]{8}\.(?:css|js|woff2?|ttf)$/.test(name);
    const catalog = target.fixture && target.catalog && name === "views.json";
    requireOutput(
      required.has(name) || media.has(name) || generated || catalog,
      "Unexpected output " + name,
    );
    const buffer = fs.readFileSync(path.join(out, name));
    scan(name, buffer, target);
    if (name.endsWith(".html"))
      anchors.set(
        name,
        references(name, buffer.toString(), (ref) => follow(name, ref)),
      );
    if (name.endsWith(".css"))
      for (const [, ref] of buffer
        .toString()
        .matchAll(/url\(\s*["']?([^"')\s]+)["']?\s*\)/g))
        follow(name, ref);
    if (name.endsWith(".xml"))
      for (const [, ref] of buffer
        .toString()
        .matchAll(/<(?:loc|link|guid)>([^<]+)<\//g))
        follow(name, ref);
  }
  for (const { dest, id, file, ref } of links)
    requireOutput(
      anchors.get(dest)?.has(id),
      file + " → missing anchor " + ref,
    );
  for (const [name, asset] of media) {
    requireOutput(used.has(name), "Unreferenced media " + name);
    await installMedia(name, asset, target);
  }
  return { pages: pages.length, media: used.size };
}

if (import.meta.main) {
  const { pages } = await import("../src/publication/edition.ts");
  const result = await checkOutput(
    buildTarget(),
    pages.map((p) => routePath(p) + "index.html"),
    source(),
  );
  console.log(
    result.pages +
      " pages, " +
      result.media +
      " media. Paths, anchors and public boundary OK.",
  );
}
