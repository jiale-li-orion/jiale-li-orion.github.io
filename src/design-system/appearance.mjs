import { tracks } from "./motion.mjs";
// Shared contract for export and live rendering. Only finite ranges, known fonts and opaque RGB.
export const ranges = {
  depth: [105, 0, 240],
  focal: [1000, 620, 1600, 10],
  density: [32, 10, 68],
  grain: [12, 0, 80],
  ratioA: [1, 0.55, 1.45, 0.05],
  ratioB: [1, 0.55, 1.45, 0.05],
  resolution: [88, 32, 160, 8],
  drift: [15, 0, 24],
  spine: [7, 3, 12],
  openAngle: [111, 95, 145],
  openMs: [435, 120, 850, 5],
  tocWidth: [14, 11, 17],
  codeSize: [14, 11, 19],
  asideSize: [15, 12, 18],
  outlineGap: [44, 16, 72],
  zhSpacing: [0.16, 0, 0.4, 0.01],
  optical: [0, 0, 72],
  width: [1240, 1040, 1680, 10],
  gutter: [6, 3, 11, 0.5],
  split: [55, 32, 55, 0.5],
  header: [80, 60, 112],
  top: [3.5, 1, 8, 0.1],
  bottom: [4, 1, 9, 0.1],
  name: [7.4, 4.5, 9, 0.1],
  weight: [430, 300, 740, 10],
  tracking: [-61, -80, 10],
  intro: [1.4, 1.1, 2, 0.05],
  introLeading: [1.52, 1.2, 2, 0.02],
  textWidth: [21, 15, 33],
  mobileName: [54, 36, 68],
  mobilePad: [20, 6, 60],
  bookGap: [4, 2, 7, 0.25],
  lift: [7, 0, 18],
  angle: [16, 0, 35],
  reader: [20, 16, 26],
  spacing: [1.78, 1.45, 2.25, 0.01],
  measure: [704, 560, 800, 4],
  paragraphs: [1.14, 0.6, 2, 0.01],
  bioWidth: [760, 560, 980, 10],
  bioSize: [19, 16, 24],
  hoverDelay: [185, 0, 700, 5],
  eventGap: [27, 12, 76],
  eventTitle: [27, 19, 38],
  eventDate: [12, 10, 18],
  volumeWidth: [1100, 880, 1280, 10],
  entryGap: [46, 18, 88],
  summarySize: [17, 14, 22],
  entryTitle: [2.58, 1.8, 3.5, 0.02],
  headingWeight: [445, 300, 700, 5],
  subheadWeight: [480, 300, 700, 5],
  subheadSpace: [1.76, 1, 3, 0.02],
  duration: [445, 120, 1200, 5],
  delay: [60, 0, 420, 5],
  distance: [11, 0, 40],
  zoom: [100, 70, 108],
  yaw: [0, -90, 90],
  pitch: [0, -45, 45],
  spread: [0, -60, 60],
  curve: [100, 0, 200],
  mesh: [100, 30, 170],
  stroke: [100, 35, 170],
  dust: [125, 0, 240, 5],
  orbit: [100, 0, 150],
  speed: [1, 0.1, 2.5, 0.05],
  arc: [5.5, 2, 14, 0.1],
  tail: [13, 1, 60],
  pathWidth: [100, 35, 200],
  light: [36, 0, 90],
  endX: [507, 380, 615],
  endY: [62, 30, 180],
  bendX: [310, 120, 520],
  bendY: [288, 100, 420],
  exitX: [-50, -240, 90],
  exitY: [159, 30, 360],
  damping: [0.115, 0.025, 0.28, 0.005],
  tilt: [1, 0, 2, 0.05],
  dpr: [2, 1, 3, 0.25],
  fps: [60, 24, 60],
};
export const colors = {
  page: "#fcfaf7",
  ink: "#171717",
  blue: "#243df0",
  dim: "#625f5c",
  line: "#d2d5d8",
  human: "#475971",
  machine: "#234af2",
  trail: "#1e46ed",
  prose: "#23252c",
};
const font = {
  Newsreader: 'Text, "Noto Serif CJK SC", "Songti SC", SimSun, serif',
  "Source Serif 4": 'Source, "Noto Serif CJK SC", "Songti SC", SimSun, serif',
  Inter: "Ui, system-ui, sans-serif",
  Georgia: 'Georgia,"Songti SC",SimSun,serif',
  "Times New Roman": '"Times New Roman",SimSun,serif',
  Mono: "Mono,monospace",
};
export const ease = {
  Smooth: "cubic-bezier(.19,.77,.27,1)",
  Gentle: "cubic-bezier(.4,0,.25,1)",
  Swift: "cubic-bezier(.15,.9,.2,1)",
  Linear: "linear",
};
export const options = {
  renderer: ["Three", "Canvas"],
  surfaceA: ["Fold", "Wave", "Ring"],
  surfaceB: ["Wave", "Fold", "Ring"],
  material: ["Engraving", "Ceramic", "Wire", "Silk"],
  camera: ["Perspective", "Orthographic"],
  sampling: ["MSAA", "Native"],
  quality: ["Adaptive", "Fixed"],
  serif: Object.keys(font),
  reading: [
    "Source Serif 4",
    ...Object.keys(font).filter((x) => x !== "Source Serif 4"),
  ],
  easing: Object.keys(ease),
  labels: ["On", "Off"],
};
export const defaults = Object.freeze({
  trackData: "",
  ...colors,
  ...Object.fromEntries(
    Object.entries({ ...ranges, ...options }).map(([k, [v]]) => [k, v]),
  ),
});
export function check(input) {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw Error("Invalid appearance");
  for (const [k, v] of Object.entries(input)) {
    if (k === "trackData") {
      tracks(v);
      if (typeof v !== "string") throw Error("Invalid motion");
      continue;
    }
    if (!Object.hasOwn(defaults, k)) throw Error("Unknown property: " + k);
    if (
      Object.hasOwn(colors, k)
        ? typeof v !== "string" || !/^#[0-9a-f]{6}$/i.test(v)
        : Object.hasOwn(options, k)
          ? !options[k].includes(v)
          : !Number.isFinite(v) || v < ranges[k][1] || v > ranges[k][2]
    )
      throw Error("Invalid property: " + k);
  }
  return { ...defaults, ...input };
}
export function styleSheet(input) {
  const a = check(input);
  // A motion-only edit must not override responsive layout or typography.
  // Shared values only. Each component owns its selectors and breakpoints.
  const tokens = {
    "front-column": a.split + "%",
    "front-top": a.top + "vw",
    "front-bottom": a.bottom + "vw",
    "lead-size": a.name * 0.55 + "vw",
    "lead-tracking": a.tracking / 1000 + "em",
    "lead-weight": a.weight,
    "intro-size": a.intro + "vw",
    "intro-lines": a.introLeading,
    "intro-width": a.textWidth + "em",
    "phone-title": a.mobileName + "px",
    "phone-pad": a.mobilePad + "px",
    "shelf-gap": a.bookGap + "%",
    "summary-size": a.summarySize + "px",
    "book-depth": a.spine + "%",
    "open-angle": -a.openAngle + "deg",
    "open-ms": a.openMs + "ms",
    "book-lift": a.lift + "px",
    "book-angle": a.angle + "deg",
    "zh-spacing": a.zhSpacing,
  };
  const rules = [
    ":root{" +
      Object.entries(tokens)
        .map(([k, v]) => "--" + k + ":" + v)
        .join(";") +
      "}",
  ];
  const add = (key, selector, declaration, min) => {
    if (a[key] === defaults[key]) return;
    const css = selector + "{" + declaration + "}";
    rules.push(min ? "@media(" + min + "){" + css + "}" : css);
  };
  const px = (key, selector, prop, media) =>
    add(key, selector, prop + ":" + a[key] + "px", media);
  for (const key of ["page", "ink", "blue", "dim", "line", "spacing"])
    add(key, ":root", "--" + key + ":" + a[key]);
  for (const key of ["serif", "reading"])
    add(key, ":root", "--" + key + ":" + font[a[key]]);
  px("reader", ":root", "--base-reader");
  px("width", "body", "max-width");
  px("measure", "body.article", "--measure");
  px("bioWidth", ".bio", "max-width");
  px("bioSize", ".bio", "--bio-size");

  px("eventGap", ":root", "--event-gap");
  px("eventTitle", ":root", "--event-title");
  px("eventDate", ":root", "--event-date");
  px("volumeWidth", ".chapter", "max-width", "min-width:1001px");
  px("entryGap", ".leaves .leaf", "margin-bottom");

  add(
    "entryTitle",
    ".leaves .leaf h3",
    "font-size:clamp(24px," + a.entryTitle + "vw,49px)",
    "min-width:801px",
  );
  add("headingWeight", "article .lead h1", "font-weight:" + a.headingWeight);
  add("subheadWeight", "article .prose h2", "font-weight:" + a.subheadWeight);
  add(
    "subheadSpace",
    "article .prose h2:not(:first-child)",
    "margin-top:" + a.subheadSpace + "em",
  );
  add("prose", ".prose", "color:" + a.prose);
  add("paragraphs", ".prose p", "margin-bottom:" + a.paragraphs + "em");
  add("optical", ".identity h1", 'font-variation-settings:"opsz" ' + a.optical);
  const wide = "min-width:801px";
  add(
    "gutter",
    "body",
    "width:" + (100 - a.gutter * 2) + "%",
    "min-width:1001px",
  );
  px("header", "body:not(.article) header", "min-height", wide);
  px("tocWidth", "body.article .reading .toc [data-anchor]", "font-size");
  px("asideSize", "body.article .annotated .aside span", "font-size");
  px("codeSize", ".prose pre code,.prose code", "font-size");
  px("outlineGap", "body.article", "--gap", "min-width:1121px");
  return rules.join("\n");
}
export function changes(input) {
  return Object.fromEntries(
    Object.entries(check(input)).filter(([k, v]) => v !== defaults[k]),
  );
}
