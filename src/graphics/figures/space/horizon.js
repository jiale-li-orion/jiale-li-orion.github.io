import { tau, clamp, ease, shell } from "./field-geometry.mjs";
const { cos, sin, sqrt } = Math;
export function stroke(g, ink, width, alpha) {
  g.globalAlpha = clamp(alpha);
  g.strokeStyle = ink;
  g.lineWidth = width;
  g.stroke();
}
export function dot(g, x, y, r, ink, alpha = 1) {
  g.globalAlpha = clamp(alpha);
  g.fillStyle = ink;
  g.beginPath();
  g.arc(x, y, r, 0, tau);
  g.fill();
}
function mark(g, x, y, r, ink, alpha) {
  g.beginPath();
  g.moveTo(x - r, y);
  g.lineTo(x + r, y);
  g.moveTo(x, y - r);
  g.lineTo(x, y + r);
  stroke(g, ink, 0.85, alpha);
}
// A section of a much larger field. The dotted reference remains distinct
// from the sparse families of orbits crossing and leaving it.
export function horizon(g, { t, view, v }) {
  const { project } = view;
  const level = v.orbit / 100;
  const { rim, point } = shell(v, t, view);
  const at = (...p) => project(...point(...p));
  g.lineCap = "round";
  g.lineJoin = "round";
  g.beginPath();
  for (let i = 0; i <= 180; i++) {
    const [x, y] = project(...rim((tau * i) / 180));
    g.lineTo(x, y);
  }
  // A paper-thin wash on the far wall. Use the projected silhouette
  // so the tint never drifts out of the volume when the camera turns.
  const wash = g.createLinearGradient(290, 50, 394, 406);
  wash.addColorStop(0, v.machine + "02");
  wash.addColorStop(0.35, v.machine + "00");
  wash.addColorStop(0.75, v.machine + "04");
  wash.addColorStop(1, v.machine + "10");
  g.globalAlpha = clamp(level);
  g.fillStyle = wash;
  g.fill();
  g.setLineDash([3.1, 5.9]);
  stroke(g, v.human, 0.96, 0.4 * level);
  g.setLineDash([]);
  // A tilted section stays attached to the volume when the silhouette
  // shifts. The approaching arc is more legible than its far side.
  function section(a) {
    return at(cos(a), sin(a) * 0.76, sin(a) * 0.65);
  }
  for (let i = 0; i < 16; i++) {
    g.beginPath();
    for (let j = 0; j <= 10; j++) {
      const [x, y] = section(((i + j / 10) * tau) / 16);
      g.lineTo(x, y);
    }
    const z = section(((i + 0.5) * tau) / 16)[2];
    stroke(g, v.human, 0.77, level * (0.055 + 0.16 * ease((z + 105) / 245)));
  }
  for (let j = 0; j < 6; j++) {
    const a = (j * tau) / 6 + t * 0.023;
    const [x, y, z] = section(a);
    mark(g, x, y, 4.3, v.human, level * (0.2 + 0.29 * ease((z + 110) / 220)));
  }
  for (let i = 0; i < v.dust; i++) {
    const a = i * 2.399963 + t * 0.027,
      r = sqrt((((97 * i) % 241) + 0.5) / 241);
    const [x, y] = at(
      0.97 * r * cos(a),
      0.97 * r * sin(a),
      sqrt(1 - r * r) * sin(i + t * 0.04),
    );
    dot(
      g,
      x,
      y,
      i % 7 ? 0.63 : 1.1,
      i % 3 ? v.human : v.machine,
      0.17 + 0.095 * cos(i + t * 0.42),
    );
  }
  g.globalAlpha = 1;
}

// A fan of local trajectories unfolds at a fixed point in the unknown.
// The tip continues on its way while this small structure dissipates.
export function reveal(g, { v, t, view, journey }) {
  const { anchor, discovery: s } = journey;
  if (!anchor || s < 0.001) return;
  const direction = anchor[0] < 0 ? -1 : 1;
  const [X, Y, Z] = anchor;
  const [ox, oy] = view.project(X, Y, Z);
  for (let j = -8; j <= 8; j++) {
    g.beginPath();
    const phi = j * 0.087 + 0.77 + 0.16 * sin(t * 0.51);
    const span =
      (0.3 + 0.7 * s) *
      (57 + 15 * cos(0.36 * j + 0.47 * t) + 7 * sin(2.3 * j - 0.64 * t));
    let tipX = ox,
      tipY = oy;
    for (let i = 0; i <= 24; i++) {
      const u = i / 24,
        r = u * span;
      const theta =
        phi +
        0.49 * sin(3.1 * u + 0.47 * t + j * 0.07) +
        0.11 * u * sin(0.59 * j - 0.7 * t);
      const [x, y] = view.project(
        X + direction * r * cos(theta),
        Y + r * 0.71 * sin(theta),
        Z + r * sin(phi - 1) * 0.87,
      );
      g.lineTo(x, y);
      tipX = x;
      tipY = y;
    }
    const plume = g.createLinearGradient(ox, oy, tipX, tipY);
    plume.addColorStop(0, v.machine);
    plume.addColorStop(0.55, v.machine + "d0");
    plume.addColorStop(1, v.machine + "00");
    stroke(g, plume, 0.79, s * 0.48 * (1 - Math.abs(j) * 0.08));
    if (j % 3 === 0) dot(g, tipX, tipY, 0.85, v.machine, 0.44 * s);
  }
  g.globalAlpha = 1;
}

function labels(g, { shapes, view, v, journey }, words, width) {
  const size = width < 430 ? 24 : width < 570 ? 21 : 17;
  g.font = (words.cn ? "" : "italic ") + size + "px Text, Georgia, serif";
  g.textBaseline = "alphabetic";
  const [hx, hy] = view.project(...journey.head);
  for (let k = 0; k < 2; k++) {
    const name = words.text[k],
      len = g.measureText(name).width;
    const [ax, ay] = view.project(...shapes[k].center);
    const x = k ? 676 : 24,
      elbow = k ? x - len * 0.92 : x + len * 0.86;
    const headDistance = Math.max(0, k ? x - len - hx : hx - x - len);
    const bound = k
      ? Math.max(387, ay + size + 34, hy + size + 12 - headDistance)
      : Math.min(76, ay - size - 30, hy - size - 12 + headDistance);
    const y = clamp(bound, 31, 428);
    const ty = y + (k ? -size - 2 : 11);
    g.beginPath();
    g.moveTo(elbow, ty);
    g.lineTo(ax, ay);
    stroke(g, v.page, 2, 0.55);
    stroke(g, v.human, 0.8, 0.74);
    dot(g, ax, ay, 2.1, k ? v.machine : v.ink, 0.94);
    g.globalAlpha = 1;
    g.textAlign = k ? "right" : "left";
    g.lineWidth = 5;
    g.strokeStyle = v.page;
    g.strokeText(name, x, y);
    g.fillStyle = v.ink;
    g.fillText(name, x, y);
  }
}
export function foreground(g, frame, words, width) {
  const { view, v, journey, t } = frame;
  const [x, y, z] = view.project(...journey.head);
  const strength = 0.36 + 0.64 * frame.volume.at(x, y, z);
  if (journey.secondary) {
    const [a, b, d] = view.project(...journey.secondary);
    const alpha =
      ease(journey.fork * 6) * (0.36 + 0.64 * frame.volume.at(a, b, d));
    dot(g, a, b, 2.95, v.page, alpha);
    dot(g, a, b, 2.05, v.trail, alpha);
  }
  const intensity = v.light / 100;
  const r = 17 + journey.discovery * 12 + 1.7 * sin(t * 2.1);
  const gradient = g.createRadialGradient(x, y, 0, x, y, r);
  gradient.addColorStop(0, v.trail);
  gradient.addColorStop(1, v.trail + "00");
  dot(g, x, y, r, gradient, intensity * 0.34 * strength);
  dot(g, x, y, 4.4, v.page, strength);
  dot(g, x, y, 3.4, v.trail, strength);
  g.globalAlpha = 1;
  if (v.labels === "On") labels(g, frame, words, width);
}
