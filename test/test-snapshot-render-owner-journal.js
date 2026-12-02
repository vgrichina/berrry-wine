'use strict';
// test-snapshot-render-owner-journal.js -- the CLI render owner's GPU journal.
//
//   tl;dr
//   --d3dim-render-owner runs the GPU stream executor in a Node Worker over
//   that Worker's own memory, so a snapshot cannot read its device. With the
//   journal on (a snapshot session), the owner hands back its GpsJournal
//   ({op:'journal'}) and a fresh owner replays it ({op:'replay'}). Checks:
//   the replayed device reads back the same pixels and presents the same
//   frame as the original; replayed PRESENTs post no frames; an owner
//   without the journal refuses; the codec round-trips the journal.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const GS = require('../lib/gpu-stream');
const { makeProducer, packLayout } = require('./gpu-stream-fixture');
const { bootRenderHarness } = require('./render-helper');
const { NodeRenderOwner } = require('../lib/gpu-stream-node-owner');
const { irShader } = require('./gpu-stream-webgl-scenario');
const codec = require('../lib/snapshot/codec');
const { GpsJournal, Tracker } = require('../lib/snapshot/gps-journal');
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

function producer() {
  const p = makeProducer({ ringBytes: 65536, arenaBytes: 65536, memBytes: 1 << 20 });
  return { p, emit: (...args) => p.emit(...args) };
}
function scene({ p, emit }) {
  emit('CREATE', { id: 1, kind: GS.KIND.RT, fmt: GS.FMT.A8B8G8R8, levels: 1, width: 64, height: 64 });
  emit('CREATE', { id: 2, kind: GS.KIND.DS, fmt: GS.FMT.D16, levels: 1, width: 64, height: 64 });
  emit('TARGETS', { color: 1, depth: 2 });
  const elems = [[9, 0, 0], [10, 0, 16], [5, 0, 32], [5, 1, 48]].map(([usage, index, offset]) =>
    packLayout('GpsLayoutElem', { slot: 0, type: 3, usage, index, offset }));
  emit('LAYOUT', { id: 3, count: 4, stride: 64 }, Buffer.concat(elems));
  const ps = irShader([[1, 0x800f0000, 0x90e40000]]);
  emit('SHADER', { id: 4, stage: 1, ir_bytes: ps.length }, ps);
  emit('RASTER', { zfunc: 8, cull: 1, blend: 1, src_rgb: 2, dst_rgb: 1,
    src_alpha: 2, dst_alpha: 1, blend_op: 1, blend_op_alpha: 1, linear: 1,
    alpha_func: 8, colormask: 15, fill: 3, scissor_right: 64, scissor_bottom: 64 });
  const tri = (pts, rgba) => {
    const verts = new Float32Array(pts.flatMap(([x, y]) => [x - .5, y - .5, .5, 1, ...rgba, 0, 0, 1, 1, 0, 0, 0, 1]));
    const pos = p.arenaAlloc(verts.byteLength);
    p.arenaView(pos, verts.byteLength).set(new Uint8Array(verts.buffer));
    emit('DRAW_UP', { prim: 4, ps: 4, layout: 3, voff: pos, stride: 64, count: 3, vcount: 3 });
  };
  tri([[0, 0], [64, 0], [0, 64]], [0, 1, 0, 1]);
  emit('PRESENT', { rt: 1, w: 64, h: 64, surface: 1 });
  tri([[64, 0], [64, 64], [0, 64]], [1, 0, 0, 1]);   // after the PRESENT: the journal tail
}
// Read pixels (2,2) and (60,60) of RT 1 and present it again.
function probe(owner, { p, emit }, frames) {
  const dst = p.arenaAlloc(16), dst2 = p.arenaAlloc(16);
  emit('READBACK', { rt: 1, fmt: GS.FMT.A8B8G8R8, x: 2, y: 2, w: 1, h: 1, pitch: 4, dst, slot: 0 });
  emit('READBACK', { rt: 1, fmt: GS.FMT.A8B8G8R8, x: 60, y: 60, w: 1, h: 1, pitch: 4, dst: dst2, slot: 0 });
  emit('PRESENT', { rt: 1, w: 64, h: 64, surface: 1 });
  owner.kick(p.header, 1);
  return { a: Array.from(p.arenaView(dst, 4)), b: Array.from(p.arenaView(dst2, 4)), frame: hash(frames.at(-1).pixels) };
}

(async () => {
  const h = await bootRenderHarness({ fonts: 'none' });
  const JC = { classes: { GpsJournal, Tracker } };

  const one = producer(), framesA = [];
  const a = new NodeRenderOwner({ module: h.module, memory: one.p.buffer, onFrame: f => framesA.push(f), journal: true });
  const two = producer(), framesB = [];
  const b = new NodeRenderOwner({ module: h.module, memory: two.p.buffer, onFrame: f => framesB.push(f), journal: true });
  const plain = new NodeRenderOwner({ module: h.module, memory: two.p.buffer, onFrame() {} });
  try {
    assert.equal(a.journaled, true);
    scene(one);
    a.kick(one.p.header, 0);              // asynchronous: the journal request queues behind it
    const enc = await a.journal();
    assert.equal(framesA.length, 1, 'the PRESENT before the request was delivered by the time it answers');
    const saved = codec.decode(enc.json, enc.blobs, JC);
    assert.ok(saved instanceof GpsJournal);
    assert.ok(saved.tail.length > 0, 'records since the keyframe are in the tail');
    // Through the snapshot codec and back (what the gps part stores).
    const again = codec.encode(saved, JC);
    assert.equal(codec.digestEncoded(again), codec.digestEncoded(codec.encode(codec.decode(again.json, again.blobs, JC), JC)));

    await b.replay(again);
    assert.equal(framesB.length, 0, 'replayed PRESENTs post no frames');
    const want = probe(a, one, framesA), got = probe(b, two, framesB);
    assert.deepEqual(want.a, [0, 255, 0, 255]);
    assert.deepEqual(want.b, [255, 0, 0, 255]);
    assert.deepEqual(got, want, 'the replayed owner reads back and presents what the original does');
    // A replayed owner keeps journaling: a second save still describes it.
    const enc2 = await b.journal();
    assert.ok(codec.decode(enc2.json, enc2.blobs, JC).tail.length >= saved.tail.length);

    await assert.rejects(plain.journal(), /no snapshot journal/);
  } finally { await a.close(); await b.close(); await plain.close(); }
  console.log('test-snapshot-render-owner-journal: ok');
})().catch(error => { console.error(error); process.exit(1); });
