import { defaults } from "../design-system/appearance.mjs";
export function appearance() {
  const el = document.getElementById("appearance");
  return { ...defaults, ...JSON.parse(el?.dataset.values || "{}") };
}
