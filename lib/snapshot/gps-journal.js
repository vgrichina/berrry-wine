'use strict';
// snapshot/gps-journal.js -- save a GPU-resident executor (WebGL) with no
// GPU readback: a keyframe of CPU-side state plus the records since it.
//
//   tl;dr
//   A journaled executor sees every GPU stream record before it runs (a tee,
//   as the dump writer is). The journal keeps
//     base  the executor state at some record boundary B, as CPU data: each
//           live resource's CREATE (and SHADER/LAYOUT/SAMPLER) record, the
//           texel/byte images its UPLOADs left (guest-supplied bytes), each
//           render/depth target's content when it is CPU-defined (as created,
//           cleared to a constant, or uploaded), the pipeline state records
//           (TARGETS VIEWPORT RASTER CLIP BIND CONSTS);
//     tail  every record since B, with its arena inputs (the dump framing).
//   Restore opens a fresh executor and runs keyframe(base) + tail through it:
//   textures and buffers are re-uploaded from the saved copies, the targets
//   are re-cleared, and the draws since B are drawn again. Nothing is read
//   back from the GPU at any point.
//
//   B moves forward at each PRESENT to the latest boundary at which no target
//   or texture held GPU-derived content (drawn into, or a COPY destination):
//   an exact keyframe. Such a boundary is the frame-opening full CLEAR in most
//   engines, so the tail is about one frame. An engine that never clears in
//   full (Quake's gl_ztrick, a render texture reused across frames) has none;
//   when the tail outgrows its cap, B moves to the start of the last whole
//   frame anyway and the content that was GPU-derived there is LOST: restored
//   as created (zero colour, far depth) and listed in lostIds(). The tail
//   then redraws that frame over it, which is exact for an engine that
//   repaints every pixel each frame; otherwise the difference lasts until the
//   guest draws over it. A VERIFY compare still decides whether it matters.
//
//   The journal follows record semantics only (lib/gpu-stream.js), so one
//   journal serves every API (Glide, D3DIM, GL, D3D9) and any executor that
//   keeps its state off the wasm memory.
// Node module, or a browser render Worker script after gpu-stream.js.
const GS = typeof module !== 'undefined' && module.exports ? require('../gpu-stream') : self.GpuStream;

const { OP, CONST, LAYOUTS, OP_LAYOUT } = GS;
const K = {
  TEX2D: CONST.KIND_TEX2D, CUBE: CONST.KIND_CUBE, VBUF: CONST.KIND_VBUF, IBUF: CONST.KIND_IBUF,
  RT: CONST.KIND_RT, DS: CONST.KIND_DS, SHADER: CONST.KIND_SHADER, LAYOUT: CONST.KIND_LAYOUT, SAMPLER: CONST.KIND_SAMPLER,
};
const REC = LAYOUTS.GpsRecord.size;
const ALIGN = CONST.RECORD_ALIGN;
const pad = (n, a) => (n + a - 1) & ~(a - 1);
const FULL_MASK = 15;

// ── record chunks (the dump framing of lib/gpu-stream.js DumpWriter) ─────

function chunkOf(rec) {
  const blobs = rec.refs.filter(r => r.input);
  let total = 4 + pad(rec.size, ALIGN) + 4;
  for (const b of blobs) total += 8 + pad(b.len, 4);
  const out = new Uint8Array(total);
  const dv = new DataView(out.buffer);
  let o = 0;
  dv.setUint32(o, pad(rec.size, ALIGN), true); o += 4;
  out.set(rec.raw, o); o += pad(rec.size, ALIGN);
  dv.setUint32(o, blobs.length, true); o += 4;
  for (const b of blobs) {
    dv.setUint32(o, b.pos >>> 0, true);
    dv.setUint32(o + 4, b.len, true);
    out.set(rec.arena(b.pos, b.len), o + 8);
    o += 8 + pad(b.len, 4);
  }
  return out;
}

function writeField(dv, at, type, value) {
  switch (type) {
    case 'u8': dv.setUint8(at, value & 0xff); break;
    case 'u16': dv.setUint16(at, value & 0xffff, true); break;
    case 'i32': dv.setUint32(at, value >>> 0, true); break;
    case 'f32': dv.setFloat32(at, value, true); break;
    default: throw new Error(`gps-journal: no writer for field type ${type}`);
  }
}

// A record made here (keyframe content): fields by layout, an optional
// inline tail, an optional arena blob at position 0.
function synth(opName, fields, tail, blob) {
  const layout = LAYOUTS[OP_LAYOUT[opName]];
  const size = REC + layout.size + (tail ? tail.length : 0);
  const recBytes = pad(size, ALIGN);
  const out = new Uint8Array(4 + recBytes + 4 + (blob ? 8 + pad(blob.length, 4) : 0));
  const dv = new DataView(out.buffer);
  dv.setUint32(0, recBytes, true);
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
  const o = 4 + recBytes;
  dv.setUint32(o, blob ? 1 : 0, true);
  if (blob) {
    dv.setUint32(o + 4, 0, true);
    dv.setUint32(o + 8, blob.length, true);
    out.set(blob, o + 12);
  }
  return out;
}

// Records of a chunk list, in order, as the executors take them.
function* records(chunks) {
  let total = 8;
  for (const c of chunks) total += c.length;
  const bytes = new Uint8Array(total);
  const dv = new DataView(bytes.buffer);
  dv.setUint32(0, GS.DUMP_MAGIC, true);
  dv.setUint32(4, GS.DUMP_VERSION, true);
  let o = 8;
  for (const c of chunks) { bytes.set(c, o); o += c.length; }
  yield* new GS.DumpReader(bytes).records();
}

// ── executor state as record semantics ─────────────────────────────────

const levelSize = (e, level) => [Math.max(1, e.w >> level), Math.max(1, e.h >> level)];
const covers = (x, y, w, h, W, H) => x <= 0 && y <= 0 && x + w >= W && y + h >= H;
const rgbaBytes = c => [c & 255, (c >>> 8) & 255, (c >>> 16) & 255, c >>> 24];

function fillRect(px, W, x0, y0, x1, y1, c) {
  const [r, g, b, a] = rgbaBytes(c >>> 0);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const o = (y * W + x) * 4;
    px[o] = r; px[o + 1] = g; px[o + 2] = b; px[o + 3] = a;
  }
}

// One state machine for both uses: the eager tracker (data false: flags
// only, to find exact boundaries) and the base (data true: images, records).
class Tracker {
  constructor(data) {
    this.data = data;
    this.res = new Map();          // id -> entry (insertion order = creation order)
    this.derived = new Set();      // ids holding GPU-derived content
    this.target = { rt: 0, ds: 0 };
    this.occlusion = false;
    this.state = { targets: null, viewport: null, raster: null, clip: null, bind: null, vs: null, ps: null };
  }
  _isDerived(e) {
    switch (e.kind) {
      case K.TEX2D: case K.CUBE: return e.derivedKeys.length > 0;
      case K.RT: return e.mode === 'derived';
      case K.DS: return !e.fresh && (e.zDerived || (e.stencil && e.sDerived));
      default: return false;
    }
  }
  _refresh(id) {
    const e = this.res.get(id);
    if (e && this._isDerived(e)) this.derived.add(id); else this.derived.delete(id);
  }
  _markDerived(id) {
    const e = this.res.get(id);
    if (!e) return;
    if (e.kind === K.RT) { e.mode = 'derived'; e.pixels = null; }
    else if (e.kind === K.DS) { e.fresh = false; e.zDerived = true; e.sDerived = true; }
    this._refresh(id);
  }
  _rtPixels(e) {
    if (e.mode === 'shadow') return e.pixels;
    const px = new Uint8Array(e.w * e.h * 4);
    if (e.mode === 'const') fillRect(px, e.w, 0, 0, e.w, e.h, e.rgba);
    e.mode = 'shadow'; e.pixels = px;
    return px;
  }
  apply(rec, chunk) {
    const f = rec.fields, data = this.data;
    switch (rec.op) {
      case OP.CREATE: {
        if (this.res.has(f.id)) this.derived.delete(f.id);
        const e = { kind: f.kind, fmt: f.fmt, levels: f.levels, w: f.width, h: f.height, size: f.size,
          create: data ? chunk : null, fill: null };
        if (f.kind === K.TEX2D || f.kind === K.CUBE) { e.derivedKeys = []; e.images = data ? new Map() : null; }
        else if (f.kind === K.VBUF || f.kind === K.IBUF) e.bytes = null;
        else if (f.kind === K.RT) { e.mode = 'created'; e.rgba = 0; e.pixels = null; }
        else if (f.kind === K.DS) {
          e.stencil = f.fmt === CONST.FMT_D24S8; e.fresh = true;
          e.z = 1; e.s = 0; e.zDerived = false; e.sDerived = false; e.rt = 0;
        }
        this.res.set(f.id, e);
        break;
      }
      case OP.RELEASE: {
        this.res.delete(f.id);
        this.derived.delete(f.id);
        if (this.target.rt === f.id || this.target.ds === f.id) {
          this.target = { rt: 0, ds: 0 };
          this.state.targets = null; this.state.viewport = null;
        }
        break;
      }
      case OP.SHADER: case OP.LAYOUT: case OP.SAMPLER: {
        const kind = rec.op === OP.SHADER ? K.SHADER : rec.op === OP.LAYOUT ? K.LAYOUT : K.SAMPLER;
        let e = this.res.get(f.id);
        if (!e) this.res.set(f.id, e = { kind, create: null, fill: null });
        if (data) e.fill = chunk;
        break;
      }
      case OP.UPLOAD: {
        const e = this.res.get(f.id);
        if (!e) break;
        if (e.kind === K.VBUF || e.kind === K.IBUF) {
          if (data) {
            if (!e.bytes) e.bytes = new Uint8Array(e.size);
            e.bytes.set(rec.arena(f.src, f.bytes), f.x);
          }
          break;
        }
        const [lw, lh] = e.kind === K.RT ? [e.w, e.h] : levelSize(e, f.level);
        const full = covers(f.x, f.y, f.w, f.h, lw, lh);
        let px = null;
        if (e.kind === K.RT) {
          if (e.mode === 'derived' && !full) break;
          if (e.mode === 'derived') { e.mode = 'created'; e.pixels = null; }
          px = data ? this._rtPixels(e) : null;
          if (!data) e.mode = 'shadow';
        } else {
          const key = `${f.face}:${f.level}`;
          const at = e.derivedKeys.indexOf(key);
          if (at >= 0 && !full) break;
          if (at >= 0) e.derivedKeys.splice(at, 1);
          if (data) {
            px = e.images.get(key);
            if (!px) e.images.set(key, px = new Uint8Array(lw * lh * 4));
          }
        }
        if (px) {
          const src = rec.arena(f.src, f.bytes);
          for (let row = 0; row < f.h; row++)
            px.set(src.subarray(row * f.pitch, row * f.pitch + f.w * 4), ((f.y + row) * lw + f.x) * 4);
        }
        this._refresh(f.id);
        break;
      }
      case OP.TARGETS: {
        this.target = { rt: f.color, ds: f.depth };
        if (data) { this.state.targets = chunk; this.state.viewport = null; }
        const ds = f.depth ? this.res.get(f.depth) : null;
        if (ds && ds.fresh) { ds.fresh = false; ds.z = 1; ds.s = 0; ds.zDerived = false; ds.sDerived = false; ds.rt = f.color; }
        break;
      }
      case OP.VIEWPORT: if (data) this.state.viewport = chunk; break;
      case OP.RASTER: if (data) this.state.raster = chunk; break;
      case OP.CLIP: if (data) this.state.clip = chunk; break;
      case OP.BIND:
        if (data) this.state.bind = GS.decodeBind(rec).map(b => [b.slot, b.texture, b.sampler]);
        break;
      case OP.CONSTS: {
        if (!data) break;
        const key = f.stage === CONST.STAGE_VS ? 'vs' : 'ps';
        const need = (f.first + f.count) * 4;
        let cur = this.state[key];
        if (!cur || cur.length < need) { const n = new Float32Array(need); if (cur) n.set(cur); this.state[key] = cur = n; }
        cur.set(GS.decodeConsts(rec), f.first * 4);
        break;
      }
      case OP.DRAW: case OP.DRAW_UP:
        this._markDerived(this.target.rt);
        if (this.target.ds) this._markDerived(this.target.ds);
        break;
      case OP.CLEAR: {
        const rt = this.res.get(this.target.rt), ds = this.target.ds ? this.res.get(this.target.ds) : null;
        if (!rt) break;
        const x0 = Math.max(0, f.left | 0), y0 = Math.max(0, f.top | 0);
        const x1 = Math.min(rt.w, f.right | 0), y1 = Math.min(rt.h, f.bottom | 0);
        const full = x0 === 0 && y0 === 0 && x1 === rt.w && y1 === rt.h;
        if ((f.mask & CONST.CLEAR_COLOR) && (f.colormask & FULL_MASK)) {
          if ((f.colormask & FULL_MASK) !== FULL_MASK) this._markDerived(this.target.rt);
          else if (full) { rt.mode = 'const'; rt.rgba = f.rgba >>> 0; rt.pixels = null; }
          else if (rt.mode !== 'derived' && x1 > x0 && y1 > y0) {
            if (data) fillRect(this._rtPixels(rt), rt.w, x0, y0, x1, y1, f.rgba);
            else rt.mode = 'shadow';
          }
          this._refresh(this.target.rt);
        }
        if (ds && (f.mask & (CONST.CLEAR_DEPTH | CONST.CLEAR_STENCIL))) {
          if (f.mask & CONST.CLEAR_DEPTH) { if (full) { ds.z = f.z; ds.zDerived = false; } else ds.zDerived = true; }
          if (f.mask & CONST.CLEAR_STENCIL) { if (full) { ds.s = f.stencil >>> 0; ds.sDerived = false; } else ds.sDerived = true; }
          ds.fresh = false; ds.rt = this.target.rt;
          this._refresh(this.target.ds);
        }
        break;
      }
      case OP.COPY: {
        const e = this.res.get(f.dst);
        if (!e) break;
        if (e.kind === K.RT) this._markDerived(f.dst);
        else {
          const key = `${(f.filter >>> 16) & 255}:${(f.filter >>> 8) & 255}`;
          if (!e.derivedKeys.includes(key)) e.derivedKeys.push(key);
          if (data) e.images.delete(key);
          this._refresh(f.dst);
        }
        break;
      }
      case OP.FENCE:
        if (f.kind === CONST.FENCEK_OCCLUSION_BEGIN) this.occlusion = true;
        else if (f.kind === CONST.FENCEK_OCCLUSION_END) this.occlusion = false;
        break;
      default: break; // READBACK PRESENT MARK: no executor state
    }
  }
  // The records that rebuild this (data) state on a fresh executor.
  keyframe(lost) {
    const out = [];
    for (const e of this.res.values()) { if (e.create) out.push(e.create); if (e.fill) out.push(e.fill); }
    const rts = [...this.res].filter(([, e]) => e.kind === K.RT);
    for (const [id, e] of this.res) {
      if (e.kind === K.TEX2D || e.kind === K.CUBE) {
        for (const [key, px] of e.images) {
          const [face, level] = key.split(':').map(Number);
          const [lw, lh] = levelSize(e, level);
          out.push(synth('UPLOAD', { id, level, face, x: 0, y: 0, w: lw, h: lh, pitch: lw * 4, src: 0, bytes: px.length }, null, px));
        }
        if (e.derivedKeys.length) lost.push(id);
      } else if ((e.kind === K.VBUF || e.kind === K.IBUF) && e.bytes) {
        const n = e.bytes.length;
        out.push(synth('UPLOAD', { id, x: 0, w: n, h: 1, pitch: n, src: 0, bytes: n }, null, e.bytes));
      } else if (e.kind === K.RT) {
        if (e.mode === 'const') {
          out.push(synth('TARGETS', { color: id, depth: 0 }));
          out.push(synth('CLEAR', { mask: CONST.CLEAR_COLOR, colormask: FULL_MASK, rgba: e.rgba, z: 1, right: e.w, bottom: e.h }));
        } else if (e.mode === 'shadow') {
          out.push(synth('UPLOAD', { id, w: e.w, h: e.h, pitch: e.w * 4, src: 0, bytes: e.pixels.length }, null, e.pixels));
        } else if (e.mode === 'derived') lost.push(id);
      } else if (e.kind === K.DS && !e.fresh) {
        const same = ([rid, r]) => r.w === e.w && r.h === e.h;
        const host = rts.find(([rid, r]) => rid === e.rt && same([rid, r])) || rts.find(same);
        if (!host) { lost.push(id); continue; }
        out.push(synth('TARGETS', { color: host[0], depth: id }));   // starts it at depth 1, stencil 0
        let mask = 0;
        if (!e.zDerived && e.z !== 1) mask |= CONST.CLEAR_DEPTH;
        if (e.stencil && !e.sDerived && e.s !== 0) mask |= CONST.CLEAR_STENCIL;
        if (mask) out.push(synth('CLEAR', { mask, z: e.z, stencil: e.s, right: e.w, bottom: e.h }));
        if (e.zDerived || (e.stencil && e.sDerived)) lost.push(id);
      }
    }
    const s = this.state;
    if (s.targets) { out.push(s.targets); if (s.viewport) out.push(s.viewport); }
    if (s.raster) out.push(s.raster);
    if (s.clip) out.push(s.clip);
    if (s.bind) {
      const live = s.bind.filter(([, t, smp]) => !t || (this.res.has(t) && this.res.has(smp)));
      const tail = new Uint8Array(live.length * 12), dv = new DataView(tail.buffer);
      live.forEach(([slot, t, smp], i) => { dv.setUint32(i * 12, slot, true); dv.setUint32(i * 12 + 4, t, true); dv.setUint32(i * 12 + 8, smp, true); });
      out.push(synth('BIND', { count: live.length }, tail));
    }
    for (const [key, stage] of [['vs', CONST.STAGE_VS], ['ps', CONST.STAGE_PS]]) {
      const v = s[key];
      if (v) out.push(synth('CONSTS', { stage, first: 0, count: v.length / 4 }, new Uint8Array(v.buffer, v.byteOffset, v.byteLength).slice()));
    }
    return out;
  }
}

// ── the journal ────────────────────────────────────────────────────────

const DEFAULT_CAP_BYTES = 64 << 20;
const DEFAULT_MAX_FRAMES = 8;

class GpsJournal {
  constructor(options = {}) {
    this.capBytes = options.capBytes || DEFAULT_CAP_BYTES;
    this.maxFrames = options.maxFrames || DEFAULT_MAX_FRAMES;
    this.base = new Tracker(true);
    this.live = new Tracker(false);
    this.tail = [];
    this.tailBytes = 0;
    this.exact = -1;            // latest tail index i: base before tail[i] has nothing GPU-derived
    this.presents = [];         // tail indices of PRESENT records
    this.rebases = 0;
    this.lossyRebases = 0;
  }
  observe(rec) {
    const chunk = chunkOf(rec);
    const i = this.tail.length;
    this.tail.push(chunk);
    this.tailBytes += chunk.length;
    const before = this.live.derived.size === 0 && !this.live.occlusion;
    if (before) this.exact = i;
    this.live.apply(rec, null);
    if (rec.op === OP.PRESENT) {
      this.presents.push(i);
      // A PRESENT changes nothing, so a boundary just before it is as exact as
      // one after it -- and keeps the PRESENT in the tail, so a restore
      // presents the same picture again.
      if (this.exact > 0) this._rebase(this.exact, false);
      else if (this.exact <= 0 && (this.tailBytes > this.capBytes || this.presents.length > this.maxFrames)) {
        const n = this.presents.length;
        const at = n >= 2 ? this.presents[n - 2] + 1 : i;
        if (at > 0) this._rebase(at, true);
      }
    } else if (this.tailBytes > 4 * this.capBytes && this.exact <= 0) {
      this._rebase(this.tail.length, true);  // no PRESENT for a long while
    }
  }
  _rebase(at, lossy) {
    const fold = this.tail.slice(0, at);
    let k = 0;
    for (const rec of records(fold)) this.base.apply(rec, fold[k++]);
    if (this.base.occlusion) throw new Error('gps-journal: keyframe inside an occlusion query');
    this.tail = this.tail.slice(at);
    this.tailBytes = this.tail.reduce((t, c) => t + c.length, 0);
    this.presents = this.presents.filter(p => p >= at).map(p => p - at);
    this.exact = this.exact >= at ? this.exact - at : -1;
    this.rebases++;
    if (lossy) this.lossyRebases++;
  }
  // Ids whose content a restore cannot reproduce (GPU-derived at the base).
  lostIds() { const lost = []; this.base.keyframe(lost); return lost; }
  // Rebuild the state on a fresh executor (not this journal's own).
  replayInto(executor) {
    const lost = [];
    const chunks = this.base.keyframe(lost).concat(this.tail);
    let n = 0;
    for (const rec of records(chunks)) {
      for (const ref of rec.refs) rec.arena(ref.pos, ref.len);
      executor.execute(rec);
      n++;
    }
    return { records: n, lost };
  }
}

// The executor the bridge drives: the journal sees each record first.
function journaled(executor, journal) {
  return {
    inner: executor,
    journal,
    execute(rec) { this.journal.observe(rec); return executor.execute(rec); },
    caps: executor.caps ? () => executor.caps() : undefined,
    stats: executor.stats ? () => executor.stats() : undefined,
    close() { if (executor.close) executor.close(); },
  };
}

if (typeof module !== 'undefined' && module.exports) module.exports = { GpsJournal, Tracker, journaled, synth, chunkOf, records };
else self.GpsJournal = { GpsJournal, Tracker, journaled, synth, chunkOf, records };
