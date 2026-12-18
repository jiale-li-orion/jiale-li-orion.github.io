import {
  locationMark,
  jump,
  remember,
  setting,
} from "../../browser/reading-state.ts";
const get = (id: string) => document.getElementById(id);
// Draw only the chosen thought's immediate neighbours, without joining siblings.
function connectIdeas(panel: HTMLElement) {
  const svg = panel.querySelector("svg.idea-wires");
  const selected = panel.querySelector("li:has(.current)");
  if (!svg || !selected || !panel.offsetWidth) return;
  const top = panel.getBoundingClientRect().top;
  const center = (el: Element) => el.getBoundingClientRect().top - top + 12;
  const y = center(selected);
  const lines = [...panel.querySelectorAll("li:not(:has(.current))")].map(
    (el, i) => {
      const target = center(el),
        mid = (target + y) / 2;
      const line = document.createElementNS(
        "http://www.w3.org/2000/svg",
        "path",
      );
      line.setAttribute(
        "d",
        "M22 " +
          y +
          " C" +
          (-6 + (i % 2) * 40) +
          " " +
          mid +
          " 8 " +
          mid +
          " 12 " +
          target,
      );
      return line;
    },
  );
  svg.replaceChildren(...lines);
}
function fitNotes() {
  const rows = Array.from(
    document.querySelectorAll<HTMLElement>(".asides,.feed-links"),
  );
  const narrow =
    innerWidth <= 1050 || document.body.classList.contains("focus");
  let bottom = -Infinity;
  const shifts = rows.map((row) => {
    const start =
      row.closest(".passage,article")?.getBoundingClientRect().top ?? 0;
    const ref = row.matches(".feed-links")
      ? start + 32
      : (row.parentElement?.querySelector(".fn")?.getBoundingClientRect().top ??
        start);
    const y = Math.max(start, ref, bottom + 14);
    bottom = y + row.offsetHeight;
    return narrow ? 0 : y - start;
  });
  rows.forEach((row, i) =>
    row.style.setProperty("--note-shift", shifts[i] + "px"),
  );
}
export function mountReading(signal: AbortSignal) {
  const article = document.querySelector("[data-article]");
  const calendar = Array.from(
    document.querySelectorAll<HTMLElement>("[data-month]"),
  );
  const feed = Array.from(
    document.querySelectorAll<HTMLElement>("[data-feed]"),
  );
  const headings = Array.from(
    document.querySelectorAll<HTMLElement>("[data-anchor]"),
  );
  const bar = get("progress"),
    panel = get("type-panel"),
    contents = get("contents");
  let frame = 0,
    saveTimer = 0,
    reading = false;
  const toggle = (id: string, visible: boolean) =>
    get(id)?.setAttribute("aria-expanded", String(visible));
  function close() {
    if (panel) panel.hidden = true;
    contents?.classList.remove("open");
    toggle("outline", false);
    toggle("type", false);
  }
  function reflow(change: () => void) {
    const mark = locationMark();
    change();
    if (mark) jump(mark);
    fitNotes();
  }
  let scale = Number(setting("scale")) || 1;
  const resize = (value: number) => {
    scale = Math.min(1.4, Math.max(0.85, Math.round(value * 100) / 100));
    document.body.style.setProperty(
      "--reader",
      "calc(var(--base-reader, 20px) * " + scale + ")",
    );
    const reset = get("default-size");
    if (reset) reset.textContent = Math.round(scale * 100) + "%";
  };
  const focus = (value: boolean) => {
    document.body.classList.toggle("focus", value);
    get("focus")?.setAttribute("aria-pressed", String(value));
  };
  resize(scale);
  if (article) focus(setting("focus") === "1");
  for (const [id, value] of [
    ["minus", -0.05],
    ["plus", 0.05],
    ["default-size", 0],
  ] as const) {
    get(id)?.addEventListener(
      "click",
      () =>
        reflow(() => {
          resize(value ? scale + value : 1);
          setting("scale", String(scale));
        }),
      { signal },
    );
  }
  get("type")?.addEventListener(
    "click",
    () => {
      const open = panel?.hidden;
      close();
      if (panel && open) {
        panel.hidden = false;
        toggle("type", true);
      }
    },
    { signal },
  );
  get("focus")?.addEventListener(
    "click",
    () =>
      reflow(() => {
        const next = !document.body.classList.contains("focus");
        close();
        focus(next);
        setting("focus", next ? "1" : "0");
      }),
    { signal },
  );
  get("outline")?.addEventListener(
    "click",
    () => {
      const open = !contents?.classList.contains("open");
      close();
      if (open) {
        contents?.classList.add("open");
        toggle("outline", true);
        contents
          ?.querySelector<HTMLElement>(".via-panel:not([hidden]) li a,.toc a")
          ?.focus({ preventScroll: true });
      }
    },
    { signal },
  );
  document.addEventListener(
    "click",
    (e) => {
      if (!(e.target instanceof Element)) return;
      if (
        !e.target.closest(".read-actions,#contents") ||
        e.target.closest("#contents a")
      )
        close();
      const link = e.target.closest<HTMLAnchorElement>("a.fn");
      if (link && innerWidth <= 1050) {
        const target = get(link.hash.slice(1));
        if (target) {
          e.preventDefault();
          target.hidden = !target.hidden;
          link.setAttribute("aria-expanded", String(!target.hidden));
          if (!target.hidden) target.focus({ preventScroll: true });
        }
      }
    },
    { signal },
  );
  document.addEventListener(
    "keydown",
    (e) => {
      if (e.isComposing || e.metaKey || e.ctrlKey || e.altKey || e.repeat)
        return;
      if (e.key.toLowerCase() === "f") get("focus")?.click();
      if (e.key === "Escape") {
        if (contents?.classList.contains("open")) {
          close();
          get("outline")?.focus();
        } else if (panel && !panel.hidden) {
          close();
          get("type")?.focus();
        } else if (document.body.classList.contains("focus"))
          get("focus")?.click();
      }
    },
    { signal },
  );
  function refresh() {
    frame = 0;
    if (bar)
      bar.style.transform =
        "scaleX(" +
        scrollY /
          Math.max(1, document.documentElement.scrollHeight - innerHeight) +
        ")";
    const heading =
      headings.findLast(
        (h) =>
          (get("b-" + h.dataset.anchor)?.getBoundingClientRect().top ??
            Infinity) <
          innerHeight * 0.32,
      ) ?? headings[0];
    for (const h of headings) h.classList.toggle("active", heading === h);
    if (calendar.length) {
      const item =
        feed.findLast(
          (a) => a.getBoundingClientRect().top <= innerHeight * 0.4,
        ) ?? feed[0];
      for (const a of calendar) {
        const active = a.dataset.month === item?.dataset.monthKey;
        a.classList.toggle("active", active);
        if (a.previousElementSibling?.matches("h2"))
          a.previousElementSibling.classList.toggle(
            "active-year",
            a.dataset.month?.slice(0, 4) ===
              item?.dataset.monthKey?.slice(0, 4),
          );
      }
    }
  }
  function save() {
    const mark = reading && locationMark();
    if (mark) remember(mark);
  }
  for (const event of ["wheel", "touchmove", "pointerdown", "keydown"])
    window.addEventListener(
      event,
      () => {
        reading = true;
      },
      { signal, passive: true },
    );
  window.addEventListener(
    "scroll",
    () => {
      if (!frame) frame = requestAnimationFrame(refresh);
      if (reading) {
        clearTimeout(saveTimer);
        saveTimer = window.setTimeout(save, 160);
      }
    },
    { passive: true, signal },
  );
  window.addEventListener("pagehide", save, { signal });
  signal.addEventListener("abort", save, { once: true });
  const media = matchMedia("(max-width:1050px)");
  function disclose() {
    for (const n of document.querySelectorAll<HTMLElement>(".aside"))
      n.hidden = media.matches && location.hash !== "#" + n.id;
  }
  disclose();
  media.addEventListener("change", disclose, { signal });
  const branch = document.querySelector<HTMLElement>(".branch:not([hidden])");
  const observer = new ResizeObserver(() => {
    fitNotes();
    if (branch) connectIdeas(branch);
  });
  if (branch) observer.observe(branch);
  const main = document.querySelector("main");
  if (main) observer.observe(main);
  document
    .querySelectorAll(".feed-links,.asides")
    .forEach((el) => observer.observe(el));
  signal.addEventListener("abort", () => {
    observer.disconnect();
    cancelAnimationFrame(frame);
    clearTimeout(saveTimer);
  });
  refresh();
}
