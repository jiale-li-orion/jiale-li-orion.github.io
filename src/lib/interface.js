import { $, $$, reduced } from "./ui.js";
import { setupRead, track, panel } from "./reader.js";
import { mountFigures } from "../figures/runtime.js";
import { setupSearch } from "./search.js";

let dispose, motion, reading;
const pageKey = () => location.pathname.replace(/^\/zh\//, "/");
const ratios = () =>
  Math.max(1, document.documentElement.scrollHeight - innerHeight);
function prepare(event) {
  dispose?.();
  const link = event.sourceElement?.closest("a");
  const switched =
    event.to.pathname !== event.from.pathname &&
    event.to.pathname.replace(/^\/zh\//, "/") ===
      event.from.pathname.replace(/^\/zh\//, "/");
  const anchor = $$(".prose>h2[id]")
    .filter((h) => h.getBoundingClientRect().top < innerHeight * 0.35)
    .at(-1);
  reading =
    switched && event.navigationType !== "traverse"
      ? {
          ratio: scrollY / ratios(),
          id: anchor?.id,
          top: anchor?.getBoundingClientRect().top,
        }
      : null;
  const cover = $(".cover .book");
  const origin = link?.matches(".book")
    ? link
    : link?.querySelector(".feature strong,.leaf h2") || cover;
  motion =
    !switched && origin
      ? {
          start: origin.getBoundingClientRect(),
          book: origin.dataset.vol,
          returning: !!cover,
        }
      : null;
}
function animate() {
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
  const options = { duration: 445, easing: "cubic-bezier(.19,.77,.27,1)" };
  end.animate(
    [
      {
        transformOrigin: "0 0",
        transform:
          "translate(" +
          (start.left - r.left) +
          "px," +
          (start.top - r.top) +
          "px) scale(" +
          scale +
          ")",
        opacity: book ? 1 : 0.3,
      },
      { transformOrigin: "0 0", transform: "none", opacity: 1 },
    ],
    options,
  );
  if (!returning)
    $$(".leaves,.lead p,.reading,.meta").forEach((el) =>
      el.animate(
        [
          { transform: "translateY(11px)", opacity: 0 },
          { transform: "none", opacity: 1 },
        ],
        { ...options, delay: 60, fill: "backwards" },
      ),
    );
}
function mount() {
  setupRead();
  setupSearch();
  dispose = mountFigures(pageKey());
  if (reading) {
    const anchor = reading.id && document.getElementById(reading.id);
    if (anchor && reading.ratio < 0.94)
      scrollBy(0, anchor.getBoundingClientRect().top - reading.top);
    else scrollTo(0, reading.ratio * ratios());
    reading = null;
  }
  track();
  animate();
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
