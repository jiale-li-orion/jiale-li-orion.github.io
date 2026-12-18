import * as T from "three";
import { swarmingField } from "./particle-shaders.js";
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
  const renderer = new T.WebGLRenderer({ canvas, context: gl, alpha: true });
  const gpu = timer(gl),
    scene = new T.Scene(),
    world = new T.Group();
  const ortho = new T.OrthographicCamera(-350, 350, 230, -230, 1, 3000),
    persp = new T.PerspectiveCamera(36, 700 / 460, 1, 3000);
  const volumeMap = new T.DataTexture(null, cols, rows);
  volumeMap.minFilter = volumeMap.magFilter = T.LinearFilter;
  const currents = [swarmingField(-1, volumeMap), swarmingField(1, volumeMap)];
  world.add(...currents.flatMap((m) => m.meshes));
  scene.add(world);
  const drawPath = ribbons(world, volumeMap);
  const stats = {
    engine: "Three.js",
    gpu: null,
    textures: 0,
    textureBytes: 0,
    samples: gl.getParameter(gl.SAMPLES),
  };
  let error = false;
  renderer.debug.onShaderError = (_, program, vs, fs) => {
    error = true;
    console.warn(
      "Space program:",
      gl.getProgramInfoLog(program),
      gl.getShaderInfoLog(vs),
      gl.getShaderInfoLog(fs),
    );
  };
  canvas.setAttribute("aria-hidden", "true");
  canvas.className = "field-surface";
  return {
    lost: () => gl.isContextLost(),
    draw(front, frame, profile, quality) {
      if (gl.isContextLost()) throw Error("Lost WebGL context");
      const { v, view, journey } = frame;
      const width = Math.max(1, Math.round(front.width * quality)),
        height = Math.max(1, Math.round(front.height * quality));
      if (width !== canvas.width || height !== canvas.height)
        renderer.setSize(width, height, false);
      const cam = view.perspective ? persp : ortho;
      cam.position.z = view.focal;
      if (view.perspective)
        cam.fov = (Math.atan(230 / view.focal) * 360) / Math.PI;
      cam.zoom = view.zoom;
      cam.updateProjectionMatrix();
      world.rotation.set(view.pitch, view.yaw, 0, "YXZ");
      frame.volume.clear();
      for (let i = 0; i < 2; i++) currents[i].update(frame, width);
      frame.volume.resolve(v);
      volumeMap.image.data = frame.volume.data;
      volumeMap.needsUpdate = true;
      drawPath(frame, width);
      if (profile) gpu.begin();
      renderer.render(scene, cam);
      stats.gpu = profile ? gpu.end() : null;
      if (error) throw Error("Shader compilation failed");
      if (!canvas.isConnected) front.after(canvas);
      const { calls, triangles, points, lines } = renderer.info.render;
      const vertices =
        2 * currents[0].vertices +
        points +
        2 * (journey.main.length + journey.branch.length);
      return Object.assign(stats, {
        calls,
        points,
        lines,
        textures: 5,
        textureBytes: 2 * currents[0].bytes + frame.volume.data.byteLength,
        vertices,
        triangles,
        width,
        height,
        quality,
      });
    },
    dispose() {
      canvas.remove();
      currents.forEach((c) => c.dispose());
      gpu.dispose();
      volumeMap.dispose();
      const geometries = new Set();
      world.traverse((m) => {
        if (m.geometry) geometries.add(m.geometry);
        m.material?.dispose();
      });
      geometries.forEach((g) => g.dispose());
      renderer.dispose();
      if (!gl.isContextLost()) renderer.forceContextLoss();
    },
  };
}
