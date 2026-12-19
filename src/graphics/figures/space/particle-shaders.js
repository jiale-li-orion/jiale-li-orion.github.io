import { Color } from "three";
import { program, texture } from "./gl.js";

import { flow, slices } from "./particle-flow.mjs";

// The website palette is already encoded as display sRGB.
export const ink = (hex) => new Color(hex).convertLinearToSRGB().toArray();
export const transmissionGLSL = `
uniform sampler2D volumeMap;
uniform float focal;
float transmission(vec4 clip, float depth){
  vec2 uv=clip.xy/clip.w*vec2(.5,-.5)+.5;
  vec4 layers=texture(volumeMap,uv);
  vec4 weights=max(vec4(0.),1.-abs(clamp(depth/90.+1.5,0.,3.)-vec4(0.,1.,2.,3.)));
  return dot(layers,weights);
}
`;
const vertex = `
${transmissionGLSL}
uniform vec3 pigment,blue,probe;
uniform vec2 cursor;
uniform float gain,scale,weight,alpha,power,grain;
out vec4 color;
uniform highp sampler2D firstFrame,secondFrame;
uniform float fraction,clock,rings;
#ifdef DUST
 layout(location=0) in vec4 orbit;
 layout(location=1) in vec4 noiseSeed;
#endif
vec4 field(ivec2 index){
 return mix(texelFetch(firstFrame,index,0),texelFetch(secondFrame,index,0),fraction);
}
void main(){
 int width=textureSize(firstFrame,0).x;
 #ifdef DUST
    float phase=orbit.y+clock*orbit.z;
    float u=fract(phase+.028*sin(6.283185307*phase+noiseSeed.w));
    float x=u*float(width-1);
    ivec2 index=ivec2(int(x),int(orbit.x));
    vec4 trace=mix(field(index),field(index+ivec2(1,0)),fract(x));
    vec3 p=trace.xyz+vec3(orbit.w,noiseSeed.xy);
    float r=(orbit.x+.5)/rings;
    float w=noiseSeed.z*(r>1.?sqrt(max(0.,trace.w)):
                         (.44+.75*r)*(1.-smoothstep(.73,1.,r)));
 #else
    vec4 strand=field(ivec2(gl_VertexID%width,gl_VertexID/width));
    vec3 p=strand.xyz;
    float w=strand.w;
 #endif
 vec4 eye=modelViewMatrix*vec4(p,1.);
 float depth=eye.z+focal;
 vec4 clip=projectionMatrix*eye;
 float visibility=transmission(clip,depth);
 float front=smoothstep(-118.,118.,depth);
 vec2 delta=cursor-clip.xy/clip.w;
 vec2 dist=delta*vec2(350.,230.);
 float force=gain*exp(-dot(dist,dist)*.00019);
 clip.xy+=delta*force*.115*clip.w;
 gl_Position=clip;
 float d=distance(p,probe);
 float light=power*exp(-d*d*.00069);

 float opacity=w*alpha*(.50+1.13*front)*(.22+.78*visibility);
 #ifdef DUST
    float radius=(.62+1.43*w+.7*force)*(1.+grain)*(.7+.60*front);
    gl_PointSize=clamp(radius*scale,1.35,6.);
    opacity*=min(1.,radius*scale/1.35);
 #else
    opacity*=min(2.6,scale)*weight;
 #endif
 color=vec4(mix(pigment,blue,min(1.,.72*force+.67*light)),min(.9,opacity*(1.+light+force*.72)));
}`;
const fragment = `
in vec4 color;
void main(){
 float a=color.a;
 #ifdef DUST
    a*=1.-smoothstep(.18,.5,length(gl_PointCoord-.5));
 #endif
 outColor=vec4(color.rgb,a);
}`;
export function createFields(gl) {
  const strands = program(gl, vertex, fragment);
  const dust = program(gl, vertex, fragment, "#define DUST 1\n");
  const layers = [-1, 1].map((side) => layer(gl, side));
  // Draw the ultramarine tracers first. Alpha blending is order-sensitive
  // where the two transparent swarms intersect.
  const tracers = [layers[1], layers[0]];
  let appearance, blue, alphas;
  return {
    layers,
    update(frame) {
      const { v } = frame;
      if (appearance !== v) {
        appearance = v;
        blue = ink(v.trail);
        alphas = {
          Engraving: [0.47, 0.55],
          Ceramic: [0.12, 1.22],
          Wire: [0.7, 0.09],
          Silk: [0.33, 0.38],
        }[v.material];
      }
      for (const current of layers) current.update(frame);
    },
    draw(frame, width, camera, world) {
      const { v, view, journey, pointer } = frame;
      for (const pass of [strands, dust]) {
        const { u } = pass;
        pass.bind(camera, world);
        gl.uniform1i(u.firstFrame, 1);
        gl.uniform1i(u.secondFrame, 2);
        gl.uniform1f(u.focal, view.focal);
        gl.uniform3fv(u.blue, blue);
        gl.uniform3fv(u.probe, journey.head);
        gl.uniform2f(u.cursor, pointer.x / 350 - 1, 1 - pointer.y / 230);
        gl.uniform1f(u.gain, pointer.gain);
        gl.uniform1f(u.scale, width / 700);
        gl.uniform1f(u.power, v.light / 36);
        gl.uniform1f(u.alpha, alphas[Number(pass === dust)] * (v.mesh * 0.01));
        if (pass === dust) {
          gl.uniform1f(u.clock, frame.t);
          gl.uniform1f(u.grain, (v.grain - 12) / 145);
        } else gl.uniform1f(u.weight, v.stroke * 0.01);
        for (const current of pass === dust ? tracers : layers)
          current.draw(u, pass === dust);
      }
    },
    dispose() {
      strands.dispose();
      dust.dispose();
      for (const current of layers) current.dispose();
    },
  };
}

function layer(gl, side) {
  const paths = gl.createVertexArray(),
    dots = gl.createVertexArray();
  const indices = gl.createBuffer(),
    seeds = gl.createBuffer();
  const textures = [texture(gl, 1, true), texture(gl, 2, true)];
  const revisions = [-1, -1];
  let grid, sample, prior, pigment, fraction;
  let indexType, lineCount;
  function configure(v) {
    grid = flow(v, side);
    sample = slices(grid, side);
    revisions.fill(-1);
    const { steps, rows } = grid;
    lineCount = steps * rows;
    const large = grid.length / 4 >= 65535;
    const index = large
      ? new Uint32Array(2 * lineCount)
      : new Uint16Array(2 * lineCount);
    indexType = large ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
    let k = 0;
    for (let row = 0; row < rows; row++) {
      for (let j = 0; j < steps; j++) {
        const a = row * (steps + 1) + j;
        index[k++] = a;
        index[k++] = a + 1;
      }
    }
    gl.bindVertexArray(paths);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
    gl.bindVertexArray(dots);
    gl.bindBuffer(gl.ARRAY_BUFFER, seeds);
    gl.bufferData(gl.ARRAY_BUFFER, grid.seeds, gl.STATIC_DRAW);
    for (let i = 0; i < 2; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16);
    }
    gl.bindVertexArray(null);
  }
  return {
    update(frame) {
      const { v, view, volume, t } = frame;
      if (v !== prior) {
        if (prior?.density !== v.density || prior?.resolution !== v.resolution)
          configure(v);
        pigment = ink(side < 0 ? v.human : v.machine);
        prior = v;
      }
      const snapshot = sample(v, t, frame.forecast);
      const { buffers } = snapshot;
      fraction = snapshot.fraction;
      volume.accumulate(view, grid, buffers[0].data, buffers[1].data, fraction);
      for (let i = 0; i < 2; i++) {
        if (revisions[i] === buffers[i].revision) continue;
        textures[i].upload(grid.steps + 1, grid.rows, buffers[i].data);
        revisions[i] = buffers[i].revision;
      }
    },
    draw(u, dust) {
      textures[0].bind();
      textures[1].bind();
      gl.uniform1f(u.fraction, fraction);
      gl.uniform3fv(u.pigment, pigment);
      gl.bindVertexArray(dust ? dots : paths);
      if (dust) {
        gl.uniform1f(u.rings, grid.rings);
        gl.drawArrays(gl.POINTS, 0, grid.seeds.length / 8);
      } else gl.drawElements(gl.LINES, 2 * lineCount, indexType, 0);
    },
    get points() {
      return grid.seeds.length / 8;
    },
    get lines() {
      return lineCount;
    },
    get bytes() {
      return grid.length * 8;
    },
    get vertices() {
      return grid.length / 4;
    },
    dispose() {
      for (const tex of textures) tex.dispose();
      gl.deleteVertexArray(paths);
      gl.deleteVertexArray(dots);
      gl.deleteBuffer(indices);
      gl.deleteBuffer(seeds);
    },
  };
}
