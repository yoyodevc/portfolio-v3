// Puts the sea, the sky and the boats together and keeps them moving. Plain WebGL 2, no libraries.
//
// Each frame has two passes. The first draws the boats upside down into a small picture. The second
// draws sky and water over the whole screen, looks the boats' reflections up in that picture, and
// then draws the boats themselves. Under sail (see voyage.ts) the water also has real height and a
// wake, and the engine view draws part of the screen again with shaders that show the working.
import { context } from './context.ts';
import { buildRig, linear, paints, SAIL, SAIL_SPAN, type Boat } from './boats.ts';
import { Cloth, COLS, ROWS } from './cloth.ts';
import { add, bow, clamp, cross, dot, lookAt, mix, model, multiply, norm, perspective, point, random, scale, starboard, sub, unmodel, type Mat, type V2, type V3 } from './math.ts';
import { FOV, HORIZON, shots, TAN, type Shot, type ShotName } from './shots.ts';
import { atOnce, gently, type Parts } from './parts.ts';
import { AREA, BLOCK, buildCard, buildLand, buildPalm, buildTree, drawLeaves, EACH, inland, MAP, plant, survey, TREE, type Grove, TILE, type Tile } from './island.ts';
import { Clouds } from './clouds.ts';
import { grain, GRAIN } from './grain.ts';
import { Pace } from './pace.ts';
import reefPicture from './reef.webp';
import type { Hull, Ripples } from './ripples.ts';
import * as code from './shaders.ts';
import { manilaHour, moonPhase, skyAt, type Sky } from './sky.ts';
import type { Spray } from './spray.ts';
import type { Ship, Voyage } from './voyage.ts';

export type Options = {
  shot: ShotName;
  hour?: number;
  /** Draw single pictures on request instead of a moving scene. */
  still?: boolean;
  /** Keep going however slow it is. For tests on machines without a graphics card. */
  force?: boolean;
  /** Something is in front of the scene. Until uncover() it only does what has to be ready before it is seen. */
  covered?: boolean;
  /** How far the scene is, from 0 to 1. */
  onProgress?: (done: number) => void;
  /** Called when the scene can't go on, so the page can show its still picture again. */
  onStop?: () => void;
};
type Mesh = { vao: WebGLVertexArrayObject; count: number };
export type Program = { p: WebGLProgram; u: Record<string, WebGLUniformLocation> };
type Afloat = Ship & { cloth?: Cloth; sheet?: WebGLTexture };
type Made = { p: WebGLProgram; shaders: WebGLShader[] };
/** Everything slow, done before the scene is put together. */
type Before = { gl: WebGL2RenderingContext; programs: Program[]; island: Island | null; sails: Map<number, Cloth>; /** The times between frames in the meantime. */ gaps: number[] };
type Island = { land: ReturnType<typeof buildLand> extends Parts<infer T> ? T : never; wood: ReturnType<typeof plant> extends Parts<infer T> ? T : never; leaves: HTMLCanvasElement };
type Trio = Record<'sea' | 'rig' | 'sail' | 'land' | 'tree', Program>;
/** What a trip needs besides the scene. Downloaded only when someone goes sailing. */
export type Kit = { voyage: Voyage; ripples?: Ripples; spray: Spray };
/** One of the engine's own pictures, and where on the screen to put it, in CSS pixels. */
export type Inset = { kind: 'mirror' | 'wake' | 'cloth'; x: number; y: number; w: number; h: number };

/** Writes down the times between frames until it is stopped, or has plenty. */
function beats() {
  const gaps: number[] = []; let before = 0, on = true;
  const beat = (now: number) => { if (before) gaps.push(now - before); before = now; if (on && gaps.length < 300) requestAnimationFrame(beat); };
  requestAnimationFrame(beat); return { gaps, stop() { on = false; } };
}
/** The colours of a boat as the card wants them. They never change, so once is enough. */
const dressed = new WeakMap<Boat, { trim: Float32Array; cols: Float32Array; stops: Float32Array }>();
function dress(b: Boat) {
  let d = dressed.get(b); if (d) return d;
  const sum = b.stripes.reduce((n, s) => n + s[1], 0), cols = new Float32Array(36), stops = new Float32Array(12).fill(2); let at = 0;
  b.stripes.forEach(([, w], i) => { stops[i] = at / sum; at += w; }); cols.set([...b.stripes.map(([c]) => c), ...(b.points ?? [])].flatMap(linear));
  dressed.set(b, (d = { trim: new Float32Array(b.trim.flatMap(linear)), cols, stops })); return d;
}
const FLIP = new Float32Array([1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
const STRIDE = 48, TURN = Math.PI / 180;

/** Asks the card for a program. It works on it in the background, so ask for all of them before waiting for one. */
function begin(gl: WebGL2RenderingContext, vertex: string, fragment: string, defs: string[] = []): Made {
  const p = gl.createProgram(), shaders = ([[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const).map(([kind, source]) => {
    const s = gl.createShader(kind)!; gl.shaderSource(s, source.replace('\n', `\n${defs.map((d) => `#define ${d}\n`).join('')}`)); gl.compileShader(s); gl.attachShader(p, s); return s;
  });
  gl.linkProgram(p); return { p, shaders };
}
/** Waits for programs without stopping the page. A browser that can't tell stops it in finish() instead. */
async function made(gl: WebGL2RenderingContext, all: Made[], tell?: (done: number) => void) {
  const side = gl.getExtension('KHR_parallel_shader_compile');
  if (side) for (let left = all.length; !gl.isContextLost(); tell?.(1 - left / all.length)) {
    left = all.filter((m) => !gl.getProgramParameter(m.p, side.COMPLETION_STATUS_KHR)).length;
    if (!left) break;
    await new Promise((r) => setTimeout(r, 16));
  }
}
function finish(gl: WebGL2RenderingContext, { p, shaders }: Made): Program {
  const u: Program['u'] = {};
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(shaders.map((s) => gl.getShaderInfoLog(s)).find(Boolean) || gl.getProgramInfoLog(p) || 'program');
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i)!.name; u[n.replace('[0]', '')] = gl.getUniformLocation(p, n)!; }
  if (u.grain) { gl.useProgram(p); gl.uniform1i(u.grain, GRAIN); }
  return { p, u };
}
const starts = (gl: WebGL2RenderingContext, defs: string[] = []) => [begin(gl, code.SEA_V, code.SEA_F(), defs), begin(gl, code.RIG_V, code.RIG_F, defs), begin(gl, code.SAIL_V, code.SAIL_F, defs), begin(gl, code.LAND_V, code.LAND_F, defs), begin(gl, code.TREE_V, code.TREE_F, defs)];
const extras = (gl: WebGL2RenderingContext) => [begin(gl, code.NAME_V, code.NAME_F), begin(gl, code.LIGHT_V, code.LIGHT_F), begin(gl, ...Clouds.source)];

/** Fills the sails of a place, a little at a time. */
async function hoist(shot: Shot, aspect: number) {
  const sails = new Map<number, Cloth>();
  for (const { seed } of shot.boats(aspect)) { const sail = new Cloth(SAIL, seed, false); await gently(sail.fill()); sails.set(seed, sail); }
  return sails;
}

export class Sea {
  /** The colour text on the sky should have right now. */
  ink = '';
  wind = 0.45;
  private gl: WebGL2RenderingContext;
  private plain: Trio;
  private sailing: Trio | null = null;
  private xray: Trio | null = null;
  private more: Record<'name' | 'light', Program>;
  private show: Program | null = null;
  private rigs: { vao: WebGLVertexArrayObject; count: number }[];
  private grids: { vao: WebGLVertexArrayObject; count: number }[];
  private lights = { vao: null as WebGLVertexArrayObject | null, buffer: null as WebGLBuffer | null, count: 0 };
  private empty: WebGLVertexArrayObject;
  private clouds: Clouds;
  /** Sails the wind has filled already, by the seed of their boat. */
  private sails = new Map<number, Cloth>();
  private isle: { land: Mesh; tiles: Tile[]; trees: Mesh[][]; each: WebGLBuffer; groves: Grove[]; survey: WebGLTexture; reef: WebGLTexture; leaves: WebGLTexture } | null = null;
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
  private frame = 0;
  private last = 0;
  private owed = 0;
  private time = 4;
  private pace: Pace;
  private tan = TAN;
  private kit: Kit | null = null;
  /** From where on the screen the working shows: 0 is all of it, 1 is none. */
  split = 1;
  insets: Inset[] = [];
  /** What the last frame took. The card's own time is only known where the browser tells it. */
  stats = { script: 0, card: 0, calls: 0, triangles: 0, points: 0, frame: 16 };
  private timer: { ext: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number }; asked: WebGLQuery[] } | null = null;
  onFrame: (() => void) | null = null;
  /** Done when everything that had to be downloaded is on screen. */
  settled: Promise<void> = Promise.resolve();
  private shown = true;
  private watchers: { disconnect(): void }[] = [];

  /** Makes the scene without holding up the page: the card's programs are made side by side, and long sums are done in small parts. */
  static async open(canvas: HTMLCanvasElement, options: Options): Promise<Sea> {
    const gl = context(canvas, options.force), trio = starts(gl), more = extras(gl), share = canvas.clientWidth < 700 ? 0.7 : 1, tell = options.onProgress ?? (() => {});
    // Nothing is drawn yet, so the time between frames is the beat of the screen itself.
    const { gaps, stop } = beats();
    const island = shots[options.shot].island ? { land: await gently(buildLand()), wood: await gently(plant(share)), leaves: await gently(drawLeaves(share < 1 ? 256 : 512)) } : null; tell(0.25);
    const sails = await hoist(shots[options.shot], canvas.clientWidth / canvas.clientHeight); tell(0.35);
    await made(gl, [...trio, ...more], (done) => tell(0.35 + 0.4 * done));
    // Reading a finished program still takes the browser a moment. One at a time, with a breath in between.
    const programs: Program[] = []; for (const m of [...trio, ...more]) { programs.push(finish(gl, m)); await new Promise((r) => setTimeout(r, 4)); }
    if (gl.isContextLost()) throw new Error('context lost');
    stop(); return new Sea(canvas, options, { gl, programs, island, sails, gaps });
  }

  constructor(private canvas: HTMLCanvasElement, private options: Options, before?: Before) {
    const gl = before?.gl ?? context(canvas, options.force), [sea, rig, sail, land, tree, name, light, clouds] = before?.programs ?? [...starts(gl), ...extras(gl)].map((m) => finish(gl, m));
    this.gl = gl; if (before) this.sails = before.sails;
    grain(gl);
    this.pace = new Pace(() => (canvas.clientWidth < 700 ? Math.min(devicePixelRatio || 1, 2.5) / Math.min(devicePixelRatio || 1, 2) : 1)); if (before) this.pace.hear(before.gaps, 0.25);
    this.shot = shots[options.shot];
    this.hour = this.wantHour = options.hour ?? this.shot.hour ?? manilaHour();
    this.sky = skyAt(this.hour);
    this.ink = this.sky.ink;
    this.plain = { sea, rig, sail, land, tree };
    this.more = { name, light };
    this.empty = gl.createVertexArray();
    // A narrow screen sees little of the sky, so its clouds needn't be made any wider. The camera turns 0.27 on its way up.
    this.clouds = new Clouds(gl, clouds, canvas.clientWidth < 700, () => clamp(2 * (Math.atan(TAN * this.aspect) + 0.27 + 0.18), 1.2, 1.75));
    this.rigs = [true, false].map((fine) => {
      const data = buildRig(fine), vao = this.mesh(data);
      for (const [i, n, at] of [[0, 3, 0], [1, 3, 12], [2, 3, 24], [3, 2, 36], [4, 1, 44]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, STRIDE, at); }
      return { vao, count: (data.length * 4) / STRIDE };
    });
    this.grids = [canvas.clientWidth < 700 ? [52, 40] : [78, 62], [38, 30], [16, 12]].map(([w, h]) => {
      const at: number[] = [], order: number[] = [];
      for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) at.push(i / w, j / h);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = j * (w + 1) + i, b = a + w + 1; order.push(a, a + 1, b, b, a + 1, b + 1); }
      const vao = this.mesh(new Float32Array(at));
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(order), gl.STATIC_DRAW);
      return { vao, count: order.length };
    });
    if (this.shot.island) this.settleIsland(before?.island);
    this.layout();
    if (!options.covered) this.draw();
    const resized = new ResizeObserver(() => { this.layout(); if (!this.options.covered) this.draw(); });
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
    this.shot = shots[name]; if (this.shot.island) this.settleIsland(); this.held = null; this.progress = this.wantProgress;
    this.layout(true); this.nudge();
  }
  /** Stops drawing while nobody can see it. */
  setShown(on: boolean) { this.shown = on; if (on) { this.last = 0; this.pace.spare(500); this.play(); this.nudge(); } }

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
    if (!this.basis.length) return false; // nothing has been drawn yet
    const { eye, dir } = this.ray(x, y);
    if (dir[1] < -0.005) { const k = -eye[1] / dir[1]; if (k < 90) this.rings = [{ x: eye[0] + dir[0] * k, z: eye[2] + dir[2] * k, age: 0, force: 0.30 }, ...this.rings].slice(0, 6); }
    return false;
  }
  release() { this.held?.boat.cloth!.release(); this.held = null; }
  over(x: number, y: number) { return !!this.hit(x, y); }

  // ---------- Under sail ----------

  /** Has the shaders for a trip made ahead of time, off to the side where the browser can. */
  async warm(kind: 'sailing' | 'xray') {
    const defs = kind === 'xray' ? ['SAILING', 'XRAY'] : ['SAILING'], { gl } = this;
    if (this[kind]) return;
    const trio = this.started[kind] ??= starts(gl, defs);
    await made(gl, trio);
    this[kind] ??= this.finishAll(trio);
    if (kind === 'xray') this.show ??= this.build(code.SHOW_V, code.SHOW_F);
  }
  private started: Partial<Record<'sailing' | 'xray', Made[]>> = {};
  /** Makes a program for a part that is downloaded later. */
  program(vertex: string, fragment: string) { return this.build(vertex, fragment); }
  get context() { return this.gl; }
  /** The boats on the water now. A trip starts with them. */
  get boats() { return { near: this.near, far: this.far }; }
  /** Puts a sail that moves on a boat. */
  rig(b: Boat): Afloat { return { ...b, m: new Float32Array(16), cloth: new Cloth(SAIL, b.seed), sheet: this.gl.createTexture() }; }

  board(kit: Kit) {
    const { eye, target } = this.shot.camera(this.aspect, 0), v = kit.voyage;
    this.progress = this.wantProgress = 0; this.held = null; this.rings = [];
    v.leaveFrom({ eye, target, fov: FOV });
    // The hulls in the order the water needs them: yours first.
    this.near = [v.mine, ...this.near.filter((b) => b !== v.mine), ...v.marks] as Afloat[];
    this.kit = kit; this.split = 1; this.pace.spare(1500); this.play();
  }
  /** Back to the page. The boats return to their places. */
  ashore() {
    const { kit } = this; if (!kit) return;
    for (const b of kit.voyage.marks as Afloat[]) this.gl.deleteTexture(b.sheet!);
    for (const b of this.near) if (!kit.voyage.marks.includes(b)) this.gl.deleteTexture(b.sheet!);
    kit.ripples?.dispose(); kit.spray.dispose(); this.kit = null; this.split = 1; this.insets = []; this.onFrame = null;
    this.ready.delete(this.shot); this.near = []; this.layout(true); this.draw();
  }
  /** The clouds of the first sky are done, so nothing is missing from the picture. */
  get complete() { return this.clouds.shown > 0; }
  get sailingNow() { return !!this.kit; }

  /** The wake and the spray, sixty times a second. */
  private stir({ voyage: v, ripples, spray }: Kit) {
    const hull = (b: Afloat): Hull => ({ x: b.at[0], z: b.at[1], yaw: b.yaw, size: b.size });
    ripples?.step(this.near.map(hull));
    const f = bow(v.me.yaw), s = starboard(v.me.yaw), much = v.splash * 7 + clamp((v.me.ahead - 1.8) / 5) * 2.2, up = 0.8 + v.splash * 2.6;
    for (let n = much; n > 0 && Math.random() < n; n--) {
      const port = Math.random() < 0.5 ? -1 : 1, from = point(v.mine.m, [-0.80 + Math.random() * 0.25, 0.02, -port * 0.10]);
      spray.throw([from[0], from[1] + 0.05, from[2]], [f[0] * v.me.ahead * 0.55 + s[0] * port * (0.7 + v.splash), up, f[1] * v.me.ahead * 0.55 + s[1] * port * (0.7 + v.splash)], 0.10 + v.splash * 0.10);
    }
    const { to, speed } = v.air; spray.step(1 / 60, [to[0] * speed, 0, to[1] * speed]);
  }

  /** Where a place in the scene is on the screen, in CSS pixels, and how far ahead of the camera. */
  project([x, y, z]: V3): [x: number, y: number, ahead: number] {
    const m = this.vp, w = m[3] * x + m[7] * y + m[11] * z + m[15];
    return [((m[0] * x + m[4] * y + m[8] * z + m[12]) / w * 0.5 + 0.5) * this.canvas.clientWidth, (0.5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w * 0.5) * this.canvas.clientHeight, w];
  }
  /** Swaps the wave code for another version. Gives back what is wrong with it, or null when it runs. */
  setWaves(source: string): string | null {
    const make = (defs: string[]) => this.build(code.SEA_V, code.SEA_F(source), defs);
    let real: Program, plan: Program | null = null;
    // The driver counts lines from the top of the whole shader. Count from the top of this text instead.
    const above = code.SEA_F('\0').split('\0')[0].split('\n').length;
    try { real = make(['SAILING']); plan = this.xray && make(['SAILING', 'XRAY']); } catch (e) {
      return String((e as Error).message).split('\n').filter((l) => /error/i.test(l)).slice(0, 3).map((l) => l.replace(/^ERROR: \d+:(\d+): /, (_, n) => `Line ${+n - above}: `)).join('\n') || 'This does not run.';
    }
    const { gl } = this; if (this.sailing) { gl.deleteProgram(this.sailing.sea.p); this.sailing.sea = real; } if (this.xray && plan) { gl.deleteProgram(this.xray.sea.p); this.xray.sea = plan; }
    return null;
  }

  /** Shows one of the engine's own textures on the screen. */
  private picture({ p, u }: Program, { kind, x, y, w, h }: Inset, kit: Kit) {
    const { gl, canvas } = this, k = canvas.width / canvas.clientWidth, from = kind === 'mirror' ? this.mirror.colour : kind === 'wake' ? kit.ripples?.texture : this.near[0].sheet;
    if (!from) return;
    gl.viewport(Math.round(x * k), Math.round(canvas.height - (y + h) * k), Math.round(w * k), Math.round(h * k)); gl.disable(gl.DEPTH_TEST);
    gl.useProgram(p); gl.bindVertexArray(this.empty); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, from); gl.uniform1i(u.from, 4); gl.uniform1i(u.kind, ['mirror', 'wake', 'cloth'].indexOf(kind));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.enable(gl.DEPTH_TEST); gl.viewport(0, 0, canvas.width, canvas.height); this.count(2);
  }
  /** Asks the graphics card how long it takes, where the browser allows that. The answer comes a few frames later. */
  private ask() {
    const { gl } = this; if (!this.kit || !this.insets.length) return false;
    const ext = this.timer ? this.timer.ext : gl.getExtension('EXT_disjoint_timer_query_webgl2'); if (!ext) return false;
    const { asked } = (this.timer ??= { ext, asked: [] as WebGLQuery[] });
    if (asked.length && gl.getQueryParameter(asked[0], gl.QUERY_RESULT_AVAILABLE)) { const q = asked.shift()!; if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) this.stats.card = mix(this.stats.card || gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6, gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6, 0.1); gl.deleteQuery(q); }
    if (asked.length > 3) return false;
    const q = gl.createQuery(); asked.push(q); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); return true;
  }
  /** What the engine view can say about itself. */
  get facts() { return { width: this.canvas.width, height: this.canvas.height, quality: this.pace.size, boats: this.near.length + this.far.length, cloths: this.near.length, timed: !!this.timer }; }

  stop() { cancelAnimationFrame(this.frame); this.frame = 0; this.watchers.forEach((w) => w.disconnect()); this.watchers = []; this.options.onStop?.(); }
  dispose() { this.options.onStop = undefined; this.stop(); this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }

  // ---------- Frames ----------

  private play() { if (!this.options.still && !this.frame && this.watchers.length) this.frame = requestAnimationFrame(this.tick); }
  private nudge() { if (this.options.still && this.shown && !this.frame) this.frame = requestAnimationFrame(() => { this.frame = 0; this.settle(1); this.draw(); }); }
  private settle(k: number) {
    this.progress = mix(this.progress, this.wantProgress, k);
    this.wind = mix(this.wind, this.wantWind, k * 0.2); this.cover = mix(this.cover, this.wantCover, k * 0.2);
    this.look = [mix(this.look[0], this.wantLook[0], k * 0.35), mix(this.look[1], this.wantLook[1], k * 0.35)];
    if (Math.abs(this.wantHour - this.hour) > 0.002) { this.hour = mix(this.hour, this.wantHour, k * 0.6); this.sky = skyAt(this.hour); }
  }
  private tick = (now: number) => {
    this.frame = 0;
    if (this.options.covered) return this.behind();
    const gap = this.last ? now - this.last : 16, dt = Math.min(gap, 400);
    if (this.last && this.pace.early(gap)) return this.play();
    this.last = now;
    if (this.complete && !this.timed && !this.try()) return this.stop();
    if (!this.options.force && (gap < 700 || this.busy())) {
      const size = this.pace.size, step = this.pace.next(dt, !!this.kit);
      if (step === 'stop') return this.stop();
      if (step === 'wait') return this.play();
      if (this.pace.size !== size) this.layout();
    }
    this.time += Math.min(dt, 50) / 1000;
    this.settle(1 - Math.exp(-dt / 110));
    this.owed = Math.min(this.owed + dt, 50);
    const began = performance.now();
    for (; this.owed >= 16; this.owed -= 16.667) {
      this.kit?.voyage.step(1 / 60, this.time - this.owed / 1000, this.wind);
      for (const b of this.near) if (!this.kit || Math.hypot(b.at[0] - this.eye[0], b.at[1] - this.eye[2]) < 75) b.cloth!.step(this.wind, b.belly);
      if (this.kit) this.stir(this.kit);
    }
    for (const r of this.rings) r.age += dt / 1000;
    this.rings = this.rings.filter((r) => r.age < 5);
    this.draw(dt / 1000);
    this.stats.script = mix(this.stats.script, performance.now() - began, 0.08); this.stats.frame = dt;
    this.onFrame?.();
    if (this.shown) this.play();
  };
  /** Nobody can see the scene yet. So no pictures, only the sky, four strips at a time, and then a few to get going. */
  private behind() {
    if (!this.complete) { for (let i = 0; i < 4 && !this.complete; i++) this.blow(); this.options.onProgress?.(this.complete ? 0.97 : 0.77 + 0.2 * this.clouds.done); return this.soon(); }
    // The card finishes a program when it first draws with it. One kind of thing for each picture keeps those stops short.
    this.only = this.drawn < 4 ? this.drawn : -1; this.draw(); this.only = -1; this.drawn++;
    if (this.drawn < 7) this.soon(); else if (this.try()) this.options.onProgress?.(1); else this.stop();
  }
  /** Takes the time of a few pictures while nobody is looking, so that a slow phone doesn't have to stutter first to find out. */
  private timed = false;
  private try() {
    this.timed = true; if (this.options.force) return true;
    const { gl } = this, take = (n: number) => { const wait = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); wait(); const began = performance.now(); for (let i = 0; i < n; i++) this.draw(); wait(); return performance.now() - began; };
    // Asking takes time of its own, on some phones more than drawing. The difference between one and three doesn't have that in it.
    const size = this.pace.size, fit = this.pace.begin(Math.max(0, take(3) - take(1)) / 2); if (this.pace.size !== size) this.layout(); return fit;
  }
  /** Doesn't wait for the screen, which can be slow: a phone that saves power, or a window behind another one. */
  private soon() { this.frame = -1; setTimeout(() => { this.frame = 0; if (this.options.covered && this.watchers.length) this.behind(); else this.play(); }, 6); }
  private drawn = 0;
  /** Draw only the water (0), the island (1), the hulls (2) or the sails (3). -1 is everything. */
  private only = -1;
  private skips(part: number) { return this.only >= 0 && this.only !== part; }
  /** The cover is gone. The camera glides in the last bit, and the gust that took the cover fills the sails. */
  uncover() { if (!this.options.covered) return; this.options.covered = false; this.arriving = 1; this.wind = Math.max(this.wind, 0.95); this.last = 0; this.pace.spare(2500); this.play(); this.nudge(); }
  private arriving = 0;
  /** A browser window behind another one gets a frame a second. That says nothing about the machine, so time a picture instead. */
  private busy() { return this.cost() > 120; }
  /** How long one picture really takes, in milliseconds. */
  private cost() {
    const { gl } = this, wait = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    wait(); const began = performance.now(); this.draw(); wait(); return performance.now() - began;
  }
  private layout(fresh = false) {
    const { canvas, gl } = this, w = canvas.clientWidth || 1, h = canvas.clientHeight || 1, screen = devicePixelRatio || 1, ratio = Math.min(screen, Math.min(screen, w < 700 ? 2 : 1.75) * this.pace.size);
    canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
    const before = this.aspect; this.aspect = w / h;
    if (!this.kit && (fresh || !this.near.length || Math.abs(before - this.aspect) > 0.004)) { ({ near: this.near, far: this.far } = this.rigUp(this.shot)); this.scatter(); }
    const m = this.mirror; m.w = Math.max(2, canvas.width >> 1); m.h = Math.max(2, canvas.height >> 1);
    m.fbo ??= gl.createFramebuffer(); m.colour ??= gl.createTexture(); m.depth ??= gl.createRenderbuffer();
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, m.colour); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, m.w, m.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); this.filter(gl.LINEAR);
    gl.bindRenderbuffer(gl.RENDERBUFFER, m.depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, m.w, m.h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, m.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, m.colour, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, m.depth); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  private take(seed: number) { const sail = this.sails.get(seed); this.sails.delete(seed); return sail; }
  private rigUp(shot: Shot) {
    const had = this.ready.get(shot);
    if (had && Math.abs(had.aspect - this.aspect) < 0.004) return had;
    const near = shot.boats(this.aspect).map((b, i): Afloat => {
      const same = had?.near[i]?.seed === b.seed ? had.near[i] : undefined;
      return { ...b, m: new Float32Array(16), cloth: same?.cloth ?? this.take(b.seed) ?? new Cloth(SAIL, b.seed), sheet: same?.sheet ?? this.gl.createTexture() };
    });
    for (const b of had?.near ?? []) if (!near.some((n) => n.sheet === b.sheet)) this.gl.deleteTexture(b.sheet!);
    const all = { aspect: this.aspect, near, far: (shot.fleet?.(this.aspect) ?? []).map((b): Afloat => ({ ...b, m: new Float32Array(16) })) };
    this.ready.set(shot, all);
    return all;
  }
  /** How far down the picture the sea begins, in CSS pixels, before anything is scrolled. */
  get waterline() { const { eye, target } = this.shot.camera(this.aspect, 0); return (this.canvas.clientHeight / 2) * (1 + (target[1] - eye[1]) / (Math.hypot(target[0] - eye[0], target[2] - eye[2]) * TAN)); }
  /** Rigs the boats of a place the camera will visit later. */
  async prepare(name: ShotName) { const sails = await hoist(shots[name], this.aspect); if (this.gl.isContextLost()) return; this.sails = sails; this.rigUp(shots[name]); }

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
      if (this.shot.island && inland(end.eye[0] + d[0] * k, end.eye[2] + d[2] * k) > -12) continue; // not on the beach
      data.set([end.eye[0] + d[0] * k, end.eye[2] + d[2] * k, clamp(Math.hypot(x - 0.3, y) * 0.6 + next() * 0.2, 0, 0.98), next()], i++ * 4);
    }
    const l = this.lights; l.vao ??= gl.createVertexArray(); l.buffer ??= gl.createBuffer();
    gl.bindVertexArray(l.vao); gl.bindBuffer(gl.ARRAY_BUFFER, l.buffer); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
  }

  private axes({ eye, target }: { eye: V3; target: V3 }): [V3, V3, V3] { const f = norm(sub(target, eye)), r = norm(cross(f, [0, 1, 0])); return [r, cross(r, f), f]; }

  draw(dt = 0) {
    const { gl, canvas, sky, time: t, kit } = this, W = canvas.width, H = canvas.height, still = this.options.still ? 0 : 1;
    const query = this.ask(), trip = kit?.voyage.camera(this.aspect, this.look, dt), cam = trip ?? this.shot.camera(this.aspect, this.progress);
    this.tan = trip ? Math.tan(trip.fov * TURN / 2) : TAN; this.stats.calls = this.stats.triangles = this.stats.points = 0;
    // A hand-held camera: it follows the pointer a little and breathes with the swell.
    const [r0] = this.axes(cam), sway = 1 + this.progress * 5;
    const back = this.arriving ** 3; this.arriving = Math.max(0, this.arriving - dt / 2.4);
    this.eye = trip ? trip.eye : add(add(add(cam.eye, [0, back * 0.35, back * 1.6]), scale(r0, this.look[0] * 0.34 * sway)), [0, (this.look[1] * 0.10 + 0.018 * Math.sin(t * 0.8) * still) * sway, 0]);
    const view = { eye: this.eye, target: trip ? trip.target : add(cam.target, scale(r0, -this.look[0] * 0.10)) };
    this.basis = this.axes(view);
    this.vp = multiply(perspective(trip?.fov ? trip.fov * TURN : FOV * TURN, this.aspect, 0.4, 2800), lookAt(view.eye, view.target));

    for (const b of [...this.near, ...this.far]) {
      if (kit) { b.m = model([b.at[0], b.y ?? 0, b.at[1]], b.size, b.yaw, b.roll ?? 0, b.pitch ?? 0); continue; }
      const swell = (k: number) => Math.sin(t * k + b.seed * 41) * still, big = 0.45 + this.wind * 0.8;
      b.m = model([b.at[0], 0.045 * swell(0.95) * big, b.at[1]], b.size, b.yaw + 0.012 * swell(0.31), 0.030 * swell(0.72) * big, 0.018 * Math.sin(t * 1.1 + b.seed * 17) * still * big);
    }
    for (const b of this.near) {
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, b.sheet!);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, COLS, ROWS, 0, gl.RGBA, gl.FLOAT, b.cloth!.moved); this.filter(gl.NEAREST);
    }

    this.blow();
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(true);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.mirror.fbo); gl.viewport(0, 0, this.mirror.w, this.mirror.h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const real = (kit && this.sailing) || this.plain;
    this.things(real, multiply(this.vp, FLIP), [this.eye[0], -this.eye[1], this.eye[2]], 0); this.title(real, multiply(this.vp, FLIP), [this.eye[0], -this.eye[1], this.eye[2]]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // Left of the split the scene as it is, right of it the same scene with the working shown.
    const cut = this.xray && kit ? Math.round(clamp(this.split) * W) : W;
    if (cut < W) gl.enable(gl.SCISSOR_TEST);
    for (const [set, from, to] of [[real, 0, cut], [this.xray!, cut, W]] as const) {
      if (to <= from) continue;
      if (cut < W) gl.scissor(from, 0, to - from, H);
      // The water comes last, so the card needn't work it out behind a sail. Under sail it has a depth of its own, and hulls dip into it.
      if (kit && !this.skips(0)) this.water(set);
      this.things(set, this.vp, this.eye, kit ? 9 : 0);
      if (!kit && !this.skips(0)) this.water(set);
      this.title(set, this.vp, this.eye);
    }
    const show = clamp((this.progress - 0.42) * 2);
    if (this.lights.count && this.lights.vao && show > 0) {
      const { p, u } = this.more.light; gl.useProgram(p); gl.bindVertexArray(this.lights.vao); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      gl.uniformMatrix4fv(u.vp, false, this.vp); gl.uniform3fv(u.eye, this.eye); gl.uniform1f(u.t, t); gl.uniform1f(u.show, show); gl.uniform1f(u.px, H / TAN / 2); gl.uniform1f(u.stars, Math.max(sky.stars, sky.lamp * 0.9));
      gl.uniform3fv(u.pal, CROWD); gl.drawArrays(gl.POINTS, 0, this.lights.count); gl.depthMask(true); gl.disable(gl.BLEND);
    }
    if (kit) { gl.disable(gl.SCISSOR_TEST); kit.spray.draw(this.vp, H / this.tan / 2, sky.low.map((v) => mix(1, v, 0.45) * (1 - sky.stars * 0.6)) as V3); this.stats.points = kit.spray.count; this.stats.calls++; }
    if (kit && this.show) for (const i of this.insets) this.picture(this.show, i, kit);
    if (query) gl.endQuery(this.timer!.ext.TIME_ELAPSED_EXT);
  }

  /** The next strip of cloud, lit by the sun where it stands on screen and by the light on the boats. */
  private blow() {
    const { sky } = this, low = sky.disc * (1 - sky.stars) * 0.6; this.gl.bindVertexArray(this.empty);
    this.clouds.step(this.time + (this.shot.blown ?? 0), this.cover, norm(add(add(scale(norm(sky.from), 1 - low), scale(this.sun, low)), [0, 0.12, 0])), !!this.kit, !!this.options.still, this.pace.weak);
  }

  /** The way to the sun, or to the moon at night. */
  private get sun(): V3 {
    const { sky } = this, night = sky.stars > 0 && this.shot.moon && sky.height > 9 ? this.shot.moon(this.aspect) : null, [across, up] = night ?? [this.shot.sun(this.aspect), sky.height * (this.shot.sink?.(this.aspect) ?? 1)];
    const a = across * TURN, h = up * TURN; return [Math.sin(a) * Math.cos(h), Math.sin(h), -Math.cos(a) * Math.cos(h)];
  }
  /** Sky and water, over the whole screen. */
  private water({ sea: { p, u } }: Trio) {
    const { gl, sky, time: t, kit, sun } = this;
    gl.useProgram(p); gl.bindVertexArray(this.empty);
    // Under sail the water writes its own depth, so a wave can hide a hull behind it.
    gl.depthFunc(kit ? gl.ALWAYS : gl.LEQUAL);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.mirror.colour); gl.uniform1i(u.mirror, 1);
    gl.uniform3fv(u.eye, this.eye); ['right', 'up', 'ahead'].forEach((n, i) => gl.uniform3fv(u[n], this.basis[i])); gl.uniform2f(u.lens, this.tan * this.aspect, this.tan); gl.uniform2f(u.size, this.canvas.width, this.canvas.height); gl.uniformMatrix4fv(u.vp, false, this.vp);
    for (const n of ['low', 'high', 'near', 'deep', 'glow'] as const) gl.uniform3fv(u[n], sky[n]);
    gl.uniform3fv(u.sun, sun);
    const calm = this.shot.calm(this.aspect) * (1 - this.progress * 0.6) * (1 - (kit?.voyage.aboard ?? 0) * 0.75);
    const more = { disc: sky.disc, stars: sky.stars, lamp: sky.lamp, t, wind: this.wind, cover: this.cover, phase: moonPhase(), haze: this.haze, calm, drift: 0 };
    for (const [n, v] of Object.entries(more)) gl.uniform1f(u[n], v);
    if (kit) {
      const { ripples } = kit; gl.uniform1f(u.swell, kit.voyage.swell); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, ripples?.texture ?? null); gl.uniform1i(u.ripples, 3); gl.uniform3f(u.pool, ...(ripples?.centre ?? [1e5, 1e5]) as [number, number], 84);
    }
    this.clouds.bind(u, t + (this.shot.blown ?? 0));
    gl.uniform1f(u.ashore, this.shot.island && this.isle ? 1 : 0); gl.uniform1i(u.survey, 5); gl.uniform1i(u.reef, 6); this.maps(u);
    gl.uniform1i(u.hullCount, this.near.length); gl.uniform4fv(u.hulls, this.near.flatMap((b) => [b.at[0], b.at[1], b.size, 0])); gl.uniform2fv(u.turns, this.near.flatMap((b) => [Math.cos(b.yaw), Math.sin(b.yaw)]));
    gl.uniform4fv(u.rings, Array.from({ length: 6 }, (_, i) => this.rings[i]).flatMap((q) => (q ? [q.x, q.z, q.age, q.force] : [0, 0, 0, 0])));
    gl.drawArrays(gl.TRIANGLES, 0, 3); this.count(1);
    gl.depthFunc(gl.LESS);
  }
  private count(triangles: number) { this.stats.calls++; this.stats.triangles += triangles; }

  /** Makes the island: ground, trees, leaves, and maps for the water around it. */
  private settleIsland(before?: Island | null) {
    if (this.isle) return;
    const { gl } = this, small = this.canvas.clientWidth < 700, ground = before?.land ?? atOnce(buildLand()), { each, groves } = before?.wood ?? atOnce(plant(small ? 0.7 : 1)), land = this.mesh(ground.at);
    for (const i of [0, 1, 2]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 36, i * 12); }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ground.order as Uint32Array<ArrayBuffer>, gl.STATIC_DRAW);
    const shape = (data: Float32Array): Mesh => {
      const vao = this.mesh(data), size = TREE * 4; for (const [i, n, at] of [[0, 3, 0], [1, 3, 12], [2, 2, 24], [3, 3, 32]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, size, at); }
      for (const i of [4, 5]) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); }
      return { vao, count: data.length / TREE };
    };
    const flat = shape(buildCard()), bush = shape(buildTree(9, 3, 9)), trees = [[bush, bush, flat], [shape(buildTree(4, 7)), shape(buildTree(4, 3)), flat], [shape(buildPalm(22, 6)), shape(buildPalm(15, 3)), flat]];
    const list = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, list); gl.bufferData(gl.ARRAY_BUFFER, each as Float32Array<ArrayBuffer>, gl.STATIC_DRAW); gl.bindVertexArray(null);
    const sheet = () => { const s = gl.createTexture(); gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, s); this.filter(gl.LINEAR); return s; };
    const map = sheet(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, ...MAP, 0, gl.RED, gl.FLOAT, survey() as Float32Array<ArrayBuffer>);
    // Leaves keep their light and their edge apart, so no dark rim appears around them from far away.
    const leaves = sheet(); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, before?.leaves ?? atOnce(drawLeaves(small ? 256 : 512))); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 5); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    // Deep water until the picture of the reef is here.
    const reef = sheet(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array([60, 95, 100, 0]));
    const picture = new Image(); picture.src = reefPicture;
    this.settled = picture.decode().then(() => { if (gl.isContextLost()) return; gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, reef); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, picture); this.nudge(); }, () => {});
    this.isle = { land: { vao: land, count: ground.order.length }, tiles: ground.tiles, trees, each: list, groves, survey: map, reef, leaves };
  }
  /** Hands a program the maps of the island. */
  private maps(u: Program['u']) {
    const { gl, isle } = this; if (!isle) return;
    for (const [n, i] of [['survey', 5], ['reef', 6], ['leaves', 7]] as const) if (u[n]) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, isle[n]); gl.uniform1i(u[n], i); }
    if (u.isle) gl.uniform4f(u.isle, AREA[0], AREA[1], MAP[0] * 8, MAP[1] * 8);
  }
  /** Could something on the water at this spot be in the picture? `room` is how far it reaches, in metres. */
  private sees(x: number, z: number, room: number) {
    const { eye, basis: [right, , fwd] } = this, dx = x - eye[0], dz = z - eye[2], wide = this.tan * this.aspect, ahead = dx * fwd[0] - eye[1] * fwd[1] + dz * fwd[2];
    return ahead > -room && Math.abs(dx * right[0] + dz * right[2]) - Math.max(ahead, 0) * wide < room * Math.hypot(1, wide);
  }
  /** Trees close by are drawn leaf by leaf, those further off with fewer cards, and the far shore with one card each. */
  private island({ land, tree }: Trio, light: (u: Program['u']) => void, less: number) {
    const { gl, isle, eye } = this; if (!isle) return;
    gl.useProgram(tree.p); light(tree.u); this.maps(tree.u); gl.uniform1f(tree.u.wind, this.wind); gl.bindBuffer(gl.ARRAY_BUFFER, isle.each); gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    const size = EACH * 4;
    const level = (g?: Grove) => { if (!g || !this.sees(...g.mid, BLOCK * 0.75)) return -1; const far = Math.hypot(g.mid[0] - eye[0], g.mid[1] - eye[2]); return far < 150 / less ? 0 : far < 430 / less ? 1 : 2; };
    for (let i = 0; i < isle.groves.length; i++) {
      const g = isle.groves[i], fine = level(g); if (fine < 0) continue;
      const m = isle.trees[g.kind][fine]; let { many } = g; while (fine === 2 && level(isle.groves[i + 1]) === 2) many += isle.groves[++i].many; // from far away they are all the same card
      gl.uniform1f(tree.u.flat_, fine === 2 ? 1 : 0); gl.bindVertexArray(m.vao); gl.vertexAttribPointer(4, 4, gl.FLOAT, false, size, g.first * size); gl.vertexAttribPointer(5, 4, gl.FLOAT, false, size, g.first * size + 16);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, m.count, many); this.count((m.count * many) / 3);
    }
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    // The ground last: hardly any of it shows between the trees.
    gl.useProgram(land.p); light(land.u); this.maps(land.u); gl.bindVertexArray(isle.land.vao);
    // Most of the island lies outside the picture, above all on a phone. Tiles next to each other in the list go in one call.
    for (let i = 0; i < isle.tiles.length; i++) {
      if (!this.sees(...isle.tiles[i].mid, TILE * 0.75 + 16)) continue;
      const { first } = isle.tiles[i]; let { many } = isle.tiles[i]; while (i + 1 < isle.tiles.length && this.sees(...isle.tiles[i + 1].mid, TILE * 0.75 + 16)) many += isle.tiles[++i].many;
      gl.drawElements(gl.TRIANGLES, many, gl.UNSIGNED_INT, first * 4); this.count(many / 3);
    }
  }

  private get haze() { return mix(0.0026, 0.0010, this.progress) * (1 + this.cover * 0.5); }

  /** Name, boats and sails, for one camera. */
  private things(set: Trio, vp: Mat, eye: V3, dive: number) {
    const { gl, sky, time: t } = this, { rig, sail } = set, xray = rig === this.xray?.rig;
    const light = (u: Program['u']) => {
      gl.uniformMatrix4fv(u.vp, false, vp); gl.uniform3fv(u.eye, eye); gl.uniform3fv(u.low, sky.low); gl.uniform1f(u.haze, this.haze); gl.uniform1f(u.t, t); gl.uniform1f(u.lamp, sky.lamp); gl.uniform1f(u.dive, dive); if (u.stars) gl.uniform1f(u.stars, sky.stars);
      for (const n of ['ambient', 'key', 'through', 'from'] as const) if (u[n]) gl.uniform3fv(u[n], sky[n]);
    };
    const mirrored = eye[1] < 0, small = this.canvas.clientWidth < 700, all = [...this.far, ...this.near].filter((b) => this.sees(b.at[0], b.at[1], b.size * 2.4));
    gl.useProgram(rig.p); light(rig.u);
    if (!this.skips(2)) for (const b of all) {
      const mesh = this.rigs[b.cloth && !(mirrored && small) ? 0 : 1]; gl.bindVertexArray(mesh.vao); gl.uniformMatrix4fv(rig.u.model, false, b.m); gl.uniform3fv(rig.u.trim, dress(b).trim); gl.uniform1f(rig.u.boom, b.boom ?? 0); gl.drawArrays(gl.TRIANGLES, 0, mesh.count); this.count(mesh.count / 3);
    }
    gl.useProgram(sail.p); light(sail.u); gl.uniform3fv(sail.u.corner, SAIL.flat()); gl.uniform2fv(sail.u.span, SAIL_SPAN); gl.uniform1f(sail.u.wind, this.wind); gl.uniform1i(sail.u.sheet, 2); gl.uniform1f(sail.u.stitches, 0);
    if (xray) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
    if (!this.skips(3)) for (const b of all) {
      const mesh = this.grids[b.cloth ? (mirrored ? 1 : 0) : 2], { cols, stops } = dress(b);
      if (b.sheet) { gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, b.sheet); }
      gl.uniform1f(sail.u.simulated, b.cloth ? 1 : 0); gl.uniform1f(sail.u.seed, b.seed); gl.uniform1f(sail.u.boom, b.boom ?? 0); gl.uniform1f(sail.u.turned, 1 - (b.belly ?? 1)); gl.uniform1i(sail.u.kind, b.points || b.kind !== 1 ? b.kind : 0); gl.uniform1i(sail.u.count, b.stripes.length);
      gl.uniform3fv(sail.u.cols, cols); gl.uniform1fv(sail.u.stops, stops); gl.uniformMatrix4fv(sail.u.model, false, b.m);
      gl.bindVertexArray(mesh.vao); gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0); this.count(mesh.count / 3);
    }
    if (xray) gl.disable(gl.BLEND);
    // Behind the sails there is no need to draw an island.
    if (this.shot.island && !this.skips(1)) this.island(set, light, (dive || eye[1] > 0 ? 1 : 2.2) * (this.canvas.clientWidth < 700 ? 1.6 : 1));
  }
  /** The name on the horizon. It lets the sky through, so it comes after everything behind it. */
  private title({ rig }: Trio, vp: Mat, eye: V3) {
    const { gl, sky } = this, { name } = this.more, xray = rig === this.xray?.rig;
    if (this.name && this.progress < 0.7) {
      const { p, u } = name; gl.useProgram(p); gl.bindVertexArray(this.grids[2].vao); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.name.texture); gl.uniform1i(u.letters, 0); gl.uniformMatrix4fv(u.vp, false, vp); gl.uniform3fv(u.corner, this.name.corners);
      gl.uniform3fv(u.ink, ((xray ? '#7fd8ff' : sky.ink).match(/\w\w/g) ?? []).map((c) => parseInt(c, 16) / 255)); gl.uniform1f(u.show, 1 - clamp((this.progress - 0.08) * 5)); gl.uniform3fv(u.eye, eye);
      gl.drawElements(gl.TRIANGLES, this.grids[2].count, gl.UNSIGNED_SHORT, 0); gl.depthMask(true); gl.disable(gl.BLEND); this.count(this.grids[2].count / 3);
    }
  }

  // ---------- Pointing at things ----------

  private ray(x: number, y: number) { const [r, u, f] = this.basis; return { eye: this.eye, dir: norm(add(add(f, scale(r, x * this.tan * this.aspect)), scale(u, y * this.tan))) }; }
  /** The nearest simulated sail under the pointer, and where on it. */
  private hit(x: number, y: number) {
    if (this.progress > 0.35 || this.kit || !this.basis.length) return null;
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

  /** Starts a program without waiting for it. `defs` switch parts of the shader on. */
  private build(vertex: string, fragment: string, defs?: string[]) { return finish(this.gl, begin(this.gl, vertex, fragment, defs)); }
  private finishAll(made: Made[]): Trio { const [sea, rig, sail, land, tree] = made.map((m) => finish(this.gl, m)); return { sea, rig, sail, land, tree }; }
  private mesh(data: Float32Array) { const gl = this.gl, vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data as Float32Array<ArrayBuffer>, gl.STATIC_DRAW); return vao; }
  private filter(min: number) {
    const gl = this.gl;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, min === gl.NEAREST ? gl.NEAREST : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
}
const CROWD = ['#ffffff', '#fff2c4', '#ffffff', '#d9f4ff', '#ffffff', '#ffe08a'].flatMap((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255));
export { paints };
