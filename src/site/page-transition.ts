import { tracks, clip } from "../design-system/motion.mjs";
import { appearance } from "../browser/appearance.js";
import { ease } from "../design-system/appearance.mjs";
export function captureOrigin(source: Element | null | undefined) {
  const a = source?.closest("a");
  if (
    !a ||
    a.id === "lang" ||
    matchMedia("(prefers-reduced-motion: reduce)").matches
  )
    return;
  const r = (a.querySelector("h2") ?? a).getBoundingClientRect();
  return { x: r.x, y: r.y, width: r.width, height: r.height };
}
// Share the same timing curves with Atelier's scrubber. CSS handles the
// physical cover, these tracks only introduce the heading and reading flow.
export function animate(
  origin: ReturnType<typeof captureOrigin>,
  signal: AbortSignal,
) {
  if (!origin) return;
  const v = appearance(),
    timings = tracks(v.trackData);
  const curve =
    Object.entries(ease).find(([id]) => id === v.easing)?.[1] ?? ease.Smooth;
  for (const [role, selector] of [
    ".lead h1,.volume-view .preface h2,.chapter h1",
    ".lead time,.leaves .num,.context-caption",
    ".manuscript .prose,.contents,.chapter .entry,.feed-body,.bio",
  ].entries()) {
    const el = document.querySelector<HTMLElement>(selector);
    if (!el) continue;
    const box = el.getBoundingClientRect();
    const pose = role
      ? { role }
      : {
          role,
          x: (origin.x - box.x) * 0.08,
          y: (origin.y - box.y) * 0.13,
          scale: 0.96,
          alpha: 0.25,
        };
    const { frames, timing } = clip(pose, timings[role], v, curve);
    const animation = el.animate(frames, { ...timing, fill: "backwards" });
    animation.id = "orion-" + role;
    Object.assign(animation, { orionPose: pose });
    signal.addEventListener("abort", () => animation.cancel(), { once: true });
  }
}
