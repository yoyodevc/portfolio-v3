// Drops of water thrown up by the bow: a few hundred points that fly, fall and fade.
import { random, type Mat, type V3 } from './math.ts';

const MANY = 420, SIZE = 5;

export const SPRAY_V = `#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec2 k; uniform mat4 vp; uniform float px; out float a;
void main(){ gl_Position=vp*vec4(p,1.); gl_PointSize=clamp(k.y*(1.4-.4*k.x)*px/gl_Position.w,1.,90.); a=k.x; }`;
export const SPRAY_F = `#version 300 es
precision highp float; in float a; out vec4 o; uniform vec3 light; void main(){ vec2 q=gl_PointCoord*2.-1.; float d=1.-dot(q,q); if(d<0.) discard; float k=d*d*a*.55; o=vec4(light*k,k); }`;

export class Spray {
  count = 0;
  private at = new Float32Array(MANY * 3);
  private go = new Float32Array(MANY * 3);
  private life = new Float32Array(MANY);
  private wide = new Float32Array(MANY);
  private data = new Float32Array(MANY * SIZE);
  private vao: WebGLVertexArrayObject;
  private buffer: WebGLBuffer;
  private next = 0;
  private chance = random(3);

  constructor(private gl: WebGL2RenderingContext, private program: { p: WebGLProgram; u: Record<string, WebGLUniformLocation> }) {
    this.vao = gl.createVertexArray(); this.buffer = gl.createBuffer();
    gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer); gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, SIZE * 4, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, SIZE * 4, 12);
  }

  /** Throws one drop. */
  throw(from: V3, way: V3, wide: number) {
    const i = this.next, r = () => this.chance() - 0.5; this.next = (i + 1) % MANY;
    this.at.set([from[0] + r() * 0.25, from[1] + r() * 0.1, from[2] + r() * 0.25], i * 3);
    this.go.set([way[0] + r() * 1.1, way[1] * (0.6 + this.chance() * 0.8), way[2] + r() * 1.1], i * 3);
    this.life[i] = 1; this.wide[i] = wide * (0.4 + this.chance());
  }
  step(dt: number, air: V3) {
    const { at, go, life, wide, data } = this; let n = 0;
    for (let i = 0; i < MANY; i++) {
      if (life[i] <= 0) continue;
      const k = i * 3; life[i] -= dt * 1.15; go[k + 1] -= 7.5 * dt;
      for (let a = 0; a < 3; a += 2) go[k + a] += (air[a] - go[k + a]) * dt * 0.8; // small drops go with the wind
      for (let a = 0; a < 3; a++) at[k + a] += go[k + a] * dt;
      if (at[k + 1] < -0.4) life[i] = 0;
      if (life[i] > 0) data.set([at[k], at[k + 1], at[k + 2], life[i], wide[i]], n++ * SIZE);
    }
    this.count = n;
  }
  draw(vp: Mat, px: number, light: V3) {
    if (!this.count) return;
    const { gl, program: { p, u } } = this;
    gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, this.count * SIZE);
    gl.useProgram(p); gl.uniformMatrix4fv(u.vp, false, vp); gl.uniform1f(u.px, px); gl.uniform3fv(u.light, light);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.drawArrays(gl.POINTS, 0, this.count); gl.depthMask(true); gl.disable(gl.BLEND);
  }
  dispose() { this.gl.deleteBuffer(this.buffer); this.gl.deleteVertexArray(this.vao); }
}
