// One piece of the same sailcloth, filling its canvas. It hangs behind the screenshots.
import { linear, type Paint } from './boats.ts';
import { Cloth, COLS, ROWS } from './cloth.ts';
import { context } from './context.ts';
import type { V3 } from './math.ts';
import { grain, GRAIN } from './grain.ts';
import { SAIL_F, SAIL_V } from './shaders.ts';

const HIGH = 1.3, ACROSS = 60, DOWN = 46;

export function hang(canvas: HTMLCanvasElement, paint: Paint, { still = false, force = false, stitches = 0, onStop }: { still?: boolean; force?: boolean; /** Repeat the colours over this many equal stripes. */ stitches?: number; onStop?: () => void } = {}) {
  const gl = context(canvas, force);
  const program = gl.createProgram();
  for (const [kind, source] of [[gl.VERTEX_SHADER, SAIL_V], [gl.FRAGMENT_SHADER, SAIL_F]] as const) { const s = gl.createShader(kind)!; gl.shaderSource(s, source); gl.compileShader(s); gl.attachShader(program, s); }
  gl.linkProgram(program); gl.useProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'program');
  const u = (n: string) => gl.getUniformLocation(program, n);

  const at: number[] = [], order: number[] = [];
  for (let j = 0; j <= DOWN; j++) for (let i = 0; i <= ACROSS; i++) at.push(i / ACROSS, j / DOWN);
  for (let j = 0; j < DOWN; j++) for (let i = 0; i < ACROSS; i++) { const a = j * (ACROSS + 1) + i, b = a + ACROSS + 1; order.push(a, a + 1, b, b, a + 1, b + 1); }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(at), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(order), gl.STATIC_DRAW);

  const sum = paint.stripes.reduce((n, s) => n + s[1], 0), cols: number[] = [], stops: number[] = []; let x = 0;
  for (const [c, w] of paint.stripes) { stops.push(x / sum); x += w; cols.push(...linear(c)); }
  while (cols.length < 36) cols.push(0); while (stops.length < 12) stops.push(2);
  gl.uniform3fv(u('cols'), cols); gl.uniform1fv(u('stops'), stops); gl.uniform1i(u('count'), paint.stripes.length); gl.uniform1i(u('kind'), 0); gl.uniform1f(u('stitches'), stitches);
  gl.uniform1f(u('seed'), 0.4); gl.uniform1f(u('lamp'), 0); gl.uniform1f(u('haze'), 0); gl.uniform1f(u('wind'), 0.5); gl.uniform1i(u('sheet'), 0); gl.uniform1f(u('simulated'), stitches ? 0 : 1);
  gl.uniform3f(u('ambient'), 0.3, 0.33, 0.46); gl.uniform3f(u('key'), 0.86, 0.8, 0.68); gl.uniform3f(u('through'), 0.55, 0.42, 0.25); gl.uniform3f(u('from'), -0.62, 0.52, 0.6); gl.uniform3f(u('low'), 1, 1, 1);
  gl.uniformMatrix4fv(u('model'), false, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  grain(gl); gl.uniform1i(u('grain'), GRAIN);
  const texture = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, texture);
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);

  let cloth: Cloth, aspect = 0, frame = 0, last = 0, owed = 0, time = 5, slow = 0, seen = false, gone = false;
  function layout() {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1, ratio = Math.min(devicePixelRatio || 1, 1.25);
    canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio); gl.viewport(0, 0, canvas.width, canvas.height);
    if (Math.abs(w / h - aspect) < 0.01) return;
    aspect = w / h;
    const half = (HIGH * aspect) / 2, corners: V3[] = [[-half, 1, 0], [half, 1, 0], [half, 1 + HIGH, 0], [-half, 1 + HIGH, 0]];
    cloth = new Cloth(corners, 0.4);
    gl.uniform3fv(u('corner'), corners.flat()); gl.uniform2f(u('span'), HIGH * aspect, HIGH);
    // The view is cropped a little inside the cloth, so its edges never show.
    const zoom = 2 / (HIGH * 0.80); gl.uniformMatrix4fv(u('vp'), false, [zoom / aspect, 0, 0, 0, 0, zoom, 0, 0, 0, 0, -0.2, 0, 0, -zoom * (1 + HIGH / 2), 0, 1]); gl.uniform3f(u('eye'), 0, 1 + HIGH / 2, 8);
  }
  function draw() { gl.uniform1f(u('t'), time); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, COLS, ROWS, 0, gl.RGBA, gl.FLOAT, cloth.moved); gl.drawElements(gl.TRIANGLES, order.length, gl.UNSIGNED_SHORT, 0); }
  function tick(now: number) {
    frame = 0; const dt = last ? Math.min(now - last, 200) : 16; last = now;
    slow = dt > 40 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 40 && !force) return stop(); // the last frame stays, it just stops moving
    time += Math.min(dt, 50) / 1000; owed = Math.min(owed + dt, 50);
    for (; owed >= 16; owed -= 16.667) cloth.step(0.42);
    draw(); if (seen && !gone) frame = requestAnimationFrame(tick);
  }
  const place = (e: PointerEvent) => { const r = canvas.getBoundingClientRect(); return [0.1 + 0.8 * (e.clientX - r.left) / r.width, 0.9 - 0.8 * (e.clientY - r.top) / r.height] as const; };
  let was: readonly [number, number] | null = null;
  const move = (e: PointerEvent) => { const p = place(e); if (was) cloth.puff(p[0], p[1], Math.min(0.02, Math.hypot(p[0] - was[0], p[1] - was[1]) * 0.25)); was = p; };
  const host = canvas.parentElement!;
  const resized = new ResizeObserver(() => { layout(); draw(); }), watched = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && !frame && !still && !gone) { last = 0; frame = requestAnimationFrame(tick); } });
  function stop() { gone = true; cancelAnimationFrame(frame); watched.disconnect(); host.removeEventListener('pointermove', move); }
  layout(); draw(); resized.observe(canvas);
  if (!still) { watched.observe(canvas); host.addEventListener('pointermove', move); }
  canvas.addEventListener('webglcontextlost', () => { stop(); onStop?.(); }, { once: true });
  return () => { onStop = undefined; stop(); resized.disconnect(); gl.getExtension('WEBGL_lose_context')?.loseContext(); };
}
