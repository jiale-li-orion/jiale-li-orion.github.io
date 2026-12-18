import { mountInstances } from "../../runtime/instances.js";
import { lang } from "../../runtime/ui.js";
const modules = import.meta.glob("./*/mount.js", {
  eager: true,
  import: "default",
});
export function mountFigures(page) {
  return mountInstances(
    page,
    document.querySelectorAll("[data-figure]"),
    (id) => modules["./" + id + "/mount.js"],
    lang,
  );
}
