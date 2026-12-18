import { tracks, clip } from "../design-system/motion.mjs";
import { appearance } from "../runtime/appearance.js";
import { ease } from "../design-system/appearance.mjs";
import { $, $$, reduced } from "../runtime/ui.js";
export function captureOrigin(link) {
  const cover = $(".cover .book");
  const origin = link?.matches(".book")
    ? link
    : link?.querySelector(".feature strong,.leaf h2") || cover;
  return origin
    ? {
        start: origin.getBoundingClientRect(),
        book: origin.dataset.vol,
        returning: origin === cover,
      }
    : null;
}
export function animate(motion) {
  if (!motion || reduced()) return;
  const { start, book, returning } = motion;
  const end = book
    ? $(returning ? ".shelf .book." + book : ".cover .book")
    : $(".lead h1");
  if (!end || !start.width) return;
  const r = end.getBoundingClientRect();
  const scale = book
    ? start.width / r.width
    : Math.max(0.5, Math.min(1, start.height / r.height));
  const v = appearance(),
    data = tracks(v.trackData);
  function startClip(el, pose) {
    const { frames, timing } = clip(pose, data[pose.role], v, ease[v.easing]);
    const a = el.animate(frames, timing);
    a.id = "orion-" + pose.role;
    a.orionPose = pose;
  }
  startClip(end, {
    role: 0,
    x: start.left - r.left,
    y: start.top - r.top,
    scale,
    alpha: book ? 1 : 0.3,
  });
  if (!returning) {
    $$(".leaves h1,.leaves .num,.lead p,.meta").forEach((el) =>
      startClip(el, { role: 1 }),
    );
    $$(".leaf,.reading").forEach((el) => startClip(el, { role: 2 }));
  }
}
