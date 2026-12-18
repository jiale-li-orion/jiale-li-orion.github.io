import { locationMark, jump, progress } from "../browser/reading-state.ts";
import type { Progress } from "../domain/model.ts";
type Origin = { url: string; index: number; sequence: string };
type View = {
  y: number;
  mark?: Progress;
  open: string[];
  focus?: number;
  anchor?: string;
  top?: number;
};
type PageState = { view?: View; origin?: Origin; translated?: View };
const focusables = () =>
  Array.from(
    document.querySelectorAll<HTMLElement>(
      "a[href],button,input,summary,[tabindex]",
    ),
  );
const state = (): PageState => history.state?.orion ?? {};
const write = (next: PageState) =>
  history.replaceState({ ...history.state, orion: next }, "");
let incoming: PageState | undefined;
export function leave(
  e: Event & {
    navigationType: string;
    to: URL;
    from: URL;
    sourceElement?: Element | undefined | null;
  },
) {
  incoming = undefined;
  if (e.navigationType !== "push") return;
  const a = e.sourceElement?.closest("a");
  const near = a?.closest<HTMLElement>(
    "[data-feed],.event,.thought,[id^=p-],[id^=c-]",
  );
  const view: View = {
    mark: locationMark(),
    y: scrollY,
    focus: focusables().findIndex((el) => el === (a ?? document.activeElement)),
    open: Array.from(
      document.querySelectorAll("details[open][id]"),
      (el) => el.id,
    ),
    anchor: near?.id,
    top: near?.getBoundingClientRect().top,
  };
  const { index, sequence } = history.state ?? {};
  const { origin } = state();
  write({ view, origin });
  const here = {
    url: e.from.pathname + e.from.search + e.from.hash,
    index,
    sequence,
  };
  if (a?.id === "lang") incoming = { translated: view, origin };
  else if (
    a?.closest(".prose") &&
    e.from.pathname !== e.to.pathname &&
    e.to.origin === location.origin
  )
    incoming = { origin: here };
}
export function setupPath() {
  const u = new URL(location.href),
    q = u.searchParams;
  const lang = document.querySelector<HTMLAnchorElement>("#lang");
  const article = document.querySelector("[data-article]");
  if (!article) {
    if (lang) lang.hash = u.hash;
    return;
  }
  const via = q.get("via");
  const key =
    via === "library" && q.has("position")
      ? "library:" + q.get("position")
      : via === "ideas" && q.has("idea")
        ? "ideas:" + q.get("idea")
        : via === "latest"
          ? "latest"
          : "";
  const sections = [...document.querySelectorAll<HTMLElement>("[data-trail]")];
  const panel = sections.find(
    (r) => r.dataset.trail === key && r.matches(".via-panel"),
  );
  for (const row of sections) row.hidden = !panel || row.dataset.trail !== key;
  if (lang) {
    lang.hash = document.getElementById(u.hash.slice(1)) ? u.hash : "";
    lang.search = "";
  }
  if (!panel) return;
  const crumb = document.getElementById("route-label");
  const links = panel.querySelector(".crumb-copy");
  if (crumb && links)
    crumb.replaceChildren(
      ...[...links.childNodes].map((n) => n.cloneNode(true)),
    );
  if (lang) {
    const dest = new URL(lang.href);
    dest.searchParams.set("via", key.split(":")[0]);
    if (key === "latest")
      dest.searchParams.set("page", panel.dataset.page ?? "1");
    else
      dest.searchParams.set(
        key.startsWith("ideas:") ? "idea" : "position",
        key.split(":")[1],
      );
    lang.href = dest.href;
  }
  const alt = document.querySelector<HTMLElement>(".direct-paths");
  document.querySelector(".back-latest")?.setAttribute("hidden", "");
  if (alt) {
    const details = document.createElement("details"),
      title = document.createElement("summary");
    title.textContent = alt.querySelector("h2")?.textContent ?? "";
    details.append(title);
    for (const child of alt.querySelectorAll<HTMLElement>("[data-choice]"))
      if (child.dataset.choice !== key) details.append(child);
    if (details.children.length > 1) alt.replaceWith(details);
    else alt.remove();
  }
}
export function enter(signal: AbortSignal) {
  if (incoming) write(incoming);
  incoming = undefined;
  const { view, translated, origin } = state();
  const back = document.querySelector<HTMLAnchorElement>("#return-passage");
  if (
    back &&
    origin &&
    origin.sequence === history.state?.sequence &&
    origin.index < history.state?.index &&
    /^\/(?![/\\])/.test(origin.url)
  ) {
    back.href = origin.url;
    back.hidden = false;
    back.addEventListener(
      "click",
      (event) => {
        if (
          event.button ||
          event.altKey ||
          event.ctrlKey ||
          event.metaKey ||
          event.shiftKey
        )
          return;
        event.preventDefault();
        history.go(origin.index - history.state.index);
      },
      { signal },
    );
  }
  const saved = view ?? translated;
  if (saved) {
    for (const id of saved.open) {
      const el = document.getElementById(id);
      if (el instanceof HTMLDetailsElement) el.open = true;
    }
    if (view?.focus !== undefined)
      focusables()[view.focus]?.focus({ preventScroll: true });
  }
  const article =
    document.querySelector<HTMLElement>("[data-article]")?.dataset.article;
  const resume =
    article &&
    new URL(location.href).searchParams.get("resume") === "1" &&
    document.querySelector(".via-panel[data-book]:not([hidden])")
      ? progress(article)
      : null;
  const hash = document.getElementById(location.hash.slice(1));
  function align() {
    if (saved?.mark) return jump(saved.mark);
    if (saved) {
      const rect =
        saved.anchor &&
        document.getElementById(saved.anchor)?.getBoundingClientRect();
      scrollTo({
        top:
          rect && saved.top !== undefined
            ? scrollY + rect.top - saved.top
            : saved.y,
        behavior: "instant",
      });
    } else if (hash?.dataset.switchTop)
      scrollBy({
        top: hash.getBoundingClientRect().top - Number(hash.dataset.switchTop),
        behavior: "instant",
      });
    else if (hash) hash.scrollIntoView({ block: "start", behavior: "instant" });
    else if (!location.hash && resume) jump(resume);
  }
  if (!saved && !hash && !resume) return;
  align();
  // Reflow can continue after the first paint (e.g. math fonts, deferred
  // figures). Stop correcting as soon as the reader takes control.
  const restore = new AbortController();
  const observer = new ResizeObserver(() => {
    if (!restore.signal.aborted) align();
  });
  const main = document.querySelector("main");
  if (main) observer.observe(main);
  const stop = () => restore.abort();
  const timeout = window.setTimeout(stop, 2200);
  signal.addEventListener("abort", stop, { once: true });
  restore.signal.addEventListener("abort", () => {
    clearTimeout(timeout);
    observer.disconnect();
  });
  for (const event of ["wheel", "pointerdown", "touchstart", "keydown"])
    window.addEventListener(event, stop, {
      once: true,
      signal: restore.signal,
      passive: true,
    });
  void document.fonts.ready.then(() =>
    requestAnimationFrame(() => {
      if (!restore.signal.aborted) align();
    }),
  );
}
