/* Private, bounded BASS HMUSIC transport. The renderer's documented numeric
 * policy applies unchanged. No reference library and no full-song PCM cache.
 * Serializable records contain inputs + a deterministic render frontier; a
 * snapshot rebuild replays/discards bounded chunks to that frontier. */
(function(root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./it-renderer'));
  else root.ITBassPlayer = factory(root.ITRenderer);
})(typeof globalThis !== 'undefined' ? globalThis : this, function(api) {
  'use strict';
  const CHUNK = 2048, AHEAD = 4096;
  const engines = new WeakMap();
  function engine(s) {
    let e = engines.get(s);
    if (e && e.bytes === s.bytes && e.frame === s.frame) return e.renderer;
    if (e) e.renderer.dispose();
    const renderer = api.createRenderer(s.bytes, s.rate, {repeat: s.loop ? 100 : 0, ramp: !!s.ramp});
    try {
      let left = s.frame;
      while (left) { const n = Math.min(CHUNK, left); renderer.render(n); left -= n; }
    } catch (error) { renderer.dispose(); throw error; }
    engines.set(s, {renderer, bytes: s.bytes, frame: s.frame});
    return renderer;
  }
  function create(bytes, rate, flags) {
    // BASS 2.4 8BITS, MONO, FLOAT, LOOP, normal RAMP and NONINTER only. NONINTER explicitly selects
    // the existing nearest path, also retained as this emulator's default.
    // FLOAT affects serialization only; rebuild/reset retain the renderer policy.
    // Other resampling/FX/decode/seek flags and finite ceilings stay unchanged.
    // The primary docs do not specify precedence for 8BITS|FLOAT. Retain the
    // existing error20 for that ambiguous request rather than reinterpret it.
    if (!Number.isInteger(flags) || flags < 0 || flags > 0xffffffff || (flags & ~0x10307) !== 0 || (flags & 0x101) === 0x101) throw Object.assign(new Error('unsupported BASS music flags'), {bassError: 20});
    const s = {bytes: new Uint8Array(bytes), rate, loop: !!(flags & 4), ramp: !!(flags & 0x200), frame: 0,
      state: 0, voice: 0, error: 0, ended: false, globalPaused: false};
    // Omit the field for PCM16, preserving existing records/snapshot schemas.
    if (flags & 0x100) s.float = true;
    if (flags & 1) s.eightBit = true;
    if (flags & 2) s.mono = true;
    engine(s); return s;
  }
  function pull(s, count) {
    if (!Number.isInteger(count) || count < 1 || count > CHUNK) throw new Error('BASS chunk bound');
    const r = engine(s), out = r.render(count);
    s.frame = out.endFrame; engines.get(s).frame = s.frame;
    if (out.status === 'ended') {
      if (s.loop) throw Object.assign(new Error('BASS music repeat ceiling'), {code: 'LIMIT'});
      s.ended = true;
    }
    // Signed PCM16 uses the established IT mixer amplitude convention. Clamp
    // at this output-format boundary, never individual instrument voices.
    // The mixer uses twice normalized amplitude (PCM16's 16384 / 32768).
    // FLOAT retains sub-PCM16 precision and overrange until the final device mix.
    if (s.mono) {
      const width = s.eightBit ? 1 : s.float ? 4 : 2;
      const bytes = new Uint8Array(out.musicFrames * width), v = new DataView(bytes.buffer);
      for (let i=0; i<out.musicFrames; i++) {
        // Documented MONO channel count; explicit emulator downmix policy:
        // average mixed L/R before normalization, quantization or clipping.
        // No intermediate Float32 store or per-side integer conversion.
        const mixed = (out.pcm[i*2] + out.pcm[i*2+1]) / 2;
        if (s.float) v.setFloat32(i*4, mixed / 2, true);
        else if (s.eightBit) bytes[i] = 128 + Math.max(-128, Math.min(127, Math.trunc(mixed * 64)));
        else v.setInt16(i*2, Math.max(-32768, Math.min(32767, Math.trunc(mixed * 16384))), true);
      }
      return bytes;
    }
    if (s.float) {
      const bytes = new Uint8Array(out.musicFrames * 8), v = new DataView(bytes.buffer);
      for (let i=0; i<out.musicFrames*2; i++) v.setFloat32(i*4, out.pcm[i] / 2, true);
      return bytes;
    }
    if (s.eightBit) {
      const bytes = new Uint8Array(out.musicFrames * 2);
      // Emulator numeric policy: truncate the signed mixed amplitude toward
      // zero, saturate, then bias to unsigned silence128. No per-voice loss.
      for (let i=0; i<out.musicFrames*2; i++) bytes[i] =
        128 + Math.max(-128, Math.min(127, Math.trunc(out.pcm[i] * 64)));
      return bytes;
    }
    const bytes = new Uint8Array(out.musicFrames * 4), v = new DataView(bytes.buffer);
    for (let i=0; i<out.musicFrames*2; i++) v.setInt16(i*2,
      Math.max(-32768, Math.min(32767, Math.trunc(out.pcm[i] * 16384))), true);
    return bytes;
  }
  function reset(s) {
    const e = engines.get(s); if (e) e.renderer.dispose(); engines.delete(s);
    s.frame = 0; s.ended = false; s.error = 0; s.globalPaused = false;
  }
  function dispose(s) { reset(s); s.bytes = null; s.state = 0; }
  function inspect(s) { return engine(s).getState(); }
  return Object.freeze({create, pull, reset, dispose, inspect, CHUNK, AHEAD});
});
