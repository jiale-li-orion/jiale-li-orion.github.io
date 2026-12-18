import fs from "node:fs";
import { changes, styleSheet } from "./appearance.mjs";
export const configPath = ".local/appearance.json";
export function loadAppearance() {
  const file =
    process.env.ORION_PROOF === "1"
      ? ".local/atelier-data/candidate.json"
      : configPath;
  const values = changes(
    fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {},
  );
  return { values, css: styleSheet(values) };
}
