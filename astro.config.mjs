import { buildTarget, output } from "./src/contracts/workspace.mjs";
import { defineConfig } from "astro/config";
export default defineConfig({
  base: buildTarget().base,
  prefetch: false,
  site: process.env.SITE_URL || "https://jiale-li-orion.github.io",
  outDir: "./" + output(),
  devToolbar: { enabled: false },
  build: { inlineStylesheets: "never" },
  vite: {
    // Match Astro's hashed assets so the publication validator also checks workers.
    worker: {
      rolldownOptions: {
        output: { entryFileNames: "_astro/[name].[hash].js" },
      },
    },
    server: {
      fs: {
        deny: [
          ".env",
          ".env.*",
          "**/.git/**",
          "**/.local/**",
          "**/content/**",
          "**/workbench/**",
        ],
      },
    },
  },
});
