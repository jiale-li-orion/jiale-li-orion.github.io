import * as T from "three";
import { controlPoints } from "./trajectory.mjs";

// A UV grid is bent in the vertex stage. Screen-space derivatives keep hatch lines
// legible when the surface recedes or the device pixel ratio changes.
const vertex = `
uniform float time,signum,bend,form,aspect;
varying vec2 grid;
varying vec3 eye;
void main(){
 float v=uv.x*6.2831853,u=(uv.y-.5)*3.14159265;
 float c=cos(u),s=sin(u),phase=time*signum;
 float f=1.+bend*(.105*sin(3.*v+4.*u+phase)+.08*cos(2.*v-5.*u-phase*.8));
 float angle=v+.45*sin(phase*.65+u*2.)+.74*s;
 vec3 p=vec3(165.*s,100.*c*f*cos(angle),96.*c*f*sin(angle));
 if(form<.5)p.y+=bend*31.*sin(u*2.5+time*.47)*c;
 else if(form<1.5){
 p.y+=bend*30.*sin(4.*u-time*.5)*c;
 p.z+=bend*21.*cos(3.*u+phase);
 }else{
 float a=uv.y*6.2831853;
 float radius=99.+45.*cos(a)*f;
 p=vec3(1.18*radius*cos(v),.79*radius*sin(v),49.*sin(a)+bend*30.*sin(v*3.+phase));
 }
 p.y*=aspect;
 grid=uv;
 vec4 mv=modelViewMatrix*vec4(p,1.);
 eye=mv.xyz;
 gl_Position=projectionMatrix*mv;
}`;
const fragment = `
uniform vec3 ink,paper;
uniform float density,materialMode,opacity,lineWeight,grain,screen;
varying vec2 grid;
varying vec3 eye;
void main(){
 vec3 normal=normalize(cross(dFdx(eye),dFdy(eye)));
 float rim=1.-abs(normal.z);
 float shade=1.-max(0.,dot(normal,normalize(vec3(-.5,.72,.7))));
 vec2 freq=vec2(density,floor(density*.78));
 vec2 p=grid*freq;
 vec2 d=max(fwidth(p),vec2(.00001));
 vec2 dist=abs(fract(p-.5)-.5)/d;
 vec2 lines=(1.-smoothstep(vec2(0.),vec2(1.),dist/max(.15,screen*lineWeight)))*(1.-smoothstep(.25,1.,d));
 float strokes=max(lines.x,lines.y*.74);
 float base=.025+.085*shade+.14*pow(rim,3.);
 if(materialMode==1.){base=.035+.46*shade;strokes*=.18;}
 if(materialMode==2.){if(strokes<.07)discard;base=0.;}
 if(materialMode==3.){base=.065+.29*pow(sin(grid.y*9.+normal.x*2.),2.)+.16*shade;strokes=lines.y*.73;}
 float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
 vec3 color=mix(paper,ink,clamp((base+strokes*.73)*opacity+(noise-.5)*grain,0.,1.));
 gl_FragColor=vec4(color,1.);
}`;
function uniform(values) {
  return Object.fromEntries(
    Object.entries(values).map(([k, value]) => [k, { value }]),
  );
}
function rgb(hex) {
  return new T.Color(hex).convertLinearToSRGB();
}
function surface(side) {
  const uniforms = uniform({
    time: 0,
    signum: side,
    bend: 1,
    aspect: 1,
    form: 0,
    ink: null,
    paper: null,
    materialMode: 0,
    density: 32,
    grain: 0.1,
    opacity: 1,
    lineWeight: 1,
    screen: 1,
  });
  const m = new T.Mesh(
    new T.PlaneGeometry(),
    new T.ShaderMaterial({
      uniforms,
      side: T.DoubleSide,
      vertexShader: vertex,
      fragmentShader: fragment,
    }),
  );
  m.frustumCulled = false;
  return m;
}
function tube() {
  const geometry = new T.PlaneGeometry(1, 1, 112, 8);
  const uniforms = uniform({
    a: new T.Vector3(),
    b: new T.Vector3(),
    c: new T.Vector3(),
    d: new T.Vector3(),
    progress: 0,
    radius: 1,
    tail: 0.13,
    alpha: 1,
    ink: null,
  });
  const mesh = new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      uniforms,
      side: T.DoubleSide,
      transparent: true,
      vertexShader: `
 uniform vec3 a,b,c,d;
 uniform float progress,radius,tail;
 void main(){
 float u=uv.x*progress,v=1.-u;
 vec3 p=v*v*v*a+3.*v*v*u*b+3.*v*u*u*c+u*u*u*d;
 vec3 dir=normalize(v*v*(b-a)+2.*v*u*(c-b)+u*u*(d-c)+vec3(.0001));
 vec3 left=normalize(cross(dir,vec3(0.,0.,1.)));
 float t=uv.y*6.2831853;
 p+=(left*cos(t)+cross(dir,left)*sin(t))*radius*(1.08+.9*smoothstep(progress-tail,progress,u));
 gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
 }`,
      fragmentShader: `uniform vec3 ink;uniform float alpha;void main(){gl_FragColor=vec4(ink,alpha);}`,
    }),
  );
  mesh.frustumCulled = false;
  const marker = new T.Mesh(
    new T.SphereGeometry(5, 18, 12),
    new T.MeshBasicMaterial({ transparent: true }),
  );
  const glow = new T.Mesh(
    new T.PlaneGeometry(54, 54),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: uniform({ ink: null, intensity: 0 }),
      vertexShader: `varying vec2 q;void main(){q=uv-.5;vec4 center=modelViewMatrix*vec4(0.,0.,0.,1.);gl_Position=projectionMatrix*(center+vec4(position.xy,0.,0.));}`,
      fragmentShader: `uniform vec3 ink;uniform float intensity;varying vec2 q;void main(){gl_FragColor=vec4(ink,intensity*exp(-15.*dot(q,q)));}`,
    }),
  );
  return { mesh, marker, glow, uniforms };
}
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
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    antialias: o.sampling === "MSAA",
    premultipliedAlpha: true,
  });
  if (!gl) throw Error("WebGL2 unavailable");
  const renderer = new T.WebGLRenderer({ canvas, context: gl, alpha: true });
  const gpu = timer(gl),
    scene = new T.Scene(),
    world = new T.Group();
  scene.add(world);
  const ortho = new T.OrthographicCamera(-350, 350, 230, -230, 1, 3000),
    persp = new T.PerspectiveCamera(36, 700 / 460, 1, 3000);
  const shells = [surface(-1), surface(1)],
    paths = [tube(), tube()];
  world.add(...shells);
  paths.forEach(({ mesh, marker, glow }) => world.add(mesh, marker, glow));
  let prior,
    segments,
    vertices,
    live = true;
  const stats = {
    engine: "Three.js",
    gpu: null,
    samples: 0,
    textures: 0,
    textureBytes: 0,
  };
  return {
    draw(ctx, t, v, turn, tilt, flat, profile, quality) {
      if (gl.isContextLost()) throw Error("Context lost");
      const width = Math.max(1, Math.round(ctx.canvas.width * quality)),
        height = Math.max(1, Math.round(ctx.canvas.height * quality));
      if (width !== canvas.width || height !== canvas.height) {
        renderer.setSize(width, height, false);
        stats.samples = gl.getParameter(gl.SAMPLES);
      }
      if (prior !== v) {
        shells.forEach((m, i) => {
          const u = m.material.uniforms;
          u.ink.value = rgb(i ? v.machine : v.human);
          u.paper.value = rgb(v.page);
          u.form.value = ["Fold", "Wave", "Ring"].indexOf(
            i ? v.surfaceB : v.surfaceA,
          );
          u.aspect.value = i ? v.ratioB : v.ratioA;
          u.bend.value = v.curve / 100;
          u.materialMode.value = [
            "Engraving",
            "Ceramic",
            "Wire",
            "Silk",
          ].indexOf(v.material);
          u.opacity.value = v.mesh / 100;
          u.lineWeight.value = v.stroke / 100;
          u.grain.value = v.grain / 550;
          u.density.value = v.density;
        });
        for (const { uniforms: u, marker, glow } of paths) {
          u.ink.value = glow.material.uniforms.ink.value = rgb(v.trail);
          marker.material.color.set(v.trail);
          u.radius.value = v.pathWidth / 100;
          u.tail.value = v.tail / 100;
        }
        prior = v;
      }
      const n = Math.max(24, Math.round(v.resolution * quality));
      if (segments !== n) {
        segments = n;
        for (const m of shells) {
          m.geometry.dispose();
          m.geometry = new T.PlaneGeometry(1, 1, n, Math.round(0.75 * n));
        }
        vertices = 0;
        world.traverse((m) => {
          if (m.geometry) vertices += m.geometry.attributes.position.count;
        });
      }
      const camera = flat || v.camera === "Orthographic" ? ortho : persp;
      camera.position.z = v.focal;
      if (camera === persp) {
        camera.fov = (Math.atan(230 / v.focal) * 360) / Math.PI;
        camera.updateProjectionMatrix();
      }
      const degree = Math.PI / 180;
      world.rotation.set(
        flat ? 0 : v.pitch * degree + tilt * 0.6,
        flat
          ? 0
          : v.yaw * degree + turn * 0.8 + v.drift * degree * Math.sin(t * 0.33),
        0,
      );
      shells.forEach((m, i) => {
        const s = i ? 1 : -1,
          u = m.material.uniforms;
        u.time.value = t;
        u.screen.value = Math.max(0.68, canvas.width / 700);
        m.position.set(
          (i ? 65 : -94) + s * v.spread + 8 * Math.sin(t * 0.65 + s),
          i ? 0 : -13,
          10 * s,
        );
        m.rotation.set(
          t * 0.18 * s,
          0.26 * Math.sin(t * 0.55 + s),
          s * (0.44 + 0.13 * Math.sin(t * 0.45 + s)),
        );
      });
      const clock = t / v.arc + 0.77;
      paths.forEach(({ uniforms: u, mesh, marker, glow }, i) => {
        const id = Math.floor(clock) - i,
          age = clock - id,
          z = v.depth;
        const points = controlPoints(v, id);
        points.forEach(([x, y], j) =>
          u["abcd"[j]].value.set(
            x - 350,
            230 - y,
            z * [1.6, 0.02, 1.8, 0.55][j],
          ),
        );
        const q = Math.min(1, age / 1.05),
          p = q * (2 - q),
          r = 1 - p;
        u.progress.value = p;
        const opacity =
          Math.min(1, age * 5) * Math.max(0, Math.min(1, 1 - (age - 1) * 1.15));
        u.alpha.value = opacity;
        marker.material.opacity = opacity;
        marker.position
          .copy(u.a.value)
          .multiplyScalar(r * r * r)
          .addScaledVector(u.b.value, 3 * r * r * p)
          .addScaledVector(u.c.value, 3 * r * p * p)
          .addScaledVector(u.d.value, p * p * p);
        glow.position.copy(marker.position);
        glow.material.uniforms.intensity.value = (opacity * v.light) / 100;
        glow.visible = marker.visible = mesh.visible = opacity > 0.001;
      });
      if (profile) gpu.begin();
      renderer.render(scene, camera);
      stats.gpu = profile ? gpu.end() : null;
      if (!canvas.isConnected) {
        canvas.setAttribute("aria-hidden", "true");
        Object.assign(canvas.style, {
          position: "absolute",
          inset: "0",
          width: "100%",
          height: "100%",
          pointerEvents: "none",
        });
        ctx.canvas.after(canvas);
      }
      canvas.style.transform = "scale(" + v.zoom / 100 + ")";
      const info = renderer.info.render;
      Object.assign(stats, {
        calls: info.calls,
        vertices,
        triangles: info.triangles,
        width,
        height,
        quality,
      });
      return stats;
    },
    dispose() {
      if (!live) return;
      live = false;
      canvas.remove();
      gpu.dispose();
      world.traverse((m) => {
        m.geometry?.dispose();
        m.material?.dispose();
      });
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
