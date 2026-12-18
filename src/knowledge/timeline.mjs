import { newest } from "../content-engine/chronology.mjs";

export function visibleTimeline(events, items) {
  const visible = new Set(items.map((a) => a.path));
  return events.filter((e) => !e.path || visible.has(e.path)).sort(newest);
}
