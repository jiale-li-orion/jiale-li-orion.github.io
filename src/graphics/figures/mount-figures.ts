import { mountInstances } from "../../browser/figure-instances.js";
import { lang } from "../../browser/dom.js";
const loaders = {
  space: () => import("./space/mount.js"),
  playback: () => import("./playback/mount.js"),
};
export function mountFigures(signal: AbortSignal) {
  const page = location.pathname
    .slice((document.body.dataset.base ?? "/").length)
    .replace(/^zh\//, "");
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const root = entry.target;
      observer.unobserve(root);
      const type = root.getAttribute("data-figure");
      if (type !== "playback" && type !== "space") continue;
      void loaders[type]()
        .then((module) => {
          if (signal.aborted) return;
          root.classList.add("ready");
          const release = mountInstances(
            page,
            [root],
            () => module.default,
            lang,
          );
          signal.addEventListener("abort", release, { once: true });
        })
        .catch((error) => {
          root.classList.remove("ready");
          root.classList.add("failed");
          console.error("Figure failed", error);
        });
    }
  });
  for (const el of document.querySelectorAll("[data-figure]")) {
    if (el.closest(".demo")) el.classList.add("pending");
    observer.observe(el);
  }
  signal.addEventListener("abort", () => observer.disconnect(), { once: true });
}
