import { $ } from "../runtime/ui.js";
import { setupRead, track, panel } from "../reading/reader.js";
import { mountFigures } from "../graphics/figures/runtime.js";
import { setupSearch } from "./search.js";
import { captureOrigin, animate } from "../motion/transition.js";
import { capturePosition, restorePosition } from "../reading/position.js";

let dispose, motion, reading;
const pageKey = () => location.pathname.replace(/^\/zh\//, "/");
function prepare(event) {
  dispose?.();
  const link = event.sourceElement?.closest("a");
  const switched =
    event.to.pathname !== event.from.pathname &&
    event.to.pathname.replace(/^\/zh\//, "/") ===
      event.from.pathname.replace(/^\/zh\//, "/");
  reading =
    switched && event.navigationType !== "traverse" ? capturePosition() : null;
  motion = switched ? null : captureOrigin(link);
}
function mount() {
  setupRead();
  setupSearch();
  dispose = mountFigures(pageKey());
  restorePosition(reading);
  reading = null;
  track();
  animate(motion);
  motion = null;
}
document.addEventListener("astro:before-swap", prepare);
document.addEventListener("astro:page-load", mount);
document.addEventListener("keydown", (e) => {
  if (e.isComposing || e.defaultPrevented || $("#finder")?.open) return;
  if (
    e.key === "/" ||
    ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k")
  ) {
    e.preventDefault();
    $("#search").click();
    return;
  }
  if (
    e.key.toLowerCase() === "f" &&
    !e.metaKey &&
    !e.ctrlKey &&
    !e.altKey &&
    !e.repeat
  )
    $("#focus")?.click();
  if (e.key === "Escape") {
    if ($("#type-panel") && !$("#type-panel").hidden) {
      panel(false);
      $("#size").focus({ preventScroll: true });
      return;
    }
    if (document.body.classList.contains("focus")) $("#focus").click();
    else if (history.state?.index > 0) history.back();
    else if (pageKey() !== "/") ($(".parent") || $(".brand")).click();
  }
});
