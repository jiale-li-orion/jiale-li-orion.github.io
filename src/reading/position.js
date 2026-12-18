import { $$ } from "../runtime/ui.js";
const ratios = () =>
  Math.max(1, document.documentElement.scrollHeight - innerHeight);
export function capturePosition() {
  const anchor = $$(".prose>h2[id]")
    .filter((h) => h.getBoundingClientRect().top < innerHeight * 0.35)
    .at(-1);
  return {
    ratio: scrollY / ratios(),
    id: anchor?.id,
    top: anchor?.getBoundingClientRect().top,
  };
}
export function restorePosition(reading) {
  if (!reading) return;
  const anchor = reading.id && document.getElementById(reading.id);
  if (anchor && reading.ratio < 0.94)
    scrollBy(0, anchor.getBoundingClientRect().top - reading.top);
  else scrollTo(0, reading.ratio * ratios());
}
