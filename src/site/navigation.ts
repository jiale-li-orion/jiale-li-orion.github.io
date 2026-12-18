import { enter, leave, setupPath } from "./navigation-history.ts";
import { animate, captureOrigin } from "./page-transition.ts";

let active: AbortController | undefined;
let origin: ReturnType<typeof captureOrigin>;
document.addEventListener("astro:before-swap", (e) => {
  leave(e);
  origin =
    e.navigationType === "push" ? captureOrigin(e.sourceElement) : undefined;
  active?.abort();
});
document.addEventListener("astro:page-load", () => {
  active?.abort();
  active = new AbortController();
  const { signal } = active;
  const page = document.body.dataset.page;
  setupPath();
  const ready: Promise<void>[] = [];
  if (page === "home" || page === "library" || page === "chapter") {
    ready.push(
      import("../views/library/interactions.ts").then((m) => {
        if (!signal.aborted) m.mountCollection(signal);
      }),
    );
  }
  if (page === "home" || page === "ideas" || page === "trajectory") {
    ready.push(
      import("../views/trajectory/interactions.ts").then((m) => {
        if (!signal.aborted) m.mountTrajectory(signal);
      }),
    );
  }
  if (document.querySelector("[data-figure]")) {
    void import("../graphics/figures/mount-figures.ts").then((m) => {
      if (!signal.aborted) m.mountFigures(signal);
    });
  }
  if (page === "read" || page === "latest") {
    ready.push(
      import("../views/reader/controls.ts").then((m) => {
        if (signal.aborted) return;
        m.mountReading(signal);
      }),
    );
  }
  void Promise.all(ready).then(() => {
    if (!signal.aborted) {
      enter(signal);
      document.body.dataset.mounted = "true";
    }
  });
  animate(origin, signal);
  origin = undefined;
});
