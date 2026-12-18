import * as T from "three";

import { flow, slices } from "./particle-flow.mjs";

// The website palette is already encoded as display sRGB.
export const ink = (hex) => new T.Color(hex).convertLinearToSRGB();
export const transmissionGLSL = `
uniform sampler2D volumeMap;
uniform float focal;
float transmission(vec4 clip, float depth){
  vec2 uv=clip.xy/clip.w*vec2(.5,-.5)+.5;
  vec4 layers=texture2D(volumeMap,uv);
  vec4 weights=max(vec4(0.),1.-abs(clamp(depth/90.+1.5,0.,3.)-vec4(0.,1.,2.,3.)));
  return dot(layers,weights);
}
`;
const vertex = `
${transmissionGLSL}
uniform vec3 pigment,blue,probe;
uniform vec2 cursor;
uniform float gain,scale,weight,alpha,power,grain;
varying vec4 color;
uniform highp sampler2D firstFrame,secondFrame;
uniform float fraction,clock,rings;
#ifdef DUST
 attribute vec4 orbit,noiseSeed;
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
varying vec4 color;
void main(){
 float a=color.a;
 #ifdef DUST
    a*=1.-smoothstep(.18,.5,length(gl_PointCoord-.5));
 #endif
 gl_FragColor=vec4(color.rgb,a);
}`;
function geometry(grid, dust) {
  const g = new T.BufferGeometry();
  if (dust) {
    const buffer = new T.InterleavedBuffer(grid.seeds, 8);
    g.setAttribute("position", new T.InterleavedBufferAttribute(buffer, 3, 0));
    g.setAttribute("orbit", new T.InterleavedBufferAttribute(buffer, 4, 0));
    g.setAttribute("noiseSeed", new T.InterleavedBufferAttribute(buffer, 4, 4));
  } else {
    // Strand coordinates are fetched by vertex index from the shared grid.
    const indices = [];
    for (let row = 0; row < grid.rows; row++)
      for (let j = 0; j < grid.steps; j++) {
        const a = row * (grid.steps + 1) + j;
        indices.push(a, a + 1);
      }
    g.setIndex(indices);
  }
  return g;
}
export function swarmingField(side, volumeMap) {
  const values = {
    volumeMap,
    focal: 0,
    firstFrame: null,
    secondFrame: null,
    fraction: 0,
    clock: 0,
    rings: 0,
    pigment: null,
    blue: null,
    probe: new T.Vector3(),
    cursor: new T.Vector2(),
    gain: 0,
    scale: 1,
    weight: 1,
    power: 1,
    grain: 0,
  };
  const shared = Object.fromEntries(
    Object.entries(values).map(([key, value]) => [key, { value }]),
  );
  const meshes = [false, true].map((dust) => {
    const material = new T.ShaderMaterial({
      defines: dust ? { DUST: 1 } : {},
      uniforms: { ...shared, alpha: { value: 1 } },
      vertexShader: vertex,
      fragmentShader: fragment,
      depthWrite: false,
      depthTest: false,
      transparent: true,
    });
    const mesh = dust
      ? new T.Points(new T.BufferGeometry(), material)
      : new T.LineSegments(new T.BufferGeometry(), material);
    mesh.frustumCulled = false;
    mesh.renderOrder = dust ? 1 : 0;
    return mesh;
  });
  let grid, prior, sample;
  const textures = [];
  function dispose() {
    for (const tex of textures) tex.dispose();
    textures.length = 0;
  }
  function update(frame, width) {
    const { v, journey, pointer } = frame;
    if (v !== prior) {
      if (prior?.density !== v.density || prior?.resolution !== v.resolution) {
        dispose();
        grid = flow(v, side);
        sample = slices(grid, side);
        shared.rings.value = grid.rings;
        meshes.forEach((m, i) => {
          m.geometry.dispose();
          m.geometry = geometry(grid, i);
        });
      }
      shared.pigment.value = ink(side < 0 ? v.human : v.machine);
      shared.blue.value = ink(v.trail);
      shared.power.value = v.light / 36;
      shared.weight.value = v.stroke * 0.01;
      shared.grain.value = (v.grain - 12) / 145;
      const [line, dot] = {
        Engraving: [0.47, 0.55],
        Ceramic: [0.12, 1.22],
        Wire: [0.7, 0.09],
        Silk: [0.33, 0.38],
      }[v.material];
      const opacity = v.mesh * 0.01;
      meshes[0].material.uniforms.alpha.value = line * opacity;
      meshes[1].material.uniforms.alpha.value = dot * opacity;
      prior = v;
    }
    const { buffers, fraction } = sample(v, frame.t);
    shared.focal.value = frame.view.focal;
    frame.volume.accumulate(
      frame.view,
      grid,
      buffers[0].data,
      buffers[1].data,
      fraction,
    );
    buffers.forEach(({ data, revision }, i) => {
      if (!textures[i]) {
        textures[i] = new T.DataTexture(
          data,
          grid.steps + 1,
          grid.rows,
          T.RGBAFormat,
          T.FloatType,
        );
        (i ? shared.secondFrame : shared.firstFrame).value = textures[i];
      }
      if (textures[i].userData.revision !== revision) {
        textures[i].needsUpdate = true;
        textures[i].userData.revision = revision;
      }
    });
    shared.fraction.value = fraction;
    shared.clock.value = frame.t;
    shared.probe.value.fromArray(journey.head);
    shared.cursor.value.set(pointer.x / 350 - 1, 1 - pointer.y / 230);
    shared.gain.value = pointer.gain;
    shared.scale.value = width / 700;
  }
  return {
    meshes,
    update,
    dispose,
    get bytes() {
      return 2 * grid.length * 4;
    },
    get vertices() {
      return grid.length / 4;
    },
  };
}
