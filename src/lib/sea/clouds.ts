// Fair weather clouds with real volume. A cloud is a thick thing: to draw one, walk through it along the
// line of sight, and at each step ask how much sun still gets there. That is far too much work to do for
// every pixel of every frame, but clouds are slow. So the sky is worked out strip by strip into a picture
// of the sky, a little in each frame, while the two pictures before it are shown, moved along by the wind.
import type { V3 } from './math.ts';

/** Height of the flat cloud bases and of the highest tops, in kilometres. */
const BASE = 0.9, TOP = 2.3;
/** The picture runs from the horizon up to here, in radians. More of it goes to the part low in the sky. */
export const ROOF = 1.05, BEND = 0.6;
/** How fast the clouds cross the sky, in kilometres a second. Real ones take minutes, so this is a little hurried. */
export const DRIFT: [number, number] = [-0.64 * 0.028, 0.768 * 0.028];

const CLOUD_V = `#version 300 es
out vec2 p; void main(){ p=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.); gl_Position=vec4(p*2.-1.,0.,1.); }`;
const CLOUD_F = `#version 300 es
precision highp float; in vec2 p; out vec4 o; uniform float t, cover, span, evening; uniform vec3 sun; uniform int steps;
vec3 hash3(vec3 q){ q=fract(q*vec3(.1031,.1030,.0973)); q+=dot(q,q.yxz+33.33); return fract((q.xxy+q.yxx)*q.zyx); }
float hash(vec2 q){ vec3 v=fract(q.xyx*.1031); v+=dot(v,v.yzx+33.33); return fract((v.x+v.y)*v.z); }
float noise(vec2 q){ vec2 i=floor(q), f=fract(q); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
// Round lumps: 1 in the middle of each, 0 in the creases between them.
float lumps(vec3 q){ vec3 i=floor(q-.5), f=q-i; float m=1.2; for(int k=0;k<8;k++){ vec3 g=vec3(k&1,(k>>1)&1,(k>>2)&1), r=g+.12+.76*hash3(i+g)-f; m=min(m,dot(r,r)); } return clamp(1.-m*1.35,0.,1.); }
// Where there are clouds, and how high they reach there. From 0 to 1.
float field(vec2 q){ float w=noise(q*.21+vec2(9.3,4.7))*.36+noise(q*.66+vec2(8.1,5.2))*.44+noise(q*1.7+2.)*.20; float edge=mix(.72,.46,cover); return smoothstep(edge,edge+.24,w); }
float thick(vec3 q, float h, bool fine){ float w=field(q.xz); if(w<.01) return 0.;
  float top=.18+.82*w, shape=smoothstep(0.,.06,h)*smoothstep(top,top*.45,h)*w; if(shape<.02) return 0.;
  float b=lumps(q*vec3(2.2,2.4,2.2))*.54+lumps(q*5.6+4.)*.28; b+=fine?lumps(q*14.3+9.)*.18:.09; float d=shape-(1.-b)*mix(.50,.78,h)-.10*smoothstep(.40,.0,w); return clamp(d*4.6,0.,1.); }
void main(){
  float az=(p.x-.5)*span, el=pow(p.y,1./${BEND})*${ROOF}+.0015; vec3 d=vec3(sin(az)*cos(el),sin(el),-cos(az)*cos(el));
  // The earth is round, so far clouds sink behind the horizon.
  const float R=6371.; float s=d.y*R, a=sqrt(s*s+2.*R*${BASE.toFixed(1)})-s, b=min(sqrt(s*s+2.*R*${TOP.toFixed(1)})-s,a+26.); vec4 sum=vec4(0.); float clear=1.;
  // Long steps through clear air. At the first bit of cloud, one step back and on with short ones, which keeps the edges sharp.
  if(a<70.){ float far_=(b-a)/float(steps), near_=far_*.22, x=a+far_*(.3+.4*hash(gl_FragCoord.xy+fract(t)*61.)), inside=0.; vec2 wind=vec2(${DRIFT[0].toFixed(5)},${DRIFT[1].toFixed(5)})*t;
    for(int i=0;i<steps*2;i++){ if(x>b||clear<.02) break; float step_=inside>0.?near_:far_; vec3 q=d*x; float up=q.y+dot(q.xz,q.xz)/(2.*R), h=(up-${BASE.toFixed(1)})/${(TOP - BASE).toFixed(1)}; if(h>1.) break; q.y=up; q.xz-=wind; q.y-=t*.0012;
      float k=h<0.?0.:thick(q,h,x<16.)*smoothstep(3.4,5.6,x); // none overhead: from there you only see their dark undersides
      if(k<.004){ inside-=1.; x+=step_; continue; }
      if(inside<=0.){ inside=6.; x-=far_-near_; continue; }
      inside=6.;
      // How much cloud lies between here and the sun?
      float shade=0., far=.05; vec3 l=q; float lh=h; for(int j=0;j<5;j++){ l+=sun*far; lh+=sun.y*far/${(TOP - BASE).toFixed(1)}; if(lh>1.||lh<0.) break; shade+=thick(l,lh,j<2)*far; far*=1.75; }
      float direct=max(exp(-shade*13.),.50*exp(-shade*2.4))*mix(.62,1.,smoothstep(0.,.30,k)), sky=.74+.26*sqrt(h), air=1.-exp(-max(x-3.,0.)*.030), cut=1.-exp(-k*step_*30.);
      sum+=clear*cut*vec4(direct*(1.-air),sky*(1.-air),air,1.); clear*=1.-cut; x+=step_; }
  }
  o=sum*smoothstep(70.,34.,a); }`;

export type Snapshot = { texture: WebGLTexture; fbo: WebGLFramebuffer; time: number; span: number; width: number; height: number };
type Program = { p: WebGLProgram; u: Record<string, WebGLUniformLocation> };

export class Clouds {
  /** The picture before the last one, the last one, and the one being made. */
  shots: Snapshot[] = [];
  /** From 0 to 1: how far the next picture is, which is also how far the last one has taken over. */
  done = 0;
  /** 1 when the first picture is finished. Until then the page keeps its still picture. */
  shown = 0;
  private strip = 0;
  private strips = 40;
  private finished = 0;

  /** `width` says how much of the sky the camera gets to see from left to right, in radians. */
  constructor(private gl: WebGL2RenderingContext, private program: Program, private small: boolean, private width: () => number) { this.shots = [0, 1, 2].map(() => this.blank()); }
  static readonly source = [CLOUD_V, CLOUD_F] as const;

  private blank(): Snapshot {
    const { gl } = this, texture = gl.createTexture(), fbo = gl.createFramebuffer(); return { texture, fbo, time: 0, span: 1, width: 0, height: 0 };
  }
  private size(s: Snapshot, width: number, height: number) {
    if (s.width === width && s.height === height) return;
    const { gl } = this; s.width = width; s.height = height; gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, s.texture); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 5);
    gl.bindFramebuffer(gl.FRAMEBUFFER, s.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, s.texture, 0);
  }

  /** Works out the next strip, or with `all` a whole sky at once. Under sail it goes all the way around. */
  step(time: number, cover: number, sun: V3, around: boolean, all = false, slowly = false) {
    const { gl, small } = this, next = this.shots[2];
    // Hurry while there is nothing good to show yet. After that take it slowly: the wind moves the pictures anyway.
    if (this.strip === 0) { next.time = time; next.span = around ? 6.283185 : this.width(); this.strips = this.finished > 1 && this.shots[0].span === next.span ? (around ? 192 : small ? (slowly ? 288 : 192) : 112) : around || small ? 64 : 40; this.size(next, around ? (small && slowly ? 2048 : 3072) : small ? 1152 : 1536, small && !around ? 704 : small && slowly ? 384 : 512); }
    const { strips } = this, { p, u } = this.program; gl.useProgram(p); gl.bindFramebuffer(gl.FRAMEBUFFER, next.fbo); gl.viewport(0, 0, next.width, next.height); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.enable(gl.SCISSOR_TEST);
    gl.uniform1f(u.t, next.time); gl.uniform1f(u.cover, cover); gl.uniform1f(u.span, next.span); gl.uniform3fv(u.sun, sun); gl.uniform1i(u.steps, small ? 64 : 76);
    do {
      const from = Math.round((this.strip * next.width) / strips), to = Math.round(((this.strip + 1) * next.width) / strips);
      gl.scissor(from, 0, to - from, next.height); gl.drawArrays(gl.TRIANGLES, 0, 3); this.strip++;
    } while (all && this.strip < strips);
    gl.disable(gl.SCISSOR_TEST); gl.enable(gl.DEPTH_TEST); this.done = this.strip / strips;
    if (this.strip === strips) {
      gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, next.texture); gl.generateMipmap(gl.TEXTURE_2D);
      this.shots = [this.shots[1], next, this.shots[0]]; this.strip = 0; this.done = 0; this.finished++;
      if (this.finished === 1) this.shots[0] = next; // nothing before it yet, so it stands in for both
      if (this.finished === 2) this.shots[2] = this.blank();
    }
    this.shown = this.finished ? 1 : 0;
  }
  /** Hands the two pictures to the shader of the sky. */
  bind(u: Program['u'], time: number) {
    const { gl, shots: [a, b] } = this; if (!u.skyA) return;
    [a, b].forEach((s, i) => { gl.activeTexture(gl.TEXTURE8 + i); gl.bindTexture(gl.TEXTURE_2D, s.width ? s.texture : null); });
    gl.uniform1i(u.skyA, 8); gl.uniform1i(u.skyB, 9); gl.uniform4f(u.skies, time - a.time, time - b.time, a.span, b.span); gl.uniform1f(u.turnover, this.done); gl.uniform1f(u.clouds, this.shown);
    // Between two sizes of the picture lies a smoother one, without the grain that few steps through a cloud leave at its edges.
    gl.uniform1f(u.soft, this.small && b.span < 2 ? 0.5 : 0);
  }
}
