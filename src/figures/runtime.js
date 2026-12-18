import { lang } from "../lib/ui.js";
const modules = import.meta.glob("./*/mount.js", {
  eager: true,
  import: "default",
});
const memory = new Map();
export function mountFigures(page) {
  const release = [];
  for (const root of document.querySelectorAll("[data-figure]")) {
    const { figure, instance, config } = root.dataset;
    const key = JSON.stringify([page, figure, instance, config]);
    const state = memory.get(key) ?? {};
    memory.set(key, state);
    if (memory.size > 128) memory.delete(memory.keys().next().value);
    const init = modules["./" + figure + "/mount.js"];
    if (!init) throw Error("Missing figure implementation: " + figure);
    release.push(init(root, state, lang));
  }
  return () => {
    for (const stop of release) stop?.();
  };
}
