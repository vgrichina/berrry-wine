'use strict';
// tl;dr: the snapshot GPU journal (lib/snapshot/gps-journal.js) rebuilds an
// executor exactly. A small CPU model executor gives every record a content
// effect (textures, buffers, target pixels and depth, binds, constants; a
// draw folds all of them into the target). A stream runs through a journaled
// model; a fresh model fed keyframe + tail -- also after a codec round trip
// -- must end in the same state. Frames that open with a full CLEAR keep the
// keyframe exact (no lossy rebase, tail about one frame); frames that never
// clear force a lossy rebase that names the targets it cannot reproduce.
const assert = require('assert');
const GS = require('../lib/gpu-stream');
const codec = require('../lib/snapshot/codec');
const { GpsJournal, Tracker, journaled } = require('../lib/snapshot/gps-journal');
const { makeProducer } = require('./gpu-stream-fixture');

const { OP, CONST } = GS;
const fnv = (h, bytes) => GS.fnv1a(h, bytes);
const u8 = a => new Uint8Array(a.buffer, a.byteOffset, a.byteLength);

class Model {
  constructor() { this.res = new Map(); this.target = null; this.binds = []; this.vs = new Float32Array(64); this.ps = new Float32Array(64); this.presented = 0; }
  execute(rec) {
    const f = rec.fields;
    switch (rec.op) {
      case OP.CREATE: {
        const e = { kind: f.kind, w: f.width, h: f.height };
        if (f.kind === CONST.KIND_TEX2D || f.kind === CONST.KIND_RT) e.px = new Uint8Array(f.width * f.height * 4);
        else if (f.kind === CONST.KIND_VBUF) e.px = new Uint8Array(f.size);
        else if (f.kind === CONST.KIND_DS) { e.z = new Float32Array(f.width * f.height); e.fresh = true; }
        this.res.set(f.id, e); break;
      }
      case OP.RELEASE: this.res.delete(f.id); break;
      case OP.SAMPLER: this.res.set(f.id, { kind: CONST.KIND_SAMPLER, fields: JSON.stringify(f) }); break;
      case OP.UPLOAD: {
        const e = this.res.get(f.id), src = rec.arena(f.src, f.bytes);
        if (e.kind === CONST.KIND_VBUF) { e.px.set(src, f.x); break; }
        for (let r = 0; r < f.h; r++) e.px.set(src.subarray(r * f.pitch, r * f.pitch + f.w * 4), ((f.y + r) * e.w + f.x) * 4);
        break;
      }
      case OP.TARGETS: {
        this.target = { rt: f.color, ds: f.depth };
        const ds = this.res.get(f.depth);
        if (ds && ds.fresh) { ds.z.fill(1); ds.fresh = false; }
        break;
      }
      case OP.BIND: this.binds = GS.decodeBind(rec).map(b => [b.slot, b.texture, b.sampler]); break;
      case OP.CONSTS: (f.stage === CONST.STAGE_VS ? this.vs : this.ps).set(GS.decodeConsts(rec), f.first * 4); break;
      case OP.CLEAR: {
        const rt = this.res.get(this.target.rt), ds = this.res.get(this.target.ds);
        const c = f.rgba >>> 0, rgba = [c & 255, (c >>> 8) & 255, (c >>> 16) & 255, c >>> 24];
        for (let y = Math.max(0, f.top); y < Math.min(rt.h, f.bottom); y++) for (let x = Math.max(0, f.left); x < Math.min(rt.w, f.right); x++) {
          if (f.mask & CONST.CLEAR_COLOR) for (let k = 0; k < 4; k++) if (f.colormask & (1 << k)) rt.px[(y * rt.w + x) * 4 + k] = rgba[k];
          if ((f.mask & CONST.CLEAR_DEPTH) && ds) ds.z[y * rt.w + x] = f.z;
        }
        break;
      }
      case OP.DRAW_UP: {
        let h = fnv(0x811c9dc5, rec.arena(f.voff, f.vcount * f.stride));
        for (const [, t] of this.binds) if (t && this.res.get(t)) h = fnv(h, this.res.get(t).px);
        h = fnv(h, u8(this.ps));
        const rt = this.res.get(this.target.rt), ds = this.res.get(this.target.ds);
        for (let i = 0; i < rt.px.length; i++) rt.px[i] = (rt.px[i] * 31 + (h >>> (i & 24))) & 255;
        if (ds) for (let i = 0; i < ds.z.length; i++) ds.z[i] *= 0.5;
        break;
      }
      case OP.PRESENT: this.presented = fnv(0x811c9dc5, this.res.get(f.rt).px); break;
      default: break;
    }
  }
  hash() {
    let h = 0x811c9dc5;
    for (const id of [...this.res.keys()].sort((a, b) => a - b)) {
      const e = this.res.get(id);
      h = fnv(h, new Uint8Array([id, e.kind]));
      if (e.px) h = fnv(h, e.px);
      if (e.z) h = fnv(h, u8(e.z));
    }
    h = fnv(h, Buffer.from(JSON.stringify([this.target, this.binds, this.presented])));
    return fnv(fnv(h, u8(this.vs)), u8(this.ps)) >>> 0;
  }
}

function stream({ clearEveryFrame, frames, journalOptions }) {
  const p = makeProducer({ ringBytes: 1 << 14, arenaBytes: 1 << 14, memBytes: 1 << 16 });
  const model = new Model(), journal = new GpsJournal(journalOptions);
  const ex = journaled(model, journal);
  const arena = bytes => { const pos = p.arenaAlloc(bytes.length); p.arenaView(pos, bytes.length).set(bytes); return pos; };
  const upload = (id, x, y, w, h, seed) => {
    const px = new Uint8Array(w * h * 4).map((_, i) => (i * 7 + seed) & 255);
    p.emit('UPLOAD', { id, x, y, w, h, pitch: w * 4, src: arena(px), bytes: px.length });
  };
  const drain = () => GS.drain([p.ring()], ex);
  p.emit('CREATE', { id: 10, kind: CONST.KIND_TEX2D, fmt: CONST.FMT_A8B8G8R8, levels: 1, width: 8, height: 8 });
  upload(10, 0, 0, 8, 8, 1);
  p.emit('CREATE', { id: 11, kind: CONST.KIND_VBUF, size: 64 });
  const vb = new Uint8Array(64).map((_, i) => i);
  p.emit('UPLOAD', { id: 11, x: 0, w: 64, h: 1, pitch: 64, src: arena(vb), bytes: 64 });
  p.emit('CREATE', { id: 20, kind: CONST.KIND_RT, fmt: CONST.FMT_A8B8G8R8, levels: 1, width: 8, height: 8 });
  p.emit('CREATE', { id: 21, kind: CONST.KIND_DS, fmt: CONST.FMT_D24S8, levels: 1, width: 8, height: 8 });
  p.emit('SAMPLER', { id: 30, address_u: 1, address_v: 1, min: 1, mag: 1 });
  p.emit('TARGETS', { color: 20, depth: 21 });
  p.emit('CLEAR', { mask: CONST.CLEAR_COLOR | CONST.CLEAR_DEPTH, colormask: 15, rgba: 0x11223344, z: 1, right: 8, bottom: 8 });
  drain();
  for (let fr = 0; fr < frames; fr++) {
    p.emit('TARGETS', { color: 20, depth: 21 });
    p.emit('VIEWPORT', { x: 0, y: 0, w: 8, h: 8, zmin: 0, zmax: 1 });
    if (clearEveryFrame) p.emit('CLEAR', { mask: CONST.CLEAR_COLOR | CONST.CLEAR_DEPTH | CONST.CLEAR_STENCIL, colormask: 15, rgba: 0x01020304 * (fr + 1), z: 1, right: 8, bottom: 8 });
    upload(10, fr % 4, 1, 3, 2, fr);
    const tail = new Uint8Array(12); new DataView(tail.buffer).setUint32(4, 10, true); new DataView(tail.buffer).setUint32(8, 30, true);
    p.emit('BIND', { count: 1 }, tail);
    const consts = new Uint8Array(new Float32Array([fr, 1, 2, 3]).buffer);
    p.emit('CONSTS', { stage: CONST.STAGE_PS, first: fr % 3, count: 1 }, consts);
    const verts = new Uint8Array(48).map((_, i) => i + fr);
    p.emit('DRAW_UP', { prim: CONST.PRIM_TRIANGLELIST, voff: arena(verts), stride: 16, count: 3, vcount: 3 });
    upload(10, 0, fr % 8, 8, 1, fr + 50);    // a re-upload after a draw that sampled the old texels
    p.emit('DRAW_UP', { prim: CONST.PRIM_TRIANGLELIST, voff: arena(verts), stride: 16, count: 3, vcount: 3 });
    p.emit('PRESENT', { rt: 20, x: 0, y: 0, w: 8, h: 8, stamp: fr });
    drain();
  }
  return { model, journal };
}

// A restore rebuilds from saved guest bytes only: it must never ask the GPU
// for pixels, not even for content it has to give up (the lossy case loses
// it and names it rather than reading it back).
function restoreInto(journal) {
  const m = new Model();
  const ops = [];
  const r = journal.replayInto({ execute(rec) { ops.push(rec.op); m.execute(rec); } });
  assert.ok(!ops.includes(OP.READBACK), 'restore issues no READBACK');
  return { model: m, lost: r.lost };
}

// Exact: every frame opens with a full clear.
{
  const { model, journal } = stream({ clearEveryFrame: true, frames: 12 });
  assert.strictEqual(journal.lossyRebases, 0, 'full clears give exact keyframes');
  assert.ok(journal.rebases >= 10, `rebased each frame (${journal.rebases})`);
  assert.ok(journal.tail.length <= 12, `tail is about one frame (${journal.tail.length} records)`);
  const back = restoreInto(journal);
  assert.deepStrictEqual(back.lost, []);
  assert.strictEqual(back.model.hash(), model.hash(), 'keyframe + tail rebuilds the executor state');
  // Through the snapshot codec, as the gps part saves it.
  const opts = { classes: { GpsJournal, Tracker } };
  const { json, blobs } = codec.encode(journal, opts);
  const copy = codec.decode(json, blobs, opts);
  assert.strictEqual(codec.digest(copy, opts), codec.digest(journal, opts));
  assert.strictEqual(restoreInto(copy).model.hash(), model.hash(), 'decoded journal rebuilds the same state');
}

// Never cleared: a small cap forces lossy keyframes, which name the target
// and depth buffer whose content they cannot reproduce.
{
  const { model, journal } = stream({ clearEveryFrame: false, frames: 12, journalOptions: { capBytes: 1, maxFrames: 2 } });
  assert.ok(journal.lossyRebases > 0, 'no full clear: lossy rebases');
  assert.ok(journal.tail.length < 40, `tail bounded (${journal.tail.length})`);
  const back = restoreInto(journal);
  assert.deepStrictEqual(back.lost.sort((a, b) => a - b), [20, 21], 'lost content is named');
  // The textures, buffers, binds and constants are still exact.
  for (const id of [10, 11]) assert.deepStrictEqual(back.model.res.get(id).px, model.res.get(id).px, `resource ${id}`);
  assert.deepStrictEqual(back.model.ps, model.ps);
}

// Without a cap the never-cleared stream keeps its whole history: exact.
{
  const { model, journal } = stream({ clearEveryFrame: false, frames: 6, journalOptions: { capBytes: 1 << 30, maxFrames: 1000 } });
  assert.strictEqual(journal.lossyRebases, 0);
  assert.strictEqual(restoreInto(journal).model.hash(), model.hash());
}

console.log('test-snapshot-gps-journal: ok');
