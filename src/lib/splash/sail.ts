// The sail in front of the page while the sea gets ready. Each stripe is a strip of cloth that hangs
// from above the screen and comes down as the loading goes on. At the end the wind gets under it.
//
// The cloth isn't simulated. Every point of a strip is found by walking down it from the top and
// bending a little at each step, so it can swing, ripple and fold over without ever stretching.
// It runs in a worker where the browser can do that, so it keeps moving while the page is busy.
import { linear } from '../sea/boats.ts';
import { stripes } from './stripes.ts';

export type Start = { canvas: OffscreenCanvas | HTMLCanvasElement; width: number; height: number; ratio: number; light: [number, number, number]; force?: boolean };
export type Order = { progress: number } | { go: true };
/** up: the first picture is there. down: the whole sail is. gone: the wind has taken it. */
export type News = 'up' | 'down' | 'gone' | 'no';

const ACROSS = 14, DOWN = 56, MOST = 8;
const V = `#version 300 es
layout(location=0) in vec2 a; uniform vec2 ends[${MOST}], real[${MOST}]; uniform float len[${MOST}], pace[${MOST}], off[${MOST}], t, wide, spare; out vec3 at, n, m; out float side; flat out int id;
const float D=1.7;
// How far the cloth leans out at a distance s down from the top.
float lean(float x, float s, float v, float g){ float k=smoothstep(0.,.9,s);
  float hang=(.24*sin(s*5.2-t*2.3+x*1.7)+.15*sin(s*10.7-t*3.7-x*2.9))*(.35+.65*k)+v*.42*s*s;
  // The gust: it starts at the free end, lifts the cloth towards the eye and runs up it as a wave.
  float up=g*g*(3.-2.*g), lift=up*(1.45+1.05*s)+.55*sin(s*7.-g*9.+x*1.3)*g*(1.-g*.5)*k;
  return hang*(1.-g)+lift; }
vec3 place(float x, float s, float v, float g){ vec3 p=vec3(x,.5+.09,0.); float h=s/18.;
  for(int i=0;i<18;i++){ float b=lean(x,(float(i)+.5)*h,v,g); p.yz+=vec2(-cos(b),sin(b))*h; }
  p.z+=(.013*sin(x*23.+s*2.6+t*.9)+.0075*sin(x*47.-s*4.-t*1.3)+.004*sin(x*88.+s*7.+t))*(.45+s); p.x+=g*g*s*.22; p.y+=g*g*g*.5; return p; }
void main(){ int i=gl_InstanceID; id=i; float x=mix(ends[i].x,ends[i].y,a.x), s=a.y*len[i], v=pace[i], g=off[i];
  vec3 p=place(x,s,v,g), px=place(x+.01,s,v,g)-p, ps=place(x,s+.01,v,g)-p;
  at=p; n=normalize(cross(ps,px)); m=vec3(x,len[i]-s-spare,len[i]-s); side=(x-real[i].x)/(real[i].y-real[i].x);
  gl_Position=vec4(p.x/(wide*.5)*D,p.y*2.*D,-p.z*.35*(D-p.z),D-p.z); }`;
const F = `#version 300 es
precision highp float; precision highp int; in vec3 at, n, m; in float side; flat in int id; out vec4 o; uniform vec3 colour[${MOST}], thread[${MOST * 2}], light; uniform vec2 real[${MOST}]; uniform int pattern[${MOST}]; uniform float tip;
float hash(vec2 q){ vec3 v=fract(q.xyx*.1031); v+=dot(v,v.yzx+33.33); return fract((v.x+v.y)*v.z); }
float noise(vec2 q){ vec2 i=floor(q), f=fract(q); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float soft; float in_(float d){ return smoothstep(soft,-soft,d); }
// The pattern of a strip. x goes from -1 to 1 across it, y up it in the same measure.
vec3 weave(vec3 c, vec2 q, int kind, vec3 a, vec3 b){ float x=abs(q.x); soft=max(length(fwidth(q))*.7,.004);
  if(kind==1){ float y=mod(q.y,2.6)-1.3, d=x+abs(y)*.78, e=x+abs(abs(y)-1.3)*1.5; c=mix(c,a,in_(d-.80)); c=mix(c,colour[id],in_(d-.56)); c=mix(c,b,in_(d-.30)); c=mix(c,b,in_(e-.20)); }
  if(kind==2){ float y=mod(q.y-x*.9,1.7); c=mix(c,a,in_(abs(y-.42)-.17)); c=mix(c,b,in_(abs(y-.98)-.075)); }
  if(kind==3){ float y=mod(q.y,.8)-.4; c=mix(c,a,in_(abs(y)*1.25-(x-.46))*in_(x-.93)); c=mix(c,b,in_(abs(x-.955)-.02)); float z=mod(q.y+.4,1.6)-.8; c=mix(c,b,in_(x+abs(z)*.8-.24)); }
  if(kind==4){ float y=mod(q.y,2.2)-1.1, d=x*1.05+abs(y); c=mix(c,a,in_(abs(d-.98)-.07)); c=mix(c,b,in_(abs(d-.68)-.10)); c=mix(c,a,in_(d-.30)); }
  return c; }
void main(){
  // A strip ends in a point, as on a pennant.
  float across=real[id].y-real[id].x, end=m.z-tip*min(abs(2.*side-1.),1.); if(end<0.) discard;
  vec3 c=weave(colour[id],vec2(side*2.-1.,(m.y+.5*across)*2./across),pattern[id],thread[id*2],thread[id*2+1]);
  vec3 eye=normalize(vec3(0.,0.,1.7)-at), k=normalize(n); float front=sign(dot(k,eye)); k*=front;
  vec2 th=m.xy*vec2(760.,900.); float slub=noise(vec2(th.x*.05,th.y*.55))*.6+noise(vec2(th.x*.6,th.y*.04))*.4-.5;
  k=normalize(k+vec3(noise(th*.045)-.5,noise(th*.045+9.)-.5,0.)*.16);
  vec3 sun=normalize(vec3(-.55,.62,.75)); float lit=dot(k,sun), day=smoothstep(-.35,1.,lit), behind=clamp(dot(-k,normalize(vec3(.2,.35,-.9))),0.,1.);
  vec3 r=c*(vec3(.24,.27,.36)+light*pow(day,2.1)*1.22); r+=c*c*light*behind*behind*(front>0.?.10:.55); // sun through the cloth
  r+=light*pow(clamp(dot(reflect(-sun,k),eye),0.,1.),14.)*.07;
  float edge=abs(min(side,1.-side))*across, seam=smoothstep(.0045,.0005,edge), stitch=smoothstep(.0022,.0008,abs(edge-.0062))*step(.42,fract(m.y*70.));
  r*=1.+slub*.13; r*=1.-seam*.34; r=mix(r,r*.62,stitch*.55); r*=1.-.25*smoothstep(.006,.0,end);
  r*=mix(.62,1.,smoothstep(.62,.30,at.y)); // in the shade of the spar above
  r=r*(1.+r*.10)/(1.+r*.14); o=vec4(pow(clamp(r,0.,1.),vec3(1./2.2)),1.); }`;

const ease = (x: number) => Math.min(Math.max(x, 0), 1);

export function hang({ canvas, width, height, ratio, light, force }: Start, tell: (news: News) => void) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true, failIfMajorPerformanceCaveat: !force }) as WebGL2RenderingContext | null;
  if (!gl) throw new Error('WebGL 2 is not available');
  const p = gl.createProgram();
  for (const [kind, source] of [[gl.VERTEX_SHADER, V], [gl.FRAGMENT_SHADER, F]] as const) { const s = gl.createShader(kind)!; gl.shaderSource(s, source); gl.compileShader(s); gl.attachShader(p, s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader'); }
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'program');
  gl.useProgram(p); const u = (name: string) => gl.getUniformLocation(p, name);

  const grid: number[] = [], order: number[] = [];
  for (let j = 0; j <= DOWN; j++) for (let i = 0; i <= ACROSS; i++) grid.push(i / ACROSS, j / DOWN);
  for (let j = 0; j < DOWN; j++) for (let i = 0; i < ACROSS; i++) { const a = j * (ACROSS + 1) + i, b = a + ACROSS + 1; order.push(a, a + 1, b, b, a + 1, b + 1); }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(grid), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(order), gl.STATIC_DRAW);

  // The height of the screen is 1. The outer stripes reach past its sides, so no gap opens when the cloth swings.
  const wide = width / height, last = stripes.length - 1, tip = Math.min(0.09, (stripes[0].x1 - stripes[0].x0) * wide * 0.5), full = 1.09 + tip * 2 + 0.05; // a little more than the screen
  canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio); gl.viewport(0, 0, canvas.width, canvas.height);
  gl.uniform2fv(u('ends'), stripes.flatMap((s, i) => [(i ? s.x0 : -0.12) * wide - wide / 2, (i < last ? s.x1 : 1.12) * wide - wide / 2]));
  gl.uniform2fv(u('real'), stripes.flatMap((s) => [s.x0 * wide - wide / 2, s.x1 * wide - wide / 2]));
  gl.uniform3fv(u('colour'), stripes.flatMap((s) => linear(s.colour))); gl.uniform3fv(u('thread'), stripes.flatMap((s) => s.threads.flatMap(linear))); gl.uniform1iv(u('pattern'), stripes.map((s) => s.pattern)); gl.uniform3fv(u('light'), light); gl.uniform1f(u('wide'), wide); gl.uniform1f(u('tip'), tip); gl.uniform1f(u('spare'), full - 1.09);
  gl.enable(gl.DEPTH_TEST); gl.clearColor(0, 0, 0, 0);

  // Each stripe comes down on its own spring, some a little ahead of the others.
  const ahead = [0.02, 0.15, 0.07, 0.19, 0, 0.12, 0.09, 0.17], len = stripes.map(() => 0.1), pace = stripes.map(() => 0), off = stripes.map(() => 0), [uLen, uPace, uOff, uT] = ['len', 'pace', 'off', 't'].map(u);
  let want = 0, shown = 0, time = 3, was = 0, went = 0, said = false, over = false;
  const next = (run: (now: number) => void) => { if (typeof requestAnimationFrame === 'function') requestAnimationFrame(run); else setTimeout(() => run(performance.now()), 16); };
  function tick(now: number) {
    if (over || gl!.isContextLost()) return;
    const dt = was ? Math.min((now - was) / 1000, 0.05) : 0.016; was = now; time += dt;
    // Never faster than the eye can follow, and never quite still while something is loading.
    shown = Math.min(shown + dt * 1.15, Math.max(shown + dt * 0.012 * (shown < 0.9 ? 1 : 0), want));
    for (let steps = Math.ceil(dt / 0.009), h = dt / steps; steps > 0; steps--) for (let i = 0; i <= last; i++) {
      const goal = shown >= 1 ? full : 0.1 + (full - 0.1) * ease(shown * (0.80 + ahead[i]));
      pace[i] += ((goal - len[i]) * 95 - pace[i] * 17) * h; len[i] += pace[i] * h;
    }
    if (went) { const g = (now - went) / 1000; for (let i = 0; i <= last; i++) off[i] = ease((g - 0.42 * (stripes[i].x0 + stripes[i].x1) / 2) / 0.95); }
    draw(); next(tick);
    if (!said && !went && shown >= 1 && len.every((l) => l > full - 0.03)) { said = true; tell('down'); }
    if (went && off.every((g) => g >= 1)) { over = true; tell('gone'); }
  }
  function draw() {
    gl!.clear(gl!.COLOR_BUFFER_BIT | gl!.DEPTH_BUFFER_BIT);
    gl!.uniform1fv(uLen, len); gl!.uniform1fv(uPace, pace); gl!.uniform1fv(uOff, off); gl!.uniform1f(uT, time);
    gl!.drawElementsInstanced(gl!.TRIANGLES, order.length, gl!.UNSIGNED_SHORT, 0, stripes.length);
  }
  draw(); tell('up'); next(tick);
  return {
    order(o: Order) { if ('go' in o) went ||= performance.now(); else want = Math.max(want, o.progress); },
    stop() { over = true; gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
}
