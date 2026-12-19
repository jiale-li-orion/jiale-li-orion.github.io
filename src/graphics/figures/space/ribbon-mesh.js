import { program } from "./gl.js";
import { ink, transmissionGLSL } from "./particle-shaders.js";

// A projected ribbon keeps the same visual thickness at grazing angles.
// A narrow paper keyline keeps the probe readable in the crossing.
const vertex = `
${transmissionGLSL}
layout(location=0) in vec3 position;
layout(location=1) in vec3 tangentDir;
layout(location=2) in vec3 style;
out vec3 v;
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

in vec3 v;
void main(){
  float d=abs(v.x)-v.y;
  float core=1.-smoothstep(-aa*.5,aa*.5,d);
  float envelope=1.-smoothstep(1.-aa*.5,1.+aa*.5,d);
  outColor=vec4(mix(paper,pigment,core),v.z*mix(envelope*.62,1.,core));
}`;
export function ribbons(gl) {
  const shader = program(gl, vertex, fragment);
  const limit = 256;
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const data = new Float32Array(2 * limit * 2 * 9);
  const vertices = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
  gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
  for (let i = 0; i < 3; i++) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 36, 12 * i);
  }
  const indices = new Uint16Array(12 * limit);
  const elements = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elements);
  let split = -1,
    count = 0,
    prior,
    pigment,
    paper;
  function topology(branch) {
    if (split === branch) return;
    split = branch;
    let j = 0;
    for (let i = 0; i < limit * 2 - 1; i++) {
      if (i === branch - 1) continue;
      const a = i * 2;
      indices[j++] = a;
      indices[j++] = a + 1;
      indices[j++] = a + 2;
      indices[j++] = a + 2;
      indices[j++] = a + 1;
      indices[j++] = a + 3;
    }
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.DYNAMIC_DRAW);
  }
  gl.bindVertexArray(null);
  return {
    update({ v, journey }) {
      if (v !== prior) {
        pigment = ink(v.trail);
        paper = ink(v.page);
        prior = v;
      }
      let k = 0;
      count = 0;
      for (const line of [journey.branch, journey.main]) {
        if (!line.length) continue;
        if (line.length > limit) throw Error("Track exceeds buffer");
        count += 6 * (line.length - 1);
        for (let i = line.length - 1; i >= 0; i--) {
          const { p, alpha, width } = line[i];
          const a = line[Math.max(0, i - 1)].p,
            b = line[Math.min(line.length - 1, i + 1)].p;
          for (let j = 0; j < 2; j++) {
            data[k++] = p[0];
            data[k++] = p[1];
            data[k++] = p[2];
            data[k++] = b[0] - a[0];
            data[k++] = b[1] - a[1];
            data[k++] = b[2] - a[2];
            data[k++] = j ? 1 : -1;
            data[k++] = alpha;
            data[k++] = width;
          }
        }
      }
      gl.bindVertexArray(vao);
      topology(journey.branch.length);
      gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
      if (k) gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, k);
    },
    draw({ v, view }, width, camera, world) {
      shader.bind(camera, world);
      const { u } = shader;
      const aa = Math.max(0.62, 700 / width);
      gl.uniform3fv(u.pigment, pigment);
      gl.uniform3fv(u.paper, paper);
      gl.uniform1f(u.focal, view.focal);
      gl.uniform1f(u.aa, aa);
      gl.uniform1f(u.size, (0.735 * v.pathWidth) / 100 + 0.14 * aa);
      gl.bindVertexArray(vao);
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
    },
    get triangles() {
      return count / 3;
    },
    dispose() {
      shader.dispose();
      gl.deleteBuffer(vertices);
      gl.deleteBuffer(elements);
      gl.deleteVertexArray(vao);
    },
  };
}
