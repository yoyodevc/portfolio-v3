// The wake is not drawn, it happens. A square of water around your boat is a grid of 512 by 512
// cells, and sixty times a second the graphics card works out how each one pulls on its neighbours.
// Hulls push the water out of their way, and the waves that leave are the wake.
import { bow } from './math.ts';

export const CELLS = 512;
/** Width of the square, in metres. */
export const POOL = 84;
const MOST = 8;

export type Hull = { x: number; z: number; yaw: number; size: number };

export const RIPPLE_V = `#version 300 es
void main(){ gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.); }`;

// Red is the height of the water, green its speed, blue the foam.
export const RIPPLE_F = `#version 300 es
precision highp float; precision highp int; out vec4 o;
uniform sampler2D before; uniform ivec2 shift; uniform vec2 centre; uniform float cell;
uniform vec4 now[${MOST}], was[${MOST}]; uniform float size[${MOST}], fast[${MOST}]; uniform int hulls;
vec3 at(ivec2 p){ return any(lessThan(p,ivec2(0)))||any(greaterThanEqual(p,ivec2(${CELLS})))?vec3(0.):texelFetch(before,p,0).rgb; }
// A long hull and an outrigger on each side, in the boat's own axes.
vec2 local(vec2 p, vec4 h, float s){ vec2 v=(p-h.xy)/s; return vec2(v.x*h.z-v.y*h.w,v.x*h.w+v.y*h.z); }
float under(vec2 l){ float hull=smoothstep(1.,.55,length(vec2(l.x*1.05,l.y/.185))), out_=smoothstep(.060,.0,abs(abs(l.y)-.72))*smoothstep(.95,.7,abs(l.x)); return hull+out_*.45; }
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy)+shift; vec3 c=at(p), n=at(p+ivec2(0,1)), s=at(p-ivec2(0,1)), e=at(p+ivec2(1,0)), w=at(p-ivec2(1,0));
  float speed=c.g+.068*(n.r+s.r+e.r+w.r-4.*c.r); speed=mix(speed,(n.g+s.g+e.g+w.g)*.25,.10)*.9935; float high=(c.r+speed)*.9992, foam=mix(c.b,(n.b+s.b+e.b+w.b)*.25,.10)*.9962;
  vec2 here=centre+(gl_FragCoord.xy-.5*float(${CELLS}))*cell;
  for(int i=0;i<hulls;i++){ vec2 l=local(here,now[i],size[i]); if(max(abs(l.x),abs(l.y))>1.5) continue;
    float a=under(l); high+=(a-under(local(here,was[i],size[i])))*.34;
    float edge=a*(1.-a)*4., stern=smoothstep(.1,1.,l.x)*smoothstep(.20,.0,abs(l.y))*smoothstep(1.25,.95,l.x), front=smoothstep(-.4,-.95,l.x)*edge;
    foam+=(edge*.25+stern*.9+front*1.1)*fast[i]*.045; }
  vec2 rim=min(gl_FragCoord.xy,float(${CELLS})-gl_FragCoord.xy); float keep=smoothstep(0.,40.,min(rim.x,rim.y)); // let waves leave quietly at the edge
  o=vec4(clamp(high,-.8,.8)*mix(.9,1.,keep),speed*mix(.9,1.,keep),min(foam,1.)*step(.5,min(rim.x,rim.y)),1.); }`;

export class Ripples {
  /** Middle of the square on the water. */
  centre: [number, number] = [0, 0];
  private pair: { texture: WebGLTexture; fbo: WebGLFramebuffer }[];
  private last = new Map<number, Hull>();
  private empty: WebGLVertexArrayObject;
  private fresh = true;

  static able(gl: WebGL2RenderingContext) { return !!(gl.getExtension('EXT_color_buffer_float') ?? gl.getExtension('EXT_color_buffer_half_float')); }

  constructor(private gl: WebGL2RenderingContext, private program: { p: WebGLProgram; u: Record<string, WebGLUniformLocation> }) {
    this.empty = gl.createVertexArray();
    this.pair = [0, 1].map(() => {
      const texture = gl.createTexture(), fbo = gl.createFramebuffer();
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, texture); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, CELLS, CELLS, 0, gl.RGBA, gl.HALF_FLOAT, null);
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
      for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      return { texture, fbo };
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  get texture() { return this.pair[0].texture; }

  /** One sixtieth of a second. The square follows the first hull in whole cells, so nothing blurs. */
  step(hulls: Hull[]) {
    const { gl, program: { p, u } } = this, cell = POOL / CELLS, snap = (v: number) => Math.round(v / cell) * cell, [me] = hulls;
    const f = bow(me.yaw), to: [number, number] = [snap(me.x - f[0] * 12), snap(me.z - f[1] * 12)], shift = this.fresh ? [0, 0] : to.map((v, i) => Math.round((v - this.centre[i]) / cell));
    this.centre = to; this.fresh = false;
    const some = hulls.slice(0, MOST), pack = (h: Hull) => [h.x, h.z, Math.cos(h.yaw), Math.sin(h.yaw)], old = some.map((h, i) => this.last.get(i) ?? h);
    gl.useProgram(p); gl.bindVertexArray(this.empty); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.pair[1].fbo); gl.viewport(0, 0, CELLS, CELLS);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.pair[0].texture); gl.uniform1i(u.before, 3);
    gl.uniform2i(u.shift, shift[0], shift[1]); gl.uniform2f(u.centre, ...to); gl.uniform1f(u.cell, cell); gl.uniform1i(u.hulls, some.length);
    gl.uniform4fv(u.now, some.flatMap(pack)); gl.uniform4fv(u.was, old.flatMap(pack)); gl.uniform1fv(u.size, some.map((h) => h.size));
    gl.uniform1fv(u.fast, some.map((h, i) => Math.min(Math.max(Math.hypot(h.x - old[i].x, h.z - old[i].z) * 60 - 0.6, 0) / 4, 1.4)));
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.pair.reverse(); some.forEach((h, i) => this.last.set(i, { ...h }));
  }
  dispose() { for (const { texture, fbo } of this.pair) { this.gl.deleteTexture(texture); this.gl.deleteFramebuffer(fbo); } }
}
