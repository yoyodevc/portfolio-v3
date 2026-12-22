// A small spectral light tracer for flat glass shapes, in WebGL 2, with no libraries.
//
// Every frame it sends out thousands of rays, each with one wavelength. A ray that meets glass
// reflects or refracts by the Fresnel equations, and the glass bends blue more than red, which is
// what splits white light into colour. All the ray math runs in fragment shaders: positions and
// directions live in float textures and each pass moves every ray to its next surface. The paths
// are drawn as additive lines and averaged over time, so the picture sharpens while the light
// holds still, then the loop stops and costs nothing.
//
// scripts/light.mjs is the same tracer on the CPU. It draws the still pictures shown first.
import { sceneOf, type SceneName, type View } from './scenes.ts';
import shapes from './shapes.json';

type Vec = [number, number];

const IOR: Vec = [1.32, 1.85]; // red end, blue end. Real glass is subtler than this.
const BOUNCES = 12;
const ENOUGH = 480; // frames until the still picture is clean

const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
`;
const RNG = `
uint hash(uint x) { x ^= x >> 16; x *= 0x7feb352dU; x ^= x >> 15; x *= 0x846ca68bU; x ^= x >> 16; return x; }
float rnd(inout uint s) { s = hash(s + 0x9e3779b9U); return float(s >> 8) / 16777216.; }
`;
const FULL = `#version 300 es
void main() { gl_Position = vec4(vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2. - 1., 0, 1); }`;

// Ray state: A = position, direction. B = wavelength 0..1, brightness, seed.
const EMIT = `${HEAD}${RNG}
uniform uint uFrame; uniform int uSize; uniform vec2 uPos, uDir; uniform float uWidth;
layout(location = 0) out vec4 A; layout(location = 1) out vec4 B;
void main() {
  ivec2 q = ivec2(gl_FragCoord.xy); uint s = hash(uint(q.x + q.y * uSize) + uFrame * 28672U);
  float x = rnd(s) * 2. - 1.;
  A = vec4(uPos + vec2(-uDir.y, uDir.x) * x * uWidth, uDir);
  B = vec4(rnd(s), 1., rnd(s), 0.);
}`;

const step = (loops: number) => `${HEAD}${RNG}
uniform sampler2D tA, tB, uSeg; uniform uint uFrame; uniform int uBounce;
uniform float uScale; uniform vec2 uOff, uIor; uniform vec4 uBox[${loops}]; uniform ivec2 uRange[${loops}];
layout(location = 0) out vec4 A; layout(location = 1) out vec4 B;
void main() {
  ivec2 q = ivec2(gl_FragCoord.xy); vec4 a = texelFetch(tA, q, 0), b = texelFetch(tB, q, 0);
  if (b.y <= 0.) { A = a; B = b; return; }
  vec2 p = a.xy, d = a.zw, n = vec2(0), inv = 1. / (d + vec2(equal(d, vec2(0))) * 1e-7); float best = 8.;
  for (int k = 0; k < ${loops}; k++) {
    vec4 box = uBox[k] * uScale + uOff.xyxy; vec2 t0 = (box.xy - p) * inv, t1 = (box.zw - p) * inv, lo = min(t0, t1), hi = max(t0, t1);
    if (min(hi.x, hi.y) < 0. || max(lo.x, lo.y) > min(min(hi.x, hi.y), best)) continue;
    for (int i = uRange[k].x; i < uRange[k].y; i++) {
      vec4 s = texelFetch(uSeg, ivec2(i, 0), 0) * uScale + uOff.xyxy; vec2 e = s.zw - s.xy, r = s.xy - p; float D = d.x * e.y - d.y * e.x;
      if (abs(D) < 1e-9) continue;
      float t = (r.x * e.y - r.y * e.x) / D, w = (r.x * d.y - r.y * d.x) / D;
      if (t > 1e-4 && t < best && w >= 0. && w <= 1.) { best = t; vec4 m = texelFetch(uSeg, ivec2(i, 1), 0); n = normalize(mix(m.xy, m.zw, w)); }
    }
  }
  A = vec4(p + d * best, d); B = b;
  if (best >= 8.) { B.y = 0.; return; }
  uint s = hash(uint(q.x + q.y * 512) + uFrame * 917U + uint(uBounce) * 65537U + uint(b.z * 1e6));
  float c = dot(n, d); bool into = c < 0.; if (!into) n = -n; c = abs(c);
  float ior = mix(uIor.y, uIor.x, b.x), eta = into ? 1. / ior : ior, k = 1. - eta * eta * (1. - c * c), F = 1.;
  if (k > 0.) {
    float ct = sqrt(k), n1 = into ? 1. : ior, n2 = into ? ior : 1., rs = (n1 * c - n2 * ct) / (n1 * c + n2 * ct), rp = (n1 * ct - n2 * c) / (n1 * ct + n2 * c);
    F = .5 * (rs * rs + rp * rp);
  }
  A.zw = rnd(s) < F ? reflect(d, n) : normalize(eta * d + (eta * c - sqrt(max(k, 0.))) * n);
  if (!into) B.y *= .985;
}`;

// One line per ray per bounce. Wavelength to colour is the Wyman, Sloan and Shirley fit of CIE 1931.
const LINE = `${HEAD}
uniform sampler2D tA, tB, tC; uniform int uSize; uniform vec2 uRes; uniform float uGain; out vec3 col;
float g(float x, float m, float a, float b) { float t = (x - m) * (x < m ? a : b); return exp(-.5 * t * t); }
void main() {
  ivec2 q = ivec2(gl_InstanceID % uSize, gl_InstanceID / uSize); vec4 a = texelFetch(tA, q, 0), b = texelFetch(tB, q, 0), c = texelFetch(tC, q, 0);
  if (b.y <= 0.) { gl_Position = vec4(9); col = vec3(0); return; }
  float asp = uRes.x / uRes.y; vec2 p0 = vec2(a.x / asp, a.y), p1 = vec2(c.x / asp, c.y), px = abs((p1 - p0) * uRes);
  float w = mix(400., 690., b.x);
  vec3 X = vec3(1.056 * g(w, 599.8, .0264, .0323) + .362 * g(w, 442., .0624, .0374) - .065 * g(w, 501.1, .049, .0382),
    .821 * g(w, 568.8, .0213, .0247) + .286 * g(w, 530.9, .0613, .0322), 1.217 * g(w, 437., .0845, .0278) + .681 * g(w, 459., .0385, .0725));
  vec3 rgb = mat3(3.2406, -.9689, .0557, -1.5372, 1.8758, -.204, -.4986, .0415, 1.057) * X / WHITE;
  col = rgb * uGain * b.y * length(px) / max(max(px.x, px.y), 1e-3);
  gl_Position = vec4(gl_VertexID == 0 ? p0 : p1, 0, 1);
}`;
const INK = `${HEAD}in vec3 col; out vec4 o; void main() { o = vec4(col, 1); }`;
const COPY = `${HEAD}uniform sampler2D t; uniform float uA; out vec4 o; void main() { o = vec4(texelFetch(t, ivec2(gl_FragCoord.xy), 0).rgb, uA); }`;

// The outline of the glass, drawn once per size: red is the edge, green the inside.
const MASK = (n: number) => `${HEAD}
uniform sampler2D uSeg; uniform vec2 uRes, uOff; uniform float uScale, uPx, uEdge; out vec4 o;
void main() {
  vec2 p = ((gl_FragCoord.xy / uRes * 2. - 1.) * vec2(uRes.x / uRes.y, 1.) - uOff) / uScale; float d = 1e9, s = 1.;
  for (int i = 0; i < ${n}; i++) {
    vec4 v = texelFetch(uSeg, ivec2(i, 0), 0); vec2 e = v.zw - v.xy, w = p - v.xy, b = w - e * clamp(dot(w, e) / dot(e, e), 0., 1.);
    d = min(d, dot(b, b)); bvec3 c = bvec3(p.y >= v.y, p.y < v.w, e.x * w.y > e.y * w.x); if (all(c) || !any(c)) s = -s;
  }
  d = s * sqrt(d) * uScale * uRes.y * .5 / uPx; o = vec4(exp(-abs(d) * .7 / uEdge), smoothstep(.6, -.6, d), 0, 1);
}`;

// Two ways to develop the same light: glowing on black, or as ink on paper.
const SHOW = `${HEAD}
uniform sampler2D t, uMask; uniform float uLight, uExp, uSat, uEdge; out vec4 o;
void main() {
  ivec2 q = ivec2(gl_FragCoord.xy); vec3 c = max(texelFetch(t, q, 0).rgb, 0.) * uExp; vec2 m = texelFetch(uMask, q, 0).rg; float s = (c.r + c.g + c.b) / 3.;
  vec3 v = max(s + (c - s) * uSat, 0.); v = v * v / (v + .03) + m.g * .01 * uEdge * uEdge + m.r * .12; v = v * (1. + v / 9.) / (1. + v);
  vec3 K = vec3(.02, .02, .026), dark = K + (1. - K) * sqrt(v);
  vec3 ink = vec3(.965, .965, .972) * exp(-max(s * 1.6 - (s + (c - s) * min(uSat, 1.)) * 1.2, 0.) * 1.7 - m.g * .03 * uEdge * uEdge - m.r * .34);
  float h = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  o = vec4(mix(dark, ink, uLight) + (h - .5) / 255., 1);
}`;

// The mean of the spectrum above, so that all wavelengths together make white.
function white() {
  const g = (x: number, m: number, a: number, b: number) => Math.exp(-0.5 * ((x - m) * (x < m ? a : b)) ** 2);
  const sum = [0, 0, 0], N = 256;
  for (let i = 0; i < N; i++) {
    const w = 400 + (290 * (i + 0.5)) / N;
    const X = 1.056 * g(w, 599.8, 0.0264, 0.0323) + 0.362 * g(w, 442, 0.0624, 0.0374) - 0.065 * g(w, 501.1, 0.049, 0.0382);
    const Y = 0.821 * g(w, 568.8, 0.0213, 0.0247) + 0.286 * g(w, 530.9, 0.0613, 0.0322);
    const Z = 1.217 * g(w, 437, 0.0845, 0.0278) + 0.681 * g(w, 459, 0.0385, 0.0725);
    sum[0] += 3.2406 * X - 1.5372 * Y - 0.4986 * Z; sum[1] += -0.9689 * X + 1.8758 * Y + 0.0415 * Z; sum[2] += 0.0557 * X - 0.204 * Y + 1.057 * Z;
  }
  return `vec3(${sum.map((v) => (v / N).toFixed(5)).join(',')})`;
}

/** Starts the light on a canvas. Returns null where it can't run well, and the still picture stays. */
export async function startLight(canvas: HTMLCanvasElement, name: SceneName, view: View, onLive: (live: boolean) => void) {
  const force = 'forceLight' in window; // set by hand to test on a machine without a graphics card
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: !force });
  if (!gl || !gl.getExtension('EXT_color_buffer_float')) return null;
  // Without a graphics card this would only make the page slow.
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const card = [gl.RENDERER, info?.UNMASKED_RENDERER_WEBGL].map((k) => k && gl.getParameter(k)).join(' ');
  if (/swiftshader|llvmpipe|software|basic render/i.test(card) && !force) return null;
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  // The canvas has the shape of its box, and the scene covers it: full height, or wider if need be.
  const raw = sceneOf(name, view), loops = shapes[(raw.shape ?? name) as keyof typeof shapes] as Vec[][], box = canvas.getBoundingClientRect();
  const zoom = Math.max(1, (box.width / box.height) * (raw.size[1] / raw.size[0])), by = (v: number[]) => v.map((n) => n * zoom);
  const scene = { ...raw, scale: raw.scale * zoom, off: by(raw.off), from: by(raw.from), aim: by(raw.aim), width: raw.width * zoom, exposure: raw.exposure * zoom };

  // ---- The outline as line segments with smooth normals, plus one bounding box per loop.
  const segs: number[] = [], normals: number[] = [], boxes: number[] = [], ranges: number[] = [];
  for (const l of loops) {
    const n = l.length, first = segs.length / 4;
    const edge = l.map((p, i) => { const q = l[(i + 1) % n]; return [q[1] - p[1], p[0] - q[0]]; });
    const vn = l.map((_, i) => { const a = edge[(i + n - 1) % n], b = edge[i], x = a[0] + b[0], y = a[1] + b[1], h = Math.hypot(x, y); return [x / h, y / h]; });
    l.forEach((p, i) => { const j = (i + 1) % n; segs.push(...p, ...l[j]); normals.push(...vn[i], ...vn[j]); });
    const xs = l.map((p) => p[0]), ys = l.map((p) => p[1]);
    boxes.push(Math.min(...xs) - 1e-3, Math.min(...ys) - 1e-3, Math.max(...xs) + 1e-3, Math.max(...ys) + 1e-3);
    ranges.push(first, segs.length / 4);
  }
  const count = segs.length / 4;

  // ---- Programs. Compiled together, then polled, so the page is never blocked on the compiler.
  const link = (v: string, f: string) => {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]] as const) { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); }
    gl.linkProgram(p);
    return p;
  };
  const linked = { emit: link(FULL, EMIT), step: link(FULL, step(loops.length)), line: link(LINE.replace('WHITE', white()), INK), copy: link(FULL, COPY), mask: link(FULL, MASK(count)), show: link(FULL, SHOW) };
  const all = Object.values(linked);
  if (parallel) while (!all.every((p) => gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR))) await new Promise((r) => setTimeout(r, 30));
  if (gl.isContextLost() || !all.every((p) => gl.getProgramParameter(p, gl.LINK_STATUS))) return null;
  const use = (p: WebGLProgram) => { gl.useProgram(p); return (n: string) => gl.getUniformLocation(p, n); };
  // Uniform lookups are cached per program.
  const P = Object.fromEntries(Object.entries(linked).map(([k, p]) => {
    const at = use(p), u: Record<string, WebGLUniformLocation | null> = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i)!.name.replace('[0]', ''); u[n] = at(n); }
    return [k, { p, u }];
  })) as Record<keyof typeof linked, { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> }>;

  // ---- Textures and targets
  const texture = (w: number, h: number, format: number, data?: Float32Array) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, h);
    if (data) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.FLOAT, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    return t;
  };
  const target = (...ts: WebGLTexture[]) => {
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    ts.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0));
    gl.drawBuffers(ts.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    return f;
  };
  const bind = (unit: number, t: WebGLTexture, u: WebGLUniformLocation | null) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u, unit); };
  const S = 128;
  let rows = view === 'tall' ? 64 : S; // rays per frame = S * rows
  const outline = texture(count, 2, gl.RGBA32F, new Float32Array([...segs, ...normals]));
  const rays = [0, 1].map(() => { const a = texture(S, S, gl.RGBA32F), b = texture(S, S, gl.RGBA32F); return { a, b, f: target(a, b) }; });
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return null;

  const k = Math.min(devicePixelRatio, 1.5, 2400 / box.width), W = Math.round(box.width * k), H = Math.round(box.height * k);
  canvas.width = W; canvas.height = H;
  const now = texture(W, H, gl.RGBA16F), nowF = target(now), sum = texture(W, H, gl.RGBA16F), sumF = target(sum), mask = texture(W, H, gl.RGBA8), maskF = target(mask);
  gl.bindVertexArray(gl.createVertexArray());
  gl.disable(gl.DITHER);
  gl.viewport(0, 0, W, H);
  gl.useProgram(P.mask.p); bind(0, outline, P.mask.u.uSeg);
  gl.bindFramebuffer(gl.FRAMEBUFFER, maskF);
  gl.uniform2f(P.mask.u.uRes, W, H); gl.uniform2fv(P.mask.u.uOff, scene.off); gl.uniform1f(P.mask.u.uScale, scene.scale); gl.uniform1f(P.mask.u.uPx, (H * zoom) / scene.size[1]); gl.uniform1f(P.mask.u.uEdge, scene.edge ?? 1);
  gl.drawArrays(gl.TRIANGLES, 0, 3);

  // ---- One frame
  const rest = scene.aim as Vec;
  let aim: Vec = [...rest], goal: Vec = [...rest], frame = 1, n = 0;
  const isLight = () => document.documentElement.dataset.theme === 'light';
  let shade = isLight() ? 1 : 0;

  function traceFrame(blend: number) {
    const d = [aim[0] - scene.from[0], aim[1] - scene.from[1]], len = Math.hypot(d[0], d[1]);
    gl!.disable(gl!.BLEND); gl!.viewport(0, 0, S, rows);
    let u = P.emit.u; gl!.useProgram(P.emit.p); gl!.bindFramebuffer(gl!.FRAMEBUFFER, rays[0].f);
    gl!.uniform1ui(u.uFrame, frame); gl!.uniform1i(u.uSize, S); gl!.uniform2fv(u.uPos, scene.from); gl!.uniform2f(u.uDir, d[0] / len, d[1] / len); gl!.uniform1f(u.uWidth, scene.width);
    gl!.drawArrays(gl!.TRIANGLES, 0, 3);
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, nowF); gl!.clearColor(0, 0, 0, 0); gl!.clear(gl!.COLOR_BUFFER_BIT);
    for (let b = 0; b < BOUNCES; b++) {
      const from = rays[b & 1], to = rays[1 - (b & 1)];
      gl!.disable(gl!.BLEND); gl!.viewport(0, 0, S, rows);
      u = P.step.u; gl!.useProgram(P.step.p); gl!.bindFramebuffer(gl!.FRAMEBUFFER, to.f);
      bind(0, from.a, u.tA); bind(1, from.b, u.tB); bind(2, outline, u.uSeg);
      if (!b) { gl!.uniform1ui(u.uFrame, frame); gl!.uniform1f(u.uScale, scene.scale); gl!.uniform2fv(u.uOff, scene.off); gl!.uniform2fv(u.uIor, IOR); gl!.uniform4fv(u.uBox, boxes); gl!.uniform2iv(u.uRange, ranges); }
      gl!.uniform1i(u.uBounce, b);
      gl!.drawArrays(gl!.TRIANGLES, 0, 3);
      gl!.enable(gl!.BLEND); gl!.blendFunc(gl!.ONE, gl!.ONE); gl!.viewport(0, 0, W, H);
      u = P.line.u; gl!.useProgram(P.line.p); gl!.bindFramebuffer(gl!.FRAMEBUFFER, nowF);
      bind(0, from.a, u.tA); bind(1, from.b, u.tB); bind(2, to.a, u.tC);
      gl!.uniform1i(u.uSize, S); gl!.uniform2f(u.uRes, W, H); gl!.uniform1f(u.uGain, (H / (S * rows)) * 0.05);
      gl!.drawArraysInstanced(gl!.LINES, 0, 2, S * rows);
    }
    frame++;
    gl!.useProgram(P.copy.p); gl!.bindFramebuffer(gl!.FRAMEBUFFER, sumF); gl!.blendFunc(gl!.SRC_ALPHA, gl!.ONE_MINUS_SRC_ALPHA);
    bind(0, now, P.copy.u.t); gl!.uniform1f(P.copy.u.uA, blend); gl!.drawArrays(gl!.TRIANGLES, 0, 3);
  }
  function show() {
    gl!.disable(gl!.BLEND); gl!.viewport(0, 0, W, H); gl!.bindFramebuffer(gl!.FRAMEBUFFER, null); gl!.useProgram(P.show.p);
    bind(0, sum, P.show.u.t); bind(1, mask, P.show.u.uMask); gl!.uniform1f(P.show.u.uLight, shade); gl!.uniform1f(P.show.u.uExp, scene.exposure); gl!.uniform1f(P.show.u.uSat, scene.sat ?? 1.35); gl!.uniform1f(P.show.u.uEdge, scene.edge ?? 1);
    gl!.drawArrays(gl!.TRIANGLES, 0, 3);
  }

  // ---- A trial. The first small frame warms up the shaders, the second is timed. A device that
  // needs long for a sixteenth of the work keeps the still picture.
  const done = async (limit: number) => {
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)!, from = performance.now();
    gl.flush();
    while (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) { if (performance.now() - from > limit) return Infinity; await new Promise((r) => setTimeout(r, 4)); }
    return performance.now() - from;
  };
  const full = rows;
  rows = 8;
  traceFrame(1); if ((await done(3000)) === Infinity && !force) return null;
  traceFrame(1); if ((await done(60)) > 60 && !force) return null;
  rows = full;

  // ---- The loop. It runs only while the light moves or the picture is still sharpening.
  let raf = 0, visible = true, live = false, last = 0, slow = 0, born = 0, touched = false, dead = false;
  function tick(t: number) {
    raf = 0;
    const dt = t - last; last = t;
    if (dt > 26 && dt < 400) slow++; else slow = Math.max(0, slow - 0.5);
    if (slow > 14) { slow = 0; if (rows > 16) rows /= 2; else if (dt > 45) return stop(); }
    // Once, when it first appears, the beam swings through the glass and comes back to rest.
    if (live && !touched) { born ||= t; const p = (t - born) / 4200; goal = p < 1 ? [rest[0], rest[1] + Math.sin(p * Math.PI * 2) * Math.sin(p * Math.PI) * 0.42] : [...rest]; }
    const dx = goal[0] - aim[0], dy = goal[1] - aim[1], moving = Math.abs(dx) + Math.abs(dy) > 5e-4;
    if (moving) { aim = [aim[0] + dx * 0.16, aim[1] + dy * 0.16]; n = Math.min(n, 5); }
    const to = isLight() ? 1 : 0; shade = Math.abs(to - shade) < 0.01 ? to : shade + (to - shade) * 0.14;
    if (n < ENOUGH) { n++; traceFrame(1 / n); }
    show();
    if (!live && n >= 24) { live = true; onLive(true); }
    if (n < ENOUGH || shade !== to || (live && !touched && t - born < 4300)) queue();
  }
  const queue = () => { if (!raf && visible && !document.hidden && !dead) raf = requestAnimationFrame(tick); };
  const wake = () => { last = performance.now(); queue(); };

  function point(e: PointerEvent) {
    const r = canvas.getBoundingClientRect(), y = e.clientY - r.top;
    if (!live || y < -40 || y > r.height * 1.15) return;
    const x = ((e.clientX - r.left) * 2 - r.width) / r.height, v = 1 - (y * 2) / r.height;
    touched = true;
    goal = [Math.max(x, scene.from[0] + 0.9), v];
    wake();
  }
  const seen = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) wake(); });
  const theme = new MutationObserver(wake);
  const lost = () => stop();
  seen.observe(canvas);
  theme.observe(document.documentElement, { attributeFilter: ['data-theme'] });
  addEventListener('pointermove', point, { passive: true });
  addEventListener('pointerdown', point, { passive: true });
  document.addEventListener('visibilitychange', wake);
  canvas.addEventListener('webglcontextlost', lost);
  wake();

  function stop() {
    if (dead) return;
    dead = true; cancelAnimationFrame(raf); onLive(false);
    seen.disconnect(); theme.disconnect();
    removeEventListener('pointermove', point); removeEventListener('pointerdown', point);
    document.removeEventListener('visibilitychange', wake); canvas.removeEventListener('webglcontextlost', lost);
  }
  return stop;
}
