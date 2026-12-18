import { paths, buildTarget } from "../contracts/workspace.mjs";
import fs from "node:fs";
import { changes, styleSheet } from "./appearance.mjs";
export const configPath = paths.settings;
export function loadAppearance() {
  const file = buildTarget().appearance || configPath;
  const values = changes(
    fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {},
  );
  return { values, css: styleSheet(values) };
}
