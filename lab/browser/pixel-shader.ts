import { pixelTable, matrix as bayer } from "../domain/pixel.ts";
export function openPixelShader(
	canvas: HTMLCanvasElement,
	{ width: W, height: H, scale }: { width: number; height: number; scale: number },
) {
	const { lookup } = pixelTable();
	const webgl = canvas.getContext("webgl2", {
		alpha: false,
		antialias: false,
		preserveDrawingBuffer: true,
		failIfMajorPerformanceCaveat: true,
		depth: false,
		stencil: false,
	});
	if (!webgl) {
		return null;
	}
	const gl = webgl;
	const renderer = gl.getExtension("WEBGL_debug_renderer_info");
	const model = renderer ? String(gl.getParameter(renderer.UNMASKED_RENDERER_WEBGL)) : "WebGL 2";
	const program = gl.createProgram();
	if (!program) {
		throw new Error("Cannot allocate the pixel shader.");
	}
	function attach(stage: number, code: string) {
		const shader = gl.createShader(stage);
		if (!shader) {
			throw new Error("Cannot create the pixel shader.");
		}
		gl.shaderSource(shader, code);
		gl.compileShader(shader);
		if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
			throw new Error(gl.getShaderInfoLog(shader) ?? "Pixel shader compilation failed.");
		}
		gl.attachShader(program, shader);
	}
	attach(
		gl.VERTEX_SHADER,
		`#version 300 es
 void main(){
  gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);
 }`,
	);
	attach(
		gl.FRAGMENT_SHADER,
		`#version 300 es
 precision highp float;
 precision highp int;
 uniform highp usampler2D sourcePixels;
 uniform highp usampler2D colors;
 uniform int filmGrain;
 uniform int threshold[16];
 out vec4 result;
 void main(){
  ivec2 cell=ivec2(gl_FragCoord.xy);
  cell.y=textureSize(sourcePixels,0).y-1-cell.y;
  int shift=threshold[(cell.y&3)*4+(cell.x&3)]*filmGrain;
  ivec3 rgb=ivec3(texelFetch(sourcePixels,cell,0).rgb);
  ivec3 q=clamp(rgb+shift,ivec3(0),ivec3(255))>>2;
  int id=q.r+(q.g<<6)+(q.b<<12);
  result=vec4(texelFetch(colors,ivec2(id&511,id>>9),0))/255.;
 }`,
	);
	gl.linkProgram(program);
	if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
		throw new Error(gl.getProgramInfoLog(program) ?? "Pixel shader linking failed.");
	}
	gl.useProgram(program);
	gl.disable(gl.DITHER);
	gl.disable(gl.BLEND);
	function texture(unit: number, uniform: string, w: number, h: number, bytes: Uint8Array | null) {
		const tex = gl.createTexture();
		gl.activeTexture(gl.TEXTURE0 + unit);
		gl.bindTexture(gl.TEXTURE_2D, tex);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8UI, w, h, 0, gl.RGBA_INTEGER, gl.UNSIGNED_BYTE, bytes);
		gl.uniform1i(gl.getUniformLocation(program, uniform), unit);
	}
	texture(1, "colors", 512, 512, lookup);
	texture(0, "sourcePixels", W, H, null);
	const grain = gl.getUniformLocation(program, "filmGrain");
	gl.uniform1iv(gl.getUniformLocation(program, "threshold[0]"), bayer);
	const buffer = gl.createFramebuffer();
	gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
	const rb = gl.createRenderbuffer();
	gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
	gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, W, H);
	gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rb);
	if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
		throw new Error("Framebuffer incomplete");
	}
	gl.viewport(0, 0, W, H);
	function pass(bytes: Uint8ClampedArray, dither: boolean, upscale = true) {
		gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
		gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, W, H, gl.RGBA_INTEGER, gl.UNSIGNED_BYTE, bytes);
		gl.uniform1i(grain, dither ? 1 : 0);
		gl.drawArrays(gl.TRIANGLES, 0, 3);
		if (upscale) {
			gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
			gl.blitFramebuffer(0, 0, W, H, 0, 0, W * scale, H * scale, gl.COLOR_BUFFER_BIT, gl.NEAREST);
		}
	}
	return { gl, model, pass };
}
