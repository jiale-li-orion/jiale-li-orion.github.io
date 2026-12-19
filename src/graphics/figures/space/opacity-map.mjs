import { clamp, mix } from "./field-geometry.mjs";

// A small deep opacity map shared by the two renderers. Each texel
// stores transmission to four eye-space depths, back to front. A binary
// z-buffer would turn thousands of transparent crossing hairs into fences.
export const cols = 100,
  rows = 66;
export function transmission() {
  const point = [0, 0, 0];
  const density = new Float32Array(cols * rows * 4);
  const data = new Uint8Array(density.length);
  const add = (i, amount, a, b, c, d) => {
    density[i] += amount * a;
    density[i + 1] += amount * b;
    density[i + 2] += amount * c;
    density[i + 3] += amount * d;
  };
  // Use alternate strand samples, weighted for the length of each step.
  // Reading both time slices here keeps the map locked to the GPU field.
  function accumulate(view, grid, first, second = first, f = 0) {
    const { steps, rows: count } = grid;
    const stride = (steps + 1) * 4;
    const weight = 119 / steps;
    for (let row = 0; row < count; row++) {
      for (let j = row % 2; j <= steps; j += 2) {
        const i = row * stride + 4 * j;
        const ink = mix(first[i + 3], second[i + 3], f) * weight;
        if (ink < 0.02) continue;
        const [x, y, z] = view.project(
          mix(first[i], second[i], f),
          mix(first[i + 1], second[i + 1], f),
          mix(first[i + 2], second[i + 2], f),
          point,
        );
        const u = (x * cols) / 700 - 0.5,
          v = (y * rows) / 460 - 0.5;
        if (u < 0 || v < 0 || u >= cols - 1 || v >= rows - 1) continue;
        const l = Math.floor(u),
          k = Math.floor(v),
          p = (k * cols + l) * 4;
        const dx = u - l,
          dy = v - k;
        // Spread the front of each sheet over one depth interval to
        // keep it from cutting into itself or flickering on rotation.
        const depth = z / 90;
        const a = clamp(depth + 1.5),
          b = clamp(depth + 0.5),
          c = clamp(depth - 0.5),
          d = clamp(depth - 1.5);
        add(p, ink * (1 - dx) * (1 - dy), a, b, c, d);
        add(p + 4, ink * dx * (1 - dy), a, b, c, d);
        add(p + 4 * cols, ink * (1 - dx) * dy, a, b, c, d);
        add(p + 4 * cols + 4, ink * dx * dy, a, b, c, d);
      }
    }
  }
  function resolve(v) {
    const opacity = ((0.135 * v.mesh) / 100) * Math.min(1, v.depth / 70);
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.round(255 / (1 + opacity * density[i]));
    }
  }
  // Match the GPU's bilinear filtering, including the half-texel offset.
  const sample = (p, dz) => mix(data[p], data[p + 1], dz);
  function at(x, y, z) {
    const u = clamp((x * cols) / 700 - 0.5, 0, cols - 1.001);
    const v = clamp((y * rows) / 460 - 0.5, 0, rows - 1.001);
    const depth = clamp(z / 90 + 1.5, 0, 3);
    const l = Math.floor(u),
      k = Math.floor(v),
      slice = Math.min(2, Math.floor(depth));
    const i = (k * cols + l) * 4 + slice;
    const dx = u - l,
      dy = v - k,
      dz = depth - slice;
    return (
      mix(
        mix(sample(i, dz), sample(i + 4, dz), dx),
        mix(sample(i + cols * 4, dz), sample(i + cols * 4 + 4, dz), dx),
        dy,
      ) / 255
    );
  }
  return { data, clear: () => density.fill(0), accumulate, resolve, at };
}
