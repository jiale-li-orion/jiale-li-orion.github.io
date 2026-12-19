import { flow } from "./particle-flow.mjs";
import { stroke } from "./horizon.js";
import { clamp, ease } from "./field-geometry.mjs";

// Use the same samples and clocks even while the GPU module loads.
export function canvasFields() {
  let layers, prior;
  const point = [0, 0, 0];
  return function drawing(g, frame, mark) {
    const { v, shapes, view, journey, volume } = frame;
    if (
      !layers ||
      v.density !== prior.density ||
      v.resolution !== prior.resolution
    )
      layers = shapes.map((s) => flow(v, s.side, true));
    prior = v;
    volume.clear();
    for (const layer of layers) {
      layer.advance(frame);
      volume.accumulate(view, layer, layer.lines);
    }
    volume.resolve(v);
    mark?.("field");
    for (let i = 0; i < 2; i++) {
      const layer = layers[i],
        { lines, particles, steps, rows } = layer;
      const ink = i ? v.machine : v.human;
      const paths = Array.from({ length: 12 }, () => new Path2D());
      for (let row = 0; row < rows; row++) {
        let prevX, prevY;
        for (let j = 0; j <= steps; j++) {
          const a = 4 * (row * (steps + 1) + j);
          const [x, y, z] = view.project(
            lines[a],
            lines[a + 1],
            lines[a + 2],
            point,
          );
          if (j && lines[a + 3] > 0.03) {
            const light =
              (0.48 + 1.04 * ease((z + 118) / 236)) *
              (0.22 + 0.78 * volume.at(x, y, z));
            const path =
              paths[clamp(Math.floor(lines[a + 3] * light * 9), 0, 11)];
            path.moveTo(prevX, prevY);
            path.lineTo(x, y);
          }
          prevX = x;
          prevY = y;
        }
      }
      g.strokeStyle = ink;
      g.lineWidth = 0.0075 * v.stroke;
      paths.forEach((path, j) => {
        g.globalAlpha = clamp(
          (j + 0.25) * 0.00082 * v.mesh * (v.material === "Ceramic" ? 0.4 : 1),
        );
        g.stroke(path);
      });
      g.fillStyle = ink;
      for (let a = 0; a < particles.length; a += 4) {
        const [x, y, z] = view.project(
          particles[a],
          particles[a + 1],
          particles[a + 2],
          point,
        );
        const near = ease((z + 118) / 236);
        g.globalAlpha = clamp(
          particles[a + 3] *
            v.mesh *
            0.01 *
            (0.52 + near) *
            (0.22 + 0.78 * volume.at(x, y, z)),
        );
        const r =
          (0.74 + particles[a + 3]) *
          (0.7 + 0.6 * near) *
          (1 + v.grain * 0.005);
        g.fillRect(x - r * 0.5, y - r * 0.5, r, r);
      }
    }
    for (const line of [journey.branch, journey.main]) {
      let prev;
      for (const { p, alpha, width } of line) {
        const [x, y, z] = view.project(...p);
        if (prev && alpha > 0.002) {
          g.beginPath();
          g.moveTo(...prev);
          g.lineTo(x, y);
          stroke(
            g,
            v.trail,
            ((1.32 + 0.55 * ease((z + 110) / 220)) * width * v.pathWidth) / 100,
            alpha * (0.23 + 0.77 * volume.at(x, y, z)),
          );
        }
        prev = [x, y];
      }
    }
    g.globalAlpha = 1;
    return (layers[0].particles.length + layers[1].particles.length) / 4;
  };
}
