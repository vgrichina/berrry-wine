// Live executor switch for one GPU stream v2 ring (docs/js-libraries.md,
// "Switching the GPU renderer live"): the page's GPU select (WebGL /
// Software) and Software quality select take effect while the guest runs.
//
//   tl;dr
//   The producer (WAT) never learns the executor changed. Everything it
//   believes the executor holds is rebuilt in the new one at a PRESENT
//   boundary, from two sources:
//     Ledger      what the records said and the executor cannot be asked
//                 for: each live resource's CREATE, each SHADER / LAYOUT /
//                 SAMPLER record, the sticky state (TARGETS VIEWPORT RASTER
//                 CLIP BIND CONSTS -- the producer re-sends none of it
//                 while it is unchanged), and what each depth target holds
//                 (its full-clear value, or "drawn since").
//     old executor  every byte the guest can not resend: texture levels,
//                 buffer bytes and render-target pixels (exportImage /
//                 exportBuffer / exportTarget on both executors).
//   rebuild() turns both into ordinary records (CREATE, UPLOAD, CLEAR,
//   state) and runs them through the new executor; nothing else is special.
//
//   The switch point. A producer can read the ring's capability block
//   (src/09a8gt-gl-gps.wat $glg_cap does, on every ask), so at request time
//   the block is narrowed to what BOTH executors take, the device's seq
//   counter is noted, and the switch happens right after the first PRESENT
//   allocated after that: every record behind it was lowered under the
//   narrowed block. After the switch the block is the new executor's. A
//   producer that cached the block at open (D3D9, D3DIM, Glide) is safe
//   only when the new executor states every capability the old one did,
//   minus the two depth-readback bits only GL asks for: otherwise the
//   switch is refused and the choice applies on the next launch.
//
//   Not carried: depth/stencil drawn since the last full clear (no executor
//   can upload a depth target; WebGL cannot read one). The new target
//   starts at that clear's value (or far / 0) and the guest's next depth
//   clear makes it exact again -- a frame-opening clear, in most engines.
//   Such ids are reported as `lost`.
//
// Node module, or a browser script after gpu-stream.js.
(function(root, factory) {
  const node = typeof module !== 'undefined' && module.exports;
  const api = factory(node ? require('./gpu-stream') : root.GpuStream);
  if (node) module.exports = api;
  else root.GpuStreamSwitch = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function(GS) {
  'use strict';
  if (!GS) throw new Error('gpu-stream-switch.js: load gpu-stream.js first');
  const { OP, CONST, LAYOUTS, OP_LAYOUT } = GS;
  const REC = LAYOUTS.GpsRecord.size;
  const ALIGN = CONST.RECORD_ALIGN;
  const pad = (n, a) => (n + a - 1) & ~(a - 1);
  const K = {
    TEX2D: CONST.KIND_TEX2D, CUBE: CONST.KIND_CUBE, VBUF: CONST.KIND_VBUF, IBUF: CONST.KIND_IBUF,
    RT: CONST.KIND_RT, DS: CONST.KIND_DS, SHADER: CONST.KIND_SHADER, LAYOUT: CONST.KIND_LAYOUT,
    SAMPLER: CONST.KIND_SAMPLER, VOLUME: CONST.KIND_VOLUME,
  };
  const DEFINES = { [OP.SHADER]: K.SHADER, [OP.LAYOUT]: K.LAYOUT, [OP.SAMPLER]: K.SAMPLER };
  // Only GL's producer asks for these, and only through the live block.
  const READBACK_CAPS = CONST.CAP_DEPTH_READBACK | CONST.CAP_DS_READBACK;

  // ── record framing (the dump's: u32 padded length, record, u32 blobs) ──

  // A record with no arena inputs, copied out of the ring.
  function chunk(rec) {
    const padded = pad(rec.size, ALIGN);
    const out = new Uint8Array(4 + padded + 4);
    new DataView(out.buffer).setUint32(0, padded, true);
    out.set(rec.raw, 4);
    return out;
  }
  function writeField(dv, at, type, value) {
    switch (type) {
      case 'u8': dv.setUint8(at, value & 0xff); break;
      case 'u16': dv.setUint16(at, value & 0xffff, true); break;
      case 'i32': dv.setUint32(at, value >>> 0, true); break;
      case 'f32': dv.setFloat32(at, value, true); break;
      default: throw new Error(`gpu-stream-switch: no writer for field type ${type}`);
    }
  }
  // A record made here: fields by layout, an optional inline tail, an
  // optional arena blob at position 0.
  function synth(opName, fields, tail, blob) {
    const layout = LAYOUTS[OP_LAYOUT[opName]];
    const size = REC + layout.size + (tail ? tail.length : 0);
    const padded = pad(size, ALIGN);
    const out = new Uint8Array(4 + padded + 4 + (blob ? 8 + pad(blob.length, 4) : 0));
    const dv = new DataView(out.buffer);
    dv.setUint32(0, padded, true);
    dv.setUint16(4, OP[opName], true);
    dv.setUint32(8, size, true);
    for (const f of layout.fields) {
      const v = fields[f.name];
      if (f.count > 1) {
        const stride = f.size / f.count;
        for (let i = 0; i < f.count; i++) writeField(dv, 4 + REC + f.offset + i * stride, f.type, v ? v[i] || 0 : 0);
      } else writeField(dv, 4 + REC + f.offset, f.type, v || 0);
    }
    if (tail) out.set(tail, 4 + REC + layout.size);
    const o = 4 + padded;
    dv.setUint32(o, blob ? 1 : 0, true);
    if (blob) {
      dv.setUint32(o + 4, 0, true);
      dv.setUint32(o + 8, blob.length, true);
      out.set(blob, o + 12);
    }
    return out;
  }
  function framed(chunks) {
    let total = 8;
    for (const c of chunks) total += c.length;
    const bytes = new Uint8Array(total);
    const dv = new DataView(bytes.buffer);
    dv.setUint32(0, GS.DUMP_MAGIC, true);
    dv.setUint32(4, GS.DUMP_VERSION, true);
    let o = 8;
    for (const c of chunks) { bytes.set(c, o); o += c.length; }
    return bytes;
  }

  // ── the ledger ─────────────────────────────────────────────────────────

  class Ledger {
    constructor() {
      this.res = new Map();      // id -> entry, creation order
      this.state = { targets: null, viewport: null, raster: null, clip: null, bind: null };
      this.consts = { vs: null, ps: null };
      this.target = { rt: 0, ds: 0 };
      this.ds = null;            // the bound depth target's entry
      this.zWrite = true;        // conservative until a RASTER says otherwise
      this.sWrite = true;
      this.occlusion = false;
    }
    observe(rec) {
      const f = rec.fields;
      switch (rec.op) {
        case OP.CREATE: {
          const e = { kind: f.kind, fmt: f.fmt, levels: f.levels, w: f.width, h: f.height, depth: f.size, create: chunk(rec), fill: null };
          if (f.kind === K.DS) Object.assign(e, { stencil: f.fmt === CONST.FMT_D24S8, z: 1, s: 0, zDrawn: false, sDrawn: false, rt: 0 });
          this.res.delete(f.id);
          this.res.set(f.id, e);
          break;
        }
        case OP.SHADER: case OP.LAYOUT: case OP.SAMPLER: {
          let e = this.res.get(f.id);
          if (!e) this.res.set(f.id, e = { kind: DEFINES[rec.op], create: null, fill: null });
          e.fill = chunk(rec);
          break;
        }
        case OP.RELEASE:
          this.res.delete(f.id);
          if (this.target.rt === f.id || this.target.ds === f.id || this.target.colors?.includes(f.id)) {
            this.target = { rt: 0, ds: 0 }; this.ds = null;
            this.state.targets = null; this.state.viewport = null;
          }
          break;
        case OP.TARGETS: {
          this.target = { rt: f.color, ds: f.depth, colors: [f.color1 || 0, f.color2 || 0, f.color3 || 0] };
          this.state.targets = chunk(rec); this.state.viewport = null;
          this.ds = f.depth ? this.res.get(f.depth) || null : null;
          if (this.ds) this.ds.rt = f.color;
          break;
        }
        case OP.VIEWPORT: this.state.viewport = chunk(rec); break;
        case OP.RASTER:
          this.state.raster = chunk(rec);
          this.rasterFog = f.fog_mode === CONST.FOG_TABLE_W ? f.fog_table >>> 0 : 0;
          this.zWrite = f.depth_mode !== CONST.DEPTH_OFF && f.zwrite !== 0;
          this.sWrite = f.stencil_enable !== 0;
          break;
        case OP.CLIP: this.state.clip = chunk(rec); break;
        case OP.BIND: this.state.bind = chunk(rec); break;
        case OP.CONSTS: {
          const key = f.stage === CONST.STAGE_VS ? 'vs' : 'ps';
          const need = (f.first + f.count) * 4;
          let cur = this.consts[key];
          if (!cur || cur.length < need) { const n = new Float32Array(need); if (cur) n.set(cur); this.consts[key] = cur = n; }
          cur.set(GS.decodeConsts(rec), f.first * 4);
          break;
        }
        case OP.DRAW: case OP.DRAW_UP:
          if (this.ds) {
            if (this.zWrite) this.ds.zDrawn = true;
            if (this.sWrite && this.ds.stencil) this.ds.sDrawn = true;
          }
          break;
        case OP.CLEAR: {
          const ds = this.ds, rt = this.res.get(this.target.rt);
          if (!ds || !rt || !(f.mask & (CONST.CLEAR_DEPTH | CONST.CLEAR_STENCIL))) break;
          const full = (f.left | 0) <= 0 && (f.top | 0) <= 0 && (f.right | 0) >= ds.w && (f.bottom | 0) >= ds.h;
          if (f.mask & CONST.CLEAR_DEPTH) { if (full) { ds.z = f.z; ds.zDrawn = false; } else ds.zDrawn = true; }
          if ((f.mask & CONST.CLEAR_STENCIL) && ds.stencil) { if (full) { ds.s = f.stencil >>> 0; ds.sDrawn = false; } else ds.sDrawn = true; }
          break;
        }
        case OP.FENCE:
          if (f.kind === CONST.FENCEK_OCCLUSION_BEGIN) this.occlusion = true;
          else if (f.kind === CONST.FENCEK_OCCLUSION_END) this.occlusion = false;
          break;
        default: break;   // UPLOAD COPY READBACK PRESENT MARK: content the executor holds
      }
    }
  }

  // ── rebuild ────────────────────────────────────────────────────────────

  const levelSize = (e, level) => [Math.max(1, e.w >> level), Math.max(1, e.h >> level)];

  // The records that make `to` hold what `from` holds, by the ledger.
  // Returns { chunks, lost }.
  function keyframe(ledger, from) {
    const out = [], lost = [], live = id => ledger.res.has(id);
    for (const [, e] of ledger.res) {
      if (e.kind === K.SHADER || e.kind === K.LAYOUT || e.kind === K.SAMPLER) { if (e.fill) out.push(e.fill); }
      else if (e.create) out.push(e.create);
    }
    const rts = [...ledger.res].filter(([, e]) => e.kind === K.RT);
    for (const [id, e] of ledger.res) {
      if (e.kind === K.TEX2D || e.kind === K.CUBE || e.kind === K.VOLUME) {
        for (let face = 0; face < (e.kind === K.VOLUME ? e.depth : e.kind === K.CUBE ? 6 : 1); face++) {
          for (let level = 0; level < e.levels; level++) {
            if(e.kind===K.VOLUME&&face>=Math.max(1,e.depth>>level))continue;
            const [lw, lh] = levelSize(e, level);
            const px = from.exportImage(id, face, level);
            out.push(synth('UPLOAD', { id, level, face, w: lw, h: lh, pitch: lw * 4, bytes: px.length }, null, px));
          }
        }
      } else if (e.kind === K.VBUF || e.kind === K.IBUF) {
        const bytes = from.exportBuffer(id);
        if (bytes.some(b => b !== 0)) out.push(synth('UPLOAD', { id, w: bytes.length, h: 1, pitch: bytes.length, bytes: bytes.length }, null, bytes));
      } else if (e.kind === K.RT) {
        const px = from.exportTarget(id);
        out.push(synth('UPLOAD', { id, w: e.w, h: e.h, pitch: e.w * 4, bytes: px.length }, null, px));
      } else if (e.kind === K.DS) {
        let mask = 0;
        if (e.z !== 1) mask |= CONST.CLEAR_DEPTH;
        if (e.stencil && e.s !== 0) mask |= CONST.CLEAR_STENCIL;
        if (e.zDrawn || (e.stencil && e.sDrawn)) lost.push(id);
        if (!mask) continue;
        const same = ([, r]) => r.w === e.w && r.h === e.h;
        const host = rts.find(([rid, r]) => rid === e.rt && same([rid, r])) || rts.find(same);
        if (!host) { lost.push(id); continue; }
        out.push(synth('TARGETS', { color: host[0], depth: id }));
        out.push(synth('CLEAR', { mask, z: e.z, stencil: e.s, right: e.w, bottom: e.h }));
      }
    }
    const s = ledger.state;
    if (s.targets && live(ledger.target.rt) && (!ledger.target.ds || live(ledger.target.ds))
        && (ledger.target.colors || []).every(id => !id || live(id))) {
      out.push(s.targets);
      if (s.viewport) out.push(s.viewport);
    }
    // A RASTER naming a released fog table cannot be replayed; the producer
    // re-sends RASTER before it draws with another table.
    if (s.raster && (!ledger.rasterFog || live(ledger.rasterFog))) out.push(s.raster);
    if (s.clip) out.push(s.clip);
    if (s.bind) {
      const [rec] = new GS.DumpReader(framed([s.bind])).records();
      const entries = GS.decodeBind(rec).filter(b => !b.texture || (live(b.texture) && live(b.sampler)));
      const tail = new Uint8Array(entries.length * 12), dv = new DataView(tail.buffer);
      entries.forEach((b, i) => { dv.setUint32(i * 12, b.slot, true); dv.setUint32(i * 12 + 4, b.texture, true); dv.setUint32(i * 12 + 8, b.sampler, true); });
      out.push(synth('BIND', { count: entries.length }, tail));
    }
    for (const [key, stage] of [['vs', CONST.STAGE_VS], ['ps', CONST.STAGE_PS]]) {
      const v = ledger.consts[key];
      if (v) out.push(synth('CONSTS', { stage, first: 0, count: v.length / 4 }, new Uint8Array(v.buffer, v.byteOffset, v.byteLength).slice()));
    }
    return { chunks: out, lost };
  }

  // Make `to` hold everything `from` holds. Throws whatever `to` refuses.
  function rebuild(ledger, from, to) {
    const { chunks, lost } = keyframe(ledger, from);
    const { records } = GS.replay(framed(chunks), to);
    return { records, lost };
  }

  // ── capabilities ───────────────────────────────────────────────────────

  // Refusal text when `next` cannot take what a producer may already have
  // been told by `prev`; null when it can.
  function capsRefusal(prev, next) {
    if (!prev || !(prev.flags & CONST.CAP_VALID)) return null;
    const missing = (prev.flags & ~CONST.CAP_VALID & ~READBACK_CAPS) & ~next.flags;
    if (missing) return `the new executor lacks capability bits 0x${missing.toString(16)} the producer may use`;
    return null;
  }
  const intersect = (a, b) => ({
    flags: (a.flags & b.flags) >>> 0, maxTexture: Math.min(a.maxTexture, b.maxTexture),
    maxSamplers: Math.min(a.maxSamplers, b.maxSamplers), maxAniso: Math.min(a.maxAniso, b.maxAniso),
    formats: (a.formats & b.formats) >>> 0,
  });
  function seqNow(ring) {
    const addr = ring.word('seq_counter');
    return addr ? Atomics.load(ring.i32, addr >>> 2) >>> 0 : ring.word('submit_seq');
  }

  // ── the switcher ───────────────────────────────────────────────────────

  // One per opened executor. The host drains with observe() as drain()'s
  // observe hook, and asks for switches with request().
  //   onSwitch(result): { ok, entry?, lost?, reason?, records?, ms? } -- on
  //   ok the host adopts result.entry and disposes its previous entry.
  class Switcher {
    constructor(options = {}) {
      this.ledger = new Ledger();
      this.onSwitch = options.onSwitch || null;
      this.now = options.now || (() => (typeof performance !== 'undefined' ? performance.now() : Date.now()));
      this.pending = null;       // { entry, ring, seq, prevCaps }
      this.quality = undefined;  // a software-quality change for the current executor
      this.switches = 0;
    }
    // drain() hook: after `rec` ran on `executor`. Returns the executor the
    // drain goes on with, or undefined to keep it.
    observe(rec, executor) {
      this.ledger.observe(rec);
      if (rec.op !== OP.PRESENT) return undefined;
      if (this.quality !== undefined) {
        const q = this.quality;
        this.quality = undefined;
        if (typeof executor.setSoftwareQuality === 'function') executor.setSoftwareQuality(q);
      }
      const p = this.pending;
      if (!p || !GS.seqBefore(p.seq, rec.seq) || this.ledger.occlusion) return undefined;
      this.pending = null;
      const start = this.now();
      try {
        const { records, lost } = rebuild(this.ledger, executor, p.entry.executor);
        if (p.ring && p.entry.executor.caps) p.ring.writeCaps(p.entry.executor.caps());
        this.switches++;
        this._emit({ ok: true, entry: p.entry, lost, records, ms: this.now() - start });
        return p.entry.executor;
      } catch (error) {
        if (p.ring && p.prevCaps) p.ring.writeCaps(p.prevCaps);
        try { p.entry.dispose(); } catch (_) { /* refusing already */ }
        this._emit({ ok: false, reason: `rebuild failed: ${error && error.message || error}` });
        return undefined;
      }
    }
    // Switch `current` (the executor the ring drains into now) to the
    // entry `make()` builds ({ executor, dispose(), ... }), at the next
    // PRESENT boundary. Returns { status: 'pending' } or
    // { status: 'refused', reason }.
    request(ring, current, make) {
      this.cancel(ring);
      let entry;
      try { entry = make(); } catch (error) { return { status: 'refused', reason: `cannot create the executor: ${error && error.message || error}` }; }
      const prevCaps = ring ? ring.caps() : null;
      const nextCaps = entry.executor.caps ? entry.executor.caps() : null;
      for (const need of ['exportImage', 'exportBuffer', 'exportTarget']) {
        if (typeof current[need] !== 'function') {
          entry.dispose();
          return { status: 'refused', reason: `the running executor cannot export its resources (${need})` };
        }
      }
      const refusal = nextCaps ? capsRefusal(prevCaps, nextCaps) : 'the new executor states no capabilities';
      if (refusal) { entry.dispose(); return { status: 'refused', reason: refusal }; }
      if (ring && prevCaps && (prevCaps.flags & CONST.CAP_VALID)) ring.writeCaps(intersect(prevCaps, nextCaps));
      this.pending = { entry, ring, seq: ring ? seqNow(ring) : 0, prevCaps };
      return { status: 'pending' };
    }
    // A software-quality change for the running executor, from the next
    // PRESENT on.
    requestQuality(value) { this.quality = value; }
    // Drop a pending switch (another request, or the device closing).
    cancel(ring) {
      const p = this.pending;
      if (!p) return;
      this.pending = null;
      if ((ring || p.ring) && p.prevCaps && (p.prevCaps.flags & CONST.CAP_VALID)) (ring || p.ring).writeCaps(p.prevCaps);
      try { p.entry.dispose(); } catch (_) { /* best effort */ }
      this._emit({ ok: false, reason: 'superseded', cancelled: true });
    }
    _emit(result) { if (this.onSwitch) this.onSwitch(result); }
  }

  return { Ledger, Switcher, rebuild, keyframe, capsRefusal, intersect, synth, chunk, framed };
});
