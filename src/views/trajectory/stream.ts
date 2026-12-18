// The drawing is a projection of measured anchors. No text layout depends on it.
type Point = { x: number; y: number };
type Current = { a: Point; b: Point; c: Point; d: Point };
type Strokes = "life" | "idea" | "other" | "home" | "branch";
const fmt = (n: number) => Math.round(n * 10) / 10;
const path = ({ a, b, c, d }: Current) =>
  "M" +
  fmt(a.x) +
  " " +
  fmt(a.y) +
  "C" +
  fmt(b.x) +
  " " +
  fmt(b.y) +
  " " +
  fmt(c.x) +
  " " +
  fmt(c.y) +
  " " +
  fmt(d.x) +
  " " +
  fmt(d.y);
function streamLine(a: Point, d: Point, bend: number): Current {
  const h = d.y - a.y;
  return {
    a,
    b: { x: a.x + bend, y: a.y + 0.4 * h },
    c: { x: d.x + bend, y: d.y - 0.42 * h },
    d,
  };
}
function tracePoint({ a, b, c, d }: Current, t: number) {
  const w = 1 - t;
  return {
    x:
      w * w * w * a.x +
      3 * t * w * w * b.x +
      3 * t * t * w * c.x +
      t * t * t * d.x,
    y:
      w * w * w * a.y +
      3 * t * w * w * b.y +
      3 * t * t * w * c.y +
      t * t * t * d.y,
  };
}

function paint(root: HTMLElement, svg: SVGSVGElement) {
  const rect = svg.getBoundingClientRect(),
    w = rect.width,
    h = rect.height;
  if (!w || !h) return;
  const anchor = (el: Element) => {
    const r = el.getBoundingClientRect();
    return {
      x: r.left - rect.left + r.width / 2,
      y: r.top - rect.top + r.height / 2,
    };
  };
  const field = document.createDocumentFragment();
  const layer = (d: string, opacity: number, weight: number, hot = true) => {
    const line = document.createElementNS(svg.namespaceURI, "path");
    line.setAttribute("d", d);
    line.setAttribute("stroke", hot ? "currentColor" : "var(--muted)");
    line.setAttribute("opacity", String(opacity));
    line.setAttribute("stroke-width", String(weight));
    field.append(line);
    return line;
  };
  // Bundle the fine strands into one path per edge, with one moving tracer.
  let seed = 11;
  const sample = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const draw = (curve: Current, type: Strokes, radius: number) => {
    const active = type !== "other";
    const n =
      type === "branch" ? 1 : type === "home" ? 6 : type === "other" ? 9 : 21;
    const spread = radius * (n < 10 ? 0.32 : 1);
    const strands: string[] = [];
    for (let i = 0; i < n; i++) {
      const offset = (sample() - 0.5) * spread;
      const strand = {
        ...curve,
        b: { x: curve.b.x + offset, y: curve.b.y + spread * (sample() - 0.5) },
        c: { x: curve.c.x + spread * (sample() - 0.5), y: curve.c.y - offset },
      };
      strands.push(path(strand));
    }
    layer(
      strands.join(""),
      n === 1 ? 0.58 : 0.31,
      n === 1 ? 0.88 : 0.45,
      active,
    );
    if (n === 1) return;
    const line = layer(path(curve), active ? 0.85 : 0.5, 0.8, active);
    if (active) line.setAttribute("class", "pulse");
    const dust: string[] = [];
    for (
      let k = 0;
      k < Math.min(320, Math.abs(curve.d.y - curve.a.y) * 0.9);
      k++
    ) {
      const u = sample();
      const point = tracePoint(curve, u);
      const drift =
        radius * (0.15 + 0.64 * Math.sin(u * Math.PI)) * (sample() - 0.5);
      dust.push(
        "M" +
          fmt(point.x + drift) +
          " " +
          fmt(point.y + drift * (sample() - 0.5)) +
          "h.75",
      );
    }
    layer(dust.join(""), 0.47, 1, active);
  };
  const nodes = (selector: string) =>
    Array.from(root.querySelectorAll<HTMLElement>(selector)).filter(
      (el) => el.getClientRects().length,
    );
  const narrow = matchMedia("(max-width:760px)").matches;
  if (root.hasAttribute("data-home-path")) {
    const events = nodes(".home-point").map(anchor);
    let previous: Point = { x: w * 0.56, y: -Math.min(w * 0.33, 155) };
    const first = events[0];
    const end = first ?? { x: w * (narrow ? 0.75 : 0.18), y: h * 0.92 };
    draw(
      {
        a: previous,
        b: { x: w * 1.01, y: -w * 0.09 },
        c: { x: w * 1.08, y: end.y * 0.44 },
        d: { x: w * 0.89, y: end.y * 0.47 },
      },
      "home",
      w * 0.16,
    );
    draw(
      {
        a: { x: w * 0.89, y: end.y * 0.47 },
        b: { x: w * 0.7, y: end.y * 0.5 },
        c: { x: end.x + 0.08 * w, y: end.y * 0.46 },
        d: end,
      },
      "home",
      w * 0.06,
    );
    previous = end;
    events.slice(1).forEach((at, i) => {
      const span = at.y - previous.y;
      const amplitude = Math.min(span * 0.46, w * (narrow ? 0.175 : 0.28));
      const stroke = streamLine(previous, at, -amplitude);
      stroke.c.x = at.x + amplitude * (i === 0 ? -0.66 : 0.22);
      draw(stroke, "home", 0.19 * w);
      previous = at;
    });
    if (first)
      draw(
        streamLine(previous, { x: w * 0.07, y: h * 0.98 }, w * 0.015),
        "home",
        w * 0.1,
      );
  } else if (root.dataset.mode === "life") {
    const logo = document.querySelector(".masthead .symbol");
    let last = logo ? anchor(logo) : { x: w * 0.08, y: -40 };
    nodes(".event").forEach((el, i) => {
      const point = el.querySelector("h2 .stream-point");
      if (!point) return;
      const current = anchor(point);
      const title = el.querySelector("h2")?.getBoundingClientRect();
      if (title)
        layer(
          "M" +
            fmt(current.x) +
            " " +
            fmt(current.y) +
            "H" +
            fmt(title.left - rect.left - (narrow ? 8 : 18)),
          0.63,
          0.77,
          false,
        );
      const cx = (narrow ? 0.12 : 0.2) * w;
      if (i === 0)
        draw(
          {
            a: last,
            b: { x: last.x, y: last.y + 169 },
            c: { x: current.x - cx * 0.57, y: current.y - 25 },
            d: current,
          },
          "life",
          cx * 0.3,
        );
      else {
        const span = current.y - last.y;
        const width = Math.min(cx * 0.87, span * 0.48);
        const radius = narrow ? 0.58 * cx : 0.82 * width;
        if (span > 500) {
          const dip = { x: last.x - width, y: last.y + 0.3 * span };
          const curl = { x: last.x, y: last.y + 0.51 * span };
          draw(
            {
              a: last,
              b: { x: last.x, y: last.y + 0.13 * span },
              c: { x: dip.x - width * 0.27, y: dip.y - 0.1 * span },
              d: dip,
            },
            "life",
            radius,
          );
          draw(
            {
              a: dip,
              b: { x: dip.x + width * 0.27, y: dip.y + 0.1 * span },
              c: { x: curl.x + width * 0.16, y: curl.y - 0.16 * span },
              d: curl,
            },
            "life",
            radius * 0.68,
          );
          draw(
            {
              a: curl,
              b: { x: curl.x - width * 0.16, y: curl.y + 0.14 * span },
              c: { x: current.x - width * 1.46, y: current.y - 0.13 * span },
              d: current,
            },
            "life",
            radius,
          );
        } else {
          draw(streamLine(last, current, -width), "life", radius * 0.68);
        }
      }
      const expanded = el.querySelector("details[open]");
      let start = current;
      for (const child of expanded?.querySelectorAll<HTMLElement>(
        ".thought .stream-point",
      ) ?? []) {
        const at = anchor(child);
        const span = at.y - start.y;
        const drift = Math.min(cx * 0.18, span * 0.22);
        draw(
          {
            a: start,
            b: { x: start.x, y: start.y + span * 0.75 },
            c: { x: at.x + drift, y: at.y - span * 0.24 },
            d: at,
          },
          "branch",
          0,
        );
        start = at;
      }
      last = current;
    });
    draw(streamLine(last, { x: w * 0.05, y: h }, w * 0.03), "life", w * 0.075);
  } else {
    // Ideas draw only declared edges. Reachability never joins unrelated dates.
    const dots = new Map<string, Point>();
    const parents = new Map<string, string[]>(),
      children = new Map<string, string[]>();
    const focused =
      root.querySelector<HTMLElement>("[data-active]")?.dataset.node;
    for (const node of nodes(".thought")) {
      const id = node.dataset.node;
      const point = node.querySelector(".stream-point");
      if (!id || !point) continue;
      const at = anchor(point);
      dots.set(id, at);
      const incoming = node.dataset.parentIds?.split(" ").filter(Boolean) ?? [];
      parents.set(id, incoming);
      for (const from of incoming) {
        const successors = children.get(from) ?? [];
        successors.push(id);
        children.set(from, successors);
      }
      const heading = node.querySelector("h3")?.getBoundingClientRect();
      if (heading)
        layer(
          "M" +
            fmt(at.x) +
            " " +
            fmt(at.y) +
            "H" +
            fmt(heading.left - rect.left - (narrow ? 7 : 15)),
          0.7,
          0.8,
          id === focused,
        );
    }
    const selected = new Set<string>();
    for (const edges of [parents, children]) {
      const visited = new Set<string>(),
        todo = focused ? [focused] : [];
      while (todo.length) {
        const id = todo.pop();
        if (!id || visited.has(id)) continue;
        visited.add(id);
        selected.add(id);
        for (const next of edges.get(id) ?? []) todo.push(next);
      }
    }
    for (const [child, ids] of parents) {
      const a = dots.get(child);
      if (!a) continue;
      for (const parent of ids) {
        const d = dots.get(parent);
        if (!d) continue;
        const hot = selected.has(child) && selected.has(parent);
        const r = Math.min(
          Math.abs(a.y - d.y) * 0.52,
          w * (narrow ? 0.115 : 0.163),
        );
        draw(streamLine(a, d, -r), hot ? "idea" : "other", r * 0.61);
      }
    }
  }
  svg.replaceChildren(field);
}

export function mountStream(root: HTMLElement, signal: AbortSignal) {
  const svg = root.querySelector<SVGSVGElement>("svg.stream-canvas");
  if (!svg) return;
  let raf = 0;
  const schedule = () => {
    if (!raf && !signal.aborted)
      raf = requestAnimationFrame(() => {
        raf = 0;
        paint(root, svg);
      });
  };
  const sizes = new ResizeObserver(schedule);
  sizes.observe(root);
  root
    .querySelectorAll(".event,.thought,.moment")
    .forEach((el) => sizes.observe(el));
  const viewport = new IntersectionObserver((entries) => {
    svg.classList.toggle(
      "running",
      entries.some((row) => row.isIntersecting),
    );
  });
  const pause = () => svg.toggleAttribute("data-paused", document.hidden);
  pause();
  document.addEventListener("visibilitychange", pause, { signal });
  viewport.observe(svg);
  signal.addEventListener(
    "abort",
    () => {
      cancelAnimationFrame(raf);
      sizes.disconnect();
      viewport.disconnect();
    },
    { once: true },
  );
  schedule();
  return schedule;
}
