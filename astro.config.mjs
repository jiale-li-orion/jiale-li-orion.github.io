import { defineConfig } from "astro/config";
export default defineConfig({
  site: process.env.SITE_URL || "https://jiale-li-orion.github.io",
  outDir:
    process.env.ORION_PROOF === "1"
      ? "./.local/atelier-data/proof"
      : process.env.ORION_PREVIEW
        ? "./.local/preview"
        : "./dist",
  devToolbar: { enabled: false },
  build: { inlineStylesheets: "never" },
  vite: {
    server: {
      fs: {
        deny: [".env", ".env.*", "**/.git/**", "**/.local/**", "**/content/**"],
      },
    },
  },
});
