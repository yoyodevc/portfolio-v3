// Everything rough in the picture, from foam to clouds to threads, is made of the same grain: a random
// number for every whole number, with smooth slopes in between. Worked out on the spot it takes some forty
// steps, and a pixel needs it up to thirty times. Read from a small picture it takes one, which is easier
// on a weak phone, and the programs are ready sooner too.

const SIDE = 256;
/** The unit of the graphics card that the grain stays on. */
export const GRAIN = 10;

export const NOISE = `
uniform sampler2D grain;
float hash(vec2 p){ return texelFetch(grain,ivec2(p)&${SIDE - 1},0).r; }
float noise(vec2 p){ vec2 i=floor(p),f=p-i; return textureLod(grain,(i+f*f*(3.-2.*f)+.5)/${SIDE}.,0.).r; }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*noise(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.1; a*=.5; } return s; }`;

/** Makes the picture of the grain and leaves it on its unit. */
export function grain(gl: WebGL2RenderingContext) {
  const data = new Uint8Array(SIDE * SIDE), r = Math.fround, fract = (v: number) => r(v - Math.floor(v));
  for (let j = 0, k = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++, k++) {
    // The second half stands for the numbers below zero.
    let x = fract(r((i < SIDE / 2 ? i : i - SIDE) * r(123.34))), y = fract(r((j < SIDE / 2 ? j : j - SIDE) * r(456.21)));
    const d = r(r(x * r(x + r(45.32))) + r(y * r(y + r(45.32)))); x = r(x + d); y = r(y + d); data[k] = Math.round(fract(r(x * y)) * 255);
  }
  gl.activeTexture(gl.TEXTURE0 + GRAIN); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, SIDE, SIDE, 0, gl.RED, gl.UNSIGNED_BYTE, data); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  for (const n of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, n, gl.LINEAR);
  gl.activeTexture(gl.TEXTURE0);
}
