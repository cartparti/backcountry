// Post-processing: the scene is rendered into an HDR buffer, then graded like film.
//   high:   ambient occlusion, haze, bloom, light shafts, grade, vignette, FXAA
//   medium: everything but ambient occlusion (the phone default)
//   low:    straight to the screen, no post at all
// One composite pass does the heavy lifting; bloom and shafts are worked out at a quarter of the resolution.
import * as THREE from 'three';

const VS = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// 13-tap downsample (Jimenez, "Next generation post processing in Call of Duty")
const DOWN = `uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uThresh; uniform float uFirst; varying vec2 vUv;
vec3 s(vec2 o) { return texture2D(tSrc, vUv + o * uTexel).rgb; }
void main() {
  vec3 a = s(vec2(-2, 2)), b = s(vec2(0, 2)), c = s(vec2(2, 2)), d = s(vec2(-2, 0)), e = s(vec2(0, 0)), f = s(vec2(2, 0));
  vec3 g = s(vec2(-2, -2)), h = s(vec2(0, -2)), i = s(vec2(2, -2)), j = s(vec2(-1, 1)), k = s(vec2(1, 1)), l = s(vec2(-1, -1)), m = s(vec2(1, -1));
  vec3 col = e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125;
  if (uFirst > 0.5) { float br = max(col.r, max(col.g, col.b)); col *= smoothstep(uThresh, uThresh * 1.8, br); col = min(col, vec3(12.0)); }
  gl_FragColor = vec4(col, 1.0);
}`;
const UP = `uniform sampler2D tSrc; uniform sampler2D tBase; uniform vec2 uTexel; varying vec2 vUv;
void main() {
  vec3 c = vec3(0.0);
  c += texture2D(tSrc, vUv + vec2(-1, 1) * uTexel).rgb + texture2D(tSrc, vUv + vec2(1, 1) * uTexel).rgb + texture2D(tSrc, vUv + vec2(-1, -1) * uTexel).rgb + texture2D(tSrc, vUv + vec2(1, -1) * uTexel).rgb;
  c += (texture2D(tSrc, vUv + vec2(0, 1) * uTexel).rgb + texture2D(tSrc, vUv + vec2(0, -1) * uTexel).rgb + texture2D(tSrc, vUv + vec2(1, 0) * uTexel).rgb + texture2D(tSrc, vUv + vec2(-1, 0) * uTexel).rgb) * 2.0;
  c += texture2D(tSrc, vUv).rgb * 4.0;
  gl_FragColor = vec4(c / 16.0 + texture2D(tBase, vUv).rgb, 1.0);
}`;
// light shafts: the bright sky (and sun-lit haze) streaked toward the sun's place on screen
const SHAFT = `uniform sampler2D tSrc; uniform sampler2D tDepth; uniform vec2 uSun; uniform float uK; varying vec2 vUv;
void main() {
  vec2 d = (uSun - vUv) / 28.0; vec2 p = vUv; vec3 acc = vec3(0.0); float w = 1.0;
  for (int i = 0; i < 28; i++) { float sky = step(0.99999, texture2D(tDepth, p).x); acc += texture2D(tSrc, p).rgb * sky * w; w *= 0.95; p += d; }
  gl_FragColor = vec4(acc * uK / 14.0, 1.0);
}`;
// scalable ambient obscurance from the depth buffer, at half resolution
const AO = `uniform sampler2D tDepth; uniform vec2 uTexel; uniform mat4 uProjInv; uniform float uRad; varying vec2 vUv;
vec3 vp(vec2 uv) { float d = texture2D(tDepth, uv).x; vec4 c = uProjInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return c.xyz / c.w; }
float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  float d0 = texture2D(tDepth, vUv).x; if (d0 >= 1.0) { gl_FragColor = vec4(1.0); return; }
  vec3 P = vp(vUv), N = normalize(cross(dFdx(P), dFdy(P)));
  float r = uRad / max(1.0, -P.z) * 0.9, a0 = h(gl_FragCoord.xy) * 6.283, occ = 0.0;
  for (int i = 0; i < 10; i++) {
    float fi = float(i) + 0.5, t = fi / 10.0, ang = a0 + fi * 2.4;
    vec2 uv = vUv + vec2(cos(ang), sin(ang)) * r * t * vec2(uTexel.y / uTexel.x, 1.0);
    vec3 v = vp(uv) - P; float vv = dot(v, v), vn = dot(v, N);
    occ += max(0.0, vn - 0.02 * -P.z) / (vv + 0.02) * (1.0 - smoothstep(uRad * 0.5, uRad * 1.3, sqrt(vv)));
  }
  gl_FragColor = vec4(vec3(clamp(1.0 - occ * 0.22, 0.0, 1.0)), 1.0);
}`;
const COMP = `uniform sampler2D tScene; uniform sampler2D tDepth; uniform sampler2D tBloom; uniform sampler2D tShaft; uniform sampler2D tAO;
uniform float uUseAO, uUseBloom, uUseShaft, uUseDepth;
uniform mat4 uProjInv; uniform mat4 uCamW; uniform vec3 uCamPos; uniform vec3 uSunDir;
uniform vec3 uHaze; uniform vec3 uHazeSun; uniform float uHazeK; uniform float uHazeH; uniform float uHazeStart;
uniform float uExpo, uSat, uContrast, uBloomK, uVig, uTime, uSpeed; uniform vec3 uLift, uGain, uShadowT, uHighT;
uniform float uAOK; uniform vec2 uTexel; varying vec2 vUv;
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
vec3 toSRGB(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
void main() {
  vec3 col = texture2D(tScene, vUv).rgb;
  if (uSpeed > 0.01) { // speed: a short radial smear that only reaches the edges of the frame
    vec2 dv = (vUv - 0.5) * uSpeed * 0.035 * smoothstep(0.08, 0.5, length(vUv - 0.5));
    col = (col + texture2D(tScene, vUv - dv).rgb + texture2D(tScene, vUv - dv * 2.0).rgb + texture2D(tScene, vUv - dv * 3.0).rgb) * 0.25;
  }
  float dpth = uUseDepth > 0.5 ? texture2D(tDepth, vUv).x : 1.0;
  if (uUseAO > 0.5) { // a soft 5-tap blur of the half-res AO, kept off the sky
    vec2 t = uTexel * 2.0; float ao = texture2D(tAO, vUv).r * 2.0 + texture2D(tAO, vUv + vec2(t.x, 0.0)).r + texture2D(tAO, vUv - vec2(t.x, 0.0)).r + texture2D(tAO, vUv + vec2(0.0, t.y)).r + texture2D(tAO, vUv - vec2(0.0, t.y)).r;
    col *= mix(1.0, ao / 6.0, uAOK);
  }
  if (uUseDepth > 0.5 && dpth < 1.0) { // aerial perspective: thicker low down, warmer toward the sun
    vec4 v = uProjInv * vec4(vUv * 2.0 - 1.0, dpth * 2.0 - 1.0, 1.0); v /= v.w;
    vec3 w = (uCamW * vec4(v.xyz, 1.0)).xyz, ray = w - uCamPos; float dist = max(0.0, length(ray) - uHazeStart);
    float hk = exp(-max(0.0, w.y - uHazeH) * 0.012);
    float f = 1.0 - exp(-dist * uHazeK * (0.35 + 0.65 * hk));
    float sd = pow(max(0.0, dot(normalize(ray), uSunDir)), 6.0);
    col = mix(col, mix(uHaze, uHazeSun, sd), clamp(f, 0.0, 0.92));
  }
  if (uUseBloom > 0.5) col += texture2D(tBloom, vUv).rgb * uBloomK;
  if (uUseShaft > 0.5) col += texture2D(tShaft, vUv).rgb;
  col *= uExpo;
  col = aces(col);
  // grade: split toning by luminance, lift / gain, contrast round mid grey, saturation
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col *= mix(uShadowT, uHighT, smoothstep(0.05, 0.75, l));
  col = col * uGain + uLift * (1.0 - col);
  col = (col - 0.42) * uContrast + 0.42;
  l = dot(col, vec3(0.2126, 0.7152, 0.0722)); col = mix(vec3(l), col, uSat);
  vec2 q = vUv - 0.5; col *= 1.0 - uVig * smoothstep(0.25, 0.95, dot(q, q) * 2.2);
  col = toSRGB(clamp(col, 0.0, 1.0));
  col += (fract(sin(dot(gl_FragCoord.xy + uTime, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0; // dither: no banding in skies
  gl_FragColor = vec4(col, dot(col, vec3(0.299, 0.587, 0.114))); // luma in alpha for FXAA
}`;
// FXAA 3.11 (console quality, lite)
const FXAA = `uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uSharp; varying vec2 vUv;
// contrast-adaptive sharpening (after AMD's CAS): gives back the detail lost to stretching a lower-resolution frame
vec3 sharpen(vec3 c, vec3 n, vec3 s, vec3 e, vec3 w) {
  vec3 mn = min(c, min(min(n, s), min(e, w))), mx = max(c, max(max(n, s), max(e, w)));
  vec3 amp = sqrt(clamp(min(mn, 1.0 - mx) / max(mx, 1e-4), 0.0, 1.0));
  vec3 k = -amp * uSharp * 0.2;
  return clamp((c + (n + s + e + w) * k) / (1.0 + 4.0 * k), mn, mx);
}
void main() {
  vec4 M = texture2D(tSrc, vUv), N = texture2D(tSrc, vUv + vec2(0.0, uTexel.y)), S = texture2D(tSrc, vUv - vec2(0.0, uTexel.y)), E = texture2D(tSrc, vUv + vec2(uTexel.x, 0.0)), W = texture2D(tSrc, vUv - vec2(uTexel.x, 0.0));
  vec3 rgbM = M.rgb; float lM = M.a, lN = N.a, lS = S.a, lE = E.a, lW = W.a;
  float lo = min(lM, min(min(lN, lS), min(lE, lW))), hi = max(lM, max(max(lN, lS), max(lE, lW)));
  if (hi - lo < max(0.04, hi * 0.12)) { gl_FragColor = vec4(uSharp > 0.0 ? sharpen(rgbM, N.rgb, S.rgb, E.rgb, W.rgb) : rgbM, 1.0); return; }
  float lNW = texture2D(tSrc, vUv + vec2(-uTexel.x, uTexel.y)).a, lNE = texture2D(tSrc, vUv + uTexel).a, lSW = texture2D(tSrc, vUv - uTexel).a, lSE = texture2D(tSrc, vUv + vec2(uTexel.x, -uTexel.y)).a;
  vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), (lNW + lSW) - (lNE + lSE));
  float red = max((lNW + lNE + lSW + lSE) * 0.03125, 0.0078), rcp = 1.0 / (min(abs(dir.x), abs(dir.y)) + red);
  dir = clamp(dir * rcp, -8.0, 8.0) * uTexel;
  vec3 a = 0.5 * (texture2D(tSrc, vUv - dir / 6.0).rgb + texture2D(tSrc, vUv + dir / 6.0).rgb);
  vec3 b = a * 0.5 + 0.25 * (texture2D(tSrc, vUv - dir * 0.5).rgb + texture2D(tSrc, vUv + dir * 0.5).rgb);
  float lb = dot(b, vec3(0.299, 0.587, 0.114));
  vec3 aa = (lb < lo || lb > hi) ? a : b;
  gl_FragColor = vec4(mix(aa, rgbM, 0.25), 1.0);   // keep a quarter of the original on edges: smooth, not smeared
}`;

export class Post {
  constructor(renderer) {
    this.r = renderer; this.quality = 'medium'; this.w = 0; this.h = 0;
    const gl = renderer.getContext();
    this.hdr = renderer.capabilities.isWebGL2 && !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    this.type = this.hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false;
    this.qs = new THREE.Scene(); this.qs.add(this.quad);
    const M = (fs, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false });
    this.mDown = M(DOWN, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uThresh: { value: 1 }, uFirst: { value: 0 } });
    this.mUp = M(UP, { tSrc: { value: null }, tBase: { value: null }, uTexel: { value: new THREE.Vector2() } });
    this.mShaft = M(SHAFT, { tSrc: { value: null }, tDepth: { value: null }, uSun: { value: new THREE.Vector2() }, uK: { value: 0 } });
    this.mAO = M(AO, { tDepth: { value: null }, uTexel: { value: new THREE.Vector2() }, uProjInv: { value: new THREE.Matrix4() }, uRad: { value: 1.2 } });
    this.mAO.extensions = { derivatives: true };
    const v3 = (x = 1, y = 1, z = 1) => ({ value: new THREE.Vector3(x, y, z) });
    this.U = {
      tScene: { value: null }, tDepth: { value: null }, tBloom: { value: null }, tShaft: { value: null }, tAO: { value: null },
      uUseAO: { value: 0 }, uUseBloom: { value: 1 }, uUseShaft: { value: 0 }, uUseDepth: { value: 1 },
      uProjInv: { value: new THREE.Matrix4() }, uCamW: { value: new THREE.Matrix4() }, uCamPos: v3(), uSunDir: v3(0, 1, 0),
      uHaze: { value: new THREE.Color() }, uHazeSun: { value: new THREE.Color() }, uHazeK: { value: 0.002 }, uHazeH: { value: 0 }, uHazeStart: { value: 0 },
      uExpo: { value: 1 }, uSat: { value: 1 }, uContrast: { value: 1 }, uBloomK: { value: 0.6 }, uVig: { value: 0.35 }, uTime: { value: 0 }, uSpeed: { value: 0 },
      uLift: v3(0, 0, 0), uGain: v3(), uShadowT: v3(), uHighT: v3(), uAOK: { value: 0.85 }, uTexel: { value: new THREE.Vector2() },
    };
    this.mComp = M(COMP, this.U);
    this.mFX = M(FXAA, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uSharp: { value: 0.3 } });
    this.sunNDC = new THREE.Vector3();
  }
  rt(w, h, opt = {}) { return new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), { type: opt.type || this.type, depthBuffer: !!opt.depth, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, ...opt.extra }); }
  setSize(w, h) {
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h;
    for (const k of ['main', 'ldr', 'aoT', 'shaftT', ...(this.mips || []).map((_, i) => 'mip' + i)]) if (this[k]) this[k].dispose();
    const dt = new THREE.DepthTexture(w, h); dt.type = THREE.UnsignedIntType;
    this.main = this.rt(w, h, { depth: true, extra: { depthTexture: dt } });
    this.ldr = this.rt(w, h, { type: THREE.UnsignedByteType });
    this.aoT = this.rt(w >> 1, h >> 1, { type: THREE.UnsignedByteType });
    this.mips = []; let mw = w, mh = h;
    for (let i = 0; i < 5; i++) { mw = Math.max(1, mw >> 1); mh = Math.max(1, mh >> 1); this.mips.push(this.rt(mw, mh)); this['mip' + i] = this.mips[i]; }
    this.ups = this.mips.map(m => this.rt(m.width, m.height));
    this.shaftT = this.rt(w >> 2, h >> 2);
  }
  pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.qs, this.cam); }
  // P: the grade and atmosphere for this frame (see gradeFor in game.js)
  render(scene, camera, P) {
    const r = this.r;
    if (this.quality === 'low') { r.setRenderTarget(null); r.render(scene, camera); return; }
    const size = r.getDrawingBufferSize(this._sz || (this._sz = new THREE.Vector2()));
    this.setSize(size.x, size.y);
    r.setRenderTarget(this.main); r.render(scene, camera);
    const U = this.U, hi = this.quality === 'high';
    camera.updateMatrixWorld();
    U.uProjInv.value.copy(camera.projectionMatrixInverse); U.uCamW.value.copy(camera.matrixWorld); U.uCamPos.value.setFromMatrixPosition(camera.matrixWorld);
    // bloom: bright pass into a mip chain and back up
    let src = this.main.texture;
    for (let i = 0; i < this.mips.length; i++) {
      const m = this.mips[i]; this.mDown.uniforms.tSrc.value = src; this.mDown.uniforms.uTexel.value.set(1 / (i ? this.mips[i - 1].width : this.w), 1 / (i ? this.mips[i - 1].height : this.h));
      this.mDown.uniforms.uFirst.value = i === 0 ? 1 : 0; this.mDown.uniforms.uThresh.value = P.bloomThresh; this.pass(this.mDown, m); src = m.texture;
    }
    let up = this.mips[this.mips.length - 1].texture;
    for (let i = this.mips.length - 2; i >= 0; i--) {
      this.mUp.uniforms.tSrc.value = up; this.mUp.uniforms.tBase.value = this.mips[i].texture; this.mUp.uniforms.uTexel.value.set(1 / this.mips[i + 1].width, 1 / this.mips[i + 1].height);
      this.pass(this.mUp, this.ups[i]); up = this.ups[i].texture;
    }
    U.tBloom.value = up;
    // light shafts toward the sun, when it is up and roughly ahead
    this.sunNDC.copy(P.sunDir).multiplyScalar(500).add(U.uCamPos.value).project(camera);
    const ahead = this.sunNDC.z < 1, sx = this.sunNDC.x * 0.5 + 0.5, sy = this.sunNDC.y * 0.5 + 0.5;
    const near = Math.max(0, 1 - Math.max(0, Math.hypot(sx - 0.5, sy - 0.5) - 0.4) * 1.2);
    const sk = ahead ? P.shaft * near : 0;
    U.uUseShaft.value = sk > 0.01 ? 1 : 0;
    if (U.uUseShaft.value) { this.mShaft.uniforms.tSrc.value = this.main.texture; this.mShaft.uniforms.tDepth.value = this.main.depthTexture; this.mShaft.uniforms.uSun.value.set(sx, sy); this.mShaft.uniforms.uK.value = sk; this.pass(this.mShaft, this.shaftT); U.tShaft.value = this.shaftT.texture; }
    // ambient occlusion
    U.uUseAO.value = hi ? 1 : 0;
    if (hi) { this.mAO.uniforms.tDepth.value = this.main.depthTexture; this.mAO.uniforms.uTexel.value.set(1 / this.w, 1 / this.h); this.mAO.uniforms.uProjInv.value.copy(camera.projectionMatrixInverse); this.mAO.uniforms.uRad.value = P.aoRad || 1.4; this.pass(this.mAO, this.aoT); U.tAO.value = this.aoT.texture; }
    U.tScene.value = this.main.texture; U.tDepth.value = this.main.depthTexture; U.uTexel.value.set(1 / this.w, 1 / this.h);
    U.uSunDir.value.copy(P.sunDir); U.uHaze.value.copy(P.haze); U.uHazeSun.value.copy(P.hazeSun); U.uHazeK.value = P.hazeK; U.uHazeH.value = P.hazeH; U.uHazeStart.value = P.hazeStart || 0;
    U.uExpo.value = P.expo; U.uSat.value = P.sat; U.uContrast.value = P.contrast; U.uBloomK.value = P.bloom; U.uVig.value = P.vig + (P.speedK || 0) * 0.12; U.uSpeed.value = P.speedK || 0; U.uTime.value = (U.uTime.value + 1.618) % 64;
    U.uLift.value.copy(P.lift); U.uGain.value.copy(P.gain); U.uShadowT.value.copy(P.shadowT); U.uHighT.value.copy(P.highT); U.uAOK.value = P.aoK ?? 0.85;
    this.pass(this.mComp, this.ldr);
    this.mFX.uniforms.tSrc.value = this.ldr.texture; this.mFX.uniforms.uTexel.value.set(1 / this.w, 1 / this.h);
    // sharpen more the more the frame is stretched to fit the screen (a 2x frame on a 3x phone)
    const cw = (r.domElement.clientWidth || this.w) * (globalThis.devicePixelRatio || 1);
    this.mFX.uniforms.uSharp.value = Math.min(1, Math.max(0.35, 0.35 + (cw / this.w - 1) * 0.9));
    this.pass(this.mFX, null);
  }
}
