// Three custom programs share a WebGL2 context. Keep exactly one set of
// resources per scene; no lights, material catalogue or postprocessing.
export function program(gl, vertex, fragment, defines = "") {
  const handle = gl.createProgram();
  const prefix =
    "#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\n" +
    defines;
  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, prefix + source);
    gl.compileShader(shader);
    gl.attachShader(handle, shader);
    gl.deleteShader(shader);
  }
  compile(
    gl.VERTEX_SHADER,
    "uniform mat4 modelViewMatrix, projectionMatrix;\n" + vertex,
  );
  compile(gl.FRAGMENT_SHADER, "out vec4 outColor;\n" + fragment);
  gl.linkProgram(handle);
  if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) {
    const log = gl
      .getAttachedShaders(handle)
      .map((s) => gl.getShaderInfoLog(s))
      .join("\n");
    const info = gl.getProgramInfoLog(handle);
    gl.deleteProgram(handle);
    throw Error(log + "\n" + info);
  }
  const u = Object.create(null);
  const count = gl.getProgramParameter(handle, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i++) {
    const { name } = gl.getActiveUniform(handle, i);
    u[name] = gl.getUniformLocation(handle, name);
  }
  return {
    u,
    bind(camera, world) {
      gl.useProgram(handle);
      gl.uniform1i(u.volumeMap, 0);
      gl.uniformMatrix4fv(u.modelViewMatrix, false, world.matrix.elements);
      gl.uniformMatrix4fv(
        u.projectionMatrix,
        false,
        camera.projectionMatrix.elements,
      );
    },
    dispose: () => gl.deleteProgram(handle),
  };
}

export function texture(gl, unit, floating) {
  const tex = gl.createTexture();
  const bind = () => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
  };
  bind();
  const filter = floating ? gl.NEAREST : gl.LINEAR;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  let w = 0,
    h = 0;
  return {
    bind,
    upload(width, height, data) {
      bind();
      const type = floating ? gl.FLOAT : gl.UNSIGNED_BYTE;
      if (width !== w || height !== h) {
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          floating ? gl.RGBA32F : gl.RGBA8,
          width,
          height,
          0,
          gl.RGBA,
          type,
          data,
        );
        w = width;
        h = height;
      } else
        gl.texSubImage2D(
          gl.TEXTURE_2D,
          0,
          0,
          0,
          width,
          height,
          gl.RGBA,
          type,
          data,
        );
    },
    dispose: () => gl.deleteTexture(tex),
  };
}
