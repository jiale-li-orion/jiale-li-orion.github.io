// Shared contract for export and live rendering. Only finite ranges, known fonts and opaque RGB.
export const ranges = {
  width: [1360, 1040, 1680, 10],
  gutter: [6, 3, 11, 0.5],
  split: [40, 32, 55, 0.5],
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
  texture: [100, 0, 100],
  etching: [91, 12, 100],
  lift: [7, 0, 18],
  angle: [16, 0, 35],
  reader: [20, 16, 26],
  spacing: [1.78, 1.45, 2.25, 0.01],
  measure: [704, 560, 800, 4],
  paragraphs: [1.14, 0.6, 2, 0.01],
  bioWidth: [760, 560, 980, 10],
  bioSize: [19, 16, 24],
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
  page: "#fafaf8",
  ink: "#17191e",
  blue: "#2249e6",
  dim: "#586070",
  line: "#d2d5d8",
  research: "#2648ce",
  engineering: "#e3e3db",
  writing: "#293444",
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
  serif: Object.keys(font),
  reading: [
    "Source Serif 4",
    ...Object.keys(font).filter((x) => x !== "Source Serif 4"),
  ],
  easing: Object.keys(ease),
  labels: ["On", "Off"],
};
export const defaults = Object.freeze({
  ...colors,
  ...Object.fromEntries(
    Object.entries({ ...ranges, ...options }).map(([k, [v]]) => [k, v]),
  ),
});
export function check(input) {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw Error("Invalid appearance");
  for (const [k, v] of Object.entries(input)) {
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
  const autoInk = (hex) => {
    const [r, g, b] = hex
      .slice(1)
      .match(/../g)
      .map((pair) => Number.parseInt(pair, 16) / 255)
      .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? "#17191e" : "#fafaf8";
  };
  const books = ["research", "engineering", "writing"]
    .filter((k) => a[k] !== defaults[k])
    .map(
      (k) =>
        ".book." +
        k +
        " .paper{background:" +
        a[k] +
        (a[k] !== defaults[k] ? ";color:" + autoInk(a[k]) : "") +
        "}",
    )
    .join("");
  if (!Object.keys(changes(a)).length) return ":root{}";
  return `:root{--page:${a.page};--ink:${a.ink};--blue:${a.blue};--dim:${a.dim};--line:${a.line};--serif:${font[a.serif]};--reading:${font[a.reading]};--reader:${a.reader}px;--spacing:${a.spacing}}
body{max-width:${a.width}px}${a.measure === defaults.measure ? "" : "body.article{--measure:" + a.measure + "px}"}
.bio{max-width:${a.bioWidth}px;font-size:${a.bioSize}px}
.prose{color:${a.prose}}.prose p{margin-bottom:${a.paragraphs}em}
.identity h1{font-weight:${a.weight};letter-spacing:${a.tracking / 1000}em}
.hero .identity p{line-height:${a.introLeading};max-width:${a.textWidth}em}
@media(min-width:1001px){body{width:${100 - a.gutter * 2}%}
.shelf{gap:${a.bookGap}%}
.identity h1{font-size:clamp(70px,${a.name}vw,120px)}
.hero .identity p{font-size:clamp(18px,${a.intro}vw,22px)}}
@media(min-width:801px){body:not(.article) header{min-height:${a.header}px}
.hero{${a.split === defaults.split ? "" : "grid-template-columns:" + a.split + "% minmax(0,1fr);"}${a.top === defaults.top ? "" : "padding-top:" + a.top + "vw;"}${a.bottom === defaults.bottom ? "" : "padding-bottom:" + a.bottom + "vw;"}}}
@media(max-width:570px){.hero{padding-top:${a.mobilePad}px}${a.mobileName === defaults.mobileName ? "" : '.identity h1,html[lang="zh-CN"] .identity h1{font-size:' + a.mobileName + "px}"}}
${books}.paper:after{opacity:${a.texture / 100}}.paper svg{opacity:${a.etching / 100}}
@media(hover:hover) and (min-width:1001px){.volume:hover .paper,.book:focus-visible .paper{transform:translateY(-${a.lift}px) rotateY(-${a.angle}deg) rotateZ(-1deg)}
.volume:hover .book:before,.book:focus-visible:before{transform:translateY(-${a.lift}px) rotate(-1deg)}}`;
}
export function changes(input) {
  return Object.fromEntries(
    Object.entries(check(input)).filter(([k, v]) => v !== defaults[k]),
  );
}
