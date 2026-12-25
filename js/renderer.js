const FS_VS = `#version 300 es
layout(location=0) in vec2 aPos;
out vec2 vUv;
void main(){ vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;

const BG_FS = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform float uTime; uniform float uAspect;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main(){
  vec3 top = vec3(0.006, 0.004, 0.024), bottom = vec3(0.028, 0.010, 0.060);
  vec3 col = mix(bottom, top, smoothstep(0.0, 0.9, vUv.y));
  float horizon = exp(-pow((vUv.y - 0.47) / 0.12, 2.0));
  col += vec3(0.18, 0.025, 0.25) * horizon * 0.55;
  float band = sin(vUv.x * 5.0 + uTime * 0.12 + sin(vUv.y * 8.0 + uTime * 0.17) * 1.4);
  band = smoothstep(0.72, 1.0, band) * smoothstep(0.18, 0.8, vUv.y);
  col += vec3(0.02, 0.11, 0.19) * band * 0.7;
  float cg = exp(-distance(vUv * vec2(max(uAspect, 0.5), 1.0), vec2(0.12 * max(uAspect, 0.5), 0.3)) * 2.6);
  col += vec3(0.0, 0.055, 0.085) * cg;
  col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
  o = vec4(col, 1.0);
}`;

const FILL_VS = `#version 300 es
layout(location=0) in vec3 aPos;
uniform mat4 uViewProj; uniform mat4 uModel;
void main(){ gl_Position = uViewProj * uModel * vec4(aPos, 1.0); }`;
const FILL_FS = `#version 300 es
precision highp float; uniform vec4 uFillColor; out vec4 o;
void main(){ o = uFillColor; }`;

const LINE_VS = `#version 300 es
layout(location=1) in vec3 aPos;
layout(location=2) in vec3 aColor;
uniform mat4 uViewProj; uniform mat4 uModel;
uniform vec3 uTint; uniform float uTintMix, uFlash, uTime, uPulse;
out vec3 vColor; out float vFade;
void main(){
  vec4 world = uModel * vec4(aPos, 1.0);
  gl_Position = uViewProj * world;
  vec3 c = mix(aColor, uTint, uTintMix);
  c = mix(c, vec3(1.0, 0.97, 0.96), uFlash);
  c *= 1.0 + 0.16 * uPulse * sin(uTime * 3.2 + world.x * 0.45 + world.z * 0.38);
  vColor = c;
  vFade = smoothstep(190.0, 105.0, gl_Position.w);
}`;
const LINE_FS = `#version 300 es
precision highp float; in vec3 vColor; in float vFade; uniform float uOpacity; out vec4 o;
void main(){ vec3 c = vColor * uOpacity; float a = uOpacity * vFade; o = vec4(c * a, a); }`;

const GRID_VS = `#version 300 es
layout(location=1) in vec3 aPos;
layout(location=2) in vec3 aColor;
uniform mat4 uViewProj; out vec3 vColor; out vec2 vWorld;
void main(){ vColor = aColor; vWorld = aPos.xz; gl_Position = uViewProj * vec4(aPos, 1.0); }`;
const GRID_FS = `#version 300 es
precision highp float;
in vec3 vColor; in vec2 vWorld; out vec4 o;
uniform float uTime; uniform vec3 uPlayerPos, uCamPos, uAccent;
void main(){
  float d = distance(vWorld, uPlayerPos.xz);
  float wave = 0.5 + 0.5 * sin((d - uTime * 13.0) * 0.42);
  float glow = pow(wave, 12.0);
  float camD = distance(vWorld, uCamPos.xz);
  float fade = 1.0 - smoothstep(42.0, 115.0, camD);
  float nearFade = smoothstep(0.0, 4.0, d + 3.0);
  vec3 col = vColor * (0.72 + 0.45 * glow) + uAccent * glow * 0.24;
  float a = fade * (0.64 + 0.5 * glow) * nearFade;
  o = vec4(col * a, a);
}`;

const POINT_VS = `#version 300 es
layout(location=3) in vec3 aPos;
layout(location=4) in vec4 aColor;
layout(location=5) in float aSize;
uniform mat4 uViewProj; uniform float uPointScale;
out vec4 vColor;
void main(){
  gl_Position = uViewProj * vec4(aPos, 1.0);
  gl_PointSize = clamp(aSize * uPointScale / max(gl_Position.w, 0.1), 1.0, 110.0);
  vColor = aColor;
}`;
const POINT_FS = `#version 300 es
precision highp float; in vec4 vColor; out vec4 o;
void main(){
  vec2 p = gl_PointCoord * 2.0 - 1.0; float d = dot(p, p);
  if (d > 1.0) discard;
  float a = pow(1.0 - d, 2.0) * vColor.a;
  o = vec4(vColor.rgb * a, a);
}`;

const BLIT_VS = FS_VS;
const BRIGHT_FS = `#version 300 es
precision highp float; in vec2 vUv; out vec4 o;
uniform sampler2D uTex; uniform float uThreshold, uKnee;
void main(){
  vec3 c = texture(uTex, vUv).rgb;
  float b = max(c.r, max(c.g, c.b));
  float w = smoothstep(uThreshold, uThreshold + uKnee, b);
  o = vec4(c * w, 1.0);
}`;
const BLUR_FS = `#version 300 es
precision highp float; in vec2 vUv; out vec4 o;
uniform sampler2D uTex; uniform vec2 uDir;
void main(){
  vec3 c = texture(uTex, vUv).rgb * 0.227027;
  c += (texture(uTex, vUv + uDir * 1.384615).rgb + texture(uTex, vUv - uDir * 1.384615).rgb) * 0.316216;
  c += (texture(uTex, vUv + uDir * 3.230769).rgb + texture(uTex, vUv - uDir * 3.230769).rgb) * 0.070270;
  o = vec4(c, 1.0);
}`;
const COMPOSITE_FS = `#version 300 es
precision highp float; in vec2 vUv; out vec4 o;
uniform sampler2D uScene, uBloom;
uniform float uBloomStrength, uHurt, uShield, uFlash, uTime;
void main(){
  vec3 scene = texture(uScene, vUv).rgb;
  vec3 bloom = texture(uBloom, vUv).rgb;
  vec3 col = scene + bloom * uBloomStrength;
  vec2 c = vUv - 0.5; float r2 = dot(c, c);
  float vig = smoothstep(0.82, 0.22, r2);
  col *= mix(0.62, 1.0, vig);
  col *= 0.975 + 0.025 * sin(vUv.y * 1600.0);
  float edge = smoothstep(0.06, 0.55, r2);
  col += vec3(1.0, 0.06, 0.2) * uHurt * edge * 0.9;
  col += vec3(0.08, 0.65, 1.0) * uShield * edge * 0.45;
  col += vec3(0.55, 0.75, 1.0) * uFlash;
  col = col / (1.0 + max(col - 0.92, 0.0) * 0.7);
  o = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

class ShaderProgram {
  constructor(gl, vsSrc, fsSrc) {
    this.gl = gl; this.cache = new Map();
    const vs = this._shader(gl.VERTEX_SHADER, vsSrc), fs = this._shader(gl.FRAGMENT_SHADER, fsSrc);
    const p = gl.createProgram(); gl.attachShader(p, vs); gl.attachShader(p, fs); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('Liaison shader impossible : ' + gl.getProgramInfoLog(p));
    gl.deleteShader(vs); gl.deleteShader(fs); this.handle = p;
  }
  _shader(type, src) {
    const gl = this.gl, s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('Compilation shader impossible : ' + gl.getShaderInfoLog(s));
    return s;
  }
  u(name) {
    if (!this.cache.has(name)) this.cache.set(name, this.gl.getUniformLocation(this.handle, name));
    return this.cache.get(name);
  }
  use() { this.gl.useProgram(this.handle); return this; }
}

const IDENTITY = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL 2 est requis pour afficher ce jeu.');
    this.gl = gl; this.cssWidth = 1; this.cssHeight = 1; this.width = 1; this.height = 1; this.dpr = 1;
    this.samples = 0; this._targets = null; this.compat = false;
    this._initGL();
  }

  _initGL() {
    const gl = this.gl;
    this.fsVao = gl.createVertexArray(); gl.bindVertexArray(this.fsVao);
    const fsBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, fsBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    this.bgProg = new ShaderProgram(gl, FS_VS, BG_FS);
    this.fillProg = new ShaderProgram(gl, FILL_VS, FILL_FS);
    this.lineProg = new ShaderProgram(gl, LINE_VS, LINE_FS);
    this.gridProg = new ShaderProgram(gl, GRID_VS, GRID_FS);
    this.pointProg = new ShaderProgram(gl, POINT_VS, POINT_FS);
    this.brightProg = new ShaderProgram(gl, BLIT_VS, BRIGHT_FS);
    this.blurProg = new ShaderProgram(gl, BLIT_VS, BLUR_FS);
    this.compositeProg = new ShaderProgram(gl, BLIT_VS, COMPOSITE_FS);
    this.dynLineBuf = gl.createBuffer(); this.dynLineColBuf = gl.createBuffer();
    this.dynLineVao = gl.createVertexArray(); gl.bindVertexArray(this.dynLineVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.dynLineBuf); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.dynLineColBuf); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 0, 0);
    this.dynPointBuf = gl.createBuffer(); this.dynPointVao = gl.createVertexArray(); gl.bindVertexArray(this.dynPointVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.dynPointBuf);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 3, gl.FLOAT, false, 32, 0);
    gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 4, gl.FLOAT, false, 32, 12);
    gl.enableVertexAttribArray(5); gl.vertexAttribPointer(5, 1, gl.FLOAT, false, 32, 28);
    gl.bindVertexArray(null);
    this.viewProj = IDENTITY; this.eye = [0, 10, -15]; this.time = 0;
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE);
  }

  recover() {
    // Les anciennes ressources restaurées par le navigateur sont abandonnées
    // (leur suppression immédiate après restauration peut lever une erreur GL).
    this.compat = true;
    this._targets = null;
    this.samples = 0;
    this._initGL();
  }

  resize(cssW, cssH, wantedDpr = 1) {
    const wCss = Math.max(1, Math.round(cssW)), hCss = Math.max(1, Math.round(cssH));
    const maxDpr = this.compat ? 1.25 : 2;
    let dpr = Math.min(wantedDpr || 1, maxDpr);
    const px = wCss * hCss * dpr * dpr, maxPx = this.compat ? 1400000 : 2700000;
    if (px > maxPx) dpr *= Math.sqrt(maxPx / px);
    const w = Math.max(1, Math.round(wCss * dpr)), h = Math.max(1, Math.round(hCss * dpr));
    this.cssWidth = wCss; this.cssHeight = hCss; this.dpr = dpr;
    if (this.canvas.width !== w || this.canvas.height !== h || !this._targets) {
      this.canvas.width = w; this.canvas.height = h; this.width = w; this.height = h;
      this._setupTargets(w, h);
    }
  }

  _makeTex(w, h) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  _makeFbo(tex) {
    const gl = this.gl, f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return f;
  }
  _destroyTargets() {
    const gl = this.gl, t = this._targets; if (!t) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    for (const k of ['sceneFbo', 'msFbo', 'bloomA', 'bloomB']) if (t[k]) gl.deleteFramebuffer(t[k]);
    for (const k of ['sceneTex', 'bloomATex', 'bloomBTex']) if (t[k]) gl.deleteTexture(t[k]);
    for (const k of ['sceneDepth', 'msColor', 'msDepth']) if (t[k]) gl.deleteRenderbuffer(t[k]);
    this._targets = null;
  }
  _setupTargets(w, h) {
    const gl = this.gl; this._destroyTargets();
    const t = {};
    t.sceneTex = this._makeTex(w, h); t.sceneFbo = this._makeFbo(t.sceneTex);
    t.sceneDepth = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, t.sceneDepth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, t.sceneDepth);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Tampon de rendu de scène incomplet.');
    const maxSamples = this.compat ? 0 : (gl.getParameter(gl.MAX_SAMPLES) || 0), samples = Math.min(4, maxSamples);
    t.msFbo = null;
    if (samples > 1) {
      const attempt = (n) => {
        const c = gl.createRenderbuffer(), d = gl.createRenderbuffer(), f = gl.createFramebuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER, c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.RGBA8, w, h);
        gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.DEPTH_COMPONENT24, w, h);
        gl.bindFramebuffer(gl.FRAMEBUFFER, f);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) return { f, c, d };
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f); gl.deleteRenderbuffer(c); gl.deleteRenderbuffer(d); return null;
      };
      const ms = attempt(samples);
      if (ms) { t.msFbo = ms.f; t.msColor = ms.c; t.msDepth = ms.d; this.samples = samples; }
      else this.samples = 0;
    } else this.samples = 0;
    this.halfW = Math.max(1, Math.floor(w / 2)); this.halfH = Math.max(1, Math.floor(h / 2));
    t.bloomATex = this._makeTex(this.halfW, this.halfH); t.bloomA = this._makeFbo(t.bloomATex);
    t.bloomBTex = this._makeTex(this.halfW, this.halfH); t.bloomB = this._makeFbo(t.bloomBTex);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this._targets = t;
  }

  createMesh(builder) {
    const gl = this.gl, vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const fillCount = builder.tri.length / 3, lineCount = builder.lines.length / 3;
    const bufs = [];
    if (fillCount) {
      const b = gl.createBuffer(); bufs.push(b); gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(builder.tri), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    }
    if (lineCount) {
      const b = gl.createBuffer(); bufs.push(b); gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(builder.lines), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
      const c = gl.createBuffer(); bufs.push(c); gl.bindBuffer(gl.ARRAY_BUFFER, c);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(builder.colors), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 0, 0);
    }
    gl.bindVertexArray(null);
    return { vao, bufs, fillCount, lineCount };
  }
  deleteMesh(mesh) {
    if (!mesh) return; const gl = this.gl;
    gl.deleteVertexArray(mesh.vao); for (const b of mesh.bufs) gl.deleteBuffer(b);
  }
  createGrid(grid) {
    const gl = this.gl, vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const p = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, p); gl.bufferData(gl.ARRAY_BUFFER, grid.positions, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
    const c = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, c); gl.bufferData(gl.ARRAY_BUFFER, grid.colors, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    return { vao, count: grid.count, bufs: [p, c] };
  }
  createPoints(data) {
    const gl = this.gl, vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 3, gl.FLOAT, false, 32, 0);
    gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 4, gl.FLOAT, false, 32, 12);
    gl.enableVertexAttribArray(5); gl.vertexAttribPointer(5, 1, gl.FLOAT, false, 32, 28);
    gl.bindVertexArray(null);
    return { vao, count: data.length / 8, bufs: [b] };
  }

  beginScene(viewProj, eye, time) {
    const gl = this.gl;
    this.viewProj = viewProj; this.eye = eye; this.time = time;
    const t = this._targets;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.samples > 1 ? t.msFbo : t.sceneFbo);
    gl.viewport(0, 0, this.width, this.height);
    gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
    gl.clearColor(0.012, 0.008, 0.032, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
    this.bgProg.use(); gl.uniform1f(this.bgProg.u('uTime'), time); gl.uniform1f(this.bgProg.u('uAspect'), this.cssWidth / this.cssHeight);
    gl.bindVertexArray(this.fsVao); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    for (const p of [this.fillProg, this.lineProg, this.gridProg, this.pointProg]) {
      p.use(); gl.uniformMatrix4fv(p.u('uViewProj'), false, viewProj);
    }
  }

  drawStars(stars) {
    if (!stars || !stars.count) return; const gl = this.gl;
    this.pointProg.use(); gl.uniform1f(this.pointProg.u('uPointScale'), this.height * 0.55);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
    gl.bindVertexArray(stars.vao); gl.drawArrays(gl.POINTS, 0, stars.count);
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
  }

  drawGrid(grid, time, playerPos, accent) {
    const gl = this.gl;
    this.gridProg.use();
    gl.uniform1f(this.gridProg.u('uTime'), time);
    gl.uniform3f(this.gridProg.u('uPlayerPos'), playerPos.x, 0, playerPos.z);
    gl.uniform3f(this.gridProg.u('uCamPos'), this.eye[0], this.eye[1], this.eye[2]);
    gl.uniform3f(this.gridProg.u('uAccent'), accent[0], accent[1], accent[2]);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
    gl.bindVertexArray(grid.vao); gl.drawArrays(gl.LINES, 0, grid.count);
    gl.disable(gl.BLEND); gl.depthMask(true);
  }

  drawMesh(mesh, model, opts = {}) {
    if (!mesh) return; const gl = this.gl;
    gl.bindVertexArray(mesh.vao); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND);
    if (mesh.fillCount) {
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.0, 1.0);
      const p = this.fillProg.use();
      gl.uniformMatrix4fv(p.u('uModel'), false, model);
      gl.uniform4f(p.u('uFillColor'), 0.014, 0.010, 0.038, 1.0);
      gl.drawArrays(gl.TRIANGLES, 0, mesh.fillCount);
      gl.disable(gl.POLYGON_OFFSET_FILL);
    }
    if (mesh.lineCount) {
      const p = this.lineProg.use();
      gl.uniformMatrix4fv(p.u('uModel'), false, model);
      gl.uniform3f(p.u('uTint'), 1, 1, 1); gl.uniform1f(p.u('uTintMix'), 0);
      gl.uniform1f(p.u('uFlash'), opts.flash || 0); gl.uniform1f(p.u('uOpacity'), 1);
      gl.uniform1f(p.u('uTime'), this.time); gl.uniform1f(p.u('uPulse'), opts.pulse || 0);
      gl.drawArrays(gl.LINES, 0, mesh.lineCount);
    }
  }

  drawEnergy(mesh, model, opts = {}) {
    if (!mesh || !mesh.lineCount) return; const gl = this.gl, p = this.lineProg.use();
    gl.bindVertexArray(mesh.vao); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(false);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    gl.uniformMatrix4fv(p.u('uModel'), false, model);
    gl.uniform3f(p.u('uTint'), (opts.tint && opts.tint[0]) || 1, (opts.tint && opts.tint[1]) || 1, (opts.tint && opts.tint[2]) || 1);
    gl.uniform1f(p.u('uTintMix'), opts.tintMix || 0);
    gl.uniform1f(p.u('uFlash'), opts.flash || 0); gl.uniform1f(p.u('uOpacity'), opts.opacity === undefined ? 1 : opts.opacity);
    gl.uniform1f(p.u('uTime'), this.time); gl.uniform1f(p.u('uPulse'), opts.pulse === undefined ? 1 : opts.pulse);
    gl.drawArrays(gl.LINES, 0, mesh.lineCount);
    gl.disable(gl.BLEND); gl.depthMask(true);
  }

  drawDynamicLines(pos, col, count) {
    if (!count) return; const gl = this.gl, p = this.lineProg.use();
    gl.bindVertexArray(this.dynLineVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.dynLineBuf); gl.bufferData(gl.ARRAY_BUFFER, pos.subarray(0, count * 3), gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.dynLineColBuf); gl.bufferData(gl.ARRAY_BUFFER, col.subarray(0, count * 3), gl.DYNAMIC_DRAW);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(false);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    gl.uniformMatrix4fv(p.u('uModel'), false, IDENTITY);
    gl.uniform3f(p.u('uTint'), 1, 1, 1); gl.uniform1f(p.u('uTintMix'), 0); gl.uniform1f(p.u('uFlash'), 0);
    gl.uniform1f(p.u('uOpacity'), 1); gl.uniform1f(p.u('uTime'), this.time); gl.uniform1f(p.u('uPulse'), 0);
    gl.drawArrays(gl.LINES, 0, count);
    gl.disable(gl.BLEND); gl.depthMask(true);
  }

  drawPoints(data, count) {
    if (!count) return; const gl = this.gl, p = this.pointProg.use();
    gl.bindVertexArray(this.dynPointVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.dynPointBuf); gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, count * 8), gl.DYNAMIC_DRAW);
    gl.uniform1f(p.u('uPointScale'), this.height * 0.55);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(false);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    gl.drawArrays(gl.POINTS, 0, count);
    gl.disable(gl.BLEND); gl.depthMask(true);
  }

  endScene(post = {}) {
    const gl = this.gl, t = this._targets;
    if (this.samples > 1) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, t.msFbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, t.sceneFbo);
      gl.blitFramebuffer(0, 0, this.width, this.height, 0, 0, this.width, this.height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    }
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(false); gl.bindVertexArray(this.fsVao);
    gl.activeTexture(gl.TEXTURE0);
    // Bright extraction
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.bloomA); gl.viewport(0, 0, this.halfW, this.halfH);
    let p = this.brightProg.use();
    gl.bindTexture(gl.TEXTURE_2D, t.sceneTex);
    gl.uniform1i(p.u('uTex'), 0); gl.uniform1f(p.u('uThreshold'), 0.3); gl.uniform1f(p.u('uKnee'), 0.32);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // Blur (two ping-pong iterations)
    p = this.blurProg.use(); gl.uniform1i(p.u('uTex'), 0);
    let tex = t.bloomATex;
    for (let i = 0; i < 2; i++) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.bloomB); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform2f(p.u('uDir'), (1.35 + i * 0.75) / this.halfW, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.bloomA); gl.bindTexture(gl.TEXTURE_2D, t.bloomBTex);
      gl.uniform2f(p.u('uDir'), 0, (1.35 + i * 0.75) / this.halfH); gl.drawArrays(gl.TRIANGLES, 0, 3);
      tex = t.bloomATex;
    }
    // Composite to canvas
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.width, this.height);
    p = this.compositeProg.use();
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t.sceneTex); gl.uniform1i(p.u('uScene'), 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, t.bloomATex); gl.uniform1i(p.u('uBloom'), 1);
    gl.uniform1f(p.u('uBloomStrength'), post.bloom === undefined ? 1.0 : post.bloom);
    gl.uniform1f(p.u('uHurt'), post.hurt || 0); gl.uniform1f(p.u('uShield'), post.shield || 0);
    gl.uniform1f(p.u('uFlash'), post.flash || 0); gl.uniform1f(p.u('uTime'), this.time);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE0); gl.depthMask(true);
  }
}
