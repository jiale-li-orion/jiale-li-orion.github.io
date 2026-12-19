import { appearance } from "../../../browser/appearance.js";
import { observeFrames } from "../../../browser/animation-frames.js";
import { bodies, camera, clamp } from "./field-geometry.mjs";
import { trace } from "./trace-paths.mjs";
import { foreground, horizon, reveal } from "./horizon.js";
import { transmission } from "./opacity-map.mjs";
import { createForecast } from "./forecast.js";
import { canvasFields } from "./canvas-renderer.js";

export default function mount(root, state, lang) {
  const front = root.querySelector("canvas"),
    back = document.createElement("canvas");
  const g = front.getContext("2d"),
    bg = back.getContext("2d");
  if (!g || !bg) return;
  back.className = "field-horizon";
  back.setAttribute("aria-hidden", "true");
  front.after(back);
  const words = {
    cn: lang(false, true),
    text: [
      lang("Human intelligence", "人类智能"),
      lang("Contemporary AI", "现有人工智能"),
    ],
  };
  let v = appearance(),
    time = state.time ?? 0,
    width = 0;
  let scene = null,
    loading = false,
    failed = false,
    alive = true,
    held = null;
  let quality = 1,
    samples = 0,
    spent = 0,
    adaptiveAfter = 0,
    last = 0;
  const forecast = createForecast(),
    sample = trace(),
    drawing = canvasFields(),
    volume = transmission();
  const pointer = { x: 350, y: 230, gain: 0 };
  let focus = 0,
    turn = 0,
    tilt = 0,
    target = 0,
    targetY = 0,
    drag = null,
    vx = 0,
    vy = 0,
    coast = 0;
  function release() {
    scene?.dispose();
    scene = null;
    quality = 1;
    samples = spent = 0;
  }
  function renderer() {
    if (v.renderer !== "Three" || scene || loading || failed) return;
    loading = true;
    import("./three-renderer.js")
      .then(({ createScene }) => {
        if (alive && v.renderer === "Three") scene = createScene(v);
      })
      .catch((error) => {
        console.warn("3D unavailable, using Canvas", error);
        failed = true;
      })
      .finally(() => {
        loading = false;
        held = null;
      });
  }
  function paint(flat, locked, mark) {
    renderer();
    const view = camera(v, time, turn, tilt, flat);
    const frame = {
      v,
      volume,
      forecast: locked || loading ? null : forecast,
      t: time,
      view,
      shapes: bodies(v, time),
      journey: sample(v, time, view, pointer, flat),
      pointer,
    };
    mark?.("geometry");
    for (const ctx of [g, bg]) {
      ctx.setTransform(front.width / 700, 0, 0, front.height / 460, 0, 0);
      ctx.clearRect(0, 0, 700, 460);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.globalAlpha = 1;
    }
    horizon(bg, frame);
    reveal(bg, frame);
    mark?.("backdrop");
    let stats;
    if (scene) {
      try {
        stats = scene.draw(
          front,
          frame,
          mark,
          locked || v.quality === "Fixed" ? 1 : quality,
        );
      } catch {
        release();
        failed = true;
      }
    }
    if (!scene) {
      const points = drawing(bg, frame, mark);
      stats = {
        engine: failed
          ? "Canvas · fallback"
          : loading
            ? "Loading 3D"
            : "Canvas",
        width: front.width,
        height: front.height,
        gpu: null,
        points,
        backend: "Canvas 2D",
        lines: null,
        calls: null,
        vertices: null,
        triangles: null,
        textureBytes: null,
        samples: null,
        quality: null,
        textures: null,
      };
    }
    mark?.("draw");
    foreground(g, frame, words, width);
    return stats;
  }
  function evolve(delta, slow, locked) {
    if (locked) {
      time = root.currentTime;
      turn =
        tilt =
        target =
        targetY =
        vx =
        vy =
        focus =
        pointer.gain =
        coast =
          0;
      return;
    }
    const ticks = delta * 0.06;
    time += delta * (slow ? 0.00016 : 0.001) * v.speed;
    if (!drag) {
      if (coast > 0) {
        const decay = Math.exp(-0.15 * ticks);
        target = clamp(target + (vx * (1 - decay)) / 0.15, -1.45, 1.45);
        targetY = clamp(targetY + (vy * (1 - decay)) / 0.15, -0.87, 0.87);
        vx *= decay;
        vy *= decay;
        coast -= delta;
      } else if (!focus) {
        target *= Math.exp(-0.012 * ticks);
        targetY *= Math.exp(-0.017 * ticks);
      }
    }
    const smoothing = 1 - (1 - v.damping) ** (ticks * (drag ? 1.62 : 1));
    turn += (target - turn) * smoothing;
    tilt += (targetY - tilt) * smoothing;
    pointer.gain += (focus - pointer.gain) * (1 - Math.exp(-0.102 * ticks));
  }
  const { wake, stop } = observeFrames(
    front,
    (delta, slow) => {
      const flat = root.dataset.editPlane === "true";
      const locked = Number.isFinite(root.currentTime);
      const probe = root.frameProbe;
      probe?.begin();
      evolve(delta, slow, locked);
      if (!front.width || !front.height) return;
      // The editor can hold, scrub or compare exact times. A held frame is
      // already on screen. Do not submit it repeatedly or change its quality.
      if (locked && held?.time === time && held.flat === flat && !scene?.lost())
        return;
      held = locked ? { time, flat } : null;
      const now = performance.now();
      probe?.mark("motion", now);
      const metrics = paint(flat, locked, probe?.mark);
      const end = performance.now();
      probe?.finish(end, metrics.engine, v.fps, delta === 0);
      const stats = (root.renderStats ??= { history: [] });
      if (stats.engine !== metrics.engine || delta === 0) {
        stats.history.length = 0;
        last = 0;
        // Initial shader compilation, worker startup and tab resumption
        // do not predict the cost of sustained rendering.
        adaptiveAfter = end + 1000;
        samples = spent = 0;
      }
      const cost = end - now;
      const interval = now - last;
      if (
        scene &&
        !slow &&
        !locked &&
        v.quality === "Adaptive" &&
        now >= adaptiveAfter &&
        interval > 0 &&
        interval < 300
      ) {
        // Include missed compositor frames, not just synchronous CPU time.
        // Reduce render resolution before sacrificing trajectory samples.
        spent += Math.max(cost, interval * 0.86);
        if (++samples >= (quality === 1 ? 24 : 60)) {
          const ratio = ((spent / samples) * v.fps) / 1000;
          quality =
            ratio > 1.1
              ? Math.max(0.72, quality - 0.14)
              : ratio < 0.89
                ? Math.min(1, quality + 0.045)
                : quality;
          samples = spent = 0;
        }
      }
      Object.assign(stats, metrics, {
        cpu: cost,
        time: now,
        forecastHits: forecast.hits,
        forecastMisses: forecast.misses,
      });
      if (last && interval > 0 && interval < 500) {
        stats.history.push(interval);
        if (stats.history.length > 180) stats.history.shift();
      }
      last = now;
    },
    () => 1000 / v.fps,
  );
  function resize() {
    held = null;
    width = front.clientWidth;
    const d = Math.min(devicePixelRatio || 1, v.dpr);
    front.width = back.width = Math.round(width * d);
    front.height = back.height = Math.round(front.clientHeight * d);
    wake();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(front);
  function update() {
    const prior = v;
    v = appearance();
    held = null;
    if (
      prior.renderer !== v.renderer ||
      prior.sampling !== v.sampling ||
      prior.quality !== v.quality
    ) {
      release();
      failed = false;
    }
    if (prior.dpr !== v.dpr) resize();
  }
  document.addEventListener("orion:appearance", update);
  function locate(e) {
    const r = front.getBoundingClientRect();
    pointer.x = (700 * (e.clientX - r.left)) / r.width;
    pointer.y = (460 * (e.clientY - r.top)) / r.height;
  }
  front.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0 || e.defaultPrevented) return;
    front.setPointerCapture(e.pointerId);
    locate(e);
    drag = {
      x: pointer.x,
      y: pointer.y,
      turn,
      tilt,
      id: e.pointerId,
      stamp: e.timeStamp,
    };
    target = turn;
    targetY = tilt;
    coast = vx = vy = focus = 0;
  };
  front.onpointermove = (e) => {
    if (!e.isPrimary || e.defaultPrevented) return;
    locate(e);
    if (drag) {
      const x = clamp(drag.turn + (pointer.x - drag.x) * 0.0047, -1.45, 1.45);
      const y = clamp(drag.tilt + (pointer.y - drag.y) * 0.004, -0.87, 0.87);
      const elapsed = Math.max(8, e.timeStamp - drag.stamp);
      vx = clamp(0.55 * vx + (7.5 * (x - target)) / elapsed, -0.045, 0.045);
      vy = clamp(0.55 * vy + (7.5 * (y - targetY)) / elapsed, -0.04, 0.04);
      target = x;
      targetY = y;
      drag.stamp = e.timeStamp;
    } else if (e.pointerType === "mouse" && coast <= 0) {
      focus = Math.min(v.tilt, 1.4);
      target = (pointer.x / 700 - 0.5) * 0.54 * v.tilt;
      targetY = (pointer.y / 460 - 0.5) * 0.34 * v.tilt;
    }
  };
  front.onpointerleave = () => {
    focus = 0;
  };
  front.onpointerup =
    front.onpointercancel =
    front.onlostpointercapture =
      (e) => {
        if (!drag || drag.id !== e.pointerId) return;
        if (e.timeStamp - drag.stamp > 100 || e.type === "pointercancel")
          vx = vy = 0;
        drag = null;
        coast = 520;
        focus = 0;
      };
  front.onkeydown = (e) => {
    const d = {
      ArrowLeft: [-0.31, 0],
      ArrowRight: [0.31, 0],
      ArrowUp: [0, -0.22],
      ArrowDown: [0, 0.22],
    }[e.key];
    if (!d) return;
    e.preventDefault();
    coast = 720;
    vx = vy = 0;
    target = clamp(target + d[0], -1.45, 1.45);
    targetY = clamp(targetY + d[1], -0.87, 0.87);
  };
  return () => {
    alive = false;
    release();
    forecast.dispose();
    stop();
    observer.disconnect();
    back.remove();
    delete root.renderStats;
    state.time = time;
    front.onpointerdown =
      front.onpointermove =
      front.onpointerup =
      front.onpointercancel =
      front.onlostpointercapture =
      front.onpointerleave =
      front.onkeydown =
        null;
    document.removeEventListener("orion:appearance", update);
  };
}
