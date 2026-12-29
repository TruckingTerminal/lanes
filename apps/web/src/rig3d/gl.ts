import { STRIDE, type Mesh, type V3 } from "./mesh.js";

/**
 * A small WebGL renderer for the truck parts: an orthographic camera, one key light fixed to the upper left of the screen, a soft
 * sky, a little gloss, and a ground shadow. Each picture is drawn several times over size and averaged down here, so its edges
 * are clean whatever the browser's own anti-aliasing does. Nothing runs per frame: the baker (bake.ts) draws the cells once.
 */

/** The camera: straight down, or leaning so a strip of the truck's near side shows. */
export type View = "down" | "tilt";
/** How far the leaning camera stands from the vertical. */
export const TILT = (24 * Math.PI) / 180;
/**
 * What height does on the screen, up it, in metres to a metre. The leaning picture is stretched back along the screen's height by
 * the little the lean takes from the ground, so the ground stays as true as the map's: a truck is as long at every heading and its
 * axis lies exactly along its road, and only what stands up leans.
 */
export const leanOf = (v: View): number => (v === "tilt" ? Math.tan(TILT) : 0);
/** Where the shadow of a point a metre up falls, on the screen: right and down, the same at every heading. */
export const SHADOW: readonly [number, number] = [0.3, 0.34];

export interface Shot {
  /** The parts in the picture. */
  body: Mesh[];
  /** What the shadow on the ground is of (none: no shadow). */
  shadow: Mesh[];
  /** Radians, clockwise on the screen from east. */
  heading: number;
  /** Pixels a metre, in the finished picture. */
  scale: number;
  /** Where the cell stands in the canvas, and the pin's place in the cell, in pixels. */
  x: number;
  y: number;
  w: number;
  h: number;
  px: number;
  py: number;
  paint: V3;
  night: boolean;
  view: View;
  /** The dark line round the edge, in pixels of the finished picture. */
  line: number;
  /** The pixel look: every pixel all truck, all line or bare, with no soft edge. */
  hard: boolean;
}

const VERT = `
attribute vec3 aPos; attribute vec3 aNor; attribute vec3 aCol; attribute vec3 aMat;
uniform vec2 uTurn; uniform vec4 uCell; uniform float uLean; uniform vec2 uShear; uniform float uFlat;
varying vec3 vNor; varying vec3 vCol; varying vec3 vMat; varying float vZ;
void main() {
  vec2 g = vec2(aPos.x * uTurn.x - aPos.y * uTurn.y, aPos.x * uTurn.y + aPos.y * uTurn.x);
  vec2 s = mix(vec2(g.x, g.y - aPos.z * uLean), g + aPos.z * uShear, uFlat);
  // uCell: pixels a metre and the pin's place in clip space, y down the screen.
  gl_Position = vec4(uCell.z + s.x * uCell.x, uCell.w - s.y * uCell.y, uFlat > 0.5 ? 0.0 : -(aPos.z + g.y * uLean) * 0.05, 1.0);
  vNor = vec3(aNor.x * uTurn.x - aNor.y * uTurn.y, aNor.x * uTurn.y + aNor.y * uTurn.x, aNor.z);
  vCol = aCol; vMat = aMat; vZ = aPos.z;
}`;

const FRAG = `
precision highp float;
varying vec3 vNor; varying vec3 vCol; varying vec3 vMat; varying float vZ;
uniform vec3 uPaint; uniform float uNight; uniform float uLean; uniform float uFlat;
vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
void main() {
  if (uFlat > 0.5) { gl_FragColor = vec4(1.0); return; }
  vec3 n = normalize(vNor);
  vec3 eye = normalize(vec3(0.0, uLean, 1.0));
  vec3 key = normalize(vec3(-0.56, -0.5, 0.86));
  vec3 base = lin(vCol) * mix(vec3(1.0), lin(uPaint), vMat.y);
  float up = n.z * 0.5 + 0.5;
  // The sky above and the ground's bounce below; low parts stand in the truck's own shade.
  vec3 sky = mix(vec3(0.17, 0.155, 0.14), vec3(0.32, 0.365, 0.44), up);
  float ao = mix(0.5, 1.0, smoothstep(0.1, 1.7, vZ));
  float d = max(dot(n, key), 0.0);
  vec3 sun = vec3(0.80, 0.735, 0.62);
  vec3 c = base * (sky * ao + sun * d * mix(0.7, 1.0, ao));
  // Gloss: a broad sheen and a tight glint of the key, and the sky mirrored at a slant.
  vec3 h = normalize(key + eye);
  float s = max(dot(n, h), 0.0);
  float fres = pow(1.0 - max(dot(n, eye), 0.0), 3.0);
  c += sun * vMat.x * (0.5 * pow(s, 60.0) + 0.10 * pow(s, 10.0)) * ao;
  c += vec3(0.42, 0.52, 0.66) * vMat.x * fres * 0.45 * up;
  if (uNight > 0.5) {
    // The moon in place of the sun; the paint keeps its colour, so whose truck it is still reads.
    vec3 moon = vec3(0.30, 0.40, 0.66);
    c = base * (vec3(0.13, 0.17, 0.29) * mix(0.5, 1.0, up) * ao + moon * d * 0.62) + moon * vMat.x * (0.35 * pow(s, 40.0) + 0.25 * fres);
    c += lin(vCol) * vMat.z * 2.2;
  }
  gl_FragColor = vec4(pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);
}`;

const QUAD = `attribute vec2 aPos; uniform vec2 uSpan; varying vec2 vUv; void main() { vUv = (aPos * 0.5 + 0.5) * uSpan; gl_Position = vec4(aPos, 0.0, 1.0); }`;

/** The body averaged down, over a thin dark line round its edge, over its shadow blurred: one picture, its colours multiplied by its alpha. */
const DOWN = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uTex; uniform vec2 uTexel; uniform float uSS; uniform float uPart; uniform float uBlur; uniform float uDim; uniform float uLine; uniform float uHard;
void main() {
  if (uPart > 0.5) {
    // The shadow: red the shape cast to the lower right, green the shape straight under.
    float r = 0.0; float g = 0.0; float t = 0.0;
    for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) {
      vec2 o = vec2(float(i), float(j)) / 2.0;
      float w = exp(-1.8 * dot(o, o));
      vec4 q = texture2D(uTex, vUv + o * uBlur * uTexel);
      r += q.r * w; g += texture2D(uTex, vUv + o * 1.5 * uBlur * uTexel).g * w; t += w;
    }
    float a = 1.0 - (1.0 - 0.5 * r / t) * (1.0 - 0.42 * g / t);
    gl_FragColor = vec4(vec3(0.015, 0.02, 0.06) * a * uDim, a * uDim);
    return;
  }
  vec4 c = vec4(0.0);
  for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++) {
    vec2 o = (vec2(float(i), float(j)) - 1.5) * uSS * 0.25;
    // What is empty is black and clear, so a sample between the two is already multiplied by its alpha.
    c += texture2D(uTex, vUv + o * uTexel);
  }
  c /= 16.0;
  if (uHard > 0.5) c = c.a > 0.5 ? vec4(c.rgb / c.a, 1.0) : vec4(0.0);
  float e = 0.0;
  for (int i = 0; i < 12; i++) {
    float a = float(i) * 0.5235988;
    e += texture2D(uTex, vUv + vec2(cos(a), sin(a)) * uLine * uSS * uTexel).a;
  }
  float line = clamp(e / 5.0, 0.0, 1.0) * 0.62 * (1.0 - c.a);
  if (uHard > 0.5) line = c.a < 0.5 && e > 3.0 ? 0.7 : 0.0;
  gl_FragColor = vec4(c.rgb + vec3(0.03, 0.035, 0.07) * line, c.a + line);
}`;

type Uniforms = (name: string) => WebGLUniformLocation | null;

export class Renderer {
  private body: { p: WebGLProgram; u: Uniforms };
  private down: { p: WebGLProgram; u: Uniforms };
  private quad: WebGLBuffer;
  private buffers = new Map<Mesh, WebGLBuffer>();
  private target: { fbo: WebGLFramebuffer; tex: WebGLTexture; depth: WebGLRenderbuffer; size: number } | null = null;
  private maxSize: number;

  /** Null where the page can't have WebGL (an old browser, the tests), or has it only worked out by the processor, which is far too slow. */
  static make(on?: HTMLCanvasElement): Renderer | null {
    try {
      if (typeof document === "undefined") return null;
      const canvas = on ?? document.createElement("canvas");
      // Asked for, the browser gives the 3D back when it can; else a canvas that lost it stays without.
      if (!on) canvas.addEventListener?.("webglcontextlost", (e) => e.preventDefault());
      const gl = canvas.getContext?.("webgl", { alpha: true, antialias: false, depth: false, stencil: false, premultipliedAlpha: true, preserveDrawingBuffer: true, failIfMajorPerformanceCaveat: true });
      if (!gl || typeof gl.createShader !== "function") return null;
      // Some browsers offer it without saying so: the card's name tells.
      const info = gl.getExtension("WEBGL_debug_renderer_info");
      if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)))) return null;
      return new Renderer(canvas, gl);
    } catch (e) {
      console.warn("rig3d: no WebGL", e);
      return null;
    }
  }

  private constructor(
    readonly canvas: HTMLCanvasElement,
    private gl: WebGLRenderingContext,
  ) {
    this.body = this.program(VERT, FRAG);
    this.down = this.program(QUAD, DOWN);
    this.quad = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    this.maxSize = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE) as number, gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) as number);
  }

  /** The browser took the graphics away (a phone short of memory does): nothing can be drawn until a new renderer is made. */
  get lost(): boolean {
    return this.gl.isContextLost();
  }

  /** Gives the card back: this renderer draws no more. */
  free(): void {
    try {
      this.gl.getExtension("WEBGL_lose_context")?.loseContext();
    } catch {
      // The browser gives it back in its own time.
    }
  }

  private program(vs: string, fs: string): { p: WebGLProgram; u: Uniforms } {
    const gl = this.gl;
    const p = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`rig3d shader: ${gl.getShaderInfoLog(s)}`);
      gl.attachShader(p, s);
    }
    // The one attribute both programs share stands first in each.
    gl.bindAttribLocation(p, 0, "aPos");
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`rig3d program: ${gl.getProgramInfoLog(p)}`);
    const at = new Map<string, WebGLUniformLocation | null>();
    return { p, u: (n) => (at.has(n) ? at.get(n)! : (at.set(n, gl.getUniformLocation(p, n)), at.get(n)!)) };
  }

  private bufferOf(m: Mesh): WebGLBuffer {
    let b = this.buffers.get(m);
    if (!b) {
      const gl = this.gl;
      b = gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, m.data, gl.STATIC_DRAW);
      this.buffers.set(m, b);
    }
    return b;
  }

  /** The picture drawn over size, square and at least `need` pixels a side. */
  private targetOf(need: number): NonNullable<Renderer["target"]> {
    const gl = this.gl;
    let size = 256;
    while (size < need) size *= 2;
    size = Math.min(size, this.maxSize);
    if (this.target && this.target.size >= size) return this.target;
    if (this.target) {
      gl.deleteFramebuffer(this.target.fbo);
      gl.deleteTexture(this.target.tex);
      gl.deleteRenderbuffer(this.target.depth);
    }
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const depth = gl.createRenderbuffer()!;
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, size, size);
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error("rig3d: no render target");
    return (this.target = { fbo, tex, depth, size });
  }

  /** Waits for everything drawn so far to be done: a pixel read back is the one sure way. */
  finish(): void {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  }

  /** Draws the shots into the canvas, sized `w` by `h`; cleared first, unless they `add` to the sheet begun before them. */
  draw(shots: readonly Shot[], w: number, h: number, add = false): void {
    const gl = this.gl;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.disable(gl.SCISSOR_TEST);
    gl.colorMask(true, true, true, true);
    gl.clearColor(0, 0, 0, 0);
    if (!add) gl.clear(gl.COLOR_BUFFER_BIT);
    let need = 0;
    for (const s of shots) need = Math.max(need, s.w, s.h);
    // Four times over size each way (sixteen samples a pixel); less only where the card's largest texture says so.
    const ss = Math.min(4, this.maxSize / need);
    const T = this.targetOf(Math.ceil(need * ss));
    for (const s of shots) {
      const cw = Math.round(s.w * ss);
      const ch = Math.round(s.h * ss);
      if (s.shadow.length) {
        // The shadow is blurred anyway: twice over size does.
        const s2 = Math.min(2, ss);
        const [w2, h2] = [Math.round(s.w * s2), Math.round(s.h * s2)];
        this.into(T.fbo, w2, h2);
        gl.disable(gl.DEPTH_TEST);
        for (const [mask, shear] of [[0, SHADOW], [1, [0, 0]]] as const) {
          gl.colorMask(mask === 0, mask === 1, false, false);
          for (const m of s.shadow) this.solid(m, s, 1, shear);
        }
        gl.colorMask(true, true, true, true);
        this.resolve(s, T, w2, h2, s2, h, 1);
      }
      this.into(T.fbo, cw, ch);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      for (const m of s.body) this.solid(m, s, 0, [0, 0]);
      gl.disable(gl.DEPTH_TEST);
      this.resolve(s, T, cw, ch, ss, h, 0);
    }
    gl.flush();
  }

  private into(fbo: WebGLFramebuffer, w: number, h: number): void {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.disable(gl.BLEND);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  }

  private solid(m: Mesh, s: Shot, flat: number, shear: readonly [number, number]): void {
    const gl = this.gl;
    const { p, u } = this.body;
    gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.bufferOf(m));
    let off = 0;
    for (const [name, n] of [["aPos", 3], ["aNor", 3], ["aCol", 3], ["aMat", 3]] as const) {
      const at = gl.getAttribLocation(p, name);
      if (at >= 0) {
        gl.enableVertexAttribArray(at);
        gl.vertexAttribPointer(at, n, gl.FLOAT, false, STRIDE * 4, off * 4);
      }
      off += n;
    }
    gl.uniform2f(u("uTurn"), Math.cos(s.heading), Math.sin(s.heading));
    gl.uniform4f(u("uCell"), (2 * s.scale) / s.w, (2 * s.scale) / s.h, (2 * s.px) / s.w - 1, 1 - (2 * s.py) / s.h);
    gl.uniform1f(u("uLean"), leanOf(s.view));
    gl.uniform2f(u("uShear"), shear[0], shear[1]);
    gl.uniform1f(u("uFlat"), flat);
    gl.uniform3f(u("uPaint"), s.paint[0], s.paint[1], s.paint[2]);
    gl.uniform1f(u("uNight"), s.night ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, m.triangles * 3);
  }

  private resolve(s: Shot, T: NonNullable<Renderer["target"]>, cw: number, ch: number, ss: number, H: number, part: 0 | 1): void {
    const gl = this.gl;
    const { p, u } = this.down;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(s.x, H - s.y - s.h, s.w, s.h);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    for (let i = 1; i < 4; i++) gl.disableVertexAttribArray(i);
    gl.enableVertexAttribArray(0);
    // One triangle over the whole cell, its corner of the texture the part drawn into.
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, T.tex);
    gl.uniform1i(u("uTex"), 0);
    gl.uniform2f(u("uTexel"), 1 / T.size, 1 / T.size);
    gl.uniform2f(u("uSpan"), cw / T.size, ch / T.size);
    gl.uniform1f(u("uSS"), ss);
    gl.uniform1f(u("uPart"), part);
    gl.uniform1f(u("uBlur"), 0.3 * s.scale * ss);
    gl.uniform1f(u("uDim"), s.night ? 0.7 : 1);
    gl.uniform1f(u("uLine"), s.line);
    gl.uniform1f(u("uHard"), s.hard ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  dispose(): void {
    for (const b of this.buffers.values()) this.gl.deleteBuffer(b);
    this.buffers.clear();
    try {
      this.gl.getExtension("WEBGL_lose_context")?.loseContext();
    } catch {
      // The browser gives it back in its own time.
    }
  }
}
