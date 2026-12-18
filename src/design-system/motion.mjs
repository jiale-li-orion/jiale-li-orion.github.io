// Per-track times are relative to the common transition. The curve applies
// between adjacent keys so the playhead crosses each key at its exact time.
export const roles = ["Cover", "Heading", "Entries"];
export const curves = ["Inherit", "Linear", "Bezier", "Spring"];
export function tracks(raw = "") {
  const fresh = () => ({
    start: 0,
    length: 100,
    curve: "Inherit",
    control: [0.2, 0.75, 0.25, 1],
    frequency: 11,
    decay: 7,
    keys: [
      [0, 0],
      [100, 100],
    ],
  });
  if (raw === "") return roles.map(fresh);
  const valid = (ok) => {
    if (!ok) throw Error("Invalid motion track");
  };
  const within = (v, min, max) => Number.isFinite(v) && v >= min && v <= max;
  valid(typeof raw === "string" && raw.length <= 4096);
  const data = JSON.parse(raw);
  valid(Array.isArray(data) && data.length === roles.length);
  for (const t of data) {
    valid(
      t &&
        Object.keys(t).length === 7 &&
        within(t.start, 0, 1200) &&
        within(t.length, 10, 250) &&
        curves.includes(t.curve),
    );
    valid(
      Array.isArray(t.control) &&
        t.control.length === 4 &&
        t.control.every((x, i) => (i % 2 ? within(x, -1, 2) : within(x, 0, 1))),
    );
    valid(within(t.frequency, 2, 24) && within(t.decay, 2, 16));
    valid(Array.isArray(t.keys) && t.keys.length >= 2 && t.keys.length <= 18);
    let prior = -1;
    for (const key of t.keys) {
      valid(
        Array.isArray(key) &&
          key.length === 2 &&
          within(key[0], 0, 100) &&
          key[0] > prior &&
          within(key[1], -30, 140),
      );
      prior = key[0];
    }
    valid(
      t.keys[0][0] === 0 &&
        t.keys[0][1] === 0 &&
        prior === 100 &&
        t.keys.at(-1)[1] === 100,
    );
  }
  return data;
}
function curve(t, inherit) {
  if (t.curve === "Inherit") return inherit;
  if (t.curve === "Bezier") return "cubic-bezier(" + t.control.join(",") + ")";
  if (t.curve === "Spring") {
    const points = Array.from({ length: 61 }, (_, i) => {
      const s = i / 60,
        f = t.frequency,
        d = t.decay;
      return i === 60
        ? 1
        : +(
            1 -
            Math.exp(-d * s) * (Math.cos(f * s) + (d / f) * Math.sin(f * s))
          ).toFixed(5);
    });
    if (
      globalThis.CSS?.supports("animation-timing-function", "linear(0,1)") ===
      false
    )
      return "cubic-bezier(.2,.9,.34,1.15)";
    return "linear(" + points.join(",") + ")";
  }
  return "linear";
}
export function clip(pose, t, v, inherit) {
  const { role, x = 0, y = v.distance, scale = 1, alpha = 0 } = pose;
  const timing = {
    delay: (role ? v.delay : 0) + t.start,
    duration: (v.duration * t.length) / 100,
    fill: "backwards",
    easing: "linear",
  };
  const easing = curve(t, inherit);
  const frames = t.keys.map(([at, percent]) => {
    const k = 1 - percent / 100;
    return {
      offset: at / 100,
      easing,
      transformOrigin: "0 0",
      transform:
        "translate(" +
        x * k +
        "px," +
        y * k +
        "px) scale(" +
        Math.max(0.01, 1 + (scale - 1) * k) +
        ")",
      opacity: Math.max(0, Math.min(1, 1 - (1 - alpha) * k)),
    };
  });
  return { timing, frames };
}
