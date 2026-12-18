import { navigate } from "astro:transitions/client";
import { bookmark, progress } from "../../browser/reading-state.ts";
import type { BookId } from "../../domain/model.ts";
import { appearance } from "../../browser/appearance.js";

function isVolume(id: string | null | undefined): id is BookId {
  return id === "engineering" || id === "research" || id === "writing";
}
function hydrateBookmarks() {
  for (const link of document.querySelectorAll<HTMLAnchorElement>(
    ".resume[data-resume]",
  )) {
    const id = link.dataset.resume;
    if (!isVolume(id)) continue;
    const position = bookmark(id);
    if (!position) continue;
    // Only a server-emitted placement can contribute to the resumed URL.
    const hit = link.dataset.index
      ?.split(" ")
      .find((pair) => pair.startsWith(position + ":"));
    if (!hit) continue;
    const [placement, article] = hit.split(":");
    link.href =
      link.dataset.base +
      article +
      "/?via=library&position=" +
      placement +
      "&resume=1";
    link.hidden = false;
    const place = link.querySelector("[data-percent]");
    const mark = progress(article);
    if (place && mark)
      place.textContent = Math.round(mark.fraction * 100) + "%";
    const container = link.closest(".volume-view,.chapter");
    const ribbon = container?.querySelector<HTMLElement>(".silk-ribbon");
    if (ribbon) ribbon.hidden = false;
    container
      ?.querySelectorAll<HTMLElement>("[data-positions],[data-position]")
      .forEach((el) => {
        if (
          (el.dataset.positions ?? el.dataset.position)
            ?.split(" ")
            .includes(position)
        )
          el.classList.add("bookmarked");
      });
  }
}

function shelf(root: HTMLElement, signal: AbortSignal) {
  const books = [
    ...root.querySelectorAll<HTMLDetailsElement>("details.volume"),
  ];
  let timer = 0,
    frame = 0;
  function open(book?: HTMLDetailsElement) {
    clearTimeout(timer);
    for (const item of books) item.open = book === item;
  }
  const previous = books.find(
    (item) => item.dataset.vol === history.state?.collection,
  );
  if (previous) open(previous);
  const cancel = () => {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
  };
  signal.addEventListener("abort", cancel, { once: true });
  const mouse = matchMedia("(hover:hover) and (pointer:fine)");
  const reduced = matchMedia("(prefers-reduced-motion:reduce)");
  root.addEventListener(
    "pointermove",
    (e) => {
      if (!mouse.matches || e.pointerType !== "mouse" || reduced.matches)
        return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const rects = books.map((book) => book.getBoundingClientRect());
        books.forEach((book, i) => {
          const rect = rects[i];
          if (!rect) return;
          const x = (e.clientX - rect.left) / rect.width - 0.5;
          const y = (e.clientY - rect.top) / rect.height - 0.5;
          const near = Math.max(0, 1 - Math.hypot(x, y) * 0.85);
          book.style.setProperty("--rise", String(near));
          book.style.setProperty("--pitch", String(y * near * 8) + "deg");
          book.style.setProperty("--turn", String(x * near * 1.4));
        });
      });
    },
    { signal },
  );
  root.addEventListener(
    "pointerleave",
    () => {
      cancelAnimationFrame(frame);
      for (const book of books)
        for (const name of ["--rise", "--pitch", "--turn"])
          book.style.removeProperty(name);
    },
    { signal },
  );
  for (const book of books) {
    const summary = book.querySelector("summary");
    book.addEventListener(
      "pointerenter",
      (e) => {
        if (
          e.pointerType !== "mouse" ||
          !mouse.matches ||
          root.contains(document.activeElement)
        )
          return;
        clearTimeout(timer);
        timer = window.setTimeout(
          () => open(book),
          reduced.matches ? 0 : appearance().hoverDelay,
        );
      },
      { signal },
    );
    book.addEventListener(
      "pointerleave",
      (e) => {
        if (e.pointerType !== "mouse") return;
        clearTimeout(timer);
        if (book.open && !book.contains(document.activeElement))
          timer = window.setTimeout(() => open(), 110);
      },
      { signal },
    );
    summary?.addEventListener(
      "click",
      (e) => {
        e.preventDefault();
        if (book.open && e.detail > 0) {
          book.querySelector<HTMLAnchorElement>(".volume-label")?.click();
          return;
        }
        open(book.open ? undefined : book);
      },
      { signal },
    );
    book.addEventListener(
      "click",
      (e) => {
        if (e.target instanceof Element && e.target.closest("a"))
          history.replaceState(
            { ...history.state, collection: book.dataset.vol },
            "",
          );
      },
      { capture: true, signal },
    );
    book.addEventListener(
      "focusout",
      (e) => {
        if (
          e.relatedTarget instanceof Node &&
          !book.contains(e.relatedTarget) &&
          book.open
        )
          open();
      },
      { signal },
    );
  }
  document.addEventListener(
    "pointerdown",
    (e) => {
      if (e.target instanceof Node && !root.contains(e.target)) open();
    },
    { signal },
  );
  document.addEventListener(
    "keydown",
    (e) => {
      if (e.key !== "Escape") return;
      const active = books.find((b) => b.open);
      if (!active) return;
      e.preventDefault();
      open();
      active.querySelector("summary")?.focus({ preventScroll: true });
    },
    { signal, capture: true },
  );
}
function carousel(root: HTMLElement, signal: AbortSignal) {
  const pane = root.querySelector<HTMLElement>(".paired-volumes");
  const current = root.dataset.book;
  if (!pane || !isVolume(current)) return;
  const key =
    "orion.volume." +
    document.body.dataset.space +
    "." +
    document.body.dataset.base;
  try {
    const prior = sessionStorage.getItem(key);
    if (
      root.dataset.restore &&
      !history.state?.orion?.view &&
      prior !== current &&
      isVolume(prior)
    ) {
      const destination = Array.from(
        root.querySelectorAll<HTMLAnchorElement>("[data-switch]"),
      ).find(
        (el) => el.querySelector<HTMLElement>(".book")?.dataset.vol === prior,
      );
      if (destination) {
        void navigate(destination.href, { history: "replace" });
        return;
      }
    }
    sessionStorage.setItem(key, current);
  } catch {
    /* Storage can be disabled independently of navigation. */
  }
  const swap = (next: boolean) =>
    root
      .querySelector<HTMLAnchorElement>(
        "[data-switch=" + (next ? "next" : "prev") + "]",
      )
      ?.click();
  document.addEventListener(
    "keydown",
    (e) => {
      if (
        e.defaultPrevented ||
        e.isComposing ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.shiftKey ||
        e.repeat ||
        (e.target instanceof Element &&
          e.target.closest("input,textarea,select,[contenteditable]"))
      )
        return;
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        swap(e.key === "ArrowRight");
      }
    },
    { signal },
  );
  let drag: { id: number; x: number; y: number; active: boolean } | undefined;
  let ignoreTap = false;
  root.addEventListener(
    "pointerdown",
    (e) => {
      ignoreTap = false;
      if (!e.isPrimary || e.button || e.pointerType === "mouse") return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, active: false };
    },
    { signal },
  );
  const reset = () => {
    drag = undefined;
    pane.style.removeProperty("--drag");
  };
  root.addEventListener(
    "pointermove",
    (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x,
        dy = e.clientY - drag.y;
      if (!drag.active) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 12) return;
        if (Math.abs(dx) < Math.abs(dy) * 1.4) return reset();
        drag.active = true;
        root.setPointerCapture(e.pointerId);
      }
      pane.style.setProperty(
        "--drag",
        Math.max(-66, Math.min(66, dx * 0.42)) + "px",
      );
    },
    { signal },
  );
  root.addEventListener(
    "pointerup",
    (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      const dx = e.clientX - drag.x;
      ignoreTap = drag.active;
      reset();
      if (ignoreTap && Math.abs(dx) > 48) swap(dx < 0);
    },
    { signal },
  );
  root.addEventListener(
    "click",
    (e) => {
      if (ignoreTap && e.detail) {
        e.preventDefault();
        ignoreTap = false;
      }
    },
    { signal, capture: true },
  );
  root.addEventListener("pointercancel", reset, { signal });
  // A touch target loses its implicit capture when the carousel takes over.
  root.addEventListener(
    "lostpointercapture",
    (e) => {
      if (e.target === root) reset();
    },
    { signal },
  );
}
export function mountCollection(signal: AbortSignal) {
  hydrateBookmarks();
  const home = document.querySelector<HTMLElement>(".shelf");
  if (home) {
    shelf(home, signal);
    home.dataset.ready = "true";
  }
  const library = document.querySelector<HTMLElement>(".volume-view");
  if (library) {
    carousel(library, signal);
    library.dataset.ready = "true";
  }
}
