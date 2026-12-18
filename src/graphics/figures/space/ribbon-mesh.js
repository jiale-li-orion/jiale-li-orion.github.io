import * as T from "three";
import { ink, transmissionGLSL } from "./particle-shaders.js";

// A projected ribbon keeps the same visual thickness at grazing angles.
// A narrow paper keyline keeps the probe readable in the crossing.
const vertex = `
${transmissionGLSL}
attribute vec3 tangentDir;
attribute vec3 style;
varying vec3 v;
uniform float size;
void main(){
  vec4 eye=modelViewMatrix*vec4(position,1.);
  vec4 a=projectionMatrix*eye;
  float depth=eye.z+focal;
  float light=transmission(a,depth);
  vec4 b=projectionMatrix*modelViewMatrix*vec4(position+tangentDir,1.);
  vec2 d=(b.xy/b.w-a.xy/a.w)*vec2(350.,230.);
  vec2 n=normalize(vec2(-d.y,d.x)+vec2(.00001));
  float w=size*style.z*(.84+.34*smoothstep(-110.,110.,depth));
  a.xy+=a.w*style.x*n*(w+2.25)/vec2(350.,230.);
  v=vec3(style.x*(w+2.25),w,style.y*(.23+.77*light));
  gl_Position=a;
}`;
const fragment = `
uniform vec3 pigment,paper;
uniform float aa;

varying vec3 v;
void main(){
  float d=abs(v.x)-v.y;
  float core=1.-smoothstep(-aa*.5,aa*.5,d);
  float envelope=1.-smoothstep(1.-aa*.5,1.+aa*.5,d);
  gl_FragColor=vec4(mix(paper,pigment,core),v.z*mix(envelope*.62,1.,core));
}`;
export function ribbons(group, volumeMap) {
  const limit = 256;
  const g = new T.BufferGeometry();
  const positions = new Float32Array(12 * limit),
    tangents = new Float32Array(12 * limit),
    style = new Float32Array(12 * limit);
  for (const [key, a, stride] of [
    ["position", positions, 3],
    ["tangentDir", tangents, 3],
    ["style", style, 3],
  ])
    g.setAttribute(
      key,
      new T.BufferAttribute(a, stride).setUsage(T.DynamicDrawUsage),
    );
  const indices = new Uint16Array(12 * limit);
  g.setIndex(new T.BufferAttribute(indices, 1));
  let split = -1;
  function topology(count) {
    if (split === count) return;
    split = count;
    let j = 0;
    for (let i = 0; i < limit * 2 - 1; i++) {
      if (i === count - 1) continue;
      const a = i * 2;
      indices[j++] = a;
      indices[j++] = a + 1;
      indices[j++] = a + 2;
      indices[j++] = a + 2;
      indices[j++] = a + 1;
      indices[j++] = a + 3;
    }
    g.index.needsUpdate = true;
  }
  const u = {
    volumeMap: { value: volumeMap },
    focal: { value: 0 },
    pigment: { value: null },
    paper: { value: null },
    size: { value: 1 },
    aa: { value: 1 },
  };
  {
    const m = new T.Mesh(
      g,
      new T.ShaderMaterial({
        uniforms: u,
        vertexShader: vertex,
        fragmentShader: fragment,
        side: T.DoubleSide,
        transparent: true,
        depthWrite: false,
        depthTest: false,
      }),
    );
    m.material.forceSinglePass = true;
    m.renderOrder = 2;
    m.frustumCulled = false;
    group.add(m);
  }
  let old;
  return ({ v, journey, view }, width) => {
    u.focal.value = view.focal;
    if (v !== old) {
      u.pigment.value = ink(v.trail);
      u.paper.value = ink(v.page);
      old = v;
    }
    u.aa.value = Math.max(0.62, 700 / width);
    u.size.value = (0.735 * v.pathWidth) / 100 + 0.14 * u.aa.value;
    let index = 0;
    for (const line of [journey.branch, journey.main]) {
      if (!line.length) continue;
      if (line.length > limit) throw Error("Track exceeds buffer");
      for (let i = line.length - 1; i >= 0; i--) {
        const { p, alpha, width } = line[i],
          a = line[Math.max(i - 1, 0)].p,
          b = line[Math.min(line.length - 1, i + 1)].p;
        for (let j = 0; j < 2; j++) {
          const k = index * 3,
            l = index * 3;
          positions[k] = p[0];
          positions[k + 1] = p[1];
          positions[k + 2] = p[2];
          tangents[k] = b[0] - a[0];
          tangents[k + 1] = b[1] - a[1];
          tangents[k + 2] = b[2] - a[2];
          style[l] = j ? 1 : -1;
          style[l + 1] = alpha;
          style[l + 2] = width;

          index++;
        }
      }
    }
    topology(journey.branch.length);
    g.setDrawRange(0, 6 * (index / 2 - (split ? 2 : 1)));
    for (const a of Object.values(g.attributes)) a.needsUpdate = true;
  };
}
