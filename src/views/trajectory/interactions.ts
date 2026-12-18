import { mountStream } from "./stream.ts";

const storageKey = () =>
  "orion.trajectory." +
  document.body.dataset.space +
  "." +
  document.body.dataset.base;
function snapshot(name: string, value?: string) {
  try {
    const key = storageKey() + "." + name;
    if (value !== undefined) sessionStorage.setItem(key, value);
    return sessionStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}
const center = (element: Element) => element.getBoundingClientRect().top;
function highlight(
  root: HTMLElement,
  signal: AbortSignal,
  schedule: () => void,
) {
  const ideas = root.dataset.mode === "ideas";
  const nodes = Array.from(root.querySelectorAll<HTMLElement>("[data-node]"));
  const currentTab = ideas ? "ideas" : "life";
  const tab = document.querySelector<HTMLAnchorElement>(
    ".modes a:not([aria-current])",
  );
  const lang = document.querySelector<HTMLAnchorElement>("#lang");
  const events = Array.from(
    root.querySelectorAll<HTMLDetailsElement>(".event details"),
  );
  const saved = history.state?.trajectory;
  const firstOpen = events.find((el) => el.open);
  const defaultNode = ideas
    ? nodes[0]
    : firstOpen?.querySelector<HTMLElement>("[data-node]");
  const known = (id: string | undefined) => {
    if (!id) return null;
    const item = document.getElementById(id);
    return item && root.contains(item) ? item : null;
  };
  function syncContext(active: HTMLElement | null) {
    if (!tab) return;
    if (active?.dataset.node && (!ideas || active.dataset.life))
      tab.hash = active.id;
    else tab.hash = snapshot(ideas ? "life" : "ideas");
    if (lang && active) lang.hash = active.id;
  }
  function remember(id: string) {
    const expanded = events
      .filter((el) => el.open)
      .map((el) => el.closest(".event")?.id);
    snapshot(currentTab, id);
    history.replaceState(
      { ...history.state, trajectory: { id, expanded } },
      "",
      id ? "#" + id : location.pathname + location.search,
    );
  }
  function select(element: HTMLElement | null) {
    const selected = element?.closest<HTMLElement>(".event");
    const parent =
      element?.closest("details") ?? selected?.querySelector("details");
    if (parent) parent.open = true;
    const active = element?.dataset.node
      ? element
      : (selected?.querySelector<HTMLElement>("[data-node]") ?? null);
    for (const node of nodes) {
      node.toggleAttribute("data-active", node === active);
      const anchor = node.querySelector(".select-idea");
      if (node === active) anchor?.setAttribute("aria-current", "true");
      else anchor?.removeAttribute("aria-current");
    }
    syncContext(active);
    schedule();
    return active;
  }
  // Preserve the expansion set only on traversal. A direct URL has its own focus.
  if (Array.isArray(saved?.expanded)) {
    for (const panel of events)
      panel.open = saved.expanded.includes(panel.closest(".event")?.id);
  }
  root.dataset.ready = "true";
  const explicit = known(location.hash.slice(1));
  const start = explicit ?? known(saved?.id) ?? defaultNode ?? null;
  const node = select(start);
  const offset = snapshot("handoff").split("/");
  if (
    node &&
    offset[0] === currentTab &&
    offset[1] === node.id &&
    Number.isFinite(Number(offset[2]))
  ) {
    node.dataset.switchTop = offset[2];
  }
  snapshot("handoff", "");
  if (start) snapshot(currentTab, start.id);

  root.addEventListener(
    "click",
    (e) => {
      if (
        e.defaultPrevented ||
        e.button ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.altKey ||
        !(e.target instanceof Element)
      )
        return;
      const toggle = e.target.closest("summary");
      if (toggle) {
        const disclosure = toggle.closest("details");
        const event = toggle.closest<HTMLElement>(".event");
        if (!disclosure || !event) return;
        e.preventDefault();
        const before = center(toggle);
        disclosure.open = !disclosure.open;
        if (disclosure.open) select(event);
        else if (disclosure.querySelector("[data-active]")) select(null);
        remember(disclosure.open ? event.id : "");
        scrollBy({ top: center(toggle) - before, behavior: "instant" });
        schedule();
        return;
      }
      const a = e.target.closest<HTMLAnchorElement>("a");
      if (!a) return;
      if (a.matches(".follow-idea,.idea-life")) {
        const item = a.closest<HTMLElement>("[data-node]");
        if (item) {
          remember(item.id);
          snapshot(
            "handoff",
            [ideas ? "life" : "ideas", item.id, center(item)].join("/"),
          );
        }
        return;
      }
      if (!a.matches(".select-idea,.event h2 a,[data-edge]")) return;
      const target = known(a.hash.slice(1));
      if (!target) return;
      e.preventDefault();
      const before = center(target);
      select(target);
      remember(target.id);
      if (a.hasAttribute("data-edge")) {
        target
          .querySelector<HTMLElement>(".select-idea")
          ?.focus({ preventScroll: true });
        target.scrollIntoView({
          block: "center",
          behavior: matchMedia("(prefers-reduced-motion:reduce)").matches
            ? "instant"
            : "smooth",
        });
      } else scrollBy({ top: center(target) - before, behavior: "instant" });
    },
    { signal },
  );
  tab?.addEventListener(
    "click",
    (e) => {
      if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const target = known(tab.hash.slice(1));
      if (target && target.getClientRects().length) {
        remember(target.id);
        snapshot(
          "handoff",
          [ideas ? "life" : "ideas", target.id, center(target)].join("/"),
        );
      }
    },
    { signal },
  );
  window.addEventListener(
    "hashchange",
    () => {
      const item = known(location.hash.slice(1));
      if (item) select(item);
    },
    { signal },
  );
}

export function mountTrajectory(signal: AbortSignal) {
  const root = document.querySelector<HTMLElement>(
    "[data-home-path],.bio .thread",
  );
  if (!root) return;
  const schedule = mountStream(root, signal);
  if (schedule && root.dataset.mode) highlight(root, signal, schedule);
}
