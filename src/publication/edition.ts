import sharp from "sharp";
import { source, assetFile } from "./storage.ts";
import { project, mediaUrl } from "../domain/index.ts";
import { buildTarget } from "../contracts/workspace.mjs";
import { routes } from "./routes.ts";

const input = source();
const target = buildTarget();
export const editions = {
  en: project(input, "en", target.preview),
  zh: project(input, "zh", target.preview),
};
export const pages = Object.values(editions).flatMap(routes);

// Reserve image geometry in the original markup. Only touch assets that
// survived projection; drafts cannot affect the layout or public output.
const used = new Set(
  input.articles
    .filter((a) => target.preview || a.visibility === "public")
    .flatMap((a) =>
      a.blocks.flatMap((b) =>
        b.kind === "figure"
          ? [b.assetId]
          : b.kind === "demo"
            ? [b.fallbackId]
            : [],
      ),
    ),
);
const dimensions = new Map<string, string>();
for (const asset of input.assets) {
  if (!used.has(asset.id)) continue;
  const { width, height } = await sharp(
    assetFile(asset, target.fixture),
  ).metadata();
  dimensions.set(
    mediaUrl(asset),
    'width="' + width + '" height="' + height + '"',
  );
}
for (const graph of Object.values(editions)) {
  for (const entry of graph.articles)
    for (const block of entry.blocks) {
      if (block.kind !== "md")
        block.html = block.html.replace(
          /src="([^"]+)"/,
          (attribute, src: string) =>
            attribute + " " + (dimensions.get(src) ?? ""),
        );
    }
}
