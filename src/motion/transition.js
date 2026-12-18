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
        returning: !!cover,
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
