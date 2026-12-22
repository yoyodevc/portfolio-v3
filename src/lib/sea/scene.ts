// Puts the sea, the sky and the boats together and keeps them moving. Plain WebGL 2, no libraries.
//
// Each frame has two passes. The first draws the boats upside down into a small picture. The second
// draws sky and water over the whole screen, looks the boats' reflections up in that picture, and
// then draws the boats themselves.
import { context } from './context.ts';
import { buildRig, linear, paints, SAIL, SAIL_SPAN, type Boat } from './boats.ts';
import { Cloth, COLS, ROWS } from './cloth.ts';
import { add, clamp, cross, dot, lookAt, mix, model, multiply, norm, perspective, point, random, scale, sub, unmodel, type Mat, type V2, type V3 } from './math.ts';
import { FOV, HORIZON, shots, TAN, type Shot, type ShotName } from './shots.ts';
import * as code from './shaders.ts';
import { manilaHour, moonPhase, skyAt, type Sky } from './sky.ts';

export type Options = {
  shot: ShotName;
  hour?: number;
  /** Draw single pictures on request instead of a moving scene. */
  still?: boolean;
  /** Keep going however slow it is. For tests on machines without a graphics card. */
  force?: boolean;
  /** Called when the scene can't go on, so the page can show its still picture again. */
  onStop?: () => void;
};
type Program = { p: WebGLProgram; u: Record<string, WebGLUniformLocation> };
type Afloat = Boat & { cloth?: Cloth; sheet?: WebGLTexture; m: Mat };

const FLIP = new Float32Array([1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
const STRIDE = 44;

export class Sea {
  /** The colour text on the sky should have right now. */
  ink = '';
  wind = 0.45;
  private gl: WebGL2RenderingContext;
  private programs: Record<'sea' | 'rig' | 'sail' | 'name' | 'light', Program>;
  private rigs: { vao: WebGLVertexArrayObject; count: number }[];
  private grids: { vao: WebGLVertexArrayObject; count: number }[];
  private lights = { vao: null as WebGLVertexArrayObject | null, buffer: null as WebGLBuffer | null, count: 0 };
  private empty: WebGLVertexArrayObject;
  private mirror = { fbo: null as WebGLFramebuffer | null, colour: null as WebGLTexture | null, depth: null as WebGLRenderbuffer | null, w: 0, h: 0 };
  private name: { texture: WebGLTexture; corners: Float32Array } | null = null;
  private shot: Shot;
  private near: Afloat[] = [];
  private far: Afloat[] = [];
  /** Boats already rigged for the other places, so arriving there costs nothing. */
  private ready = new Map<Shot, { aspect: number; near: Afloat[]; far: Afloat[] }>();
  private sky: Sky;
  private hour: number;
  private wantHour: number;
  private cover = 0.45;
  private wantCover = 0.45;
  private wantWind = 0.45;
  private progress = 0;
  private wantProgress = 0;
  private look: V2 = [0, 0];
  private wantLook: V2 = [0, 0];
  private rings: { x: number; z: number; age: number; force: number }[] = [];
  private held: { boat: Afloat; far: number } | null = null;
  private eye: V3 = [0, 1, 0];
  private basis: V3[] = [];
  private vp: Mat = new Float32Array(16);
  private aspect = 1.6;
  private quality = 1;
  private frame = 0;
  private last = 0;
  private owed = 0;
  private time = 4;
  private slow = 0;
  private shown = true;
  private lazy = false;
  private watchers: { disconnect(): void }[] = [];

  constructor(private canvas: HTMLCanvasElement, private options: Options) {
    const gl = context(canvas, options.force);
    this.gl = gl;
    this.shot = shots[options.shot];
    this.hour = this.wantHour = options.hour ?? this.shot.hour ?? manilaHour();
    this.sky = skyAt(this.hour);
    this.ink = this.sky.ink;
    this.programs = {
      sea: this.build(code.SEA_V, code.SEA_F), rig: this.build(code.RIG_V, code.RIG_F), sail: this.build(code.SAIL_V, code.SAIL_F),
      name: this.build(code.NAME_V, code.NAME_F), light: this.build(code.LIGHT_V, code.LIGHT_F),
    };
    this.empty = gl.createVertexArray();
    this.rigs = [true, false].map((fine) => {
      const data = buildRig(fine), vao = this.mesh(data);
      for (const [i, n, at] of [[0, 3, 0], [1, 3, 12], [2, 3, 24], [3, 2, 36]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, STRIDE, at); }
      return { vao, count: (data.length * 4) / STRIDE };
    });
    this.grids = [[78, 62], [16, 12]].map(([w, h]) => {
      const at: number[] = [], order: number[] = [];
      for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) at.push(i / w, j / h);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = j * (w + 1) + i, b = a + w + 1; order.push(a, a + 1, b, b, a + 1, b + 1); }
      const vao = this.mesh(new Float32Array(at));
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(order), gl.STATIC_DRAW);
      return { vao, count: order.length };
    });
    this.layout();
    this.draw();
    const resized = new ResizeObserver(() => { this.layout(); this.draw(); });
    resized.observe(canvas);
    canvas.addEventListener('webglcontextlost', () => this.stop(), { once: true });
    this.watchers.push(resized);
    this.play();
  }

  // ---------- What the page can change ----------

  setHour(hour: number, now = false) {
    this.wantHour = hour;
    this.ink = skyAt(hour).ink;
    if (now || this.options.still) { this.hour = hour; this.sky = skyAt(hour); }
    this.nudge();
  }
  /** Wind in km/h and cloud cover from 0 to 1. */
  setWeather(wind: number, cover: number) { this.wantWind = clamp(wind / 30, 0.18, 1.15); this.wantCover = clamp(cover); if (this.options.still) { this.wind = this.wantWind; this.cover = this.wantCover; } this.nudge(); }
  /** How far along the camera's path, from 0 to 1. */
  setProgress(p: number) { this.wantProgress = clamp(p); if (this.options.still) this.progress = this.wantProgress; this.nudge(); }
  setShot(name: ShotName) {
    if (this.shot === shots[name]) return;
    this.shot = shots[name]; this.held = null; this.progress = this.wantProgress;
    this.layout(true); this.nudge();
  }
  /** Stops drawing while nobody can see it. */
  setShown(on: boolean) { this.shown = on; if (on) { this.last = 0; this.play(); this.nudge(); } }

  /** Stands the page's own heading on the horizon as one flat sheet, exactly where the page had it. */
  setName(picture: HTMLCanvasElement, box: { x: number; y: number; w: number; h: number }) {
    const gl = this.gl, rest = this.shot.camera(this.aspect, 0), [r, u, f] = this.axes(rest), W = this.canvas.clientWidth, H = this.canvas.clientHeight;
    const at = (x: number, y: number): V3 => { const d = add(add(f, scale(r, (x / W * 2 - 1) * TAN * this.aspect)), scale(u, (1 - y / H * 2) * TAN)); return add(rest.eye, scale(d, 58 / -d[2])); };
    const texture = this.name?.texture ?? gl.createTexture();
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D);
    this.filter(gl.LINEAR_MIPMAP_LINEAR);
    this.name = { texture, corners: new Float32Array([at(box.x, box.y + box.h), at(box.x + box.w, box.y + box.h), at(box.x + box.w, box.y), at(box.x, box.y)].flat()) };
    this.nudge();
  }
  clearName() { if (this.name) this.gl.deleteTexture(this.name.texture); this.name = null; }

  /** The pointer moved. Both numbers go from -1 to 1. */
  point(x: number, y: number, speed: number) {
    this.wantLook = [x, y];
    if (this.held) {
      const { eye, dir } = this.ray(x, y), { boat, far } = this.held;
      boat.cloth!.pull(unmodel(boat.m, add(eye, scale(dir, far)), true));
      return;
    }
    if (speed > 0.002) { const hit = this.hit(x, y); if (hit) hit.boat.cloth!.puff(hit.u, hit.v, Math.min(speed * 0.5, 0.02)); }
  }
  /** True when a sail was under the pointer and is now being held. */
  press(x: number, y: number): boolean {
    const hit = this.hit(x, y);
    if (hit) { const at = point(hit.boat.m, hit.boat.cloth!.grab(hit.u, hit.v)); this.held = { boat: hit.boat, far: dot(sub(at, this.eye), this.ray(x, y).dir) }; return true; }
    const { eye, dir } = this.ray(x, y);
    if (dir[1] < -0.005) { const k = -eye[1] / dir[1]; if (k < 90) this.rings = [{ x: eye[0] + dir[0] * k, z: eye[2] + dir[2] * k, age: 0, force: 0.30 }, ...this.rings].slice(0, 6); }
    return false;
  }
  release() { this.held?.boat.cloth!.release(); this.held = null; }
  over(x: number, y: number) { return !!this.hit(x, y); }

  stop() { cancelAnimationFrame(this.frame); this.frame = 0; this.watchers.forEach((w) => w.disconnect()); this.watchers = []; this.options.onStop?.(); }
  dispose() { this.options.onStop = undefined; this.stop(); this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }

  // ---------- Frames ----------

  private play() { if (!this.options.still && !this.lazy && !this.frame && this.watchers.length) this.frame = requestAnimationFrame(this.tick); }
  private nudge() { if ((this.options.still || this.lazy) && this.shown && !this.frame) this.frame = requestAnimationFrame(() => { this.frame = 0; this.settle(1); this.draw(); }); }
  private settle(k: number) {
    this.progress = mix(this.progress, this.wantProgress, k);
    this.wind = mix(this.wind, this.wantWind, k * 0.2); this.cover = mix(this.cover, this.wantCover, k * 0.2);
    this.look = [mix(this.look[0], this.wantLook[0], k * 0.35), mix(this.look[1], this.wantLook[1], k * 0.35)];
    if (Math.abs(this.wantHour - this.hour) > 0.002) { this.hour = mix(this.hour, this.wantHour, k * 0.6); this.sky = skyAt(this.hour); }
  }
  private tick = (now: number) => {
    this.frame = 0;
    const dt = this.last ? Math.min(now - this.last, 400) : 16; this.last = now;
    this.pace(dt);
    if (!this.watchers.length) return;
    this.time += Math.min(dt, 50) / 1000;
    this.settle(1 - Math.exp(-dt / 110));
    this.owed = Math.min(this.owed + dt, 50);
    for (; this.owed >= 16; this.owed -= 16.667) for (const b of this.near) b.cloth!.step(this.wind);
    for (const r of this.rings) r.age += dt / 1000;
    this.rings = this.rings.filter((r) => r.age < 5);
    this.draw();
    if (this.shown) this.play();
  };
  /** Watches the frame rate: first fewer pixels, then only draw on scroll, and at worst hand back to the still picture. */
  private pace(dt: number) {
    if (this.options.force) return;
    this.slow = dt > 24 ? this.slow + (dt > 120 ? 4 : 1) : Math.max(0, this.slow - 1);
    if (this.slow < 28) return;
    this.slow = 0;
    if (dt > 120 && this.quality < 1) return this.stop();
    if (this.quality > 0.5) { this.quality *= 0.72; this.layout(); } else this.lazy = true;
  }

  private layout(fresh = false) {
    const { canvas, gl } = this, w = canvas.clientWidth || 1, h = canvas.clientHeight || 1, ratio = Math.min(devicePixelRatio || 1, w < 700 ? 2 : 1.75) * this.quality;
    canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
    const before = this.aspect; this.aspect = w / h;
    if (fresh || !this.near.length || Math.abs(before - this.aspect) > 0.004) { ({ near: this.near, far: this.far } = this.rigUp(this.shot)); this.scatter(); }
    const m = this.mirror; m.w = Math.max(2, canvas.width >> 1); m.h = Math.max(2, canvas.height >> 1);
    m.fbo ??= gl.createFramebuffer(); m.colour ??= gl.createTexture(); m.depth ??= gl.createRenderbuffer();
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, m.colour); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, m.w, m.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); this.filter(gl.LINEAR);
    gl.bindRenderbuffer(gl.RENDERBUFFER, m.depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, m.w, m.h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, m.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, m.colour, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, m.depth); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  private rigUp(shot: Shot) {
    const had = this.ready.get(shot);
    if (had && Math.abs(had.aspect - this.aspect) < 0.004) return had;
    const near = shot.boats(this.aspect).map((b, i): Afloat => {
      const same = had?.near[i]?.seed === b.seed ? had.near[i] : undefined;
      return { ...b, m: new Float32Array(16), cloth: same?.cloth ?? new Cloth(SAIL, b.seed), sheet: same?.sheet ?? this.gl.createTexture() };
    });
    for (const b of had?.near ?? []) if (!near.some((n) => n.sheet === b.sheet)) this.gl.deleteTexture(b.sheet!);
    const all = { aspect: this.aspect, near, far: (shot.fleet?.(this.aspect) ?? []).map((b): Afloat => ({ ...b, m: new Float32Array(16) })) };
    this.ready.set(shot, all);
    return all;
  }
  /** How far down the picture the sea begins, in CSS pixels, before anything is scrolled. */
  get waterline() { const { eye, target } = this.shot.camera(this.aspect, 0); return (this.canvas.clientHeight / 2) * (1 + (target[1] - eye[1]) / (Math.hypot(target[0] - eye[0], target[2] - eye[2]) * TAN)); }
  /** Rigs the boats of a place the camera will visit later. */
  prepare(name: ShotName) { this.rigUp(shots[name]); }

  /** Spreads the lights over the water the high camera sees, thinner where the words are. */
  private scatter() {
    const gl = this.gl, total = this.shot.crowd ?? 0; this.lights.count = total;
    if (!total) return;
    const next = random(5), end = this.shot.camera(this.aspect, 1), [r, u, f] = this.axes(end), data = new Float32Array(total * 4), wide = this.aspect >= 0.8;
    for (let i = 0; i < total;) {
      const x = next() * 2.1 - 1.05, y = mix(-1.05, HORIZON - 0.012, next() ** (wide ? 0.36 : 0.36));
      if (wide ? x < 0.02 && y < HORIZON - 0.18 && next() > 0.12 + 0.6 * clamp((x + 0.25) * 3) : next() > 0.06 + 0.94 * clamp((y + 0.35) * 2)) continue;
      const d = add(add(f, scale(r, x * TAN * this.aspect)), scale(u, y * TAN));
      if (d[1] > -0.006) continue;
      const k = end.eye[1] / -d[1];
      data.set([end.eye[0] + d[0] * k, end.eye[2] + d[2] * k, clamp(Math.hypot(x - 0.3, y) * 0.6 + next() * 0.2, 0, 0.98), next()], i++ * 4);
    }
    const l = this.lights; l.vao ??= gl.createVertexArray(); l.buffer ??= gl.createBuffer();
    gl.bindVertexArray(l.vao); gl.bindBuffer(gl.ARRAY_BUFFER, l.buffer); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
  }

  private axes({ eye, target }: { eye: V3; target: V3 }): [V3, V3, V3] { const f = norm(sub(target, eye)), r = norm(cross(f, [0, 1, 0])); return [r, cross(r, f), f]; }

  draw() {
    const { gl, canvas, sky, time: t } = this, W = canvas.width, H = canvas.height;
    const cam = this.shot.camera(this.aspect, this.progress), still = this.options.still ? 0 : 1;
    // A hand-held camera: it follows the pointer a little and breathes with the swell.
    const [r0] = this.axes(cam), sway = 1 + this.progress * 5;
    this.eye = add(add(cam.eye, scale(r0, this.look[0] * 0.34 * sway)), [0, (this.look[1] * 0.10 + 0.018 * Math.sin(t * 0.8) * still) * sway, 0]);
    const view = { eye: this.eye, target: add(cam.target, scale(r0, -this.look[0] * 0.10)) };
    this.basis = this.axes(view);
    this.vp = multiply(perspective((FOV * Math.PI) / 180, this.aspect, 0.4, 900), lookAt(view.eye, view.target));

    for (const b of [...this.near, ...this.far]) {
      const swell = (k: number) => Math.sin(t * k + b.seed * 41) * still, big = 0.45 + this.wind * 0.8;
      b.m = model([b.at[0], 0.045 * swell(0.95) * big, b.at[1]], b.size, b.yaw + 0.012 * swell(0.31), 0.030 * swell(0.72) * big, 0.018 * Math.sin(t * 1.1 + b.seed * 17) * still * big);
    }
    for (const b of this.near) {
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, b.sheet!);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, COLS, ROWS, 0, gl.RGBA, gl.FLOAT, b.cloth!.moved); this.filter(gl.NEAREST);
    }

    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(true);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.mirror.fbo); gl.viewport(0, 0, this.mirror.w, this.mirror.h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    this.things(multiply(this.vp, FLIP), [this.eye[0], -this.eye[1], this.eye[2]]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.clear(gl.DEPTH_BUFFER_BIT);

    const { p, u } = this.programs.sea, night = sky.stars > 0 && this.shot.moon && sky.height > 9 ? this.shot.moon(this.aspect) : null, [across, up] = night ?? [this.shot.sun(this.aspect), sky.height * (this.shot.sink?.(this.aspect) ?? 1)];
    const a = (across * Math.PI) / 180, h = (up * Math.PI) / 180, sun: V3 = [Math.sin(a) * Math.cos(h), Math.sin(h), -Math.cos(a) * Math.cos(h)];
    gl.useProgram(p); gl.bindVertexArray(this.empty); gl.disable(gl.DEPTH_TEST);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.mirror.colour); gl.uniform1i(u.mirror, 1);
    gl.uniform3fv(u.eye, this.eye); ['right', 'up', 'ahead'].forEach((n, i) => gl.uniform3fv(u[n], this.basis[i])); gl.uniform2f(u.lens, TAN * this.aspect, TAN); gl.uniform2f(u.size, W, H); gl.uniformMatrix4fv(u.vp, false, this.vp);
    for (const n of ['low', 'high', 'near', 'deep', 'glow'] as const) gl.uniform3fv(u[n], sky[n]);
    gl.uniform3fv(u.sun, sun);
    const more = { disc: sky.disc, stars: sky.stars, lamp: sky.lamp, t, wind: this.wind, cover: this.cover, phase: moonPhase(), haze: this.haze, calm: this.shot.calm(this.aspect) * (1 - this.progress * 0.6), drift: 0 };
    for (const [n, v] of Object.entries(more)) gl.uniform1f(u[n], v);
    gl.uniform1i(u.hullCount, this.near.length); gl.uniform4fv(u.hulls, this.near.flatMap((b) => [b.at[0], b.at[1], b.size, 0])); gl.uniform2fv(u.turns, this.near.flatMap((b) => [Math.cos(b.yaw), Math.sin(b.yaw)]));
    gl.uniform4fv(u.rings, Array.from({ length: 6 }, (_, i) => this.rings[i]).flatMap((q) => (q ? [q.x, q.z, q.age, q.force] : [0, 0, 0, 0])));
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.DEPTH_TEST);
    this.things(this.vp, this.eye);
    const show = clamp((this.progress - 0.42) * 2);
    if (this.lights.count && this.lights.vao && show > 0) {
      const { p, u } = this.programs.light; gl.useProgram(p); gl.bindVertexArray(this.lights.vao); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      gl.uniformMatrix4fv(u.vp, false, this.vp); gl.uniform3fv(u.eye, this.eye); gl.uniform1f(u.t, t); gl.uniform1f(u.show, show); gl.uniform1f(u.px, H / TAN / 2); gl.uniform1f(u.stars, Math.max(sky.stars, sky.lamp * 0.9));
      gl.uniform3fv(u.pal, CROWD); gl.drawArrays(gl.POINTS, 0, this.lights.count); gl.depthMask(true); gl.disable(gl.BLEND);
    }
  }

  private get haze() { return mix(0.0026, 0.0010, this.progress) * (1 + this.cover * 0.5); }

  /** Name, boats and sails, for one camera. */
  private things(vp: Mat, eye: V3) {
    const { gl, sky, time: t } = this, { name, rig, sail } = this.programs;
    if (this.name && this.progress < 0.7) {
      const { p, u } = name; gl.useProgram(p); gl.bindVertexArray(this.grids[1].vao); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.name.texture); gl.uniform1i(u.letters, 0); gl.uniformMatrix4fv(u.vp, false, vp); gl.uniform3fv(u.corner, this.name.corners);
      gl.uniform3fv(u.ink, (sky.ink.match(/\w\w/g) ?? []).map((c) => parseInt(c, 16) / 255)); gl.uniform1f(u.show, 1 - clamp((this.progress - 0.08) * 5)); gl.uniform3fv(u.eye, eye);
      gl.drawElements(gl.TRIANGLES, this.grids[1].count, gl.UNSIGNED_SHORT, 0); gl.depthMask(true); gl.disable(gl.BLEND);
    }
    const light = (u: Program['u']) => {
      gl.uniformMatrix4fv(u.vp, false, vp); gl.uniform3fv(u.eye, eye); gl.uniform3fv(u.low, sky.low); gl.uniform1f(u.haze, this.haze); gl.uniform1f(u.t, t); gl.uniform1f(u.lamp, sky.lamp);
      for (const n of ['ambient', 'key', 'through', 'from'] as const) if (u[n]) gl.uniform3fv(u[n], sky[n]);
    };
    const all = [...this.far, ...this.near], detail = (b: Afloat) => (b.cloth ? 0 : 1);
    gl.useProgram(rig.p); light(rig.u);
    for (const b of all) {
      const mesh = this.rigs[detail(b)]; gl.bindVertexArray(mesh.vao); gl.uniformMatrix4fv(rig.u.model, false, b.m); gl.uniform3fv(rig.u.trim, b.trim.flatMap(linear)); gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
    }
    gl.useProgram(sail.p); light(sail.u); gl.uniform3fv(sail.u.corner, SAIL.flat()); gl.uniform2fv(sail.u.span, SAIL_SPAN); gl.uniform1f(sail.u.wind, this.wind); gl.uniform1i(sail.u.sheet, 2); gl.uniform1f(sail.u.stitches, 0);
    for (const b of all) {
      const mesh = this.grids[detail(b)], sum = b.stripes.reduce((n, s) => n + s[1], 0), cols: number[] = [], stops: number[] = []; let at = 0;
      for (const [c, w] of b.stripes) { stops.push(at / sum); at += w; cols.push(...linear(c)); }
      for (const c of b.points ?? []) cols.push(...linear(c));
      while (cols.length < 36) cols.push(0); while (stops.length < 12) stops.push(2);
      if (b.sheet) { gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, b.sheet); }
      gl.uniform1f(sail.u.simulated, b.cloth ? 1 : 0); gl.uniform1f(sail.u.seed, b.seed); gl.uniform1i(sail.u.kind, b.points || b.kind !== 1 ? b.kind : 0); gl.uniform1i(sail.u.count, b.stripes.length);
      gl.uniform3fv(sail.u.cols, cols); gl.uniform1fv(sail.u.stops, stops); gl.uniformMatrix4fv(sail.u.model, false, b.m);
      gl.bindVertexArray(mesh.vao); gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
    }
  }

  // ---------- Pointing at things ----------

  private ray(x: number, y: number) { const [r, u, f] = this.basis; return { eye: this.eye, dir: norm(add(add(f, scale(r, x * TAN * this.aspect)), scale(u, y * TAN))) }; }
  /** The nearest simulated sail under the pointer, and where on it. */
  private hit(x: number, y: number) {
    if (this.progress > 0.35) return null;
    const { eye, dir } = this.ray(x, y), [bl, br, tr, tl] = SAIL, flat = norm(cross(sub(br, bl), sub(tl, bl)));
    for (const boat of [...this.near].reverse()) {
      const e = unmodel(boat.m, eye, true), d = unmodel(boat.m, dir, false), k = dot(sub(bl, e), flat) / dot(d, flat);
      if (!(k > 0)) continue;
      const p = add(e, scale(d, k)); let u = 0.5, v = 0.5;
      for (let i = 0; i < 6; i++) { // undo the four-cornered shape a step at a time
        const lx = mix(bl[0], tl[0], v), rx = mix(br[0], tr[0], v), ly = mix(bl[1], br[1], u), hy = mix(tl[1], tr[1], u);
        u = (p[0] - lx) / (rx - lx); v = (p[1] - ly) / (hy - ly);
      }
      if (u > -0.02 && u < 1.02 && v > 0.02 && v < 0.98) return { boat, u, v };
    }
    return null;
  }

  // ---------- WebGL helpers ----------

  private build(vertex: string, fragment: string): Program {
    const gl = this.gl, p = gl.createProgram(), u: Program['u'] = {};
    for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const s = gl.createShader(kind)!; gl.shaderSource(s, source); gl.compileShader(s); gl.attachShader(p, s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'program');
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i)!.name; u[n.replace('[0]', '')] = gl.getUniformLocation(p, n)!; }
    return { p, u };
  }
  private mesh(data: Float32Array) { const gl = this.gl, vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data as Float32Array<ArrayBuffer>, gl.STATIC_DRAW); return vao; }
  private filter(min: number) {
    const gl = this.gl;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, min === gl.NEAREST ? gl.NEAREST : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
}
const CROWD = ['#ffffff', '#fff2c4', '#ffffff', '#d9f4ff', '#ffffff', '#ffe08a'].flatMap((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255));
export { paints };
