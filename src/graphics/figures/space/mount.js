import { controlPoints } from "./trajectory.mjs";
import { appearance } from "../../../runtime/appearance.js";
import { observeFrames } from "../../../runtime/frames.js";
export default function mount(root, state, lang) {
  let spaceTime = state.time ?? 0;
  const cn = lang(false, true);
  const canvas = root.querySelector("canvas");
  const g = canvas.getContext("2d");
  if (!g) return;
  const { sin, cos, PI, abs } = Math,
    TAU = 2 * PI;
  let opt = appearance(),
    blue = opt.trail;
  let scene = null,
    loading = false,
    failed = false,
    alive = true,
    quality = 1,
    windowSize = 0,
    spent = 0;
  let metrics = { engine: "Canvas" },
    last = 0;
  function release() {
    scene?.dispose();
    scene = null;
    quality = 1;
    windowSize = spent = 0;
  }
  function renderer() {
    if (opt.renderer !== "Three" || loading || scene || failed) return;
    loading = true;
    import("./scene.js")
      .then(({ createScene }) => {
        if (alive && opt.renderer === "Three") scene = createScene(opt);
      })
      .catch(() => {
        failed = true;
      })
      .finally(() => {
        loading = false;
      });
  }
  let w,
    h,
    turn = 0,
    tilt = 0,
    target = 0,
    targetY = 0,
    drag = null;
  function dot(x, y, r, c) {
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fillStyle = c;
    g.fill();
  }
  function glow(x, y, r, alpha) {
    const grad = g.createRadialGradient(x, y, 1, x, y, r);
    grad.addColorStop(
      0,
      blue +
        Math.round(alpha * 255)
          .toString(16)
          .padStart(2, "0"),
    );
    grad.addColorStop(1, blue + "00");
    dot(x, y, r, grad);
  }
  function pen(c, width, opacity = 1) {
    g.strokeStyle = c;
    g.lineWidth = width;
    g.globalAlpha = opacity;
  }
  function oval(a, b, angle) {
    g.beginPath();
    g.ellipse(351, 226, a, b, angle, 0, TAU);
    g.stroke();
  }
  // Orthographic projection of a rotating surface. Depth determines the ink of each line.
  function shell(x, y, a, b, axis, s, t) {
    const c = s === 1 ? opt.machine : opt.human;
    const roll = s * 0.45 * t + turn * 1.45 + (opt.yaw * PI) / 180;
    const lean = s * 0.44 + 0.32 * sin(t * 0.71 + s * 2.3) + turn * 0.35;
    const l = sin(lean),
      k = cos(lean);
    const bank =
      0.32 * sin(t * 0.59 + s) + tilt * 0.43 + (opt.pitch * PI) / 180;
    const m = cos(bank),
      n = sin(bank);
    const phase = t * (s === 1 ? 1.05 : 0.81);
    const uCount = 88,
      vCount = 76;
    const points = [];
    g.save();
    g.translate(x, y);
    g.rotate(axis);
    for (let j = 0; j <= uCount; j++) {
      const u = (j / uCount - 0.5) * PI,
        cu = cos(u),
        su = sin(u),
        row = [];
      for (let i = 0; i < vCount; i++) {
        const v = (i * TAU) / vCount;
        const envelope =
          cu *
          (1 +
            (opt.curve / 100) * 0.077 * cu * sin(3 * v + u * 3 + phase) +
            (opt.curve / 100) * 0.045 * sin(2 * v - u * 2 - phase * 0.9));
        const p = v + roll + 0.75 * su + 0.28 * sin(phase - u * 3);
        const X = a * su,
          Y = b * (envelope * cos(p) + 0.128 * cu * sin(2 * u + phase)),
          Z = b * 0.96 * envelope * sin(p);
        const depth = X * l + Z * k;
        row.push([X * k - Z * l, Y * m - depth * n, Y * n + depth * m]);
      }
      points.push(row);
    }
    function drawFamily(count, steps, weight, point) {
      const groups = [new Path2D(), new Path2D(), new Path2D()];
      for (let i = 0; i < count; i++) {
        let prev = point(i, 0),
          group = -1;
        for (let j = 1; j <= steps; j++) {
          const p = point(i, j),
            z = p[2] > 34 ? 2 : p[2] < -20 ? 0 : 1,
            layer = groups[z];
          if (z !== group) {
            layer.moveTo(prev[0], prev[1]);
            group = z;
          }
          layer.lineTo(p[0], p[1]);
          prev = p;
        }
      }
      groups.forEach((p, i) => {
        pen(
          c,
          (weight * opt.stroke) / 100,
          Math.min(1, ([0.19, 0.42, 0.76][i] * opt.mesh) / 100),
        );
        g.stroke(p);
      });
    }
    drawFamily(38, uCount, 0.86, (i, j) => points[j][i * 2]);
    drawFamily(29, vCount, 0.68, (i, j) => points[2 + 3 * i][j % vCount]);
    g.globalAlpha = 1;
    for (let z = 0; z < 13; z++) {
      const row = points[7 + ((z * 17) % 74)],
        v = (z * 27 + phase * 5) % vCount,
        i = Math.floor(v),
        frac = v - i;
      const a = row[i],
        b = row[(i + 1) % vCount];
      if (a[2] > 0)
        dot(
          a[0] * (1 - frac) + b[0] * frac,
          a[1] * (1 - frac) + b[1] * frac,
          1.45,
          c,
        );
    }
    g.restore();
  }
  function paint(t) {
    const shift = turn * 12,
      raise = tilt * 10;
    g.setTransform(canvas.width / 700, 0, 0, canvas.height / 460, 0, 0);
    g.clearRect(0, 0, 700, 460);
    g.translate(350, 230);
    g.scale(opt.zoom / 100, opt.zoom / 100);
    g.translate(-350, -230);
    g.lineJoin = "round";
    g.lineCap = "round";
    const axis = -0.25 + 0.035 * sin(t * 0.37) + 0.02 * tilt;
    g.setLineDash([4, 5]);
    pen("#8795a8", 1, Math.min(1, (0.75 * opt.orbit) / 100));
    oval(312, 188, axis);
    g.setLineDash([1.4, 4.6]);
    pen("#93a2c4", 0.7, (0.51 * opt.orbit) / 100);
    oval(312, 61 + 30 * sin(t * 0.38), axis);
    for (let j = 0; j < 3; j++)
      oval(
        Math.max(0.1, 312 * abs(sin(t * 0.12 + turn * 0.48 + 1.047 * j))),
        188,
        axis,
      );
    g.setLineDash([]);
    g.globalAlpha = 1;
    for (let i = 0; i < opt.dust; i++) {
      const p = i * 2.391 + t * 0.043,
        r = Math.sqrt(((i * 71) % (opt.dust + 2)) / (opt.dust + 2));
      const x = 351 + r * (288 * cos(p) + 45 * sin(p)),
        y = 226 + r * (-72 * cos(p) + 177 * sin(p));
      dot(x, y, i % 13 === 0 ? 1.35 : 0.69, i % 3 ? "#627fa867" : "#2448f279");
    }
    renderer();
    if (scene) {
      try {
        metrics = scene.draw(
          g,
          t,
          opt,
          turn,
          tilt,
          root.dataset.editPlane === "true",
          root.profileEnabled,
          opt.quality === "Fixed" ? 1 : quality,
        );
      } catch {
        release();
        failed = true;
      }
    }
    if (!scene) {
      metrics = {
        engine: failed
          ? "Canvas · fallback"
          : loading
            ? "Loading 3D"
            : "Canvas",
        width: canvas.width,
        height: canvas.height,
      };
      shell(
        256 - opt.spread + 8 * sin(t * 0.62) + shift,
        243 + 9 * cos(t * 0.74) - raise,
        158,
        102,
        0.44 + 0.12 * cos(0.63 * t) + 0.1 * turn,
        -1,
        t,
      );
      shell(
        415 + opt.spread + 9 * cos(0.65 * t) - shift,
        230 + 10 * sin(t * 0.61) + raise,
        190,
        99,
        -0.54 + 0.115 * sin(0.6 * t) - 0.1 * turn,
        1,
        t,
      );
      // A new arc overtakes the older one before its predecessor disappears.
      const clock = t / opt.arc + 0.77,
        epoch = Math.floor(clock),
        now = clock - epoch;
      function arc(id, age) {
        const [p0, p1, p2, [endX, endY]] = controlPoints(opt, id, shift, raise);
        const point = (u) => {
          const v = 1 - u;
          return [
            v * v * v * p0[0] +
              3 * v * v * u * p1[0] +
              3 * v * u * u * p2[0] +
              u * u * u * endX,
            v * v * v * p0[1] +
              3 * v * v * u * p1[1] +
              3 * v * u * u * p2[1] +
              u * u * u * endY,
          ];
        };
        const progress = Math.min(1, age / 1.05),
          u = progress * (2 - progress),
          opacity =
            Math.min(1, age * 5) *
            Math.max(0, Math.min(1, 1 - (age - 1) * 1.15));
        if (opacity <= 0.001) return;
        g.save();
        const path = (from, to, weight, alpha) => {
          g.beginPath();
          for (let i = 0; i <= 72; i++)
            g.lineTo(...point(from + ((to - from) * i) / 72));
          pen(blue, (weight * opt.pathWidth) / 100, alpha * opacity);
          g.stroke();
        };
        path(0, u, 1.6, 0.92);
        path(Math.max(0, u - opt.tail / 100), u, 2.5, 0.72);
        g.globalAlpha = opacity;
        for (let i = 1; i <= 6; i++) {
          if (u < i * 0.14) continue;
          const P = point(i * 0.14);
          dot(...P, 3.5, opt.page);
          dot(...P, 2.45, blue);
        }
        const [x, y] = point(u);
        glow(x, y, 21 + 4 * sin(2.4 * t), opt.light / 100);
        dot(x, y, 5.1, blue);
        dot(x - 1.2, y - 1.3, 1, "#dce5ff");
        if (age > 1 && age < 1.58) {
          const f = (age - 1) / 0.58;
          pen(blue, 1, opacity * (1 - f) * 0.5);
          g.beginPath();
          g.arc(x, y, 6 + f * 19, 0, TAU);
          g.stroke();
        }
        g.restore();
      }
      arc(epoch - 1, now + 1);
      arc(epoch, now);
    }
    function label(text, x, y, X, Y, left) {
      g.font = (cn ? "" : "italic ") + (w < 480 ? 22 : 17) + "px Text,serif";
      g.textAlign = left ? "start" : "end";
      g.lineWidth = 5;
      g.strokeStyle = opt.page;
      g.strokeText(text, x, y);
      g.fillStyle = opt.ink;
      g.fillText(text, x, y);
      pen("#53647d", 0.75, 0.76);
      g.beginPath();
      g.moveTo(x, y + 7);
      g.lineTo(x + (left ? 1 : -1) * g.measureText(text).width * 0.69, y + 7);
      g.lineTo(X, Y);
      g.stroke();
      g.globalAlpha = 1;
      dot(X, Y, 2, "#334056");
    }
    if (opt.labels === "Off") return;
    label(
      lang("Human intelligence", "人类智能"),
      40,
      91,
      190 + shift,
      201 - raise,
      true,
    );
    label(
      lang("Contemporary AI", "现有人工智能"),
      662,
      340,
      486 - shift,
      273 + raise,
      false,
    );
  }
  const { wake, stop } = observeFrames(
    canvas,
    (delta, slow) => {
      spaceTime += opt.speed * delta * (slow ? 0.00016 : 0.001);
      turn += (target - turn) * opt.damping;
      tilt += (targetY - tilt) * opt.damping * 0.96;
      if (!drag) {
        target *= 0.994;
        targetY *= 0.985;
      }
      if (Number.isFinite(root.currentTime)) {
        spaceTime = root.currentTime;
        turn = tilt = target = targetY = 0;
      }
      if (!canvas.width || !canvas.height) return;
      const now = performance.now();
      paint(spaceTime);
      const cost = performance.now() - now,
        interval = now - last;
      if (scene && !slow && opt.quality === "Adaptive" && interval < 300) {
        spent += Math.max(cost, interval * 0.73);
        if (++windowSize >= 45) {
          const ratio = ((spent / windowSize) * opt.fps) / 1000;
          quality =
            ratio > 1.12
              ? Math.max(0.6, quality - 0.1)
              : ratio < 0.82
                ? Math.min(1, quality + 0.05)
                : quality;
          windowSize = spent = 0;
        }
      }
      const stats = (root.renderStats ??= { history: [] });
      if (stats.engine !== metrics.engine) stats.history.length = 0;
      Object.assign(stats, metrics, {
        cpu: cost,
        time: now,
        engine: metrics.engine,
      });
      if (!scene)
        Object.assign(stats, {
          gpu: null,
          calls: null,
          vertices: null,
          triangles: null,
          textureBytes: null,
          samples: null,
          quality: null,
          textures: null,
        });
      if (last && interval > 0 && interval < 500) {
        stats.history.push(interval);
        if (stats.history.length > 180) stats.history.shift();
      }
      last = now;
    },
    () => 1000 / opt.fps - 0.85,
  );
  function resizeCanvas() {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    const d = Math.min(devicePixelRatio || 1, opt.dpr);
    canvas.width = Math.round(w * d);
    canvas.height = Math.round(h * d);
    wake();
  }
  const resize = new ResizeObserver(resizeCanvas);
  resize.observe(canvas);
  const update = () => {
    const prior = opt;
    opt = appearance();
    blue = opt.trail;
    if (prior.renderer !== opt.renderer || prior.sampling !== opt.sampling) {
      release();
      failed = false;
    }
    if (opt.dpr !== prior.dpr) resizeCanvas();
  };
  document.addEventListener("orion:appearance", update);
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, a: turn, b: tilt };
  };
  canvas.onpointermove = (e) => {
    if (drag) {
      target = Math.max(
        -1.65,
        Math.min(1.65, drag.a + ((e.clientX - drag.x) * 4) / w),
      );
      targetY = Math.max(
        -1,
        Math.min(1, drag.b + ((e.clientY - drag.y) * 3) / h),
      );
    } else if (e.pointerType === "mouse") {
      const r = canvas.getBoundingClientRect();
      target = ((e.clientX - r.left) / w - 0.5) * 0.66 * opt.tilt;
      targetY = ((e.clientY - r.top) / h - 0.5) * 0.51 * opt.tilt;
    }
  };
  canvas.onpointerup = canvas.onpointercancel = () => {
    drag = null;
  };
  canvas.onkeydown = (e) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      target = Math.max(
        -1.6,
        Math.min(1.6, target + (e.key === "ArrowLeft" ? -0.35 : 0.35)),
      );
    }
  };
  return () => {
    alive = false;
    release();
    delete root.renderStats;
    state.time = spaceTime;
    document.removeEventListener("orion:appearance", update);
    resize.disconnect();
    stop();
  };
}
