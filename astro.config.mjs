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
