/** A WebGL 2 context, but only from a real graphics card. Without one the still picture is the better page. */
export function context(canvas: HTMLCanvasElement, force = false) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: !force });
  if (!gl) throw new Error('WebGL 2 is not available');
  if (!force) {
    const info = gl.getExtension('WEBGL_debug_renderer_info'), card = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(card)) { gl.getExtension('WEBGL_lose_context')?.loseContext(); throw new Error('No graphics card'); }
  }
  return gl;
}
