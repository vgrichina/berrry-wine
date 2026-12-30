// GPU stream v2 WebGL executor (docs/gpu-stream-v2.md).
//
// Executes the byte records the WAT frontends write on a WebGL context
// through lib/gpu-backend.js. It derives no API state: every value it uses is
// in a record. The pixel shader is the frontend's native shader IR, compiled
// by lib/d3d9-shader.js compileNativeIR(); this file only wraps it with the
// raster stages the RASTER record names (alpha test, fog, W-buffer depth) and
// pairs it with a vertex shader generated from the LAYOUT.
//
// Conventions (docs/gpu-stream-v2.md "Core executor contract"):
//   - RT color lives in a texture + FBO in GL-natural bottom-up orientation;
//     UPLOAD/READBACK rows are top-down and are flipped here.
//   - TEX2D level 0 is the largest level; rows are uploaded as given (row 0 at
//     t = 0). Each texture gets a complete chain down to 1x1 (levels past the
//     record's count are zero) and mip sampling clamps the LOD in the shader
//     to the last real level.
//   - Vertices are pretransformed POSITIONT (x, y, z, rhw) in RT pixels with
//     pixel centres at integer coordinates (D3D); GL's centres are at +0.5,
//     so the vertex shader adds half a pixel. RASTER.linear 1 interpolates
//     every varying screen-linearly (rhw feeds only W depth/fog); 0 is
//     perspective-correct (clip w = 1/rhw).
//
// Fail fast: anything unexpected throws a GpsError; nothing is skipped.
//
// Node: require('./gpu-stream-webgl'); browser/workers: globalThis.GpuStreamWebGL
// (load gpu-stream.generated.js, gpu-stream.js, gpu-backend.js,
// d3d-shader-ir.js and d3d9-shader.js first).
(function (root, factory) {
  const node = typeof module !== 'undefined' && module.exports;
  const GS = node ? require('./gpu-stream') : root.GpuStream;
  const GB = node ? require('./gpu-backend') : root.GpuBackend;
  const SH = node ? require('./d3d9-shader') : root.D3D9Shader;
  if (!GS || !GB || !SH) throw new Error('gpu-stream-webgl.js: load gpu-stream.js, gpu-backend.js and d3d9-shader.js first');
  const api = factory(GS, GB, SH);
  if (node) module.exports = api;
  if (root) root.GpuStreamWebGL = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (GS, GB, SH) {
  'use strict';

  const { OP, KIND, FMT, ERR, CONST } = GS;
  const MAX_CONSTS = 32;
  // Names one state of one executor's pixel constant bank. Programs can be
  // shared between executors, so the serial is unique across all of them.
  let constsSerial = 0;
  // Index lists of at most six indices below 32 keep a static buffer per list:
  // a 2D game draws thousands of quads, all with the same few lists.
  const SMALL_IBO_INDICES = 6, SMALL_IBOS_MAX = 256;
  const smallIndexKey = (idx) => {
    if (idx.length > SMALL_IBO_INDICES) return -1;
    let key = idx.length;
    for (let i = 0; i < idx.length; i++) {
      if (idx[i] > 31) return -1;
      key = key * 32 + idx[i];
    }
    return key;
  };
  // Linked programs no live shader uses, kept for a re-emitted shader to
  // pick up again (_linkProgram).
  const RETIRED_PROGRAMS = 256;
  const MAX_SLOTS = 16;
  const MAX_TEXCOORDS = 8;

  // The draw uniforms by number (U.X + slot / constant index), so a draw
  // names them without building strings; U_NAMES[id] is the GLSL name.
  const U = { TARGET: 0, ALPHA_REF: 1, DEPTH_BIAS: 2, W_FAR: 3, FOG_PARAMS: 4, FOG_COLOR: 5, FOG_TABLE: 6,
    DST: 7, DST_SIZE: 8, LOGIC: 9, VP: 10, PS_C: 11 };
  U.SIZE = U.PS_C + MAX_CONSTS; U.STORAGE = U.SIZE + MAX_SLOTS; U.BIAS = U.STORAGE + MAX_SLOTS;
  U.BORDER = U.BIAS + MAX_SLOTS; U.SAMPLER = U.BORDER + MAX_SLOTS; U.MAG = U.SAMPLER + MAX_SLOTS;
  U.COUNT = U.MAG + MAX_SLOTS;
  const U_NAMES = ['gps_target', 'gps_alpha_ref', 'gps_depth_bias', 'gps_w_far', 'gps_fog_params', 'gps_fog_color',
    'gps_fog_table', 'gps_dst', 'gps_dst_size', 'gps_logic', 'gps_vp'];
  for (let i = 0; i < MAX_CONSTS; i++) U_NAMES.push(`d3d_ps_c${i}`);
  for (const p of ['gps_size', 'gps_storage', 'gps_bias', 'gps_border', 'd3d_s', 'gps_mag'])
    for (let n = 0; n < MAX_SLOTS; n++) U_NAMES.push(p + n);

  // GL window y (rows down) of a perspective (D3D) draw's contract y = 0:
  // half a pixel on, less a lift so an edge exactly on a pixel centre falls
  // to D3D's top-left rule rather than GL's bottom-left one (GL's tie-break
  // is top-left in its y-up window). The lift must survive the GPU snapping
  // vertices to its subpixel grid, and GL ES only promises 4 bits: a 1/128
  // px lift (0.4921875, before 2026-11-16) rounded back to 0.5 on SwiftShader,
  // so every row on a tile edge went to the tile above and sampled its far
  // edge (Heretic II's main-menu book: a 1 px dark seam where the tiles
  // meet). 1/16 px is on every grid. Screen-linear triangles use the same
  // coverage lift, with their interpolants evaluated back at the unlifted
  // sample position in the fragment shader.
  const Y_CENTRE = '0.4375';
  const LINEAR_Y_SHIFT = -(0.5 - Number(Y_CENTRE));

  function linearComponent(view, attribute, vertex, lane, fallback) {
    if (!attribute) return fallback;
    if (lane >= attribute.size) return lane === 3 ? 1 : 0;
    const offset = vertex + attribute.offset;
    return attribute.color
      ? view.getUint8(offset + (lane < 3 ? 2 - lane : lane)) / 255
      : view.getFloat32(offset + lane * 4, true);
  }

  function linearShift(dx1, dx2, area, a, b, c) {
    return area ? LINEAR_Y_SHIFT * (dx1 * (c - a) - dx2 * (b - a)) / area : 0;
  }

  // D3DCMP 1..8 -> GLSL test of a (fragment alpha) against b (reference).
  const ALPHA_TEST = [null, 'false', 'a<b', 'a==b', 'a<=b', 'a>b', 'a!=b', 'a>=b', 'true'];

  // The contract's W-buffer encoding of interpolated rhw q: 16-bit floating
  // W (4-bit exponent, 12-bit mantissa), as the Voodoo stores it.
  const W_DEPTH = 'float gps_wdepth(float q){if(q>=1.0)return 0.0;if(q<=1.0/65536.0)return 65535.0;' +
    'float e=max(0.0,ceil(-log2(q))-1.0);return clamp(e*4096.0+8192.0-floor(q*exp2(e+13.0)),0.0,65535.0);}';

  // RASTER.logic_op (1 + GL op - GL_CLEAR; n = op - 1 is GL's truth table,
  // result bit = n >> ((1-s)*2 + (1-d)) & 1) -> how a draw does it. Ops
  // with an exact blend or output form need no destination copy; the rest
  // ('dst') read a snapshot of the RT and apply n per bit in the shader.
  const BLEND_INVERT = { src_rgb: 10, dst_rgb: 1, src_alpha: 8, dst_alpha: 1, blend_op: 1, blend_op_alpha: 1 };
  const COUNT_BLEND = { src_rgb: 2, dst_rgb: 2, src_alpha: 2, dst_alpha: 2, blend_op: 1, blend_op_alpha: 1 };
  // Shared, frozen: a draw reads them and never writes them.
  const LOGIC = Object.freeze({
    off: Object.freeze({}), clear: Object.freeze({ out: 'clear' }), set: Object.freeze({ out: 'set' }),
    cinv: Object.freeze({ out: 'cinv' }), invert: Object.freeze({ out: 'set', blend: BLEND_INVERT }),
    noop: Object.freeze({ noop: true }), dst: Object.freeze({ out: 'dst' }),
  });
  function logicMode(op) {
    switch (op) {
      case 0: case 4: return LOGIC.off;                       // off, COPY
      case 1: return LOGIC.clear;                             // CLEAR
      case 16: return LOGIC.set;                              // SET
      case 13: return LOGIC.cinv;                             // COPY_INVERTED
      case 11: return LOGIC.invert;                           // INVERT: 1 * (1 - dst)
      case 6: return LOGIC.noop;                              // NOOP: colour untouched
      default: return LOGIC.dst;
    }
  }
  const LOGIC_DST = 'uniform sampler2D gps_dst;uniform vec4 gps_dst_size;uniform vec4 gps_logic;' +
    'vec4 gps_logic_op(vec4 c){vec4 s=floor(c*255.0+0.5);vec4 d=floor(texture2D(gps_dst,gl_FragCoord.xy*gps_dst_size.xy)*255.0+0.5);' +
    'vec4 r=vec4(0.0);float p=1.0;for(int k=0;k<8;k++){vec4 a=mod(s,2.0);vec4 e=mod(d,2.0);' +
    'r+=p*(a*e*gps_logic.x+a*(1.0-e)*gps_logic.y+(1.0-a)*e*gps_logic.z+(1.0-a)*(1.0-e)*gps_logic.w);' +
    's=floor(s*0.5);d=floor(d*0.5);p*=2.0;}return r/255.0;}';
  const MAX_RUN_SHAPES = 256;

  // Do two run shapes cover a common pixel? Touching is not overlapping.
  function overlaps(a, b) {
    if (a.x1 <= b.x0 || b.x1 <= a.x0 || a.y1 <= b.y0 || b.y1 <= a.y0) return false;
    if (!a.tri || !b.tri) return true;
    for (const t of [a.tri, b.tri]) {
      for (let e = 0; e < 3; e++) {
        const px = t[e * 2], py = t[e * 2 + 1], qx = t[((e + 1) % 3) * 2], qy = t[((e + 1) % 3) * 2 + 1];
        const nx = py - qy, ny = qx - px;
        if (nx === 0 && ny === 0) continue;
        let amin = Infinity, amax = -Infinity, bmin = Infinity, bmax = -Infinity;
        for (let k = 0; k < 3; k++) {
          const da = (a.tri[k * 2] - px) * nx + (a.tri[k * 2 + 1] - py) * ny;
          const db = (b.tri[k * 2] - px) * nx + (b.tri[k * 2 + 1] - py) * ny;
          amin = Math.min(amin, da); amax = Math.max(amax, da); bmin = Math.min(bmin, db); bmax = Math.max(bmax, db);
        }
        if (amax <= bmin || bmax <= amin) return false;
      }
    }
    return true;
  }

  const PRESENT_VS = 'attribute vec2 p;uniform vec4 area;varying vec2 uv;void main(){gl_Position=vec4(p,0.,1.);uv=(p*.5+.5)*area.xy+area.zw;}';
  // COPY between RTs (see _copyDraw): src = (sx, sy top-down, sw, sh), dst =
  // (viewport x, y in GL window coordinates, dw, dh), size = src RT size.
  // Each dst pixel (x, y top-down) samples src at (x + 0.5) * sw / dw:
  // point takes the texel floor((2x + 1) sw / 2dw), in whole numbers plus a
  // half so an exact texel edge cannot round down; linear clamps the
  // coordinate minus a half to [0, sw - 1] and lets the sampler weigh it.
  // Both are lib/gpu-stream-software.js's d3d_software_copy_color.
  const COPY_VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  const COPY_FS = 'precision highp float;uniform sampler2D image;uniform vec4 src;uniform vec4 dst;uniform vec4 size;' +
    'uniform float linear;uniform float opaque;void main(){vec2 q=gl_FragCoord.xy-dst.xy-0.5;' +
    'float x=q.x,y=dst.w-1.0-q.y,fx,fy;if(linear>0.5){' +
    'fx=clamp((2.0*x+1.0)*src.z/(2.0*dst.z)-0.5,0.0,src.z-1.0)+0.5;fy=clamp((2.0*y+1.0)*src.w/(2.0*dst.w)-0.5,0.0,src.w-1.0)+0.5;' +
    '}else{fx=floor(((2.0*x+1.0)*src.z+0.5)/(2.0*dst.z))+0.5;fy=floor(((2.0*y+1.0)*src.w+0.5)/(2.0*dst.w))+0.5;}' +
    'vec4 c=texture2D(image,vec2((src.x+fx)/size.x,(size.y-(src.y+fy))/size.y));if(opaque>0.5)c.a=1.0;gl_FragColor=c;}';
  // Occlusion count reduction (see _occlusionReduce): each output pixel sums
  // the red counts (0..255) of a 16x16 block of the count target and stores
  // the sum (<= 65280, exact in highp) as R = low byte, G = high byte. Texels
  // past the target's edge are skipped rather than clamped, so none counts
  // twice. Reading that back is 1/256 of the target.
  const OCC_BLOCK = 16;
  const OCC_REDUCE_FS = 'precision highp float;uniform sampler2D image;uniform vec4 size;void main(){' +
    'vec2 o=floor(gl_FragCoord.xy)*16.0;float s=0.0;' +
    'for(int j=0;j<16;j++){for(int i=0;i<16;i++){vec2 t=o+vec2(float(i),float(j));' +
    'if(t.x<size.x&&t.y<size.y)s+=floor(texture2D(image,(t+0.5)/size.xy).r*255.0+0.5);}}' +
    'float hi=floor(s/256.0);gl_FragColor=vec4((s-hi*256.0)/255.0,hi/255.0,0.0,0.0);}';
  // LUT index (floor(c*255+0.5)+0.5)/256.
  const PRESENT_FS = 'precision highp float;varying vec2 uv;uniform sampler2D image;uniform sampler2D gammaRamp;uniform float useGammaRamp;' +
    'void main(){vec3 c=texture2D(image,uv).rgb;if(useGammaRamp>0.5){vec3 t=(floor(c*255.0+0.5)+0.5)/256.0;' +
    'c=vec3(texture2D(gammaRamp,vec2(t.r,0.5)).r,texture2D(gammaRamp,vec2(t.g,0.5)).g,texture2D(gammaRamp,vec2(t.b,0.5)).b);}' +
    'gl_FragColor=vec4(c,1.0);}';

  function isGLSLES(gl) {
    if (gl.__wineIsES === undefined) {
      let v = '';
      try { v = String(gl.getParameter(gl.SHADING_LANGUAGE_VERSION) || ''); } catch (_) { /* treat as desktop */ }
      gl.__wineIsES = /ES|WebGL/.test(v);
    }
    return gl.__wineIsES;
  }

  function fullChain(w, h) {
    let n = 1;
    while ((w >> n) > 0 || (h >> n) > 0) n++;
    return n;
  }

  class Executor {
    constructor(options = {}) {
      const { canvas, backend, onPresent, createBackend } = options;
      let b = backend;
      if (!b) {
        if (typeof createBackend === 'function') b = createBackend(canvas);
        else {
          if (!canvas) throw new Error('gpu-stream-webgl: a canvas or backend is required');
          b = new GB.WebGLBackend(canvas, { apiVersion: 'auto' }); // throws when WebGL is unavailable
        }
      }
      if (!b || !b.gl) throw new Error('gpu-stream-webgl: backend has no WebGL context');
      this.backend = b;
      this.gl = b.gl;
      this.ownsBackend = !backend;
      this.canvas = b.canvas || canvas;
      this.onPresent = onPresent || null;
      this.isES = isGLSLES(this.gl);
      const gl = this.gl;
      const units = this.textureUnits = gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS) | 0;
      // The fog table and the logic-op destination copy take the two units
      // after the last sampler slot.
      this.maxSamplers = Math.max(2, Math.min(MAX_SLOTS, units));
      this.fogUnit = Math.min(this.maxSamplers, units - 2);
      this.dstUnit = Math.min(this.maxSamplers + 1, units - 1);
      // Vertex shaders: c0..c255 plus the viewport uniforms, and every
      // output varying (oD0-1, oT0-7, the aux lane).
      this.vsIR = (gl.getParameter(gl.MAX_VERTEX_UNIFORM_VECTORS) | 0) >= 256 + 4
        && (gl.getParameter(gl.MAX_VARYING_VECTORS) | 0) >= 11 && (gl.getParameter(gl.MAX_VERTEX_ATTRIBS) | 0) >= 16;
      // User clip planes: six more vertex uniforms and one more varying (the
      // distances; there is no gl_ClipDistance in GLSL ES, so the fragment
      // stage discards on the interpolated values).
      this.clipPlanes = this.vsIR && (gl.getParameter(gl.MAX_VERTEX_UNIFORM_VECTORS) | 0) >= 256 + 4 + 6
        && (gl.getParameter(gl.MAX_VARYING_VECTORS) | 0) >= 12;
      // D3D W-buffer (depth_mode 3): a per-pixel depth write, which only
      // those draws' programs carry (they lose early depth rejection).
      this.wBuffer = this.backend.version === 2 || !this.isES || !!gl.getExtension('EXT_frag_depth');
      this._caps = Object.freeze({
        flags: (this.vsIR ? CONST.CAP_VS_IR : 0) | CONST.CAP_STENCIL | CONST.CAP_LOGIC_OP | CONST.CAP_OCCLUSION
          | CONST.CAP_BORDER_LINEAR | CONST.CAP_MIRRORONCE | (this.clipPlanes ? CONST.CAP_CLIP_PLANES : 0) | (this.wBuffer ? CONST.CAP_WBUFFER : 0) | CONST.CAP_COPY
          | ((!this.isES || this.backend.version === 2) && typeof gl.texImage3D === 'function' ? CONST.CAP_VOLUME : 0),
        maxTexture: gl.getParameter(gl.MAX_TEXTURE_SIZE) | 0,
        maxSamplers: this.maxSamplers,
        maxAniso: 1,
        formats: (1 << FMT.A8B8G8R8) | (1 << FMT.D16) | (1 << FMT.D24S8),
      });
      this.res = new Map();       // id -> resource record
      this._linked = new Map();   // final VS\0FS\0attrs -> {key, program, refs}
      this._linkedBy = new Map(); // program -> that entry
      this._retired = new Set();  // entries with refs 0, oldest first
      this.retiredPrograms = options.retiredPrograms !== undefined ? options.retiredPrograms | 0 : RETIRED_PROGRAMS;
      this.filled = new Set();
      this.target = null;         // { rt, ds }
      this.viewport = null;       // {x, y, w, h} or null = the whole target
      this.raster = null;
      this.binds = [];
      this.consts = new Float32Array(MAX_CONSTS * 4);
      this.constsSerial = ++constsSerial;
      this.linearDelta = [0, 0, 0, 0];
      this.vconsts = new Float32Array(256 * 4);
      this.clip = { mask: 0, planes: new Float32Array(24) };  // CLIP, D3D clip space
      this.boundFbo = undefined;
      this.blendKey = -1;          // _setBlend's packed factors/ops; -1 = none set
      this._blendTables = null;
      this.sized = false;
      this.vbo = null;
      this.ibo = null;
      this.smallIbos = new Map(); // smallIndexKey -> static Uint16 index buffer
      this.present = null;        // { program, buffer }
      this.onReusePresent = options.onReusePresent;
      this.reuseFullCopies = options.reuseFullCopies === true;
      this.canReusePresent = options.canReusePresent;
      this._lastPicture = null;
      this._onContextLost = () => { this.contextLost = true; this._lastPicture = null; };
      this.canvas?.addEventListener?.('webglcontextlost', this._onContextLost);
      this.copyProgram = null;    // { program, buffer }: RT -> RT COPY draws
      this.occlusion = null;     // open occlusion query: { total, batches, rt, tex, fbo, ds }
      this.closed = false;
      // gl.getError() is a pipeline sync: in Chrome a synchronous round trip
      // that waits for the GPU process to run everything queued. The cost is
      // the sync, not the call: in Spelunky Classic HD's title room four
      // checks per frame (two COPYs) and one check per PRESENT both cost ~2%
      // of the page (scratch/runs/20261125-webgl-geterror). So release paths
      // check once every errorCheckInterval PRESENTs (_frameErrors; GL errors
      // are sticky, so none is lost, only reported later), and per-record
      // checks stay only where the record already syncs (readPixels) or is a
      // rare allocation. A lost context is still caught per record by
      // isContextLost(), which does not sync. syncErrors checks around every
      // COPY and at every PRESENT, naming the failing record:
      // options.syncErrors, or WINE_GPS_GL_SYNC_ERRORS=1 in the environment
      // (Node) or on globalThis (browser/Worker console).
      const flag = (typeof process !== 'undefined' && process.env && process.env.WINE_GPS_GL_SYNC_ERRORS)
        || (typeof globalThis !== 'undefined' && globalThis.WINE_GPS_GL_SYNC_ERRORS);
      this.syncErrors = options.syncErrors !== undefined ? !!options.syncErrors : !!(flag && flag !== '0');
      this.errorCheckInterval = this.syncErrors ? 1 : Math.max(1, (options.errorCheckInterval | 0) || 120);
      this._glErrorWarnings = 0;
      this._stats = {
        records: 0, counts: {}, draws: 0, vertices: 0, triangles: 0, presents: 0, readbacks: 0, readbackBytes: 0,
        uploads: 0, uploadBytes: 0, clears: 0, programs: 0, programReuses: 0, logicDraws: 0, logicCopies: 0, occlusionQueries: 0,
        occlusionPasses: 0, glErrorChecks: 0, glErrors: 0, glErrorFrames: 0,
      };
    }

    // Every getError the executor makes goes through here, so stats count them.
    _glError() {
      this._stats.glErrorChecks++;
      return this.gl.getError();
    }

    // The PRESENT-time check, every errorCheckInterval presents (the first
    // present included). A lost context or an out-of-memory error fails the
    // record (the stream's fault/retirement path, as a per-call check would
    // have); any other error is an executor bug the frames have already drawn
    // through, so it is counted and warned about, and syncErrors names the
    // record that raised it.
    _frameErrors(rec) {
      if (this._stats.presents % this.errorCheckInterval !== 0) return;
      const gl = this.gl, seen = [];
      for (let e = this._glError(); e !== gl.NO_ERROR && seen.length < 8; e = this._glError()) {
        if (gl.CONTEXT_LOST_WEBGL !== undefined && e === gl.CONTEXT_LOST_WEBGL) {
          this.contextLost = true;
          throw new Error('gpu-stream-webgl: context lost');
        }
        seen.push(e);
      }
      if (!seen.length) return;
      const s = this._stats;
      s.glErrors += seen.length;
      s.glErrorFrames++;
      s.lastGlError = seen[seen.length - 1];
      const list = `0x${seen.map(x => x.toString(16)).join(',0x')}`;
      if (seen.includes(gl.OUT_OF_MEMORY)) this._fail(rec, `GL out of memory in the frames before this present (GL error(s) ${list})`);
      if (this._glErrorWarnings < 8 || (s.glErrorFrames & 255) === 0) {
        this._glErrorWarnings++;
        console.warn(`[gpu-stream-webgl] GL error(s) ${list} in the frames before ${rec.name} seq ${rec.seq}`
          + ` (${s.glErrorFrames} check(s) with errors so far; WINE_GPS_GL_SYNC_ERRORS=1 names the record)`);
      }
    }

    caps() { return this._caps; }

    _fail(rec, msg, code) {
      throw new GS.GpsError(`webgl executor: ${rec.name} seq ${rec.seq}: ${msg}`, code || ERR.EXECUTOR, rec.seq);
    }
    _unsupported(rec, msg) { this._fail(rec, msg, ERR.UNSUPPORTED); }

    _get(rec, id, what, kinds) {
      const r = this.res.get(id);
      if (!r) this._fail(rec, `${what} ${id} was never created or was released`);
      if (kinds && !kinds.includes(r.kind)) this._fail(rec, `${what} ${id} is kind ${r.kind}, expected ${kinds.join('/')}`);
      return r;
    }

    _define(rec, id, kind) {
      if (id === 0) this._fail(rec, 'id 0 is reserved for none');
      const prev = this.res.get(id);
      const fills = rec.op !== OP.CREATE && prev && prev.kind === kind && !this.filled.has(id) && !prev.gl;
      if (prev && !fills) this._fail(rec, `id ${id} is already live (kind ${prev.kind})`);
      if (rec.op !== OP.CREATE) this.filled.add(id);
    }

    _bindFbo(fbo) {
      if (this.boundFbo === fbo) return;
      this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, fbo);
      this.boundFbo = fbo;
    }

    // getError is sticky: drain (and warn about) earlier errors so only an
    // error the next call raises is blamed on it.
    _staleErrors(rec) {
      const gl = this.gl, stale = [];
      for (let e = this._glError(); e !== gl.NO_ERROR && stale.length < 8; e = this._glError()) stale.push(e);
      if (stale.length) console.warn(`[gpu-stream-webgl] earlier GL error(s) 0x${stale.map(x => x.toString(16)).join(',0x')} before ${rec.name} seq ${rec.seq}`);
      return stale;
    }

    execute(rec) {
      if (this.closed) this._fail(rec, 'executor is closed');
      if (this.contextLost) this._fail(rec, 'context lost');
      // A lost context accepts GL calls silently. Let the stream's existing
      // fault/retirement path refuse the record before any blank PRESENT.
      if (this.gl.isContextLost && this.gl.isContextLost()) {
        this.contextLost = true;
        this._lastPicture = null;
        throw new Error('gpu-stream-webgl: context lost');
      }
      try {
        switch (rec.op) {
          case OP.CREATE: this._create(rec); break;
          case OP.UPLOAD: this._upload(rec); break;
          case OP.RELEASE: this._release(rec); break;
          case OP.SHADER: this._shader(rec); break;
          case OP.LAYOUT: this._layout(rec); break;
          case OP.SAMPLER: this._sampler(rec); break;
          case OP.TARGETS: this._targets(rec); break;
          case OP.VIEWPORT: this._viewport(rec); break;
          case OP.RASTER: this._raster(rec); break;
          case OP.BIND: this._bind(rec); break;
          case OP.CONSTS: this._consts(rec); break;
          case OP.CLIP: this._clip(rec); break;
          case OP.DRAW_UP: case OP.DRAW: this._draw(rec); break;
          case OP.CLEAR: this._clear(rec); break;
          case OP.FENCE: this._fence(rec); break;
          case OP.READBACK: this._readback(rec); break;
          case OP.PRESENT: this._present(rec); break;
          case OP.MARK: break;
          case OP.COPY: this._copy(rec); break;
          default: throw new GS.GpsError(`webgl executor: unknown op ${rec.op} (seq ${rec.seq})`, ERR.UNKNOWN_OP, rec.seq);
        }
      } catch (error) {
        // Loss can first surface during linking or getError at PRESENT.
        // Restoration cannot revive this executor's old resource handles.
        if (this.contextLost || (this.gl.isContextLost && this.gl.isContextLost())) {
          this.contextLost = true;
          this._lastPicture = null;
        }
        throw error;
      }
      const s = this._stats;
      s.counts[rec.name] = (s.counts[rec.name] || 0) + 1;
      s.records++;
    }

    // ── resources ────────────────────────────────────────────────────────

    _create(rec) {
      const f = rec.fields, gl = this.gl, b = this.backend;
      this._define(rec, f.id, f.kind);
      if (f.kind === KIND.VBUF || f.kind === KIND.IBUF) {
        // Buffers stay CPU bytes; a draw streams the range it reads.
        GS.checkBufferCreate(f, (m) => this._fail(rec, m));
        this.res.set(f.id, { kind: f.kind, gl: true, bytes: new Uint8Array(f.size) });
        return;
      }
      const w = f.width, h = f.height;
      const limit = this._caps.maxTexture;
      if (!(w >= 1 && h >= 1 && w <= limit && h <= limit)) this._fail(rec, `bad dimensions ${w}x${h}`);
      if (f.kind === KIND.RT) {
        if (f.fmt !== FMT.A8B8G8R8 || f.levels !== 1) this._unsupported(rec, `RT fmt ${f.fmt} levels ${f.levels}`);
        // The first RT sizes the canvas; later ones (offscreen targets) leave it.
        // One resize, not width then height: the transient w x oldH (often
        // w x 1) cannot exist on a HiDPI headless-GL drawable, whose window
        // is half the framebuffer, so its resize fails and loses the context.
        if (this.canvas && !this.sized && (this.canvas.width !== w || this.canvas.height !== h)) {
          if (typeof this.canvas.setSize === 'function') this.canvas.setSize(w, h);
          else { this.canvas.width = w; this.canvas.height = h; }
        }
        this.sized = true;
        const tex = b.createTexture();
        b.uploadTexture2D(tex, { width: w, height: h, internalFormat: gl.RGBA, format: gl.RGBA,
          type: gl.UNSIGNED_BYTE, pixels: new Uint8Array(w * h * 4) });
        for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) b.setTextureParameter(tex, p, gl.NEAREST);
        for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) b.setTextureParameter(tex, p, gl.CLAMP_TO_EDGE);
        const fbo = gl.createFramebuffer();
        if (!fbo) this._fail(rec, 'framebuffer allocation failed');
        this._bindFbo(fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) this._fail(rec, 'RT framebuffer incomplete');
        this.res.set(f.id, { kind: KIND.RT, gl: true, tex, fbo, w, h, levels: 1, depth: null });
      } else if (f.kind === KIND.DS) {
        const stencil = f.fmt === FMT.D24S8;
        if ((f.fmt !== FMT.D16 && !stencil) || f.levels !== 1) this._unsupported(rec, `DS fmt ${f.fmt} levels ${f.levels} (want D16 or D24S8, 1)`);
        const rb = gl.createRenderbuffer();
        if (!rb) this._fail(rec, 'renderbuffer allocation failed');
        gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
        const stale = this._staleErrors(rec);
        const internal = !stencil ? gl.DEPTH_COMPONENT16 : this.backend.version === 2 ? gl.DEPTH24_STENCIL8 : gl.DEPTH_STENCIL;
        gl.renderbufferStorage(gl.RENDERBUFFER, internal, w, h);
        const error = this._glError();
        if (error !== gl.NO_ERROR) this._fail(rec, `${stencil ? 'D24S8' : 'D16'} renderbuffer ${w}x${h} allocation failed (GL error 0x${error.toString(16)}`
          + (stale.length ? `, earlier unreported 0x${stale.map(x => x.toString(16)).join(',0x')})` : ')'));
        this.res.set(f.id, { kind: KIND.DS, gl: true, rb, w, h, stencil, bits: stencil ? 24 : 16, fresh: true });
      } else if (f.kind === KIND.TEX2D) {
        if (f.fmt !== FMT.A8B8G8R8) this._unsupported(rec, `TEX2D fmt ${f.fmt} (only A8B8G8R8; producers convert at UPLOAD)`);
        const chain = fullChain(w, h);
        if (!(f.levels >= 1 && f.levels <= chain)) this._fail(rec, `${f.levels} levels for ${w}x${h}`);
        // WebGL1 NPOT images cannot use mip filters or repeat addressing.
        // Keep logical dimensions for LOD/taps, but store every level in a
        // complete POT image. Shader filtering addresses only the real texels.
        const padded = b.version !== 2 && ((w & (w - 1)) !== 0 || (h & (h - 1)) !== 0);
        const storageW = padded ? 2 ** Math.ceil(Math.log2(w)) : w;
        const storageH = padded ? 2 ** Math.ceil(Math.log2(h)) : h;
        const tex = b.createTexture();
        // Null pixels: WebGL itself zeroes whatever is read before it is written.
        // Sending zeros for every level cost three times the real upload.
        // MAX_LEVEL bounds the chain on WebGL2; WebGL1 needs a complete one.
        for (let i = 0; i < (b.version === 2 ? f.levels : fullChain(storageW, storageH)); i++) {
          const lw = Math.max(1, storageW >> i), lh = Math.max(1, storageH >> i);
          b.uploadTexture2D(tex, { level: i, width: lw, height: lh, internalFormat: gl.RGBA, format: gl.RGBA,
            type: gl.UNSIGNED_BYTE, pixels: null });
        }
        if (b.version === 2) b.setTextureParameter(tex, gl.TEXTURE_MAX_LEVEL, f.levels - 1);
        // WebGL1 cannot attach a level above 0 to a framebuffer, so a live
        // renderer switch (exportImage) could not read one back: keep those
        // levels' texels on the CPU too, as cubes keep all of theirs.
        const shadow = b.version !== 2 && f.levels > 1
          ? Array.from({ length: f.levels }, (_, i) => i ? new Uint8Array(Math.max(1, w >> i) * Math.max(1, h >> i) * 4) : null) : null;
        this.res.set(f.id, { kind: KIND.TEX2D, gl: true, tex, w, h, levels: f.levels, fmt: f.fmt,
          padded, storageW, storageH, shadow });
      } else if (f.kind === KIND.VOLUME) {
        if ((this.isES && b.version !== 2) || typeof gl.texImage3D !== 'function') this._unsupported(rec, 'volume textures require WebGL2 or desktop 3D textures');
        if (f.fmt !== FMT.A8B8G8R8 || !(f.size >= 1 && f.size <= 256) || !(w<=256&&h<=256) || !(f.levels >= 1 && f.levels <= Math.floor(Math.log2(Math.max(w,h,f.size)))+1)) this._unsupported(rec, 'invalid volume storage');
        const tex=b.createTexture();b.bindTexture(tex,0,gl.TEXTURE_3D);
        for(let i=0;i<f.levels;i++) gl.texImage3D(gl.TEXTURE_3D,i,gl.RGBA8,Math.max(1,w>>i),Math.max(1,h>>i),Math.max(1,f.size>>i),0,gl.RGBA,gl.UNSIGNED_BYTE,null);
        b.setTextureParameter(tex,gl.TEXTURE_MAX_LEVEL,f.levels-1,gl.TEXTURE_3D);
        const shadow=Array.from({length:f.levels},(_,i)=>new Uint8Array(Math.max(1,w>>i)*Math.max(1,h>>i)*Math.max(1,f.size>>i)*4));
        this.res.set(f.id,{kind:KIND.VOLUME,gl:true,tex,w,h,depth:f.size,levels:f.levels,fmt:f.fmt,shadow,gen:0,volumeCopies:new Map()});
      } else if (f.kind === KIND.CUBE) {
        if (f.fmt !== FMT.A8B8G8R8) this._unsupported(rec, `CUBE fmt ${f.fmt} (only A8B8G8R8; producers convert at UPLOAD)`);
        if (w !== h) this._fail(rec, `CUBE ${w}x${h} is not square`);
        const npot = this.isES && b.version !== 2 && (w & (w - 1)) !== 0;
        if (npot && f.levels !== 1) this._unsupported(rec, 'WebGL1 NPOT cube mip storage');
        const chain = fullChain(w, h);
        if (!(f.levels >= 1 && f.levels <= chain)) this._fail(rec, `${f.levels} levels for ${w}x${h}`);
        const tex = b.createTexture();
        // WebGL1 has no sampler objects. Keep the real cube levels so a
        // conflicting slot can lazily get its own native cube texture.
        const faces = Array.from({ length: 6 }, () => []);
        for (let face = 0; face < 6; face++) {
          for (let i = 0; i < (npot ? 1 : chain); i++) {
            const lw = Math.max(1, w >> i);
            const pixels = new Uint8Array(lw * lw * 4);
            if (i < f.levels) faces[face].push(pixels);
            b.uploadCubeFace(tex, face, { level: i, width: lw, height: lw, internalFormat: gl.RGBA, format: gl.RGBA,
              type: gl.UNSIGNED_BYTE, pixels });
          }
        }
        if (b.version === 2) b.setTextureParameter(tex, gl.TEXTURE_MAX_LEVEL, f.levels - 1, gl.TEXTURE_CUBE_MAP);
        this.res.set(f.id, { kind: KIND.CUBE, gl: true, tex, w, h, levels: f.levels, fmt: f.fmt, faces });
      } else if (f.kind === KIND.SHADER || f.kind === KIND.LAYOUT || f.kind === KIND.SAMPLER) {
        this.res.set(f.id, { kind: f.kind, gl: false });  // filled by its SHADER/LAYOUT/SAMPLER record
      } else this._unsupported(rec, `CREATE kind ${f.kind}`);
    }

    _upload(rec) {
      const f = rec.fields, gl = this.gl, b = this.backend;
      const r = this._get(rec, f.id, 'upload target', [KIND.TEX2D, KIND.CUBE, KIND.VOLUME, KIND.RT, KIND.VBUF, KIND.IBUF]);
      if (r.kind === KIND.VBUF || r.kind === KIND.IBUF) {
        GS.bufferUpload(f, r.bytes.length, (m) => this._fail(rec, m));
        r.bytes.set(rec.arena(f.src, f.bytes), f.x);
        this._stats.uploads++;
        this._stats.uploadBytes += f.bytes;
        return;
      }
      if (r.kind === KIND.VOLUME) {
        if(f.level >= r.levels || f.face >= Math.max(1,r.depth>>f.level)) this._fail(rec,'invalid volume slice/level');
        const W=Math.max(1,r.w>>f.level),H=Math.max(1,r.h>>f.level);
        if(!(f.w>0&&f.h>0&&f.x>=0&&f.y>=0&&f.x+f.w<=W&&f.y+f.h<=H&&f.pitch>=f.w*4&&f.bytes>=f.pitch*(f.h-1)+f.w*4))this._fail(rec,'invalid volume upload');
        const src=rec.arena(f.src,f.bytes),pixels=new Uint8Array(f.w*f.h*4);
        for(let y=0;y<f.h;y++)pixels.set(src.subarray(y*f.pitch,y*f.pitch+f.w*4),y*f.w*4);
        b.bindTexture(r.tex,0,gl.TEXTURE_3D);gl.texSubImage3D(gl.TEXTURE_3D,f.level,f.x,f.y,f.face,f.w,f.h,1,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        for(let y=0;y<f.h;y++)r.shadow[f.level].set(pixels.subarray(y*f.w*4,(y+1)*f.w*4),((f.face*H+f.y+y)*W+f.x)*4);
        r.gen++;
        this._stats.uploads++;this._stats.uploadBytes+=f.bytes;return;
      }
      if (r.kind === KIND.CUBE ? f.face > 5 : f.face !== 0) this._fail(rec, `face ${f.face} of kind ${r.kind}`);
      const levels = r.kind === KIND.RT ? 1 : r.levels;
      if (f.level >= levels) this._fail(rec, `level ${f.level} of ${levels}`);
      const lw = Math.max(1, r.w >> f.level), lh = Math.max(1, r.h >> f.level);
      const { x, y, w, h, pitch } = f;
      if (!(w >= 1 && h >= 1) || x + w > lw || y + h > lh) this._fail(rec, `rect ${x},${y} ${w}x${h} outside ${lw}x${lh}`);
      if (pitch < w * 4 || f.bytes < pitch * (h - 1) + w * 4) this._fail(rec, `pitch ${pitch} / bytes ${f.bytes} too small for ${w}x${h}`);
      const src = rec.arena(f.src, f.bytes);
      const out = new Uint8Array(w * h * 4);
      const flip = r.kind === KIND.RT;
      for (let row = 0; row < h; row++) {
        const s = row * pitch, d = (flip ? h - 1 - row : row) * w * 4;
        out.set(src.subarray(s, s + w * 4), d);
      }
      if (r.kind === KIND.CUBE) {
        // Cube faces are stored as given, row 0 at t = 0, as D3D and GL agree.
        b.bindTexture(r.tex, 0, gl.TEXTURE_CUBE_MAP);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.texSubImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + f.face, f.level, x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, out);
        this._cubeWrite(r, f.face, f.level, x, y, w, h, out);
      } else {
        b.updateTexture2D(r.tex, { level: f.level, x, y: flip ? r.h - y - h : y, width: w, height: h,
          format: gl.RGBA, type: gl.UNSIGNED_BYTE, pixels: out });
        if (r.shadow && f.level) this._shadowWrite(r, f.level, x, y, w, h, out);
      }
      if (flip || r.kind === KIND.TEX2D) r.writes = (r.writes || 0) + 1;
      this._stats.uploads++;
      this._stats.uploadBytes += f.bytes;
    }

    _detachDepth(rt) {
      const gl = this.gl;
      this._bindFbo(rt.fbo);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, rt.depth && rt.depth.stencil ? gl.DEPTH_STENCIL_ATTACHMENT : gl.DEPTH_ATTACHMENT,
        gl.RENDERBUFFER, null);
      rt.depth = null;
    }

    _release(rec) {
      const id = rec.fields.id, gl = this.gl, b = this.backend;
      const r = this._get(rec, id, 'release of id');
      if (r.kind === KIND.RT) {
        if (this.target && (this.target.rt === r || this.target.colors?.includes(id))) this.target = null;
        if (this.occlusion && this.occlusion.rt === r) this._fail(rec, `RT ${id} released inside an occlusion query`);
        if (this.boundFbo === r.fbo) this._bindFbo(null);
        gl.deleteFramebuffer(r.fbo);
        b.deleteTexture(r.tex);
        if (r.snap) b.deleteTexture(r.snap.tex);
      } else if (r.kind === KIND.DS) {
        if (this.target && this.target.ds === r) this.target = null;
        if (this.occlusion && this.occlusion.ds === r) this._fail(rec, `DS ${id} released inside an occlusion query`);
        for (const o of this.res.values()) if (o.kind === KIND.RT && o.depth === r) this._detachDepth(o);
        gl.deleteRenderbuffer(r.rb);
      } else if (r.kind === KIND.TEX2D || r.kind === KIND.CUBE || r.kind === KIND.VOLUME) {
        b.deleteTexture(r.tex);
        if (r.cubeCopies) for (const c of r.cubeCopies.values()) b.deleteTexture(c.tex);
        if (r.volumeCopies) for (const c of r.volumeCopies.values()) b.deleteTexture(c.tex);
      } else if (r.kind === KIND.SHADER && r.variants) {
        for (const p of r.variants.values()) this._unrefProgram(p.program);
      } else if (r.kind === KIND.SHADER && r.stage === CONST.STAGE_VS) {
        // Pixel shaders own the linked variants, including their VS identity.
        // Retiring a VS must drop those dependencies even if their final GLSL
        // shares a physical program with another live shader pair.
        for (const shader of this.res.values()) {
          if (!shader.variants) continue;
          for (const [key, variant] of shader.variants) if (variant.vs === r) {
            shader.variants.delete(key);
            this._unrefProgram(variant.program);
          }
          if (shader.memo?.vs === r) shader.memo = null;
          if (shader.memoCount?.vs === r) shader.memoCount = null;
        }
      }
      this.res.delete(id);
      this.filled.delete(id);
    }

    // Linked programs are shared by their final source: a shader the guest
    // front end re-emits after evicting it from its own cache (a new id, the
    // same IR) gets the program it had, not a second compile and link -- each
    // a synchronous GPU-process round trip on Chrome's and WebKit's command
    // buffers. A program no live shader uses is retired, kept for
    // RETIRED_PROGRAMS more retirements, and only then deleted.
    _linkProgram(vs, fs, attrNames, uniforms) {
      const key = `${vs}\0${fs}\0${attrNames.join(',')}\0${uniforms.length}`;
      let e = this._linked.get(key);
      if (e) {
        this._retired.delete(e);
        e.refs++;
        this._stats.programReuses++;
        return e.program;
      }
      const program = this.backend.createProgram(vs, fs, attrNames, uniforms);
      e = { key, program, refs: 1 };
      this._linked.set(key, e);
      this._linkedBy.set(program, e);
      this._stats.programs++;
      return program;
    }

    _unrefProgram(program) {
      const e = this._linkedBy.get(program);
      if (!e) { this._deleteProgram(program); return; }
      if (--e.refs > 0) return;
      this._retired.add(e);
      if (this._retired.size <= this.retiredPrograms) return;
      const old = this._retired.values().next().value;
      this._retired.delete(old);
      this._linked.delete(old.key);
      this._linkedBy.delete(old.program);
      this._deleteProgram(old.program);
    }

    _deleteProgram(program) {
      this.gl.deleteProgram(program.handle);
      if (this.backend._programs) this.backend._programs.delete(program.handle);
      if (this.backend._currentProgram === program.handle) this.backend.useProgram(null);
    }

    _shader(rec) {
      const f = rec.fields;
      this._define(rec, f.id, KIND.SHADER);
      if (f.stage !== CONST.STAGE_PS && f.stage !== CONST.STAGE_VS) this._fail(rec, `stage ${f.stage}`);
      const ir = GS.shaderIR(rec).slice();
      if (f.stage === CONST.STAGE_VS) {
        if (!this.vsIR) this._unsupported(rec, 'vertex shaders (no GPS_CAP_VS_IR on this context)');
        const dv = new DataView(ir.buffer, ir.byteOffset, ir.byteLength);
        if (ir.length < 32 || dv.getUint32(8, true) !== 0 || dv.getUint32(12, true) !== 0xfffe0200 || (dv.getUint32(28, true) & ~1) !== 8)
          this._unsupported(rec, 'vertex IR other than core vertex IR (stage 0, 0xfffe0200, flag 8)');
        let vs;
        try { vs = SH.compileNativeIR({ irVersion: 1, nativeBytes: ir }); } catch (e) { this._fail(rec, `vertex shader IR: ${e.message}`); }
        this.res.set(f.id, { kind: KIND.SHADER, gl: false, stage: CONST.STAGE_VS, ir, vs });
        return;
      }
      const shader = { kind: KIND.SHADER, gl: false, ir, sources: new Map(), variants: new Map() };
      let declaredMask = 0;
      const words = new Uint32Array(ir.buffer, ir.byteOffset, ir.byteLength / 4);
      if (words[3] === 0xffff0200) for (let i=0;i<words[4];i++) {
        const at=8+i*32;
        if(words[at]===66 && words[at+12]===10) {
          if(words[at+14]===3)declaredMask|=1<<words[at+13];
          if(words[at+14]===4)declaredMask|=1<<(words[at+13]+16);
        }
      }
      const base = this._compile(rec, shader, declaredMask);
      if (base.samplers.some((n) => n >= this.maxSamplers)) this._unsupported(rec, `sampler slots ${base.samplers} (caps ${this.maxSamplers})`);
      Object.assign(shader, { stage: CONST.STAGE_PS, compiled: base.compiled, samplers: base.samplers, varyings: base.varyings });
      this.res.set(f.id, shader);
    }

    // The IR compiled with the slots in cubeMask declared samplerCube (the
    // IR names no texture type; BIND decides it). Cached per mask.
    _compile(rec, shader, cubeMask) {
      let c = shader.sources.get(cubeMask);
      if (c) return c;
      const cubeStages = [], volumeStages = [];
      for (let n = 0; n < MAX_SLOTS; n++) if (cubeMask & (1 << n)) cubeStages.push(n);
      for (let n=0;n<MAX_SLOTS;n++) if(cubeMask & (1<<(n+16)))volumeStages.push(n);
      let compiled;
      try { compiled = SH.compileNativeIR({ irVersion: 1, nativeBytes: shader.ir }, { cubeStages, volumeStages }); } catch (e) { this._fail(rec, `shader IR: ${e.message}`); }
      const src = compiled.source;
      if (src.split('gl_FragColor = r0;').length !== 2) this._fail(rec, 'compiled shader has no single gl_FragColor = r0 epilogue');
      if (src.split('void main() {').length !== 2) this._fail(rec, 'compiled shader has no single main()');
      const samplers = [];
      for (const m of src.matchAll(/uniform (sampler\w+) d3d_s(\d+);/g)) {
        const want = cubeMask & (1 << (+m[2]+16)) ? 'sampler3D' : cubeMask & (1 << +m[2]) ? 'samplerCube' : 'sampler2D';
        if (m[1] !== want) this._unsupported(rec, `${m[1]} d3d_s${m[2]} (want ${want})`);
        samplers.push(+m[2]);
      }
      // The varyings the pixel shader reads; the vertex shader writes these.
      const varyings = [];
      for (const m of src.matchAll(/varying vec4 d3d_(color|tex)(\d+);/g)) varyings.push({ color: m[1] === 'color', n: +m[2] });
      c = { compiled, samplers, varyings };
      shader.sources.set(cubeMask, c);
      return c;
    }

    _layout(rec) {
      const f = rec.fields;
      this._define(rec, f.id, KIND.LAYOUT);
      const L = GS.validateLayout(GS.decodeLayoutElems(rec), f.stride, (m) => this._fail(rec, m));
      if (L.programmable) {
        // Vertex shader inputs, bound to DCLs by (usage, index) at draw time.
        const elems = L.elems.map((e) => ({ usage: e.usage, index: e.index, offset: e.offset,
          size: e.type === CONST.VTYPE_D3DCOLOR ? 4 : e.type + 1, color: e.type === CONST.VTYPE_D3DCOLOR }));
        this.res.set(f.id, { kind: KIND.LAYOUT, gl: false, stride: f.stride, programmable: true, elems, attrs: [], pos: null,
          sig: elems.map((e) => `${e.usage}.${e.index}${e.color ? 'b' : e.size}@${e.offset}`).join(',') });
        return;
      }
      for (const e of L.elems)
        if (e.usage === CONST.USAGE_TEXCOORD && e.index >= MAX_TEXCOORDS) this._unsupported(rec, `TEXCOORD${e.index}`);
      const name = (e) => (e.usage === CONST.USAGE_POSITIONT ? 'gps_pos' : e.usage === CONST.USAGE_COLOR ? `gps_c${e.index}` : `gps_t${e.index}`);
      const attrs = L.elems.map((e) => ({
        name: name(e), usage: e.usage, index: e.index, offset: e.offset,
        size: e.type === CONST.VTYPE_D3DCOLOR ? 4 : e.type + 1,
        color: e.type === CONST.VTYPE_D3DCOLOR,
      }));
      const sig = attrs.map((a) => `${a.name}${a.color ? 'b' : a.size}`).sort().join(',');
      this.res.set(f.id, { kind: KIND.LAYOUT, gl: false, stride: f.stride, attrs, sig, pos: L.pos, linearInputs: new WeakMap() });
    }

    _sampler(rec) {
      const f = rec.fields;
      this._define(rec, f.id, KIND.SAMPLER);
      for (const [k, a] of [['u', f.address_u], ['v', f.address_v], ['w', f.address_w]]) {
        if (k === 'w' && a === 0) continue;
        if (!(a >= CONST.ADDR_WRAP && a <= CONST.ADDR_MIRRORONCE)) this._fail(rec, `address_${k} ${a}`);
      }
      if (![1, 2].includes(f.min) || ![1, 2].includes(f.mag) || f.mip > 2) this._unsupported(rec, `filter ${f.min}/${f.mag}/${f.mip}`);
      // BORDER and MIRRORONCE have no WebGL wrap mode: the shader applies
      // them (_samplerMode).
      if (f.max_aniso > this._caps.maxAniso) this._unsupported(rec, `max_aniso ${f.max_aniso} (caps ${this._caps.maxAniso})`);
      if (!Number.isFinite(f.lod_bias)) this._fail(rec, `lod_bias ${f.lod_bias}`);
      const c = f.border >>> 0;
      this.res.set(f.id, { kind: KIND.SAMPLER, gl: false, u: f.address_u, v: f.address_v, w: f.address_w || 1, min: f.min, mag: f.mag,
        mip: f.mip, bias: f.lod_bias, maxLevel: f.max_level,
        border: [(c & 255) / 255, ((c >>> 8) & 255) / 255, ((c >>> 16) & 255) / 255, (c >>> 24) / 255] });
    }

    // ── state ────────────────────────────────────────────────────────────

    _targets(rec) {
      const f = rec.fields, gl = this.gl;
      if (f.color === 0) this._unsupported(rec, 'implicit backbuffer target');
      const rt = this._get(rec, f.color, 'color target', [KIND.RT]);
      const ds = f.depth ? this._get(rec, f.depth, 'depth target', [KIND.DS]) : null;
      if (ds && (ds.w !== rt.w || ds.h !== rt.h)) this._fail(rec, `depth ${ds.w}x${ds.h} differs from color ${rt.w}x${rt.h}`);
      this._bindFbo(rt.fbo);
      const colors = [f.color1 || 0, f.color2 || 0, f.color3 || 0];
      if (colors.some(Boolean) || rt.mrt?.some(Boolean)) {
        const ext = this.backend.version === 2 ? null : gl.getExtension('WEBGL_draw_buffers');
        if (this.backend.version !== 2 && !ext) this._unsupported(rec, 'MRT requires draw buffers');
        const buffers = [gl.COLOR_ATTACHMENT0];
        colors.forEach((id, i) => {
          const target = id ? this._get(rec, id, 'MRT color target', [KIND.RT]) : null;
          if (target && (target.w !== rt.w || target.h !== rt.h)) this._fail(rec, 'MRT dimensions differ');
          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i + 1, gl.TEXTURE_2D, target?.tex || null, 0);
          buffers.push(id ? gl.COLOR_ATTACHMENT0 + i + 1 : gl.NONE);
        });
        if (this.backend.version === 2) gl.drawBuffers(buffers);
        else ext.drawBuffersWEBGL(buffers);
        rt.mrt = colors;
      }

      if (rt.depth !== ds) {
        if (rt.depth) this._detachDepth(rt);
        if (ds) gl.framebufferRenderbuffer(gl.FRAMEBUFFER, ds.stencil ? gl.DEPTH_STENCIL_ATTACHMENT : gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, ds.rb);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) this._fail(rec, 'color/depth framebuffer incomplete');
        rt.depth = ds;
      }
      if (ds && ds.fresh) {
        // A created DS starts at depth 1.0 (far) and stencil 0, as the
        // software executor's does: a draw before the first CLEAR passes LESS.
        const b = this.backend;
        b.setCapability(gl.SCISSOR_TEST, false);
        b.setDepthMask(true);
        if (ds.stencil) b.setStencilMask(255);
        b.clear(null, gl.DEPTH_BUFFER_BIT | (ds.stencil ? gl.STENCIL_BUFFER_BIT : 0), 1, ds.stencil ? 0 : undefined);
        ds.fresh = false;
      }
      this.target = { rt, ds, colors };
      this.viewport = null;
    }

    _viewport(rec) {
      const f = rec.fields;
      if (!this.target) this._fail(rec, 'VIEWPORT without TARGETS');
      const { rt } = this.target;
      const x = f.x | 0, y = f.y | 0, w = f.w | 0, h = f.h | 0;
      if (!(x >= 0 && y >= 0 && w >= 1 && h >= 1 && x + w <= rt.w && y + h <= rt.h)) this._fail(rec, `rect ${x},${y} ${w}x${h} outside ${rt.w}x${rt.h}`);
      if (!(Number.isFinite(f.zmin) && Number.isFinite(f.zmax) && f.zmin >= 0 && f.zmin <= f.zmax && f.zmax <= 1))
        this._fail(rec, `z range ${f.zmin}..${f.zmax}`);
      this.viewport = { x, y, w, h, zmin: f.zmin, zmax: f.zmax };
    }

    _raster(rec) {
      const f = GS.validateRaster(rec.fields, (m) => this._fail(rec, m));
      const bad = (m) => this._unsupported(rec, m);
      if (f.blend && (f.dst_rgb === 11 || f.dst_alpha === 11)) bad('SRC_ALPHA_SATURATE as a destination factor');
      if (f.blend && [f.blend_op, f.blend_op_alpha].some((o) => o >= 4) && this.backend.version !== 2 && !this.gl.getExtension('EXT_blend_minmax'))
        bad('MIN/MAX blend ops need WebGL2 or EXT_blend_minmax');
      if (f.fill !== 3) bad(`fill ${f.fill}`);
      if (f.depth_mode === CONST.DEPTH_WBUFFER && !this.wBuffer) bad('W-buffer needs WebGL2 or EXT_frag_depth');
      if (f.fog_mode === CONST.FOG_TABLE_W) {
        const t = this._get(rec, f.fog_table, 'fog table', [KIND.TEX2D]);
        if (t.w !== 64 || t.h !== 1) this._fail(rec, `fog table ${f.fog_table} is ${t.w}x${t.h}, not 64x1`);
      }
      this.raster = f;
    }

    _bind(rec) {
      const binds = [];
      for (const e of GS.decodeBind(rec)) {
        if (e.slot >= this.maxSamplers) this._unsupported(rec, `slot ${e.slot} (caps ${this.maxSamplers})`);
        if (binds[e.slot]) this._fail(rec, `slot ${e.slot} bound twice`);
        if (!e.texture) continue;
        const texture = this._get(rec, e.texture, `slot ${e.slot} texture`, [KIND.TEX2D, KIND.CUBE, KIND.VOLUME, KIND.RT]);
        const sampler = this._get(rec, e.sampler, `slot ${e.slot} sampler`, [KIND.SAMPLER]);
        if (!this.filled.has(e.sampler)) this._fail(rec, `sampler ${e.sampler} was never defined`);
        binds[e.slot] = { texture, sampler, id: e.texture };
      }
      this.binds = binds;
    }

    _consts(rec) {
      const f = rec.fields;
      if (f.stage !== CONST.STAGE_PS && f.stage !== CONST.STAGE_VS) this._fail(rec, `stage ${f.stage}`);
      const vs = f.stage === CONST.STAGE_VS, max = vs ? 256 : MAX_CONSTS;
      if (f.first + f.count > max) this._unsupported(rec, `constants ${f.first}+${f.count} > ${max}`);
      const values = GS.decodeConsts(rec), at = f.first * 4;
      if (vs) { this.vconsts.set(values, at); return; }
      for (let i = 0; i < values.length; i++) if (!Object.is(this.consts[at + i], values[i])) {
        this.consts.set(values, at);
        this.constsSerial = ++constsSerial;
        return;
      }
    }

    // ── programs ─────────────────────────────────────────────────────────

    _cubeWrite(t, face, level, x, y, w, h, pixels) {
      const width = Math.max(1, t.w >> level), dst = t.faces[face][level];
      for (let row = 0; row < h; row++) dst.set(pixels.subarray(row * w * 4, (row + 1) * w * 4), ((y + row) * width + x) * 4);
      t.writes = (t.writes || 0) + 1;
    }

    _volumeTexture(n) {
      const {texture:t,sampler:s}=this.binds[n],b=this.backend,gl=this.gl;
      const key=[s.u,s.v,s.w,s.min,s.mag,s.mip,s.maxLevel,s.bias].join('/');
      if(t.volumeFirst===undefined)t.volumeFirst=key;
      if(t.volumeFirst===key)return t.tex;
      let copy=t.volumeCopies.get(key);
      if(!copy){copy={tex:b.createTexture(),gen:-1};t.volumeCopies.set(key,copy);}
      if(copy.gen!==t.gen){
        b.bindTexture(copy.tex,0,gl.TEXTURE_3D);
        for(let i=0;i<t.levels;i++)gl.texImage3D(gl.TEXTURE_3D,i,gl.RGBA8,Math.max(1,t.w>>i),Math.max(1,t.h>>i),Math.max(1,t.depth>>i),0,gl.RGBA,gl.UNSIGNED_BYTE,t.shadow[i]);
        b.setTextureParameter(copy.tex,gl.TEXTURE_MAX_LEVEL,t.levels-1,gl.TEXTURE_3D);copy.gen=t.gen;
      }
      return copy.tex;
    }

    _cubeTexture(n, shader, mag = false) {
      const { texture: t, sampler: s } = this.binds[n];
      const first = this.binds[shader.samplers.find(k => this.binds[k].texture === t)].sampler;
      const filters = a => this._cubeMip(a, t) && a.min !== a.mag ? [a.min, a.min, a.mip] : [a.min, a.mag, a.mip];
      if (!mag && filters(s).every((v, i) => v === filters(first)[i])) return t.tex;
      // Retain native cube lookup/filter/LOD/seam behaviour on both GL
      // versions. Copies are bounded by sampler slots, not sampler IDs or
      // state changes. Mixed mip filters also keep a native magnification view.
      if (!t.cubeCopies) t.cubeCopies = new Map();
      const slot = n + (mag ? MAX_SLOTS : 0);
      let c = t.cubeCopies.get(slot);
      const b = this.backend, gl = this.gl;
      if (!c) {
        c = { tex: b.createTexture(), writes: -1 };
        t.cubeCopies.set(slot, c);
        const chain = this.isES && b.version !== 2 && (t.w & (t.w - 1)) ? 1 : fullChain(t.w, t.h);
        for (let face = 0; face < 6; face++) for (let i = t.levels; i < chain; i++) {
          const w = Math.max(1, t.w >> i);
          b.uploadCubeFace(c.tex, face, { level: i, width: w, height: w, internalFormat: gl.RGBA,
            format: gl.RGBA, type: gl.UNSIGNED_BYTE, pixels: new Uint8Array(w * w * 4) });
        }
        if (b.version === 2) b.setTextureParameter(c.tex, gl.TEXTURE_MAX_LEVEL, t.levels - 1, gl.TEXTURE_CUBE_MAP);
      }
      if (c.writes !== (t.writes || 0)) {
        for (let face = 0; face < 6; face++) for (let i = 0; i < t.levels; i++) {
          const w = Math.max(1, t.w >> i);
          b.uploadCubeFace(c.tex, face, { level: i, width: w, height: w, internalFormat: gl.RGBA,
            format: gl.RGBA, type: gl.UNSIGNED_BYTE, pixels: t.faces[face][i] });
        }
        c.writes = t.writes || 0;
      }
      return c.tex;
    }

    _cubeMip(s, t) {
      return t.kind === KIND.CUBE && (s.min !== s.mag || (s.mip > 0 &&
        (s.bias !== 0 || s.maxLevel !== 0 || t.levels < fullChain(t.w, t.h))));
    }

    _cubeTex(n, s, desktop) {
      // Project direction derivatives onto the current major-axis plane.
      // Only LOD is computed here: native cube lookup still owns face ties,
      // directions, edge filtering and seams. Do not differentiate face UVs
      // across a face transition.
      const fetch = desktop ? 'textureCubeLod' : 'textureCubeLodEXT';
      const lookup = s.min === s.mag ? `${fetch}(d3d_s${n},d,L)`
        : `(lod<=0.0?${fetch}(gps_mag${n},d,L):${fetch}(d3d_s${n},d,L))`;
      return `uniform vec4 gps_size${n};uniform float gps_bias${n};` +
        (s.min === s.mag ? '' : `uniform samplerCube gps_mag${n};`) +
        `vec4 gps_cube${n}(vec3 d){vec3 a=abs(d);vec3 dx=dFdx(d);vec3 dy=dFdy(d);` +
        'vec3 v;vec3 vx;vec3 vy;' +
        'if(a.x>=a.y&&a.x>=a.z){v=d.yzx;vx=dx.yzx;vy=dy.yzx;}' +
        'else if(a.y>=a.z){v=d.xzy;vx=dx.xzy;vy=dy.xzy;}' +
        'else{v=d.xyz;vx=dx.xyz;vy=dy.xyz;}' +
        `vec2 gx=(vx.xy*v.z-v.xy*vx.z)/(v.z*v.z)*0.5*gps_size${n}.xy;` +
        `vec2 gy=(vy.xy*v.z-v.xy*vy.z)/(v.z*v.z)*0.5*gps_size${n}.xy;` +
        `float lod=0.5*log2(max(max(dot(gx,gx),dot(gy,gy)),1.0e-16))+gps_bias${n};` +
        (s.mip ? `float L=min(max(lod,gps_size${n}.w),gps_size${n}.z);` : 'float L=0.0;') + `return ${lookup};}`;
    }

    // WebGL has no border wrap mode. A point-sampled BORDER axis is a guard
    // on the coordinate (in _program); with any linear filtering the shader
    // does the whole filter (_filteredTex) from exact texel fetches, the
    // software executor's arithmetic. Shared 2D images use that same shader
    // path so different slots never compete for the image's GL parameters.
    _aliased(n, shader, raster = this.raster) {
      const t = this.binds[n].texture;
      if (t.kind === KIND.CUBE) return null;
      const slots = shader.samplers.filter((k) => this.binds[k].texture === t);
      const fog = raster && raster.fog_mode === CONST.FOG_TABLE_W && this.res.get(raster.fog_table) === t;
      return slots.length > 1 || fog ? { mip: t.kind === KIND.TEX2D && slots.some((k) => this.binds[k].sampler.mip > 0) } : null;
    }

    _samplerMode(s, t, aliased = false) {
      // Native explicit-LOD lookup selects min/mag after the LOD clamp.
      // The contract selects from the original biased footprint, including
      // when max_level forces a positive level or a one-level chain clamps
      // minification to zero. Keep this decision in the shader.
      const mixedMip = t.kind === KIND.TEX2D && s.mip > 0 && s.min !== s.mag;
      // MIRRORONCE (GL's MIRROR_CLAMP_TO_EDGE is not in WebGL) is always
      // folded in the shader, point-sampled or not.
      const once = s.u === CONST.ADDR_MIRRORONCE || s.v === CONST.ADDR_MIRRORONCE;
      if (t.kind === KIND.CUBE || (!aliased && !t.padded && !mixedMip && !once && s.u !== CONST.ADDR_BORDER && s.v !== CONST.ADDR_BORDER)) return null;
      const mip = t.kind === KIND.RT ? 0 : s.mip;
      if (!aliased && !t.padded && !once && s.min === 1 && s.mag === 1 && mip !== 2) return null;
      // GL texture state belongs to the image, not the unit. Aliased 2D
      // slots all fetch exact texels with identical GL parameters; each
      // slot's addressing/filtering stays in its own shader helper.
      // Even a one-level TEX2D has zero tail levels allocated for GL
      // completeness. A slot without mip filtering must fetch level zero
      // when another slot on that image enables mip filtering.
      const explicit = mip > 0 || !!(aliased && aliased.mip);
      return { key: `${s.min}${s.mag}${mip}${s.u}${s.v}${explicit ? 'L' : ''}${t.padded ? 'P' : ''}`, min: s.min, mag: s.mag, mip, u: s.u, v: s.v,
        padded: t.padded, explicit, lod: mip > 0 || s.min !== s.mag };
    }

    // gps_tex<n> for a shader-filtered sampler (the texture's own filters
    // are NEAREST, so a fetch at a texel centre is that texel). As the
    // software executor's VM (09ag $d3d_shader_vm_sample*): the coordinate
    // is first folded per axis (wrap, mirror, clamp to [0, 1], border to
    // [-1, 2], mirror-once to min(|c|, 1)); point takes texel floor(uv * size), linear blends the four
    // around uv * size - 0.5; a texel outside the image on a BORDER axis is
    // the border colour; other axes map integer taps with wrap/mirror/clamp
    // (mirror-once: a tap x < 0 is texel -x-1, then clamped to the image).
    // The filter is mag at LOD <= 0, else min; mip
    // 1 rounds the clamped LOD to a level, mip 2 blends two levels.
    _filteredTex(n, m, flip) {
      const A = CONST;
      const fold = (c, a) => (a === A.ADDR_WRAP ? `fract(${c})` : a === A.ADDR_MIRROR ? `(1.0-abs(1.0-mod(${c},2.0)))`
        : a === A.ADDR_CLAMP ? `clamp(${c},0.0,1.0)` : a === A.ADDR_MIRRORONCE ? `min(abs(${c}),1.0)` : `clamp(${c},-1.0,2.0)`);
      const oob = [m.u === A.ADDR_BORDER ? 'c.x<0.0||c.x>=z.x' : '', m.v === A.ADDR_BORDER ? 'c.y<0.0||c.y>=z.y' : '']
        .filter(Boolean).join('||');
      const fetch = m.explicit ? `texture2DLodEXT(d3d_s${n},q,l)` : `texture2D(d3d_s${n},q)`;
      const address = (c, z, a) => a === A.ADDR_WRAP ? `mod(${c},${z})` : a === A.ADDR_MIRROR
        ? `min(mod(${c},2.0*${z}),2.0*${z}-1.0-mod(${c},2.0*${z}))` : a === A.ADDR_MIRRORONCE
          ? `min(abs(${c}+0.5)-0.5,${z}-1.0)` : `clamp(${c},0.0,${z}-1.0)`;
      const lin = (f) => (f === 2 ? 'true' : 'false');
      const pick = m.min === m.mag ? lin(m.min) : `(lod<=0.0?${lin(m.mag)}:${lin(m.min)})`;
      let body;
      if (!m.mip) body = `return gps_fl${n}(uv,0.0,${pick});`;
      else {
        body = `float L=min(max(lod,gps_size${n}.w),gps_size${n}.z);` + (m.mip === 1
          ? `return gps_fl${n}(uv,floor(L+0.5),${pick});`
          : `float L0=floor(L);vec4 a=gps_fl${n}(uv,L0,${pick});float r=L-L0;if(r==0.0)return a;` +
            `return mix(a,gps_fl${n}(uv,L0+1.0,${pick}),r);`);
      }
      return [
        `uniform vec4 gps_size${n};uniform float gps_bias${n};uniform vec4 gps_border${n};`,
        m.padded ? `uniform vec4 gps_storage${n};` : '',
        `vec4 gps_fx${n}(vec2 c,vec2 z,float l){${oob ? `if(${oob})return gps_border${n};` : ''}` +
          `c=vec2(${address('c.x', 'z.x', m.u)},${address('c.y', 'z.y', m.v)});vec2 q=(c+0.5)/` +
          `${m.padded ? `max(gps_storage${n}.xy/exp2(l),1.0)` : 'z'};` +
          `${flip ? 'q.y=1.0-q.y;' : ''}return ${fetch};}`,
        `vec4 gps_fl${n}(vec2 uv,float l,bool lin){vec2 z=max(floor(gps_size${n}.xy/exp2(l)),1.0);` +
          `if(!lin)return gps_fx${n}(floor(uv*z),z,l);vec2 t=uv*z-0.5;vec2 i=floor(t);vec2 f=t-i;` +
          `return mix(mix(gps_fx${n}(i,z,l),gps_fx${n}(i+vec2(1.0,0.0),z,l),f.x),` +
          `mix(gps_fx${n}(i+vec2(0.0,1.0),z,l),gps_fx${n}(i+vec2(1.0,1.0),z,l),f.x),f.y);}`,
        `vec4 gps_tex${n}(vec2 uv){` + (m.lod ? `vec2 dx=dFdx(uv)*gps_size${n}.xy;vec2 dy=dFdy(uv)*gps_size${n}.xy;` +
          `float lod=0.5*log2(max(max(dot(dx,dx),dot(dy,dy)),1.0e-16))+gps_bias${n};` : '') +
          `uv=vec2(${fold('uv.x', m.u)},${fold('uv.y', m.v)});${body}}`,
      ].join('\n');
    }

    // Sticky user clip planes for draws with a vertex shader (vs 0 ignores
    // them): distances dot(plane, oPos) ride a varying, the fragment stage
    // discards where an enabled one is negative.
    _clip(rec) {
      const f = rec.fields;
      if (!Number.isInteger(f.mask) || f.mask < 0 || f.mask > 63) this._fail(rec, `clip mask ${f.mask}`);
      const planes = Float32Array.from(f.planes);
      for (let i = 0; i < 24; i++) if (!Number.isFinite(planes[i])) this._fail(rec, `non-finite clip plane ${i >> 2}`);
      if (f.mask && !this.clipPlanes) this._unsupported(rec, 'user clip planes need 266 vertex uniforms and 12 varyings');
      this.clip = { mask: f.mask, planes };
    }

    // The last variant each shader picked (one for real passes, one for
    // occlusion count passes), with everything its key is a function of:
    // the layout and vertex shader objects, the raster fields the key reads,
    // the fog table image, and each sampled slot's texture and sampler
    // objects. Those objects never change after their record defines them
    // (a re-definition is a new object), and variants are never replaced,
    // so equal inputs name the same variant without building the key.
    _programMemoHit(m, layout, raster, cubeMask, logic, vs, triangles) {
      if (m.layout !== layout || m.cubeMask !== cubeMask || m.logic !== logic || m.vs !== vs || m.triangles !== triangles
          || m.clipMask !== (vs ? this.clip.mask : 0) || m.linear !== !!raster.linear || m.depth_mode !== raster.depth_mode
          || m.fog_mode !== raster.fog_mode || m.fog_flags !== raster.fog_flags || m.alpha_func !== raster.alpha_func
          || m.fogTex !== (raster.fog_mode === CONST.FOG_TABLE_W ? this.res.get(raster.fog_table) : null)) return false;
      const slots = m.slots, objs = m.objs, binds = this.binds;
      for (let i = 0; i < slots.length; i++) {
        const bn = binds[slots[i]];
        if (!bn || bn.sampler !== objs[2 * i + 1]) return false;
        const t = bn.texture, o = objs[2 * i];
        if (t === o) continue;
        // Another image with the same shape reads the same: the key (and
        // _draw's parameters) see a texture only through kind, padding,
        // level count and size, and through which slots (and the fog table)
        // share one image.
        if (!t || t.kind !== o.kind || t.padded !== o.padded || t.levels !== o.levels || t.w !== o.w || t.h !== o.h
            || (m.fogTex !== null && (t === m.fogTex) !== (o === m.fogTex))) return false;
        for (let j = 0; j < slots.length; j++) {
          if (j === i) continue;
          const u = binds[slots[j]];
          if (!u || (u.texture === t) !== (objs[2 * j] === o)) return false;
        }
      }
      return true;
    }

    _program(rec, shader, layout, raster, opts = {}) {
      const cubeMask = opts.cubeMask || 0, logic = opts.logic || '', vsh = opts.vs || null, triangles = !!opts.triangles;
      const memo = opts.count ? shader.memoCount : shader.memo;
      if (memo && this._programMemoHit(memo, layout, raster, cubeMask, logic, vsh, triangles)) return memo.v;
      const v = this._programVariant(rec, shader, layout, raster, opts);
      const slots = this._compile(rec, shader, cubeMask).samplers.slice(), objs = [];
      for (const n of shader.samplers) if (!slots.includes(n)) slots.push(n);
      for (const n of slots) objs.push(this.binds[n].texture, this.binds[n].sampler);
      const m = { v, layout, cubeMask, logic, vs: vsh, triangles, clipMask: vsh ? this.clip.mask : 0, linear: !!raster.linear,
        depth_mode: raster.depth_mode, fog_mode: raster.fog_mode, fog_flags: raster.fog_flags, alpha_func: raster.alpha_func,
        fogTex: raster.fog_mode === CONST.FOG_TABLE_W ? this.res.get(raster.fog_table) : null, slots, objs,
        params: [] };  // _draw's per-slot 2D texture parameters under these inputs
      if (opts.count) shader.memoCount = m; else shader.memo = m;
      return v;
    }

    _programVariant(rec, shader, layout, raster, opts) {
      const gl = this.gl, b = this.backend;
      const cubeMask = opts.cubeMask || 0;
      const comp = this._compile(rec, shader, cubeMask);
      if (raster.fog_mode >= CONST.FOG_TABLE_LINEAR && comp.compiled.depthOutput)
        this._unsupported(rec, 'table fog with shader-written depth needs conformance');
      const wb = raster.depth_mode === CONST.DEPTH_WBUFFER;
      const w = raster.depth_mode === CONST.DEPTH_W || wb;
      const linear = !!raster.linear;
      const linearCoverage = linear && !!opts.triangles;
      const linearDepth = linearCoverage && raster.depth_mode === CONST.DEPTH_Z && !comp.compiled.depthOutput;
      const clipMask = opts.vs ? this.clip.mask : 0;
      const slot = (n) => (comp.samplers.includes(n) ? this.binds[n] : null);
      const fogSlots = raster.fog_mode === CONST.FOG_TABLE_W
        ? comp.samplers.filter(n => slot(n).texture === this.res.get(raster.fog_table)) : [];
      const fogAlias = fogSlots.length > 0;
      const fogLod = fogSlots.some(n => slot(n).sampler.mip > 0);
      const mips = [], borders = [], flips = [], filtered = [], cubeMips = [];
      for (let n = 0; n < this.maxSamplers; n++) {
        const s = slot(n);
        const cube = !!(cubeMask & (1 << n)), volume = !!(cubeMask & (1 << (n+16)));
        // Unconstrained cubes retain implicit native LOD; constrained cubes
        // use explicit native cube lookup with the stream's LOD limits.
        cubeMips[n] = !!(s && cube && this._cubeMip(s.sampler, s.texture));
        mips[n] = !cube && !volume && !!(s && s.sampler.mip > 0);
        borders[n] = s && !cube && !volume ? (s.sampler.u === CONST.ADDR_BORDER ? 1 : 0) | (s.sampler.v === CONST.ADDR_BORDER ? 2 : 0) : 0;
        // RT texels are stored bottom-up; t = 0 is still the top row.
        flips[n] = !!(s && s.texture.kind === KIND.RT);
        filtered[n] = s && !cube && !volume ? this._samplerMode(s.sampler, s.texture, this._aliased(n, comp, raster)) : null;
      }
      const key = `${layout.sig}|${linear ? (linearCoverage ? 2 : 1) : 0}|${w ? raster.depth_mode : 0}|${raster.fog_mode}|${raster.fog_flags}|${raster.alpha_func}|${fogAlias ? (fogLod ? 'L' : 'P') : 'N'}|` +
        `${cubeMips.map((v, n) => v ? ((slot(n).sampler.min === slot(n).sampler.mag ? '1' : '2') + (slot(n).sampler.mip ? 'L' : '0')) : '0').join('')}|${mips.map(Number).join('')}|${borders.join('')}|${flips.map(Number).join('')}|${cubeMask}|${opts.logic || ''}|${opts.count ? 1 : 0}|${opts.vs ? this._vsKey(opts.vs) : ''}|${linearDepth ? 1 : 0}|${opts.triangles ? 1 : 0}|` +
        filtered.map((m) => (m ? m.key : '')).join(',') + `|${clipMask}`;
      let v = shader.variants.get(key);
      if (v) return v;
      const desktop = !this.isES && b.version !== 2;
      if (w && b.version !== 2 && !gl.getExtension('EXT_frag_depth')) this._unsupported(rec, 'fragment depth requires EXT_frag_depth');
      // Explicit LOD for mip sampling; derivatives for that LOD, and for a
      // shader-filtered sampler choosing between differing min/mag filters.
      const mipmapped = cubeMips.some(Boolean) || mips.some(Boolean) || filtered.some((m) => m && m.explicit);
      const derived = mipmapped || filtered.some((m) => m && m.lod);
      if (derived && b.version !== 2 && this.isES &&
          (!gl.getExtension('OES_standard_derivatives') || (mipmapped && !gl.getExtension('EXT_shader_texture_lod'))))
        this._unsupported(rec, 'mip or min/mag filter selection requires derivatives and explicit texture LOD');

      // Vertex shader from the layout.
      const has = new Map(layout.attrs.map((a) => [a.name, a]));
      const input = (name, dflt) => {
        const a = has.get(name);
        return !a ? dflt : a.color ? `${name}.zyxw` : name;
      };
      const vs = [];
      for (const a of layout.attrs) vs.push(`attribute vec4 ${a.name};`);
      vs.push('uniform vec4 gps_target;varying vec4 gps_aux;');
      // Screen-linear triangles: the coverage lift moves window depth with
      // the triangle, and depth is affine in the window, so one per-triangle
      // constant (gps_zshift, from _linearSample) restores the unlifted
      // sample's depth. It is applied here, not as gl_FragDepth: shader depth
      // costs early depth testing, and on Apple's desktop GL driver an
      // alpha-test discard then still runs the stencil ops (the fragment's
      // colour and depth are dropped, its stencil write is not).
      if (linearDepth) vs.push('uniform float gps_zshift;');
      for (const x of shader.varyings) vs.push(`varying vec4 d3d_${x.color ? 'color' : 'tex'}${x.n};`);
      vs.push('void main(){vec4 p=gps_pos;',
        linear ? 'float W=1.0;' : 'float W=1.0/p.w;',
        // Integer pixel centres (contract) -> GL's half-integer ones; see
        // Y_CENTRE for the triangles' top-left coverage lift. Lines and
        // points have no triangle edge tie to resolve: lifting a vertical
        // line moves its interior varying samples along the segment.
        `vec2 ndc=vec2((p.x+0.5)*2.0/gps_target.x-1.0,1.0-(p.y+${opts.triangles ? Y_CENTRE : '0.5'})*2.0/gps_target.y);`,
        `gl_Position=vec4(ndc*W,${w ? '0.0' : linearDepth ? '((p.z+gps_zshift)*2.0-1.0)*W' : '(p.z*2.0-1.0)*W'},W);gl_PointSize=1.0;`);
      for (const x of shader.varyings) {
        const src = x.color ? input(`gps_c${x.n}`, x.n === 0 ? 'vec4(1.0)' : 'vec4(0.0)') : input(`gps_t${x.n}`, 'vec4(0.0,0.0,0.0,1.0)');
        vs.push(`d3d_${x.color ? 'color' : 'tex'}${x.n}=${src};`);
      }
      vs.push(`gps_aux=vec4(${input('gps_c0', 'vec4(1.0)')}.a,p.z,p.w,0.0);}`);
      if (opts.vs) { vs.length = 0; vs.push(this._vsSource(rec, opts.vs, shader, layout, clipMask, opts.triangles)); }

      let src = comp.compiled.source.replace('gl_FragColor = r0;', 'gps_out(r0);');
      const flat = comp.samplers.filter((n) => !(cubeMask & ((1 << n) | (1 << (n+16)))));
      for (const n of flat) src = src.split(`texture2D(d3d_s${n},`).join(`gps_tex${n}(`);
      if (/texture2D\(d3d_s/.test(src)) this._unsupported(rec, 'shader samples outside texld');
      for (const m of src.matchAll(/textureCube\(d3d_s(\d+)/g)) if (!(cubeMask & (1 << +m[1]))) this._unsupported(rec, `textureCube on 2D slot ${m[1]}`);
      for (const n of comp.samplers) if (cubeMips[n])
        src = src.split('textureCube(d3d_s' + n + ',').join('gps_cube' + n + '(');
      const ext = [];
      if (w && !desktop) ext.push('#extension GL_EXT_frag_depth : require');
      if (derived) ext.push('#extension GL_OES_standard_derivatives : require');
      if (mipmapped) ext.push('#extension GL_EXT_shader_texture_lod : require');
      const helpers = ['uniform float gps_alpha_ref;uniform float gps_depth_bias;uniform float gps_w_far;uniform vec4 gps_fog_color;uniform vec4 gps_fog_params;uniform sampler2D gps_fog_table;',
        'varying vec4 gps_aux;', W_DEPTH,
        `float gps_q(){return ${linear ? 'gps_aux.z' : 'gl_FragCoord.w'};}`];
      if (opts.logic === 'dst' && !opts.count) helpers.push(LOGIC_DST);
      for (const n of comp.samplers) if (cubeMips[n]) helpers.push(this._cubeTex(n, slot(n).sampler, desktop));
      for (const n of flat) {
        if (filtered[n]) { helpers.push(this._filteredTex(n, filtered[n], flips[n])); continue; }
        const bm = borders[n];
        const out = bm ? `uniform vec4 gps_border${n};` : '';
        const test = [bm & 1 ? 'uv.x<0.0||uv.x>=1.0' : '', bm & 2 ? 'uv.y<0.0||uv.y>=1.0' : ''].filter(Boolean).join('||');
        const guard = (bm ? `if(${test})return gps_border${n};` : '') + (flips[n] ? 'uv.y=1.0-uv.y;' : '');
        if (mips[n]) {
          // Isotropic LOD from level-0 texels, biased, floored at max_level
          // and clamped to the last real level.
          helpers.push(`uniform vec4 gps_size${n};uniform float gps_bias${n};${out}`,
            `vec4 gps_tex${n}(vec2 uv){${guard}vec2 dx=dFdx(uv)*gps_size${n}.xy;vec2 dy=dFdy(uv)*gps_size${n}.xy;` +
            `float lod=0.5*log2(max(max(dot(dx,dx),dot(dy,dy)),1.0e-16))+gps_bias${n};` +
            `return texture2DLodEXT(d3d_s${n},uv,min(max(lod,gps_size${n}.w),gps_size${n}.z));}`);
        } else helpers.push(`${out}vec4 gps_tex${n}(vec2 uv){${guard}return texture2D(d3d_s${n},uv);}`);
      }
      const out = ['void gps_out(vec4 c){c=clamp(c,0.0,1.0);'];
      if (raster.alpha_func !== 8) out.push(`float a=c.a;float b=gps_alpha_ref;if(!(${ALPHA_TEST[raster.alpha_func]}))discard;`);
      if (raster.fog_mode) {
        // A fog table may also be a shader input. Shared images use exact
        // texel fetches for independent sampler state, so interpolate the
        // table here rather than changing that image's filter to LINEAR.
        // A mip-filtered colour input must not select the fog table's mip.
        if (fogAlias) {
          const tap = x => fogLod ? `texture2DLodEXT(gps_fog_table,vec2((${x}+0.5)/64.0,0.5),0.0).r`
            : `texture2D(gps_fog_table,vec2((${x}+0.5)/64.0,0.5)).r`;
          out.push('float fi=clamp((gps_wdepth(gps_q())+gps_depth_bias)/1024.0,0.0,63.0);float fl=floor(fi);');
          out.push(`float ft=mix(${tap('fl')},${tap('min(fl+1.0,63.0)')},fi-fl);`);
        }
        // Existing Glide modes carry fog amount; D3D formulas yield the
        // retained source factor, so convert to amount before the RGB blend.
        const fog = raster.fog_mode === CONST.FOG_TABLE_LINEAR
          ? '1.0-clamp((gps_fog_params.y-gl_FragCoord.z)/(gps_fog_params.y-gps_fog_params.x),0.0,1.0)'
          : raster.fog_mode === CONST.FOG_TABLE_EXP ? '1.0-clamp(exp(-gps_fog_params.z*gl_FragCoord.z),0.0,1.0)'
          : raster.fog_mode === CONST.FOG_TABLE_EXP2 ? '1.0-clamp(exp(-(gps_fog_params.z*gl_FragCoord.z)*(gps_fog_params.z*gl_FragCoord.z)),0.0,1.0)'
          : raster.fog_mode === CONST.FOG_VERTEX_ALPHA ? 'clamp(gps_aux.x,0.0,1.0)'
          : raster.fog_mode === CONST.FOG_Z ? 'clamp(gps_aux.y,0.0,1.0)'
            : fogAlias ? 'ft'
            : 'texture2D(gps_fog_table,vec2((clamp((gps_wdepth(gps_q())+gps_depth_bias)/1024.0,0.0,63.0)+0.5)/64.0,0.5)).r';
        out.push(`float fog=${fog};c.rgb=${raster.fog_flags & CONST.FOGF_NO_MULT ? 'vec3(0.0)' : 'c.rgb*(1.0-fog)'}+` +
          `${raster.fog_flags & CONST.FOGF_NO_ADD ? 'vec3(0.0)' : 'gps_fog_color.rgb*fog'};`);
      }
      // W-buffer: w / w_far with w = 1 / interpolated 1/w (gl_FragCoord.w).
      if (w) out.push(`${desktop ? 'gl_FragDepth' : 'gl_FragDepthEXT'}=` + (wb ? 'clamp(1.0/(gps_q()*gps_w_far),0.0,1.0);'
        : 'clamp((gps_wdepth(gps_q())+gps_depth_bias)/65535.0,0.0,1.0);'));
      // Logic op after alpha test and fog; the colour mask applies after it.
      if (opts.count) out.push('c=vec4(1.0/255.0,0.0,0.0,0.0);');
      else if (opts.logic === 'clear') out.push('c=vec4(0.0);');
      else if (opts.logic === 'set') out.push('c=vec4(1.0);');
      else if (opts.logic === 'cinv') out.push('c=(255.0-floor(c*255.0+0.5))/255.0;');
      else if (opts.logic === 'dst') out.push('c=gps_logic_op(c);');
      if (comp.compiled.colorOutputs?.length) {
        if (b.version !== 2) {
          if (!gl.getExtension('WEBGL_draw_buffers')) this._unsupported(rec, 'MRT shader requires draw buffers');
          ext.push('#extension GL_EXT_draw_buffers : require');
        }
        out.push('gl_FragData[0]=c;');
        for (const k of comp.compiled.colorOutputs) out.push(`gl_FragData[${k}]=clamp(d3d_mrt${k},0.0,1.0);`);
        out.push('}');
      } else out.push('gl_FragColor=c;}');
      if (clipMask) helpers.push('varying vec4 gps_cd;');
      const lanes = ['gps_cd.x', 'gps_cd.y', 'gps_cd.z', 'gps_cd.w', 'gps_aux.y', 'gps_aux.w'];
      const kill = lanes.filter((_, i) => clipMask & (1 << i)).map((l) => `${l}<0.0`).join('||');
      let sample = '';
      if (linearCoverage) {
        // Each triangle's affine plane correction restores the original
        // integer-centre sample after lifting coverage by 1/16 pixel.
        // Uniforms keep subsequent texture LOD derivatives well-defined.
        for (const name of ['gps_aux', ...shader.varyings.map(x => `d3d_${x.color ? 'color' : 'tex'}${x.n}`)]) {
          const declaration = `varying vec4 ${name};`;
          const replacement = `varying vec4 gps_raw_${name};uniform vec4 gps_shift_${name};vec4 ${name};`;
          for (let i = 0; i < vs.length; i++) vs[i] = vs[i].replace(new RegExp(`\\b${name}\\b`, 'g'), `gps_raw_${name}`);
          if (name === 'gps_aux') helpers[1] = replacement;
          else src = src.replace(declaration, replacement);
          sample += `${name}=gps_raw_${name}+gps_shift_${name};`;
        }
      }
      src = src.replace('void main() {', `${helpers.join('\n')}\n${out.join('')}\nvoid main() {${sample}${kill ? `if(${kill})discard;` : ''}`);
      const fs = ext.length ? `${ext.join('\n')}\n${src}` : src;
      const uniforms = ['gps_target', 'gps_alpha_ref', 'gps_depth_bias', 'gps_w_far', 'gps_fog_color', 'gps_fog_params', 'gps_fog_table', 'gps_dst', 'gps_dst_size', 'gps_logic'];
      if (linearCoverage) uniforms.push('gps_shift_gps_aux', 'gps_zshift', ...shader.varyings.map(x => `gps_shift_d3d_${x.color ? 'color' : 'tex'}${x.n}`));
      for (let n = 0; n < this.maxSamplers; n++) uniforms.push(`gps_size${n}`, `gps_storage${n}`, `gps_bias${n}`, `gps_border${n}`, `d3d_s${n}`, `gps_mag${n}`);
      for (let i = 0; i < MAX_CONSTS; i++) uniforms.push(`d3d_ps_c${i}`);
      if (opts.vs) uniforms.push('gps_vp', 'd3d_vs_c[0]');
      if (clipMask) uniforms.push('gps_clip[0]');
      const attrNames = opts.vs ? opts.vs.vs.inputs.map((x) => `d3d_a${x.register}`) : layout.attrs.map((a) => a.name);
      let program;
      try {
        program = this._linkProgram(vs.join(''), fs, attrNames, uniforms);
      } catch (e) {
        this._fail(rec, `program link failed: ${e.message}\n--- vertex ---\n${vs.join('')}\n--- fragment ---\n${fs}`);
      }
      v = { program, key, vs: opts.vs || null };
      shader.variants.set(key, v);
      return v;
    }

    _vsKey(vsh) {
      if (!vsh.key) vsh.key = `v${++this._vsSerial || (this._vsSerial = 1)}`;
      return vsh.key;
    }

    // The DCL'd inputs a programmed draw reads, bound by (usage, index) to
    // the layout's elements. D3DCOLOR arrives B,G,R,A and is swizzled in the
    // shader (_vsSource), as D3D presents it to the shader as R,G,B,A.
    _vsInputs(rec, vsh, layout) {
      return vsh.vs.inputs.map((x) => {
        const e = layout.elems.find((el) => el.usage === x.usage && el.index === x.usageIndex);
        if (!e) this._fail(rec, `layout has no usage ${x.usage} index ${x.usageIndex} for vertex input v${x.register}`);
        return { name: `d3d_a${x.register}`, size: e.size, offset: e.offset, color: e.color };
      });
    }

    // The programmed vertex stage: the core VS printed by d3d9-shader.js
    // plus the D3D viewport transform onto this executor's pixel-centre
    // convention (x + 0.5; y + 0.5 for points/lines, Y_CENTRE for triangles), clip z
    // 0..w onto GL's -w..w (the depth range maps it into zmin..zmax), oFog as
    // the fragment's fog amount, and zero for pixel inputs nothing writes.
    _vsSource(rec, vsh, shader, layout, clipMask = 0, triangles = false) {
      const c = vsh.vs;
      let src = c.source;
      const inputs = this._vsInputs(rec, vsh, layout);
      const pre = [];
      for (let i = 0; i < c.inputs.length; i++) {
        const r = c.inputs[i].register;
        const decl = `attribute vec4 d3d_v${r};`;
        if (src.split(decl).length !== 2) this._fail(rec, `vertex source declares v${r} ${src.split(decl).length - 1} times`);
        src = src.replace(decl, `attribute vec4 d3d_a${r};vec4 d3d_v${r};`);
        pre.push(`d3d_v${r}=d3d_a${r}${inputs[i].color ? '.zyxw' : ''};`);
      }
      const extra = ['uniform vec4 gps_target;uniform vec4 gps_vp;varying vec4 gps_aux;'], zero = [];
      // Clip distances: planes 0-3 in gps_cd, 4-5 in gps_aux.y/.w (unused by
      // the programmed path's fragment stage).
      if (clipMask) extra.push('uniform vec4 gps_clip[6];varying vec4 gps_cd;');
      for (const x of shader.varyings) {
        const written = x.color ? c.colors.includes(x.n) : c.texcoords.includes(x.n);
        if (!written) { extra.push(`varying vec4 d3d_${x.color ? 'color' : 'tex'}${x.n};`); zero.push(`d3d_${x.color ? 'color' : 'tex'}${x.n}=vec4(0.0);`); }
      }
      if (src.split('void main() {').length !== 2 || src.split('// gps epilogue').length !== 2) this._fail(rec, 'vertex source shape');
      src = src.replace('void main() {', `${extra.join('')}\nvoid main() {${pre.join('')}${zero.join('')}`);
      src = src.replace('// gps epilogue', 'vec4 p=gps_opos;' +
        'gl_Position=vec4(((gps_vp.x+0.5)*2.0/gps_target.x-1.0)*p.w+(p.x+p.w)*gps_vp.z/gps_target.x,' +
        `(1.0-(gps_vp.y+${triangles ? Y_CENTRE : '0.5'})*2.0/gps_target.y)*p.w-(p.w-p.y)*gps_vp.w/gps_target.y,p.z*2.0-p.w,p.w);` +
        'gl_PointSize=1.0;gps_aux=vec4(1.0-gps_ofog.x,0.0,p.w,0.0);' +
        (clipMask ? 'gps_cd=vec4(dot(gps_clip[0],p),dot(gps_clip[1],p),dot(gps_clip[2],p),dot(gps_clip[3],p));' +
          'gps_aux.y=dot(gps_clip[4],p);gps_aux.w=dot(gps_clip[5],p);' : ''));
      return src;
    }

    // Draw uniforms by number (U). A per-program mirror of the last value
    // this executor gave each one skips the backend call (its name lookup,
    // value array and comparison) when nothing changed. The backend's own
    // cache holds the same values -- only these calls set these names on the
    // executor's programs -- so a skip here is exactly a skip there.
    _uState(p) {
      let c = p.gpsUniforms;
      if (!c) {
        const has = new Uint8Array(U.COUNT);
        for (let i = 0; i < U.COUNT; i++) has[i] = p.uniforms[U_NAMES[i]] != null ? 1 : 0;
        const psConsts = []; // the constants this program reads
        for (let i = 0; i < MAX_CONSTS; i++) if (has[U.PS_C + i]) psConsts.push(i);
        c = p.gpsUniforms = { has, psConsts, set: new Uint8Array(U.COUNT), vals: new Float64Array(U.COUNT * 4) };
      }
      return c;
    }

    _u4(p, id, x, y, z, w) {
      const c = p.gpsUniforms || this._uState(p);
      if (!c.has[id]) return;
      const v = c.vals, o = id * 4;
      if (c.set[id] === 4 && Object.is(v[o], x) && Object.is(v[o + 1], y) && Object.is(v[o + 2], z) && Object.is(v[o + 3], w)) return;
      const a = this._u4Values || (this._u4Values = [0, 0, 0, 0]);
      a[0] = x; a[1] = y; a[2] = z; a[3] = w;
      this.backend.setUniform(p, U_NAMES[id], '4f', a);
      v[o] = x; v[o + 1] = y; v[o + 2] = z; v[o + 3] = w;
      c.set[id] = 4;
    }

    _u1(p, id, kind, x) {
      const c = p.gpsUniforms || this._uState(p);
      if (!c.has[id]) return;
      const value = kind === '1i' ? x | 0 : +x, tag = kind === '1i' ? 1 : 2;
      if (c.set[id] === tag && Object.is(c.vals[id * 4], value)) return;
      this.backend.setUniform(p, U_NAMES[id], kind, x);
      c.vals[id * 4] = value;
      c.set[id] = tag;
    }

    _setBlend(enabled, f) {
      const gl = this.gl, b = this.backend;
      b.setCapability(gl.BLEND, enabled);
      if (!enabled) return;
      // Factors are 1..11 and ops 1..5 (validateRaster): one small integer
      // names the whole blend state, compared without building a string.
      const key = f.src_rgb | f.dst_rgb << 4 | f.src_alpha << 8 | f.dst_alpha << 12 | f.blend_op << 16 | f.blend_op_alpha << 20;
      if (key === this.blendKey) return;
      let t = this._blendTables;
      if (!t) {
        // Looked up once: getExtension is a string-keyed call into the
        // browser (EXT_blend_minmax is only asked for here on WebGL1).
        const minmax = b.version === 2 ? gl : gl.getExtension('EXT_blend_minmax');
        t = this._blendTables = {
          factor: [null, gl.ZERO, gl.ONE, gl.SRC_COLOR, gl.ONE_MINUS_SRC_COLOR, gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA,
            gl.DST_ALPHA, gl.ONE_MINUS_DST_ALPHA, gl.DST_COLOR, gl.ONE_MINUS_DST_COLOR, gl.SRC_ALPHA_SATURATE],
          op: [null, gl.FUNC_ADD, gl.FUNC_SUBTRACT, gl.FUNC_REVERSE_SUBTRACT,
            minmax && (minmax.MIN || minmax.MIN_EXT), minmax && (minmax.MAX || minmax.MAX_EXT)],
        };
      }
      gl.blendFuncSeparate(t.factor[f.src_rgb], t.factor[f.dst_rgb], t.factor[f.src_alpha], t.factor[f.dst_alpha]);
      gl.blendEquationSeparate(t.op[f.blend_op], t.op[f.blend_op_alpha]);
      this.blendKey = key;
    }

    _setStencil(r, ds, triangles) {
      const gl = this.gl, b = this.backend;
      b.setCapability(gl.STENCIL_TEST, !!r.stencil_enable);
      if (!r.stencil_enable) return;
      if (!ds || !ds.stencil) return;
      const OPS = this._stencilOps || (this._stencilOps =
        [null, gl.KEEP, gl.ZERO, gl.REPLACE, gl.INCR, gl.DECR, gl.INVERT, gl.INCR_WRAP, gl.DECR_WRAP]);
      const never = gl.NEVER - 1;  // D3DCMP c -> GL gl.NEVER + c - 1
      b.setStencilMask(r.stencil_wmask);
      // Visual winding survives the y flip, so with frontFace(CCW) GL BACK is
      // a clockwise triangle on screen: the main set. FRONT (counter-clockwise)
      // takes the ccw set when two-sided.
      // D3D ignores CCW state for standalone points and lines. GL always
      // treats those as FRONT, so install the main set on both faces there.
      const twoSided = triangles && r.two_sided;
      b.setFrontFace(gl.CCW);
      b.setStencilFunc(gl.BACK, never + r.stencil_func, r.stencil_ref, r.stencil_mask);
      b.setStencilOp(gl.BACK, OPS[r.stencil_fail], OPS[r.stencil_zfail], OPS[r.stencil_pass]);
      if (twoSided) {
        b.setStencilFunc(gl.FRONT, never + r.ccw_func, r.stencil_ref, r.stencil_mask);
        b.setStencilOp(gl.FRONT, OPS[r.ccw_fail], OPS[r.ccw_zfail], OPS[r.ccw_pass]);
      } else {
        b.setStencilFunc(gl.FRONT, never + r.stencil_func, r.stencil_ref, r.stencil_mask);
        b.setStencilOp(gl.FRONT, OPS[r.stencil_fail], OPS[r.stencil_zfail], OPS[r.stencil_pass]);
      }
    }

    _scissor(left, top, right, bottom, height) {
      const gl = this.gl, b = this.backend;
      b.setCapability(gl.SCISSOR_TEST, true);
      b.setScissor(left, height - bottom, right - left, bottom - top);
    }

    _draw(rec) {
      const f = rec.fields, gl = this.gl, b = this.backend;
      if (rec.op === OP.DRAW_UP && (f.vbuf !== 0 || f.ibuf !== 0)) this._fail(rec, 'DRAW_UP names a vertex or index buffer');
      const shader = this._get(rec, f.ps, 'ps', [KIND.SHADER]);
      if (!shader.compiled || shader.stage !== CONST.STAGE_PS) this._fail(rec, `ps ${f.ps} was never defined as a pixel shader`);
      const layout = this._get(rec, f.layout, 'layout', [KIND.LAYOUT]);
      if (!layout.attrs) this._fail(rec, `layout ${f.layout} was never defined`);
      if (f.stride !== layout.stride) this._fail(rec, `stride ${f.stride} differs from layout ${f.layout}'s ${layout.stride}`);
      GS.checkDrawLayout(f, layout, (m) => this._fail(rec, m));
      let vsh = null;
      if (f.vs !== 0) {
        vsh = this._get(rec, f.vs, 'vs', [KIND.SHADER]);
        if (vsh.stage !== CONST.STAGE_VS) this._fail(rec, `vs ${f.vs} was never defined as a vertex shader`);
      }
      if (!this.target) this._fail(rec, 'draw without TARGETS');
      const r = this.raster;
      if (!r) this._fail(rec, 'draw without RASTER');
      const { rt, ds } = this.target;
      if (r.depth_mode && !ds) this._fail(rec, 'depth test without a depth target');
      if (r.stencil_enable && (!ds || !ds.stencil)) this._fail(rec, 'stencil without a D24S8 depth target');
      for (const n of shader.samplers) {
        const bnd = this.binds[n];
        if (!bnd) this._fail(rec, `shader samples slot ${n}, which BIND left empty`);
        if (bnd.texture === rt || this.target.colors?.includes(bnd.id)) this._fail(rec, `slot ${n} samples RT ${bnd.id}, which is a bound color target`);
        if (!this.res.has(bnd.id) || this.res.get(bnd.id) !== bnd.texture) this._fail(rec, `slot ${n} texture ${bnd.id} was released`);
      }
      if (vsh) {
        // The programmed path has no rhw lane and no screen-space position.
        if (r.depth_mode === CONST.DEPTH_W) this._unsupported(rec, 'W depth with a vertex shader');
        if (r.fog_mode === CONST.FOG_TABLE_W || r.fog_mode === CONST.FOG_Z) this._unsupported(rec, `fog_mode ${r.fog_mode} with a vertex shader`);
        if (r.fog_mode === CONST.FOG_VERTEX_ALPHA && !vsh.vs.fogOutput) this._unsupported(rec, 'vertex fog with a vertex shader that writes no oFog');
        if (r.linear) this._unsupported(rec, 'linear varyings with a vertex shader');
        if (r.z_bias || r.slope_bias) this._unsupported(rec, 'z_bias/slope_bias with a vertex shader');
      }
      const bytes = GS.drawBytes(rec, f, (id, kind) => this._get(rec, id, kind === KIND.VBUF ? 'vbuf' : 'ibuf', [kind]).bytes, (m) => this._fail(rec, m));
      const prim = GS.assemble(rec, f, (m) => this._fail(rec, m), undefined, bytes.indices);
      let cubeMask = 0;
      for (const n of shader.samplers) { if (this.binds[n].texture.kind === KIND.CUBE) cubeMask |= 1 << n; else if(this.binds[n].texture.kind === KIND.VOLUME)cubeMask |= 1 << (n+16); }
      const logic = logicMode(r.logic_op);
      if (r.fog_mode === CONST.FOG_TABLE_W || logic.out === 'dst') {
        const spare = Array.from({length:this.textureUnits},(_,n)=>n).filter(n=>!shader.samplers.includes(n));
        const take = () => { if (!spare.length) this._unsupported(rec, 'no texture unit available for fog/logic operation'); return spare.pop(); };
        if (r.fog_mode === CONST.FOG_TABLE_W) this.fogUnit=take();
        if (logic.out === 'dst') this.dstUnit=take();
      }
      const mixed = cubeMask ? shader.samplers.filter(n => {
        const { texture: t, sampler: s } = this.binds[n];
        return this._cubeMip(s, t) && s.min !== s.mag;
      }) : [];
      const free = mixed.length ? Array.from({ length: this.textureUnits }, (_, n) => n).filter(n => !shader.samplers.includes(n)
        && !(r.fog_mode === CONST.FOG_TABLE_W && n === this.fogUnit) && !(logic.out === 'dst' && n === this.dstUnit)) : [];
      if (mixed.length > free.length) this._unsupported(rec, 'mixed cube filters exceed native texture image units');
      const linearCoverage = !!r.linear && prim.kind === 3;
      const { program } = this._program(rec, shader, layout, r, { cubeMask, logic: logic.out, vs: vsh, triangles: prim.kind === 3 });
      const occ = this.occlusion;
      const count = occ ? this._program(rec, shader, layout, r, { cubeMask, logic: logic.out, count: true, vs: vsh, triangles: prim.kind === 3 }).program : null;

      let left = r.scissor_left, top = r.scissor_top, right = Math.min(r.scissor_right, rt.w), bottom = Math.min(r.scissor_bottom, rt.h);
      if (this.viewport) {
        const vp = this.viewport;
        left = Math.max(left, vp.x); top = Math.max(top, vp.y);
        right = Math.min(right, vp.x + vp.w); bottom = Math.min(bottom, vp.y + vp.h);
      }
      this._stats.draws++;
      if (right <= left || bottom <= top) return;

      const offset = r.depth_mode === CONST.DEPTH_Z && (r.z_bias || r.slope_bias);
      // The real pass, and the occlusion count pass: the same tests into the
      // count target, adding 1/255 per covered pixel, with depth and stencil
      // left unwritten so the real pass that follows sees what it saw.
      const apply = (counting) => {
        this._bindFbo(counting ? this._countTarget(rec, rt, ds).fbo : rt.fbo);
        b.setViewport(0, 0, rt.w, rt.h);
        // Programmed z is clip z/w in 0..1, mapped into the viewport's range.
        const vz = vsh && this.viewport ? this.viewport : null;
        b.setDepthRange(vz ? vz.zmin : 0, vz ? vz.zmax : 1);
        this._scissor(left, top, right, bottom, rt.h);
        b.setCapability(gl.DEPTH_TEST, r.depth_mode !== CONST.DEPTH_OFF);
        b.setDepthFunc(gl.NEVER + r.zfunc - 1);
        b.setDepthMask(!counting && !!r.zwrite);
        b.setCapability(gl.POLYGON_OFFSET_FILL, !!offset);
        if (offset) b.setPolygonOffset(r.slope_bias, r.z_bias * Math.pow(2, ds.bits));
        const cm = counting ? 15 : logic.noop ? 0 : r.colormask;
        b.setColorMask(!!(cm & 1), !!(cm & 2), !!(cm & 4), !!(cm & 8));
        if (counting) this._setBlend(true, COUNT_BLEND);
        else this._setBlend(!!r.blend || !!logic.blend, logic.blend || r);
        this._setStencil(r, ds, prim.kind === 3);
        if (counting && r.stencil_enable) b.setStencilMask(0);
      };
      // Creating the count target uploads a texture on unit 0. Do that
      // before installing the draw's samplers, so the first queried draw
      // samples its own images rather than the count attachment.
      if (occ) this._countTarget(rec, rt, ds);
      apply(false);
      b.setCapability(gl.CULL_FACE, r.cull !== 1);
      if (r.cull !== 1) {
        // RASTER.cull is D3DCULL in render-target pixel space: 2 drops
        // triangles clockwise on screen, 3 counter-clockwise. The y flip into
        // NDC keeps the on-screen winding, so with frontFace(CCW) a clockwise
        // triangle is a back face.
        b.setFrontFace(gl.CCW);
        b.setCullFace(r.cull === 2 ? gl.BACK : gl.FRONT);
      }

      // Parameters first: the backend sets them through unit 0.
      const textures = [], magTextures = [];
      for (const n of mixed) {
        const { sampler: s, texture: t } = this.binds[n], tex = this._cubeTexture(n, shader, true), target = gl.TEXTURE_CUBE_MAP;
        const mip = this.isES && b.version !== 2 && (t.w & (t.w - 1)) ? 0 : s.mip;
        for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) b.setTextureParameter(tex, p, gl.CLAMP_TO_EDGE, target);
        b.setTextureParameter(tex, gl.TEXTURE_MIN_FILTER, !mip ? (s.mag === 2 ? gl.LINEAR : gl.NEAREST) : s.mag === 2
          ? (s.mip === 2 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR_MIPMAP_NEAREST)
          : (s.mip === 2 ? gl.NEAREST_MIPMAP_LINEAR : gl.NEAREST_MIPMAP_NEAREST), target);
        b.setTextureParameter(tex, gl.TEXTURE_MAG_FILTER, s.mag === 2 ? gl.LINEAR : gl.NEAREST, target);
        magTextures.push({ slot: n, unit: free.shift(), tex });
      }
      // A 2D slot's parameters are a function of its texture and sampler
      // objects and the program memo's inputs (_program just made the memo
      // current for this draw), so they are worked out once per memo.
      const params = shader.memo.params;
      for (const n of shader.samplers) {
        const { texture: t, sampler: s } = this.binds[n];
        const cube = t.kind === KIND.CUBE;
        let q = cube ? null : params[n];
        if (!q) {
          // Cube faces are sampled clamped to the face edge (the contract).
          const mode = t.kind===KIND.VOLUME ? null : this._samplerMode(s, t, this._aliased(n, shader));
          const wrap = (a) => (cube || mode ? gl.CLAMP_TO_EDGE : a === CONST.ADDR_WRAP ? gl.REPEAT
            : a === CONST.ADDR_MIRROR ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE);
          // An RT has one level: its minification filter never names a mip.
          const mip = t.kind === KIND.RT || (cube && this.isES && b.version !== 2 && (t.w & (t.w - 1))) ? 0 : s.mip;
          // A shader-filtered sampler fetches single texels.
          const point = !!mode;
          q = { target: t.kind===KIND.VOLUME ? gl.TEXTURE_3D : cube ? gl.TEXTURE_CUBE_MAP : gl.TEXTURE_2D, wrapS: wrap(s.u), wrapT: wrap(s.v),
            min: point
              ? (mode.explicit ? gl.NEAREST_MIPMAP_NEAREST : gl.NEAREST)
              : mip
                ? (s.min === 2 ? (mip === 2 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR_MIPMAP_NEAREST)
                  : (mip === 2 ? gl.NEAREST_MIPMAP_LINEAR : gl.NEAREST_MIPMAP_NEAREST))
                : (s.min === 2 ? gl.LINEAR : gl.NEAREST),
            mag: (this._cubeMip(s, t) ? s.min : s.mag) === 2 && !point ? gl.LINEAR : gl.NEAREST };
          if (!cube) params[n] = q;
        }
        if(t.kind===KIND.VOLUME){
          if([s.u,s.v,s.w].some(a=>![1,2,3].includes(a)))this._unsupported(rec,'volume address mode');
          if(s.bias!==0)this._unsupported(rec,'volume LOD bias');
        }
        const tex = textures[n] = t.kind===KIND.VOLUME ? this._volumeTexture(n) : cube ? this._cubeTexture(n, shader) : t.tex;
        if(t.kind===KIND.VOLUME){
          const wrap=a=>a===CONST.ADDR_WRAP?gl.REPEAT:a===CONST.ADDR_MIRROR?gl.MIRRORED_REPEAT:gl.CLAMP_TO_EDGE;
          b.setTextureParameter(tex,gl.TEXTURE_WRAP_R,wrap(s.w),gl.TEXTURE_3D);
          b.setTextureParameter(tex,gl.TEXTURE_MIN_LOD,Math.min(s.maxLevel,t.levels-1),gl.TEXTURE_3D);
          b.setTextureParameter(tex,gl.TEXTURE_MAX_LOD,t.levels-1,gl.TEXTURE_3D);
        }
        b.setTextureParameter(tex, gl.TEXTURE_WRAP_S, q.wrapS, q.target);
        b.setTextureParameter(tex, gl.TEXTURE_WRAP_T, q.wrapT, q.target);
        b.setTextureParameter(tex, gl.TEXTURE_MIN_FILTER, q.min, q.target);
        b.setTextureParameter(tex, gl.TEXTURE_MAG_FILTER, q.mag, q.target);
      }
      let fogTex = null;
      if (r.fog_mode === CONST.FOG_TABLE_W) {
        fogTex = this._get(rec, r.fog_table, 'fog table', [KIND.TEX2D]).tex;
        const shared = shader.samplers.some(n => this.binds[n].texture.tex === fogTex);
        // Shared colour samplers have already selected identical exact-fetch
        // parameters, including mip completeness. Leave those intact.
        if (!shared) for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) b.setTextureParameter(fogTex, p, gl.LINEAR);
        for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) b.setTextureParameter(fogTex, p, gl.CLAMP_TO_EDGE);
      }
      const snap = logic.out === 'dst' ? this._snapshot(rt) : null;
      for (const n of shader.samplers) {
        const t = this.binds[n].texture;
        b.bindTexture(textures[n], n, t.kind === KIND.VOLUME ? gl.TEXTURE_3D : t.kind === KIND.CUBE ? gl.TEXTURE_CUBE_MAP : gl.TEXTURE_2D);
      }
      for (const m of magTextures) b.bindTexture(m.tex, m.unit, gl.TEXTURE_CUBE_MAP);
      if (fogTex) b.bindTexture(fogTex, this.fogUnit);
      if (snap) b.bindTexture(snap.tex, this.dstUnit);
      const fc = r.fog_color >>> 0;
      const n4 = (r.logic_op || 1) - 1;
      const consts = this.consts;
      const uniforms = (p) => {
        for (const n of shader.samplers) {
          const { texture: t, sampler: s } = this.binds[n];
          this._u4(p, U.SIZE + n, t.w, t.h, t.levels - 1, s.maxLevel);
          if (t.padded) this._u4(p, U.STORAGE + n, t.storageW, t.storageH, 0, 0);
          this._u1(p, U.BIAS + n, '1f', s.bias);
          this._u4(p, U.BORDER + n, s.border[0], s.border[1], s.border[2], s.border[3]);
          this._u1(p, U.SAMPLER + n, '1i', n);
        }
        for (const m of magTextures) this._u1(p, U.MAG + m.slot, '1i', m.unit);
        if (fogTex) this._u1(p, U.FOG_TABLE, '1i', this.fogUnit);
        if (snap) {
          this._u1(p, U.DST, '1i', this.dstUnit);
          this._u4(p, U.DST_SIZE, 1 / rt.w, 1 / rt.h, 0, 0);
          this._u4(p, U.LOGIC, n4 & 1, (n4 >> 1) & 1, (n4 >> 2) & 1, (n4 >> 3) & 1);
        }
        this._u4(p, U.TARGET, rt.w, rt.h, 0, 0);
        this._u1(p, U.ALPHA_REF, '1f', r.alpha_ref / 255);
        this._u1(p, U.DEPTH_BIAS, '1f', r.depth_bias);
        this._u1(p, U.W_FAR, '1f', r.w_far);
        this._u4(p, U.FOG_PARAMS, r.fog_start, r.fog_end, r.fog_density, 0);
        this._u4(p, U.FOG_COLOR, (fc & 255) / 255, ((fc >>> 8) & 255) / 255, ((fc >>> 16) & 255) / 255, (fc >>> 24) / 255);
        if (p.gpsConsts !== this.constsSerial) {
          p.gpsConsts = this.constsSerial;
          for (const i of (p.gpsUniforms || this._uState(p)).psConsts) this._u4(p, U.PS_C + i, consts[i * 4], consts[i * 4 + 1], consts[i * 4 + 2], consts[i * 4 + 3]);
        }
        if (vsh) {
          const vp = this.viewport;
          if (vp) this._u4(p, U.VP, vp.x, vp.y, vp.w, vp.h);
          else this._u4(p, U.VP, 0, 0, rt.w, rt.h);
          const n = vsh.vs.constantCount;
          if (n > 0) {
            // DEF'd constants replace the bank's values (as in the VM).
            const c = this.vconsts.slice(0, n * 4);
            for (const [k, v] of vsh.vs.defs) if (k < n) c.set(v, k * 4);
            b.setUniform(p, 'd3d_vs_c[0]', '4f', c);
          }
          if (this.clip.mask) b.setUniform(p, 'gps_clip[0]', '4f', this.clip.planes);
        }
      };
      uniforms(program);
      if (count) uniforms(count);

      if (!this.vbo) this.vbo = b.createBuffer();
      b.updateBuffer(this.vbo, gl.ARRAY_BUFFER, bytes.vertices, gl.STREAM_DRAW);
      const mode = prim.kind === 3 ? gl.TRIANGLES : prim.kind === 2 ? gl.LINES : gl.POINTS;
      const attributes = this._attributes(rec, vsh, layout);
      const cmd = { program, vertexBuffer: this.vbo, stride: f.stride, attributes, mode, count: prim.idx.length };
      const indices = (idx) => {
        let type = gl.UNSIGNED_INT;
        if (prim.vcount <= 65536) { idx = Uint16Array.from(idx); type = gl.UNSIGNED_SHORT; }
        else if (b.version !== 2 && !gl.getExtension('OES_element_index_uint')) this._unsupported(rec, `${prim.vcount} vertices need 32-bit indices`);
        if (!this.ibo) this.ibo = b.createBuffer();
        b.updateBuffer(this.ibo, gl.ELEMENT_ARRAY_BUFFER, idx, gl.STREAM_DRAW);
        cmd.indexBuffer = this.ibo;
        cmd.indexType = type;
        cmd.count = idx.length;
      };
      this._stats.vertices += prim.idx.length;
      if (prim.kind === 3) this._stats.triangles += prim.idx.length / 3;
      if (!prim.idx.length) return;
      if (!snap && !occ && !linearCoverage) {
        // Non-indexed lists draw the vertices as given; everything else
        // (indexed draws, strips) draws the assembled index list.
        const direct = f.index_size === 0 && f.prim !== CONST.PRIM_LINESTRIP && f.prim !== CONST.PRIM_TRIANGLESTRIP;
        if (!direct) {
          const key = smallIndexKey(prim.idx);
          if (key < 0 || (this.smallIbos.size >= SMALL_IBOS_MAX && !this.smallIbos.has(key))) indices(prim.idx);
          else {
            let ibo = this.smallIbos.get(key);
            if (!ibo) {
              ibo = b.createBuffer();
              b.updateBuffer(ibo, gl.ELEMENT_ARRAY_BUFFER, Uint16Array.from(prim.idx), gl.STATIC_DRAW);
              this.smallIbos.set(key, ibo);
            }
            cmd.indexBuffer = ibo;
            cmd.indexType = gl.UNSIGNED_SHORT;
          }
        }
        b.draw(cmd);
        if (!logic.noop) rt.writes = (rt.writes || 0) + 1;
        return;
      }
      // Destination-reading logic ops and occlusion counting draw runs of
      // primitives that cover no pixel twice. A logic op reads a copy of the
      // RT made before the run; a count pass precedes each run's real pass.
      let runs = this._runs(rec, f, layout, prim, snap, rt, bytes.vertices);
      if (linearCoverage) runs = runs.flatMap(run => Array.from({ length: run.idx.length / 3 }, (_, i) =>
        ({ idx: run.idx.subarray(i * 3, i * 3 + 3), copy: i === 0 && run.copy })));
      const linearInputs = linearCoverage ? this._linearInputs(layout, shader) : null;
      const vertexView = linearCoverage ? new DataView(bytes.vertices.buffer, bytes.vertices.byteOffset, bytes.vertices.byteLength) : null;
      for (const run of runs) {
        if (snap && run.copy) this._copySnapshot(rt, snap);
        indices(run.idx);
        if (linearInputs) this._linearSample(linearInputs, vertexView, f.stride, run.idx, program, count);
        if (occ) {
          apply(true);
          b.draw(Object.assign({}, cmd, { program: count }));
          this._stats.occlusionPasses++;
          if (++occ.batches >= 255) {
            this._occlusionReduce();
            // The reduction sampled on dstUnit and disabled culling.
            if (snap) b.bindTexture(snap.tex, this.dstUnit);
            b.setCapability(gl.CULL_FACE, r.cull !== 1);
          }
          apply(false);
        }
        b.draw(cmd);
      }
      if (snap) this._stats.logicDraws++;
      else if (!logic.noop) rt.writes = (rt.writes || 0) + 1;
    }

    // The backend draw's attribute list for a layout (and vertex shader): a
    // function of those immutable objects, built once and never mutated
    // (the backend only reads it).
    _attributes(rec, vsh, layout) {
      let a = vsh ? (vsh.glAttributes && vsh.glAttributes.get(layout)) : layout.glAttributes;
      if (a) return a;
      const gl = this.gl;
      a = (vsh ? this._vsInputs(rec, vsh, layout) : layout.attrs).map((x) => (x.color
        ? { name: x.name, size: 4, offset: x.offset, type: gl.UNSIGNED_BYTE, normalized: true }
        : { name: x.name, size: x.size, offset: x.offset }));
      if (!vsh) layout.glAttributes = a;
      else (vsh.glAttributes || (vsh.glAttributes = new WeakMap())).set(layout, a);
      return a;
    }

    _linearInputs(layout, shader) {
      let inputs = layout.linearInputs.get(shader);
      if (!inputs) {
        const attribute = name => layout.attrs.find(a => a.name === name);
        inputs = {
          position: attribute('gps_pos'),
          diffuse: attribute('gps_c0'),
          varyings: shader.varyings.map(({ color, n }) => ({
            attribute: attribute(`gps_${color ? 'c' : 't'}${n}`),
            uniform: `gps_shift_d3d_${color ? 'color' : 'tex'}${n}`,
            fallback: color ? (n === 0 ? [1, 1, 1, 1] : n === 1 ? [0, 0, 0, 0] : [0, 0, 0, 1]) : [0, 0, 0, 1],
          })),
        };
        layout.linearInputs.set(shader, inputs);
      }
      return inputs;
    }

    // Screen-linear inputs are affine in the original screen coordinates.
    // Shift their planes, rather than their sample positions, to cancel the
    // coverage lift. Shared vertices may belong to different planes, so draw
    // one assembled triangle per correction (also for the count pass).
    _linearSample(inputs, view, stride, idx, program, count) {
      const first = idx[0] * stride, second = idx[1] * stride, third = idx[2] * stride;
      const offset = inputs.position.offset;
      const x = view.getFloat32(first + offset, true);
      const y = view.getFloat32(first + offset + 4, true);
      const dx1 = view.getFloat32(second + offset, true) - x;
      const dx2 = view.getFloat32(third + offset, true) - x;
      const area = dx1 * (view.getFloat32(third + offset + 4, true) - y)
        - dx2 * (view.getFloat32(second + offset + 4, true) - y);

      const delta = this.linearDelta;
      const b = this.backend;
      const diffuse = inputs.diffuse;
      delta[0] = linearShift(dx1, dx2, area, linearComponent(view, diffuse, first, 3, 1),
        linearComponent(view, diffuse, second, 3, 1), linearComponent(view, diffuse, third, 3, 1));
      for (let lane = 1; lane <= 2; lane++) {
        const component = offset + (lane + 1) * 4;
        delta[lane] = linearShift(dx1, dx2, area, view.getFloat32(first + component, true),
          view.getFloat32(second + component, true), view.getFloat32(third + component, true));
      }
      delta[3] = linearShift(dx1, dx2, area, 0, 0, 0);
      b.setUniform(program, 'gps_shift_gps_aux', '4f', delta);
      // Window depth is p.z here (linear: W = 1, depth range 0..1).
      b.setUniform(program, 'gps_zshift', '1f', delta[1]);
      if (count) {
        b.setUniform(count, 'gps_shift_gps_aux', '4f', delta);
        b.setUniform(count, 'gps_zshift', '1f', delta[1]);
      }
      for (const { attribute, uniform, fallback } of inputs.varyings) {
        for (let lane = 0; lane < 4; lane++) {
          delta[lane] = linearShift(dx1, dx2, area, linearComponent(view, attribute, first, lane, fallback[lane]),
            linearComponent(view, attribute, second, lane, fallback[lane]), linearComponent(view, attribute, third, lane, fallback[lane]));
        }
        b.setUniform(program, uniform, '4f', delta);
        if (count) b.setUniform(count, uniform, '4f', delta);
      }
    }

    // ── logic op destination copies and occlusion counting ──────────────

    _snapshot(rt) {
      const gl = this.gl, b = this.backend;
      if (rt.snap) return rt.snap;
      const tex = b.createTexture();
      b.uploadTexture2D(tex, { unit: this.dstUnit, width: rt.w, height: rt.h, internalFormat: gl.RGBA, format: gl.RGBA,
        type: gl.UNSIGNED_BYTE, pixels: null });
      for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) b.setTextureParameter(tex, p, gl.NEAREST);
      for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) b.setTextureParameter(tex, p, gl.CLAMP_TO_EDGE);
      rt.snap = { tex, version: -1, shapes: [] };
      return rt.snap;
    }

    _copySnapshot(rt, snap) {
      const gl = this.gl, b = this.backend;
      this._bindFbo(rt.fbo);
      b.bindTexture(snap.tex, this.dstUnit);
      gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, rt.w, rt.h);
      snap.version = rt.writes || 0;
      this._stats.logicCopies++;
    }

    // Splits the primitives into runs that cover no pixel twice. Triangles
    // are separated by SAT on their edge normals, projected relative to the
    // edge's first vertex so two triangles sharing an edge touch exactly and
    // do not overlap; lines and points use their bounding box grown by a
    // pixel. With a snapshot the shapes since its copy count too, and a run
    // that needs a fresh copy says so.
    _runs(rec, f, layout, prim, snap, rt, bytes) {
      // A programmed draw has no screen position here: every primitive is
      // taken to cover the whole target (one primitive per run).
      const pos = layout.attrs.find((a) => a.name === 'gps_pos');
      if (!pos && !layout.programmable) this._fail(rec, 'layout has no position');
      const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const X = (v) => (pos ? dv.getFloat32(v * f.stride + pos.offset, true) : NaN);
      const Y = (v) => (pos ? dv.getFloat32(v * f.stride + pos.offset + 4, true) : NaN);
      const per = prim.kind === 3 ? 3 : prim.kind === 2 ? 2 : 1;
      const idx = prim.idx, runs = [];
      // A stale snapshot (the RT was written by anything but a logic op
      // since the copy) is copied before the first run.
      let stale = !!snap && snap.version !== (rt.writes || 0);
      let shapes = snap && !stale ? snap.shapes : [];
      let cur = null;
      for (let i = 0; i + per <= idx.length; i += per) {
        let s;
        if (per === 3) {
          const t = [X(idx[i]), Y(idx[i]), X(idx[i + 1]), Y(idx[i + 1]), X(idx[i + 2]), Y(idx[i + 2])];
          s = { tri: t, x0: Math.min(t[0], t[2], t[4]), y0: Math.min(t[1], t[3], t[5]), x1: Math.max(t[0], t[2], t[4]), y1: Math.max(t[1], t[3], t[5]) };
        } else {
          let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
          for (let k = 0; k < per; k++) {
            const x = X(idx[i + k]), y = Y(idx[i + k]);
            x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
          }
          s = { tri: null, x0: x0 - 1, y0: y0 - 1, x1: x1 + 1, y1: y1 + 1 };
        }
        if (!(s.x0 === s.x0 && s.y0 === s.y0 && s.x1 === s.x1 && s.y1 === s.y1)) s = { tri: null, x0: -Infinity, y0: -Infinity, x1: Infinity, y1: Infinity };
        const conflict = shapes.length >= MAX_RUN_SHAPES || shapes.some((o) => overlaps(o, s));
        if (!cur || conflict || stale) {
          cur = { copy: !!snap && (conflict || stale), list: [] };
          runs.push(cur);
          if (conflict) shapes = [];
          stale = false;
        }
        shapes.push(s);
        for (let k = 0; k < per; k++) cur.list.push(idx[i + k]);
      }
      if (snap) snap.shapes = shapes;
      return runs.map((r) => ({ copy: r.copy, idx: Uint32Array.from(r.list) }));
    }

    _countTarget(rec, rt, ds) {
      const gl = this.gl, b = this.backend, occ = this.occlusion;
      let c = occ.targets.get(rt);
      if (!c) {
        const tex = b.createTexture();
        b.uploadTexture2D(tex, { width: rt.w, height: rt.h, internalFormat: gl.RGBA, format: gl.RGBA,
          type: gl.UNSIGNED_BYTE, pixels: new Uint8Array(rt.w * rt.h * 4) });
        for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) b.setTextureParameter(tex, p, gl.NEAREST);
        const fbo = gl.createFramebuffer();
        if (!fbo) this._fail(rec, 'occlusion framebuffer allocation failed');
        this._bindFbo(fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
        c = { tex, fbo, depth: null, w: rt.w, h: rt.h };
        occ.targets.set(rt, c);
      }
      this._bindFbo(c.fbo);
      if (c.depth !== ds) {
        if (c.depth) gl.framebufferRenderbuffer(gl.FRAMEBUFFER, c.depth.stencil ? gl.DEPTH_STENCIL_ATTACHMENT : gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, null);
        if (ds) gl.framebufferRenderbuffer(gl.FRAMEBUFFER, ds.stencil ? gl.DEPTH_STENCIL_ATTACHMENT : gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, ds.rb);
        c.depth = ds;
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) this._fail(rec, 'occlusion count framebuffer incomplete');
      }
      if (ds) occ.ds = ds;
      occ.rt = rt;
      return c;
    }

    // Sums the count targets into the query total and zeroes them. The sum
    // is taken on the GPU in 16x16 blocks (OCC_REDUCE_FS), so the readback
    // is ceil(w/16) x ceil(h/16) pixels rather than the whole target. It
    // samples on dstUnit and turns culling off: a caller in the middle of a
    // draw puts those back (the rest of the draw state is re-applied there).
    _occlusionReduce() {
      const gl = this.gl, b = this.backend, occ = this.occlusion;
      for (const c of occ.targets.values()) {
        const rw = Math.ceil(c.w / OCC_BLOCK), rh = Math.ceil(c.h / OCC_BLOCK);
        const r = this._occReduceTarget(rw, rh);
        this._bindFbo(r.fbo);
        for (const cap of [gl.DEPTH_TEST, gl.STENCIL_TEST, gl.BLEND, gl.CULL_FACE, gl.SCISSOR_TEST, gl.POLYGON_OFFSET_FILL]) b.setCapability(cap, false);
        b.setColorMask(true, true, true, true);
        b.setViewport(0, 0, rw, rh);
        b.bindTexture(c.tex, this.dstUnit);
        b.setUniform(r.program, 'image', '1i', this.dstUnit);
        b.setUniform(r.program, 'size', '4f', [c.w, c.h, 0, 0]);
        b.draw({ program: r.program, vertexBuffer: r.buffer, stride: 8, attributes: [{ name: 'p', size: 2, offset: 0 }],
          mode: gl.TRIANGLE_STRIP, count: 4 });
        b.bindTexture(null, this.dstUnit);
        const px = new Uint8Array(rw * rh * 4);
        gl.readPixels(0, 0, rw, rh, gl.RGBA, gl.UNSIGNED_BYTE, px);
        let sum = 0;
        for (let i = 0; i < px.length; i += 4) sum += px[i] + px[i + 1] * 256;
        occ.total += sum;
        this._stats.occlusionReadBytes = (this._stats.occlusionReadBytes || 0) + px.length;
        this._bindFbo(c.fbo);
        b.setCapability(gl.SCISSOR_TEST, false);
        b.setColorMask(true, true, true, true);
        b.clear([0, 0, 0, 0], gl.COLOR_BUFFER_BIT);
      }
      occ.batches = 0;
    }

    // The reduction program and its RGBA8 target, kept across queries and
    // reallocated only when a count target of another size needs one.
    _occReduceTarget(w, h) {
      const gl = this.gl, b = this.backend;
      let r = this.occReduce;
      if (!r) {
        const program = b.createProgram(COPY_VS, OCC_REDUCE_FS, ['p'], ['image', 'size']);
        const buffer = b.createBuffer();
        b.updateBuffer(buffer, gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        r = this.occReduce = { program, buffer, tex: null, fbo: null, w: 0, h: 0 };
      }
      if (r.w !== w || r.h !== h) {
        if (r.fbo) { if (this.boundFbo === r.fbo) this._bindFbo(null); gl.deleteFramebuffer(r.fbo); }
        if (r.tex) b.deleteTexture(r.tex);
        r.tex = b.createTexture();
        b.uploadTexture2D(r.tex, { unit: this.dstUnit, width: w, height: h, internalFormat: gl.RGBA, format: gl.RGBA,
          type: gl.UNSIGNED_BYTE, pixels: null });
        for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) b.setTextureParameter(r.tex, p, gl.NEAREST);
        b.bindTexture(null, this.dstUnit);
        r.fbo = gl.createFramebuffer();
        this._bindFbo(r.fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, r.tex, 0);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('gpu-stream-webgl: occlusion reduce framebuffer incomplete');
        r.w = w; r.h = h;
      }
      return r;
    }

    _occlusionFree() {
      const gl = this.gl, b = this.backend;
      for (const c of this.occlusion.targets.values()) {
        if (this.boundFbo === c.fbo) this._bindFbo(null);
        gl.deleteFramebuffer(c.fbo);
        b.deleteTexture(c.tex);
      }
      this.occlusion = null;
    }

    _fence(rec) {
      const f = rec.fields;
      if (f.kind === CONST.FENCEK_FENCE) { this.gl.flush(); return; }
      if (f.kind === CONST.FENCEK_OCCLUSION_BEGIN) {
        if (this.occlusion) this._fail(rec, 'occlusion BEGIN while one is open');
        this.occlusion = { total: 0, batches: 0, targets: new Map(), rt: null, ds: null };
        this._stats.occlusionQueries++;
      } else if (f.kind === CONST.FENCEK_OCCLUSION_END) {
        if (!this.occlusion) this._fail(rec, 'occlusion END without a BEGIN');
        this._occlusionReduce();
        const total = this.occlusion.total;
        this._occlusionFree();
        const out = rec.arena(f.dst, 4);
        new DataView(out.buffer, out.byteOffset, 4).setUint32(0, Math.min(total, 0xffffffff), true);
      } else this._fail(rec, `fence kind ${f.kind}`);
    }

    _clear(rec) {
      const f = rec.fields, gl = this.gl, b = this.backend;
      if (f.mask & ~(CONST.CLEAR_COLOR | CONST.CLEAR_DEPTH | CONST.CLEAR_STENCIL)) this._fail(rec, `mask ${f.mask}`);
      if (!this.target) this._fail(rec, 'clear without TARGETS');
      const { rt, ds } = this.target;
      const left = f.left | 0, top = f.top | 0, right = f.right | 0, bottom = f.bottom | 0;
      if (right < left || bottom < top) this._fail(rec, 'inverted clear rect');
      let bits = 0;
      if (f.mask & CONST.CLEAR_COLOR) {
        bits |= gl.COLOR_BUFFER_BIT;
        b.setColorMask(!!(f.colormask & 1), !!(f.colormask & 2), !!(f.colormask & 4), !!(f.colormask & 8));
      }
      if (f.mask & CONST.CLEAR_DEPTH) {
        if (!ds) this._fail(rec, 'depth clear without a depth target');
        bits |= gl.DEPTH_BUFFER_BIT;
        b.setDepthMask(true);
      }
      if (f.mask & CONST.CLEAR_STENCIL) {
        if (!ds || !ds.stencil) this._fail(rec, 'stencil clear without a D24S8 depth target');
        if ((f.stencil >>> 0) > 255) this._fail(rec, `stencil ${f.stencil >>> 0}`);
        bits |= gl.STENCIL_BUFFER_BIT;
        b.setStencilMask(255);
      }
      this._stats.clears++;
      if (!bits) return;
      if (!Number.isFinite(f.z)) this._fail(rec, `clear z ${f.z}`);
      this._bindFbo(rt.fbo);
      this._scissor(left, top, right, bottom, rt.h);
      const c = f.rgba >>> 0;
      b.clear([(c & 255) / 255, ((c >>> 8) & 255) / 255, ((c >>> 16) & 255) / 255, (c >>> 24) / 255], bits, f.z,
        (f.mask & CONST.CLEAR_STENCIL) ? f.stencil >>> 0 : undefined);
      if (bits & gl.COLOR_BUFFER_BIT) rt.writes = (rt.writes || 0) + 1;
    }

    // COPY (CAP_COPY): an RT rect into an RT (stretched: each dst pixel
    // samples its center mapped into the src rect, clamped to it -- the
    // software executor's d3d_software_copy_color arithmetic, done here in
    // JS on read pixels) or into a TEX2D/CUBE level (same size, point).
    // Same-size 2D point copies without the alpha override stay on the GPU.
    // Cube copies also update the CPU levels used by independent samplers.
    _copy(rec) {
      const f = rec.fields, gl = this.gl, b = this.backend;
      const src = this._get(rec, f.src, 'copy src', [KIND.RT]);
      const dst = this._get(rec, f.dst, 'copy dst', [KIND.RT, KIND.TEX2D, KIND.CUBE]);
      if (f.src === f.dst) this._fail(rec, 'copy onto itself');
      const filter = f.filter & 255, level = (f.filter >>> 8) & 255, face = (f.filter >>> 16) & 255;
      const opaque = (f.filter >>> 24) & 1;
      if (filter > 2 || (f.filter >>> 25)) this._fail(rec, `copy filter word 0x${(f.filter >>> 0).toString(16)}`);
      const sx = f.sx | 0, sy = f.sy | 0, sw = f.sw | 0, sh = f.sh | 0, dx = f.dx | 0, dy = f.dy | 0, dw = f.dw | 0, dh = f.dh | 0;
      if (!(sw >= 1 && sh >= 1 && sx >= 0 && sy >= 0) || sx + sw > src.w || sy + sh > src.h) this._fail(rec, `src rect ${sx},${sy} ${sw}x${sh} outside ${src.w}x${src.h}`);
      const isRT = dst.kind === KIND.RT;
      if (isRT ? (level || face) : (dst.kind === KIND.CUBE ? face > 5 : face !== 0)) this._fail(rec, `level ${level} face ${face} of kind ${dst.kind}`);
      if (!isRT && level >= dst.levels) this._fail(rec, `level ${level} of ${dst.levels}`);
      const lw = isRT ? dst.w : Math.max(1, dst.w >> level), lh = isRT ? dst.h : Math.max(1, dst.h >> level);
      if (!(dw >= 1 && dh >= 1 && dx >= 0 && dy >= 0) || dx + dw > lw || dy + dh > lh) this._fail(rec, `dst rect ${dx},${dy} ${dw}x${dh} outside ${lw}x${lh}`);
      // Same size samples every source texel at its centre, so LINEAR's
      // weights are all zero and it equals POINT: the GPU copy is exact. The
      // GameMaker:Studio runner (Spelunky Classic HD) StretchRects its RTs
      // twice a frame with D3DTEXF_LINEAR; reading those back cost ~16% CPU.
      const same = dw === sw && dh === sh;
      if (!isRT && !same) this._unsupported(rec, 'a texture COPY is same-size');
      const full = isRT && this.onReusePresent && !dx && !dy && dw === dst.w && dh === dst.h;
      const prev = full && dst.fullCopy;
      const repeat = prev && prev.dstWrites === dst.writes && prev.src === src &&
        prev.srcWrites === src.writes && prev.sx === sx && prev.sy === sy &&
        prev.sw === sw && prev.sh === sh && prev.filter === f.filter;
      // Preserve logical writes and picture identity even when the physical
      // stretch is redundant. Diagnostic mode must still issue the GL calls.
      if (repeat && this.reuseFullCopies && !this.syncErrors && !same) {
        prev.dstWrites = ++dst.writes;
        this._stats.copies = (this._stats.copies || 0) + 1;
        this._stats.reusedCopies = (this._stats.reusedCopies || 0) + 1;
        return;
      }
      const target = dst.kind === KIND.CUBE ? gl.TEXTURE_CUBE_MAP_POSITIVE_X + face : gl.TEXTURE_2D;
      this._bindFbo(src.fbo);
      // The GPU paths below queue work without waiting for it. Checking
      // getError around each COPY synced the pipeline twice per StretchRect
      // (2.5-5.4% of the page in Spelunky Classic HD's title room); their
      // errors are now caught by the periodic PRESENT check (_frameErrors)
      // unless syncErrors is set. The
      // readPixels path syncs anyway and keeps its own check.
      // A real RT-to-RT stretch stays on the GPU too where WebGL2 can blit.
      // Both RTs are bottom-up, so each D3D rect flips the same way.
      const blit = !same && isRT && !opaque && dst.fbo &&
        typeof gl.blitFramebuffer === 'function';
      const gpuCopy = same && !opaque && dst.kind !== KIND.CUBE;
      const check = this.syncErrors || !(blit || gpuCopy || isRT);
      if (check) this._staleErrors(rec);
      if (blit) {
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, src.fbo);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, dst.fbo);
        gl.blitFramebuffer(sx, src.h - sy - sh, sx + sw, src.h - sy,
          dx, dst.h - dy - dh, dx + dw, dst.h - dy, gl.COLOR_BUFFER_BIT,
          filter === 2 ? gl.LINEAR : gl.NEAREST);
        // Back to one FRAMEBUFFER binding, which is what _bindFbo caches.
        gl.bindFramebuffer(gl.FRAMEBUFFER, src.fbo);
        this.boundFbo = src.fbo;
        this._stats.copyBlits = (this._stats.copyBlits || 0) + 1;
      } else if (gpuCopy) {
        b.bindTexture(dst.tex, 0, dst.kind === KIND.CUBE ? gl.TEXTURE_CUBE_MAP : gl.TEXTURE_2D);
        if (isRT) gl.copyTexSubImage2D(target, 0, dx, dst.h - dy - dh, sx, src.h - sy - sh, sw, sh);
        // RT rows are bottom-up, texture rows top-down: one row at a time.
        else for (let r = 0; r < sh; r++) gl.copyTexSubImage2D(target, level, dx, dy + r, sx, src.h - 1 - (sy + r), sw, 1);
        if (dst.shadow && level) {
          const rows = new Uint8Array(sw * sh * 4), top = new Uint8Array(sw * sh * 4);
          gl.readPixels(sx, src.h - sy - sh, sw, sh, gl.RGBA, gl.UNSIGNED_BYTE, rows);
          for (let y = 0; y < sh; y++) top.set(rows.subarray((sh - 1 - y) * sw * 4, (sh - y) * sw * 4), y * sw * 4);
          this._shadowWrite(dst, level, dx, dy, sw, sh, top);
        }
      } else if (isRT) {
        // Any other RT destination (WebGL1 has no blit; an opaque copy must
        // force alpha) is a quad into dst's rect sampling src, with the
        // centre mapping and clamp of the CPU arithmetic below. A windowed
        // D3D Present stretches through this every frame (09akg
        // $d9g_present), so it must not read pixels back.
        this._copyDraw(src, dst, sx, sy, sw, sh, dx, dy, dw, dh, filter === 2, opaque);
        this._stats.copyDraws = (this._stats.copyDraws || 0) + 1;
      } else {
        this._stats.copyReads = (this._stats.copyReads || 0) + 1;
        const px = new Uint8Array(sw * sh * 4);
        gl.readPixels(sx, src.h - sy - sh, sw, sh, gl.RGBA, gl.UNSIGNED_BYTE, px);
        // px rows are bottom-up: source row y (top-down) is px row sh-1-y.
        const at = (x, y) => ((sh - 1 - y) * sw + x) * 4;
        const out = new Uint8Array(dw * dh * 4), linear = filter === 2;
        for (let y = 0; y < dh; y++) {
          let fy = (y + 0.5) * sh / dh;
          if (linear) fy = Math.min(Math.max(fy - 0.5, 0), sh - 1);
          const y0 = Math.trunc(fy), y1 = y0 + 1 < sh ? y0 + 1 : y0, wy = fy - y0;
          for (let x = 0; x < dw; x++) {
            let fx = (x + 0.5) * sw / dw;
            if (linear) fx = Math.min(Math.max(fx - 0.5, 0), sw - 1);
            const x0 = Math.trunc(fx), o = (y * dw + x) * 4, a = at(x0, y0);
            if (linear) {
              const x1 = x0 + 1 < sw ? x0 + 1 : x0, wx = fx - x0, bb = at(x1, y0), cc = at(x0, y1), d = at(x1, y1);
              for (let l = 0; l < 4; l++) {
                const top = px[a + l] * (1 - wx) + px[bb + l] * wx, bottom = px[cc + l] * (1 - wx) + px[d + l] * wx;
                out[o + l] = Math.trunc(0.5 + (top * (1 - wy) + bottom * wy));
              }
            } else for (let l = 0; l < 4; l++) out[o + l] = px[a + l];
            if (opaque) out[o + 3] = 255;
          }
        }
        // Only texture levels get here (RT destinations draw on the GPU).
        b.bindTexture(dst.tex, 0, dst.kind === KIND.CUBE ? gl.TEXTURE_CUBE_MAP : gl.TEXTURE_2D);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.texSubImage2D(target, level, dx, dy, dw, dh, gl.RGBA, gl.UNSIGNED_BYTE, out);
        if (dst.kind === KIND.CUBE) this._cubeWrite(dst, face, level, dx, dy, dw, dh, out);
        else if (dst.shadow && level) this._shadowWrite(dst, level, dx, dy, dw, dh, out);
      }
      if (check) {
        const err = this._glError();
        if (err !== gl.NO_ERROR) this._fail(rec, `COPY GL error 0x${err.toString(16)}`);
      }
      if (full) {
        const srcWrites = src.writes, dstWrites = (dst.writes || 0) + 1;
        if (repeat) {
          prev.dstWrites = dstWrites;
        } else {
          dst.fullCopy = { src, srcWrites, dstWrites, sx, sy, sw, sh, filter: f.filter };
        }
      }
      if (isRT || dst.kind === KIND.TEX2D) dst.writes = (dst.writes || 0) + 1;
      this._stats.copies = (this._stats.copies || 0) + 1;
    }

    // Draw src rect (sx,sy,sw,sh; top-down) stretched into dst rect of RT
    // dst; both RTs are stored bottom-up. COPY_FS does the mapping per
    // fragment from gl_FragCoord, so it never reads outside the rect.
    _copyDraw(src, dst, sx, sy, sw, sh, dx, dy, dw, dh, linear, opaque) {
      const gl = this.gl, b = this.backend;
      if (!this.copyProgram) {
        const program = b.createProgram(COPY_VS, COPY_FS, ['p'], ['src', 'dst', 'size', 'linear', 'image', 'opaque']);
        const buffer = b.createBuffer();
        b.updateBuffer(buffer, gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        this.copyProgram = { program, buffer };
      }
      const { program, buffer } = this.copyProgram;
      const mode = linear ? gl.LINEAR : gl.NEAREST;
      for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) b.setTextureParameter(src.tex, p, mode);
      for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) b.setTextureParameter(src.tex, p, gl.CLAMP_TO_EDGE);
      this._bindFbo(dst.fbo);
      for (const cap of [gl.DEPTH_TEST, gl.STENCIL_TEST, gl.BLEND, gl.CULL_FACE, gl.SCISSOR_TEST, gl.POLYGON_OFFSET_FILL]) b.setCapability(cap, false);
      b.setColorMask(true, true, true, true);
      const vy = dst.h - dy - dh;
      b.setViewport(dx, vy, dw, dh);
      b.bindTexture(src.tex, 0);
      b.setUniform(program, 'image', '1i', 0);
      b.setUniform(program, 'opaque', '1f', opaque ? 1 : 0);
      b.setUniform(program, 'linear', '1f', linear ? 1 : 0);
      b.setUniform(program, 'src', '4f', [sx, sy, sw, sh]);
      b.setUniform(program, 'dst', '4f', [dx, vy, dw, dh]);
      // (the backend's setUniform takes scalars and 4-vectors only)
      b.setUniform(program, 'size', '4f', [src.w, src.h, 0, 0]);
      b.draw({ program, vertexBuffer: buffer, stride: 8, attributes: [{ name: 'p', size: 2, offset: 0 }],
        mode: gl.TRIANGLE_STRIP, count: 4 });
      // Never leave an RT bound for sampling while it may become a target,
      // and give the RT back the NEAREST sampling every other use assumes.
      b.bindTexture(null, 0);
      if (linear) for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) b.setTextureParameter(src.tex, p, gl.NEAREST);
    }

    _readback(rec) {
      const f = rec.fields, gl = this.gl;
      const rt = this._get(rec, f.rt, 'readback rt', [KIND.RT]);
      if (f.fmt !== FMT.A8B8G8R8) this._unsupported(rec, `readback fmt ${f.fmt} (only A8B8G8R8)`);
      const { x, y, w, h, pitch } = f;
      if (!(w >= 1 && h >= 1) || x + w > rt.w || y + h > rt.h) this._fail(rec, `rect ${x},${y} ${w}x${h} outside ${rt.w}x${rt.h}`);
      if (pitch < w * 4) this._fail(rec, `pitch ${pitch} < ${w * 4}`);
      const px = new Uint8Array(w * h * 4);
      this._bindFbo(rt.fbo);
      this._staleErrors(rec);
      gl.readPixels(x, rt.h - y - h, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const err = this._glError();
      if (err !== gl.NO_ERROR) this._fail(rec, `readPixels GL error 0x${err.toString(16)}`);
      const dst = rec.arena(f.dst, pitch * (h - 1) + w * 4);
      for (let row = 0; row < h; row++) {
        const s = (h - 1 - row) * w * 4;
        dst.set(px.subarray(s, s + w * 4), row * pitch);
      }
      this._stats.readbacks++;
      this._stats.readbackBytes += px.length;
    }

    _present(rec) {
      const f = rec.fields, gl = this.gl, b = this.backend;
      const rt = this._get(rec, f.rt, 'present rt', [KIND.RT]);
      const lut = f.gamma ? this._get(rec, f.gamma, 'gamma table', [KIND.TEX2D]) : null;
      if (lut && (lut.w !== 256 || lut.h !== 1 || lut.fmt !== FMT.A8B8G8R8)) this._fail(rec, `gamma table ${lut.w}x${lut.h} fmt ${lut.fmt}`);
      const { x, y, w, h } = f;
      if (!(w >= 1 && h >= 1) || x + w > rt.w || y + h > rt.h) this._fail(rec, `rect ${x},${y} ${w}x${h} outside ${rt.w}x${rt.h}`);
      if (!this.present) {
        const program = b.createProgram(PRESENT_VS, PRESENT_FS, ['p'], ['area', 'image', 'gammaRamp', 'useGammaRamp']);
        const buffer = b.createBuffer();
        b.updateBuffer(buffer, gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        this.present = { program, buffer };
      }
      const { program, buffer } = this.present;
      // A present of a whole RT is the picture the window shows, so it sizes
      // the drawable. The canvas is otherwise sized from the first RT the ring
      // CREATEs, which is only a guess: the GameMaker:Studio runner creates an
      // offscreen RT the size of its window's first client area (604x453)
      // before the 640x460 back buffer, and every present of the back buffer
      // then failed. Growing only is not enough: after a larger whole-RT
      // present, later 640x460 presents left a stale black margin.
      const resized = this.canvas && x === 0 && y === 0 && w === rt.w && h === rt.h &&
          (this.canvas.width !== w || this.canvas.height !== h);
      if (resized) {
        if (typeof this.canvas.setSize === 'function') this.canvas.setSize(w, h);
        else { this.canvas.width = w; this.canvas.height = h; }
      }
      const cw = this.canvas ? this.canvas.width : rt.w, ch = this.canvas ? this.canvas.height : rt.h;
      if (x + w > cw || y + h > ch) this._fail(rec, `rect ${x},${y} ${w}x${h} outside the ${cw}x${ch} canvas`);
      const frame = this.onPresent && { srcX: x, srcY: y, width: w, height: h,
        hwnd: f.surface, dstX: f.dst_x | 0, dstY: f.dst_y | 0, stamp: f.stamp >>> 0,
        rt: f.rt >>> 0, presentSeq: rec.seq >>> 0, stats: this._stats };
      let picture = null;
      if (this.onReusePresent && frame && frame.hwnd && !x && !y && !frame.dstX && !frame.dstY &&
          w === cw && h === ch) {
        const copy = rt.fullCopy;
        const version = copy && copy.dstWrites === rt.writes ? copy : rt.writes;
        const lutWrites = lut?.writes;
        const prev = this._lastPicture;
        if (!resized && prev && prev.rt === rt && prev.version === version && prev.lut === lut &&
            prev.lutWrites === lutWrites && prev.w === w && prev.h === h && prev.hwnd === frame.hwnd &&
            (!this.canReusePresent || this.canReusePresent(prev.seq, frame.stamp))) {
          // The skipped backend.present() would have flushed prior draws.
          // They can target an offscreen image used by the next step.
          b.flush();
          this._frameErrors(rec);
          this._stats.presents++;
          this.onReusePresent({ ...frame, reusedFrom: prev.seq });
          return;
        }
        picture = { rt, version, lut, lutWrites, w, h, hwnd: frame.hwnd, seq: frame.presentSeq };
      }
      this._lastPicture = null;
      if (lut) {
        for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) b.setTextureParameter(lut.tex, p, gl.NEAREST);
        for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) b.setTextureParameter(lut.tex, p, gl.CLAMP_TO_EDGE);
      }
      // The RT texture's sampling parameters may have been set by a BIND.
      for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) b.setTextureParameter(rt.tex, p, gl.NEAREST);
      for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) b.setTextureParameter(rt.tex, p, gl.CLAMP_TO_EDGE);
      this._bindFbo(null);
      for (const cap of [gl.DEPTH_TEST, gl.STENCIL_TEST, gl.BLEND, gl.CULL_FACE, gl.SCISSOR_TEST, gl.POLYGON_OFFSET_FILL]) b.setCapability(cap, false);
      b.setColorMask(true, true, true, true);
      b.setViewport(x, ch - y - h, w, h);
      b.bindTexture(rt.tex, 0);
      b.bindTexture(lut ? lut.tex : rt.tex, 1);
      b.setUniform(program, 'image', '1i', 0);
      b.setUniform(program, 'gammaRamp', '1i', 1);
      b.setUniform(program, 'useGammaRamp', '1f', lut ? 1 : 0);
      b.setUniform(program, 'area', '4f', [w / rt.w, h / rt.h, x / rt.w, (rt.h - y - h) / rt.h]);
      b.draw({ program, vertexBuffer: buffer, stride: 8, attributes: [{ name: 'p', size: 2, offset: 0 }],
        mode: gl.TRIANGLE_STRIP, count: 4 });
      // Never leave an RT bound for sampling while it may become a target.
      b.bindTexture(null, 0);
      b.bindTexture(null, 1);
      const surface = b.present();
      // The periodic error check, after the frame's last GL call.
      this._frameErrors(rec);
      // Headless RasterCanvas snapshots lazily from the bound framebuffer;
      // make the snapshot while the default framebuffer is still bound.
      if (surface && typeof surface.markGlPresented === 'function') void surface._data;
      this._stats.presents++;
      if (frame) {
        // srcX/srcY: the frame's rect within `surface`, top-left origin, for a
        // consumer that draws from the surface instead of reading `pixels`.
        frame.surface = surface;
        let pixels = null;
        Object.defineProperty(frame, 'pixels', {
          enumerable: true,
          get: () => {
            if (pixels) return pixels;
            // Rows arrive bottom-up: flip in place (the render Worker's
            // 'pixels' present transport reads every frame through here).
            const px = new Uint8Array(w * h * 4), stride = w * 4, tmp = new Uint8Array(stride);
            this._bindFbo(null);
            gl.readPixels(x, ch - y - h, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
            for (let top = 0, bottom = (h - 1) * stride; top < bottom; top += stride, bottom -= stride) {
              tmp.set(px.subarray(top, top + stride));
              px.copyWithin(top, bottom, bottom + stride);
              px.set(tmp, bottom);
            }
            return (pixels = px);
          },
        });
        this.onPresent(frame);
        this._lastPicture = picture;
      }
    }

    stats() {
      const s = this._stats;
      return Object.assign({}, s, { counts: Object.assign({}, s.counts), backend: `webgl${this.backend.version}` });
    }

    // ── live renderer switch (lib/gpu-stream-switch.js) ────────────────
    // What a resource holds, as the UPLOAD that would recreate it: texture
    // level and RT rows top-down A8B8G8R8, buffer bytes. A switch reads
    // every level once; nothing per frame comes here.
    exportImage(id, face, level) {
      const r = this.res.get(id), gl = this.gl;
      if(r?.kind===KIND.VOLUME){
        if(level<0||level>=r.levels||face<0||face>=Math.max(1,r.depth>>level))throw new Error(`webgl executor: no volume slice ${id}/${level}/${face}`);
        const bytes=Math.max(1,r.w>>level)*Math.max(1,r.h>>level)*4;return r.shadow[level].slice(face*bytes,(face+1)*bytes);
      }
      if (!r || (r.kind !== KIND.TEX2D && r.kind !== KIND.CUBE) || level >= r.levels) throw new Error(`webgl executor: no image ${id} level ${level}`);
      if (r.kind === KIND.CUBE) return r.faces[face][level].slice();   // the CPU copy every write keeps
      if (face !== 0) throw new Error(`webgl executor: face ${face} of TEX2D ${id}`);
      if (level > 0 && r.shadow) return r.shadow[level].slice();
      if (level > 0 && this.backend.version !== 2) throw new Error('webgl executor: WebGL1 cannot read a texture level above 0');
      const lw = Math.max(1, r.w >> level), lh = Math.max(1, r.h >> level);
      const fbo = gl.createFramebuffer();
      const px = new Uint8Array(lw * lh * 4);
      try {
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        this.boundFbo = fbo;
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, r.tex, level);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error(`webgl executor: texture ${id} level ${level} is not readable`);
        // Texture rows are stored as uploaded (row 0 first): no flip.
        gl.readPixels(0, 0, lw, lh, gl.RGBA, gl.UNSIGNED_BYTE, px);
      } finally {
        this._bindFbo(null);
        gl.deleteFramebuffer(fbo);
      }
      return px;
    }
    // Rows (top-down, w*4 each) into a WebGL1 TEX2D level's CPU copy.
    _shadowWrite(r, level, x, y, w, h, rows) {
      const lw = Math.max(1, r.w >> level), dst = r.shadow[level];
      for (let i = 0; i < h; i++) dst.set(rows.subarray(i * w * 4, (i + 1) * w * 4), ((y + i) * lw + x) * 4);
    }
    exportBuffer(id) {
      const r = this.res.get(id);
      if (!r || (r.kind !== KIND.VBUF && r.kind !== KIND.IBUF)) throw new Error(`webgl executor: no buffer ${id}`);
      return r.bytes.slice();
    }
    exportTarget(id) {
      const r = this.res.get(id), gl = this.gl;
      if (!r || r.kind !== KIND.RT) throw new Error(`webgl executor: no render target ${id}`);
      const raw = new Uint8Array(r.w * r.h * 4), out = new Uint8Array(r.w * r.h * 4), row = r.w * 4;
      this._bindFbo(r.fbo);
      gl.readPixels(0, 0, r.w, r.h, gl.RGBA, gl.UNSIGNED_BYTE, raw);
      // RTs are stored bottom-up.
      for (let y = 0; y < r.h; y++) out.set(raw.subarray((r.h - 1 - y) * row, (r.h - y) * row), y * row);
      return out;
    }

    close() {
      if (this.closed) return;
      this.closed = true;
      this.canvas?.removeEventListener?.('webglcontextlost', this._onContextLost);
      const gl = this.gl, b = this.backend;
      this.contextLost ||= !!(gl.isContextLost && gl.isContextLost());
      this._lastPicture = null;
      try {
        if (this.contextLost) {
          // All names in this context were invalidated, including those in
          // a borrowed backend. Forget them without calling restored GL.
          b.destroy({ contextLost: true });
          return;
        }
        this._bindFbo(null);
        for (const r of this.res.values()) {
          if (r.kind === KIND.RT) { gl.deleteFramebuffer(r.fbo); b.deleteTexture(r.tex); if (r.snap) b.deleteTexture(r.snap.tex); }
          else if (r.kind === KIND.DS) gl.deleteRenderbuffer(r.rb);
          else if (r.kind === KIND.TEX2D || r.kind === KIND.CUBE || r.kind === KIND.VOLUME) {
            b.deleteTexture(r.tex);
            if (r.cubeCopies) for (const c of r.cubeCopies.values()) b.deleteTexture(c.tex);
            if (r.volumeCopies) for (const c of r.volumeCopies.values()) b.deleteTexture(c.tex);
          }
        }
        for (const e of this._linked.values()) this._deleteProgram(e.program);
        if (this.vbo) b.deleteBuffer(this.vbo);
        if (this.ibo) b.deleteBuffer(this.ibo);
        for (const ibo of this.smallIbos.values()) b.deleteBuffer(ibo);
        if (this.occlusion) this._occlusionFree();
        if (this.present) { this._deleteProgram(this.present.program); b.deleteBuffer(this.present.buffer); }
        if (this.copyProgram) { this._deleteProgram(this.copyProgram.program); b.deleteBuffer(this.copyProgram.buffer); }
        if (this.occReduce) {
          const o = this.occReduce;
          this._deleteProgram(o.program); b.deleteBuffer(o.buffer);
          if (o.fbo) gl.deleteFramebuffer(o.fbo);
          if (o.tex) b.deleteTexture(o.tex);
        }
      } finally {
        this.occReduce = null;
        this.occlusion = null;
        this.boundFbo = null;
        this.res.clear();
        this._linked.clear();
        this._linkedBy.clear();
        this._retired.clear();
        this.filled.clear();
        this.target = null;
        this.vbo = null;
        this.ibo = null;
        this.smallIbos.clear();
        this.present = null;
        this.copyProgram = null;
        if (this.ownsBackend && !this.contextLost) b.destroy();
      }
    }
  }

  return { Executor };
});
