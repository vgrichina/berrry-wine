'use strict';
// Authored GL generation/deferred-deletion model; no physical GPU.
const assert = require('node:assert/strict');
function webgl() {
  const enums = new Map([['NO_ERROR', 0], ['TEXTURE0', 0x84c0]]);
  let nextEnum = 0x10000, nextId = 0;
  const s = { generation: 1, lost: false, current: null, framebuffer: null,
    objects: new Set(), calls: [], errors: [], queued: [], shaderDeletes: 0,
    programDeletes: 0, failLink: false, loseOnLink: false, error: 0 };
  const valid = o => !o || (!s.lost && o.generation === s.generation && s.objects.has(o));
  const check = o => { if (!valid(o)) { s.errors.push('INVALID_OPERATION'); return false; } return true; };
  const collect = o => {
    if (o && o.deleted && s.current !== o && !s.queued.includes(o)) s.objects.delete(o);
  };
  s.lose = () => {
    s.lost = true; s.objects.clear(); s.queued.length = 0;
    s.current = null; s.framebuffer = null;
  };
  s.restore = () => { s.lost = false; s.generation++; nextId = 0; };
  s.finish = () => { const pending = s.queued.splice(0); pending.forEach(collect); };
  // One uniform-color RT is enough to independently check the transfer plane.
  // Texture/FBO associations follow actual backend calls, not PRESENT metadata.
  let texture = null, color = [0, 0, 0, 0], screen = [0, 0, 0, 0];
  const methods = {
    bindTexture(_target, tex) { texture = tex; },
    framebufferTexture2D(_target, _attachment, _kind, tex) { s.framebuffer.texture = tex; },
    clearColor(...rgba) { color = rgba.map(v => Math.round(v * 255)); },
    clear() { if (s.framebuffer?.texture) s.framebuffer.texture.color = color.slice(); },
    readPixels(_x, _y, w, h, _format, _type, out) {
      const rgba = s.framebuffer?.texture?.color || screen;
      for (let i = 0; i < w * h; i++) out.set(rgba, i * 4);
    },
    getError: () => { const e = s.error; s.error = 0; return e; },
    isContextLost: () => s.lost,
    getParameter: p => p === gl.SHADING_LANGUAGE_VERSION ? 'WebGL GLSL ES 3.00' : 4096,
    getExtension: () => null, getSupportedExtensions: () => [],
    getContextAttributes: () => ({ stencil: true, depth: true }),
    checkFramebufferStatus: () => gl.FRAMEBUFFER_COMPLETE,
    getShaderParameter: () => !s.lost,
    getProgramParameter: (_p, name) => name === gl.LINK_STATUS ? !s.failLink && !s.lost : 0,
    getShaderInfoLog: () => '', getProgramInfoLog: () => 'authored link failure',
    getAttribLocation: () => 0, getUniformLocation: () => null,
    getShaderPrecisionFormat: () => ({ rangeMin: 127, rangeMax: 127, precision: 23 }),
    linkProgram() { if (s.loseOnLink) s.lose(); },
    useProgram(p) {
      if (!check(p)) return;
      const old = s.current; s.current = p; collect(old);
    },
    bindFramebuffer(_target, fbo) { if (check(fbo)) s.framebuffer = fbo; },
    drawArrays() {
      assert(valid(s.current) && s.current); s.queued.push(s.current);
      if (!s.framebuffer && texture?.color) screen = texture.color.slice();
    },
    finish: s.finish,
  };
  const gl = new Proxy({}, { get(_target, key) {
    if (key in methods) return (...args) => { s.calls.push(key); return methods[key](...args); };
    if (/^[A-Z][A-Z0-9_]*$/.test(key)) {
      if (!enums.has(key)) enums.set(key, nextEnum++);
      return enums.get(key);
    }
    if (key.startsWith('create')) return () => {
      s.calls.push(key);
      if (s.lost) return null;
      const o = { id: ++nextId, generation: s.generation, kind: key.slice(6), deleted: false };
      s.objects.add(o); return o;
    };
    if (key.startsWith('delete')) return o => {
      s.calls.push(key);
      if (!o || s.lost) return;
      if (!check(o)) return;
      assert(!o.deleted, 'each GL resource is deleted once'); o.deleted = true;
      if (o.kind === 'Shader') s.shaderDeletes++;
      if (o.kind === 'Program') s.programDeletes++;
      collect(o);
    };
    return () => { s.calls.push(key); };
  } });
  return { gl, s };
}

module.exports = { webgl };
