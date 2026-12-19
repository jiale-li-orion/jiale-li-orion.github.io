import { texture } from "./gl.js";
import { Group, OrthographicCamera, PerspectiveCamera } from "three";
import { createFields } from "./particle-shaders.js";
import { cols, rows } from "./opacity-map.mjs";
import { ribbons } from "./ribbon-mesh.js";

function timer(gl) {
  const ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
  let queries = [],
    last = null,
    started = false;
  return {
    begin() {
      if (!ext) return;
      if (gl.getParameter(ext.GPU_DISJOINT_EXT)) {
        queries.forEach((q) => gl.deleteQuery(q));
        queries = [];
        last = null;
        return;
      }
      while (
        queries.length &&
        gl.getQueryParameter(queries[0], gl.QUERY_RESULT_AVAILABLE)
      ) {
        const q = queries.shift();
        last = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
        gl.deleteQuery(q);
      }
      if (queries.length >= 4) return;
      const q = gl.createQuery();
      if (q) {
        gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
        queries.push(q);
        started = true;
      }
    },
    end() {
      if (started) {
        gl.endQuery(ext.TIME_ELAPSED_EXT);
        started = false;
      }
      return last;
    },
    dispose() {
      queries.forEach((q) => gl.deleteQuery(q));
    },
  };
}
export function createScene(o) {
  const canvas = document.createElement("canvas");
  // Multisampling is expensive on software rasterizers. Ask the browser
  // for accelerated MSAA first, then retry without it. Fixed honors
  // the explicit editor choice on every device.
  const msaa = o.sampling === "MSAA";
  const adaptive = msaa && o.quality === "Adaptive";
  const context = (antialias, accelerated) =>
    canvas.getContext("webgl2", {
      alpha: true,
      depth: false,
      antialias,
      premultipliedAlpha: true,
      failIfMajorPerformanceCaveat: accelerated,
    });
  const gl =
    context(msaa, adaptive) ?? (adaptive ? context(false, false) : null);
  if (!gl) throw Error("WebGL2 unavailable");
  try {
    return createPasses(canvas, gl);
  } catch (error) {
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    throw error;
  }
}
function createPasses(canvas, gl) {
  const gpu = timer(gl);
  const ortho = new OrthographicCamera(-350, 350, 230, -230, 1, 3000);
  const persp = new PerspectiveCamera(36, 700 / 460, 1, 3000);
  const world = new Group();
  // Eye-space group: the two cameras look down -Z without a rotation.
  const fields = createFields(gl);
  const path = ribbons(gl);
  const volumeMap = texture(gl, 0, false);
  const stats = {
    engine: "Three.js",
    backend: "WebGL2",
    gpu: null,
    textures: 5,
    samples: gl.getParameter(gl.SAMPLES),
  };
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(
    gl.SRC_ALPHA,
    gl.ONE_MINUS_SRC_ALPHA,
    gl.ONE,
    gl.ONE_MINUS_SRC_ALPHA,
  );
  canvas.setAttribute("aria-hidden", "true");
  canvas.className = "field-surface";
  return {
    lost: () => gl.isContextLost(),
    draw(front, frame, mark, quality) {
      if (gl.isContextLost()) throw Error("Lost WebGL context");
      const { v, view, journey } = frame;
      const width = Math.max(1, Math.round(front.width * quality));
      const height = Math.max(1, Math.round(front.height * quality));
      if (width !== canvas.width || height !== canvas.height) {
        canvas.width = width;
        canvas.height = height;
        gl.viewport(0, 0, width, height);
      }
      const cam = view.perspective ? persp : ortho;
      if (view.perspective)
        cam.fov = (Math.atan(230 / view.focal) * 360) / Math.PI;
      cam.zoom = view.zoom;
      cam.updateProjectionMatrix();
      world.rotation.set(view.pitch, view.yaw, 0, "YXZ");
      world.position.z = -view.focal;
      world.updateMatrix();
      frame.volume.clear();
      fields.update(frame);
      frame.volume.resolve(v);
      volumeMap.upload(cols, rows, frame.volume.data);
      path.update(frame);
      mark?.("field");
      if (mark) gpu.begin();
      try {
        gl.clear(gl.COLOR_BUFFER_BIT);
        fields.draw(frame, width, cam, world);
        path.draw(frame, width, cam, world);
      } finally {
        stats.gpu = mark ? gpu.end() : null;
      }
      if (!canvas.isConnected) front.after(canvas);
      const [a, b] = fields.layers;
      const points = a.points + b.points;
      return Object.assign(stats, {
        calls: 5,
        points,
        lines: a.lines + b.lines,
        vertices:
          a.vertices +
          b.vertices +
          points +
          2 * (journey.main.length + journey.branch.length),
        textureBytes: a.bytes + b.bytes + frame.volume.data.byteLength,
        triangles: path.triangles,
        width,
        height,
        quality,
      });
    },
    dispose() {
      canvas.remove();
      gpu.dispose();
      fields.dispose();
      path.dispose();
      volumeMap.dispose();
      if (!gl.isContextLost())
        gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
