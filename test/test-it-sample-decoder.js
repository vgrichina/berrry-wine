'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const decoder = require('../lib/it-sample-decoder');

// Authored LSB-first literal streams, NOT output of a compressor. The token
// descriptions below are independently hand-computed from the IT width rules.
// Expected PCM is literal single-delta signed8. No retained/game files needed.
const vectors = [
  {name: 'zeros', bytes: [4, 0, 0, 0, 0, 0], pcm: [0, 0, 0]},
  // Width9 deltas 1,2,-1,-128,127,1 (distinguishes IT215 double delta).
  {name: 'signed steps', bytes: [7, 0, 1, 4, 252, 3, 244, 39, 0], pcm: [1, 3, 2, -126, 1, 2]},
  {name: 'signed wrap', bytes: [6, 0, 127, 2, 252, 3, 4, 8], pcm: [127, -128, 127, -1, 127]},
  // 9->1:256/9. Ascend 1..6 with each mode-A marker plus selector
  // 0,1,2,3,4,5 /3; emit +1,-1; +3,-3; +7,-7; +15,-15; +31,-31.
  // Width7 emits 59,68(-60), marker66->8; width8 emits123,132(-124),
  // marker131->9; width9 emits128(-128). Width1 emits0 before ascending.
  {name: 'all widths', bytes: [18, 0, 0, 69, 155, 149, 186, 196, 189, 8,
    249, 133, 96, 119, 68, 225, 30, 225, 32, 32],
    pcm: [0, 1, 0, 3, 0, 7, 0, 15, 0, 31, 0, 59, -1, 122, -2, 126]},
  // 262/9 ->7; 67/7 ->9; 1/9; 263/9 ->8; 124/8 ->1;
  // marker1/1 + selector7/3 ->9; 255/9.
  {name: 'mode B both directions', bytes: [7, 0, 6, 135, 1, 14, 242, 253, 63], pcm: [1, 0]},
  {name: 'tail', bytes: [5, 0, 5, 254, 9, 0, 170], pcm: [5, 4, 6]},
];

function resetFixture() {
  // First block: delta1/9, marker256/9 ->1, then 32767 zero bits.
  // 32785 bits =>4099 bytes. Second block must restart width9 AND delta0.
  const b = new Uint8Array(4105);
  b.set([3, 16, 1, 0, 2]); b.set([2, 0, 5, 0], 4101);
  return b;
}
function moduleFixture() {
  // Two IMPS headers, first compressed/looped and second empty.
  const b = new Uint8Array(366), v = new DataView(b.buffer);
  b.set(Buffer.from('IMPM')); v.setUint16(36, 2, true);
  v.setUint16(40, 0x216, true); v.setUint16(42, 0x214, true);
  v.setUint32(192, 200, true); v.setUint32(196, 280, true);
  for (const p of [200, 280]) b.set(Buffer.from('IMPS'), p);
  b[218] = 89; b[246] = 1; b[217] = 64; b[219] = 32; b[247] = 160;
  v.setUint32(248, 3, true); v.setUint32(252, 1, true); v.setUint32(256, 3, true);
  v.setUint32(260, 8363, true); v.setUint32(272, 360, true);
  v.setUint32(352, 366, true); v.setUint32(340, 8363, true);
  b.set([4, 0, 5, 254, 9, 0], 360);
  return b;
}

function suite(d) {
  const bad = (fn, code) => assert.throws(fn, e => e.name === 'ITSampleError' && e.code === code);
  const decode = (b, n, opts) => d.decodeIT214(Uint8Array.from(b), n, opts);
  for (const f of vectors) {
    const r = decode(f.bytes, f.pcm.length);
    assert.deepEqual(Array.from(r.pcm), f.pcm, f.name);
    assert.equal(r.frames, f.pcm.length); assert.equal(r.endOffset, f.bytes.length);
    assert.equal(r.blocks.length, 1); assert.equal(r.bytesRead, f.bytes.length);
    assert.ok(r.pcm instanceof Int8Array);
  }
  const tail = vectors.at(-1);
  assert.deepEqual(Array.from(decode(tail.bytes, 2).pcm), [5, 4]);
  assert.equal(decode(tail.bytes, 2).endOffset, 7);
  // Remaining padding bits and bytes belong to this block, not another sample.
  const sliced = Uint8Array.from([99, ...tail.bytes, 88]).subarray(1, 8);
  assert.equal(d.decodeIT214(sliced, 3).endOffset, 7);
  const offset = d.decodeIT214(Uint8Array.from([99, ...tail.bytes, 88]), 3, {offset: 1, endOffset: 8});
  assert.equal(offset.endOffset, 8); assert.deepEqual(Array.from(offset.pcm), [5, 4, 6]);
  const reset = d.decodeIT214(resetFixture(), 32769);
  assert.equal(reset.pcm.length, 32769);
  assert.ok(reset.pcm.subarray(0, 32768).every(x => x === 1));
  assert.equal(reset.pcm[32768], 5); assert.equal(reset.blocks.length, 2);
  assert.equal(reset.blocks[0].bitsRead, 32785); assert.equal(reset.blocks[1].bitsRead, 9);
  assert.equal(reset.endOffset, 4105);
  bad(() => d.decodeIT214(resetFixture().subarray(0, 4104), 32769), 'TRUNCATED');
  assert.equal(decode([], 0).endOffset, 0);
  assert.equal(decode([255], 0).pcm.length, 0);
  bad(() => decode([], 1), 'TRUNCATED');
  bad(() => decode([1], 1), 'TRUNCATED');
  bad(() => decode([0, 0], 1), 'INVALID');
  bad(() => decode([2, 0, 0], 1), 'TRUNCATED');
  bad(() => decode([1, 0, 0, 0, 0], 1), 'TRUNCATED'); // cannot borrow next byte
  bad(() => decode([2, 0, 255, 1], 1), 'INVALID'); // width256
  bad(() => decode([2, 0, 9, 1], 1), 'INVALID'); // width10
  // Width6 control32 at bit9 leaves only one bit, not the three-bit selector.
  bad(() => decode([2, 0, 5, 65], 1), 'TRUNCATED');
  for (let i = 0; i < vectors[1].bytes.length; i++)
    bad(() => decode(vectors[1].bytes.slice(0, i), 6), 'TRUNCATED');
  bad(() => decode(vectors[1].bytes, 7), 'TRUNCATED');
  bad(() => decode(vectors[1].bytes, 6, {endOffset: 8}), 'TRUNCATED');
  bad(() => decode([], 0, {endOffset: 1}), 'TRUNCATED');
  bad(() => decode([], 0, {offset: 1}), 'TRUNCATED');
  for (const n of [-1, NaN, 1.5, Infinity, Number.MAX_SAFE_INTEGER + 1])
    bad(() => decode([], n), 'INVALID');
  bad(() => decode([], 0xffffffff), 'LIMIT');
  bad(() => decode(vectors[1].bytes, 6, {maxFrames: 5}), 'LIMIT');
  bad(() => decode(vectors[1].bytes, 6, {maxInputBytes: 8}), 'LIMIT');
  bad(() => decode(vectors[1].bytes, 6, {maxWork: 69}), 'LIMIT');
  assert.equal(decode(vectors[1].bytes, 6, {maxWork: 70}).work, 70);
  // A control-only payload exhausts work without ever producing a frame.
  bad(() => decode([2, 0, 8, 1], 1, {maxWork: 24}), 'LIMIT');
  bad(() => decode([], 0, {maxFrames: d.LIMITS.maxFrames + 1}), 'LIMIT');
  bad(() => d.decodeIT214([], 0), 'INVALID');
  bad(() => d.decodeIT214(new Uint8Array(new SharedArrayBuffer(2)), 1), 'UNSUPPORTED');

  const load = (b, opts) => d.loadITSampleTable(b, opts);
  const mod = moduleFixture(), m = load(mod), s = m.samples[0], empty = m.samples[1];
  assert.deepEqual(Array.from(s.pcm), [5, 4, 6]); assert.equal(m.totalFrames, 3);
  assert.deepEqual(JSON.parse(JSON.stringify(s.loop)), {enabled: true, pingPong: true, start: 1, end: 3});
  assert.equal(s.c5Speed, 8363); assert.equal(s.flags, 89); assert.equal(s.conversion, 1);
  assert.equal(s.defaultPan, 160); assert.equal(s.globalVolume, 64); assert.equal(s.defaultVolume, 32);
  assert.equal(s.endOffset, mod.length); assert.equal(empty.pcm.length, 0); assert.equal(empty.present, false);
  assert.equal(empty.dataOffset, 366); assert.equal(empty.rawHeader.length, 80);
  assert.equal(s.rawHeader[18], 89); mod[218] = 0; assert.equal(s.rawHeader[18], 89);
  const edit = (fn, opts) => {const b = moduleFixture(); fn(b, new DataView(b.buffer)); return load(b, opts);};
  edit(b => {b[218] &= ~16;}); // ping-pong bit retained even while disabled
  const disabled = edit((b, v) => {b[218] &= ~16; v.setUint32(252, 99, true);});
  assert.equal(disabled.samples[0].loop.start, 99); assert.equal(disabled.samples[0].loop.pingPong, true);
  const sustain = edit((b, v) => {b[218] |= 32 | 128; v.setUint32(264, 0, true); v.setUint32(268, 2, true);
    b.set([1, 2, 3, 4], 276);});
  assert.deepEqual(JSON.parse(JSON.stringify(sustain.samples[0].sustainLoop)),
    {enabled: true, pingPong: true, start: 0, end: 2});
  assert.deepEqual(JSON.parse(JSON.stringify(sustain.samples[0].vibrato)), {speed: 1, depth: 2, rate: 3, waveform: 4});
  for (const flags of [11, 13, 3, 5]) bad(() => edit(b => {b[218] = flags;}), 'UNSUPPORTED');
  for (const conversion of [0, 3, 5, 9, 255])
    bad(() => edit(b => {b[246] = conversion;}), 'UNSUPPORTED');
  // cmwt215 + conversion1 remains IT214; conversion5 selects IT215 and errors.
  assert.equal(edit((b, v) => v.setUint16(42, 0x215, true)).totalFrames, 3);
  bad(() => edit((b, v) => {v.setUint16(42, 0x215, true); b[246] = 5;}), 'UNSUPPORTED');
  bad(() => edit((b, v) => v.setUint16(42, 0x213, true)), 'UNSUPPORTED');
  bad(() => edit((b, v) => v.setUint32(252, 3, true)), 'INVALID');
  bad(() => edit((b, v) => v.setUint32(256, 4, true)), 'INVALID');
  bad(() => edit(b => {b[218] = 8;}), 'INVALID');
  bad(() => edit((b, v) => {v.setUint32(248, 0xffffffff, true); b[218] = 9;}), 'LIMIT');
  bad(() => edit((b, v) => v.setUint32(272, 0xffffffff, true)), 'TRUNCATED');
  bad(() => edit((b, v) => v.setUint32(272, 201, true)), 'INVALID');
  bad(() => edit((b, v) => v.setUint32(192, 0, true)), 'INVALID');
  bad(() => edit((b, v) => v.setUint32(196, 200, true)), 'INVALID');
  bad(() => edit((b, v) => v.setUint32(192, 330, true)), 'TRUNCATED');
  bad(() => edit((b, v) => v.setUint32(196, 240, true)), 'INVALID');
  bad(() => edit((b, v) => v.setUint16(36, 257, true)), 'LIMIT');
  bad(() => edit((b, v) => v.setUint16(38, 65535, true)), 'LIMIT');
  bad(() => edit((b, v) => v.setUint16(32, 257, true)), 'LIMIT');
  bad(() => load(moduleFixture(), {maxSamples: 1}), 'LIMIT');
  bad(() => load(moduleFixture(), {maxTotalFrames: 2}), 'LIMIT');
  bad(() => load(moduleFixture(), {maxWork: 360}), 'LIMIT');
  // Force a second populated sample sharing data: aggregate allocation/work
  // must still include both outputs, rather than resetting budgets per sample.
  const two = moduleFixture(); two.set(two.slice(200, 280), 280);
  assert.equal(load(two).totalFrames, 6);
  bad(() => load(two, {maxTotalFrames: 5}), 'LIMIT');
  bad(() => load(two, {maxWork: load(two).work - 1}), 'LIMIT');
  // A second stream pointer is a hard payload boundary, even if the remaining
  // module bytes could otherwise satisfy the first stream's declared length.
  const adjacent = moduleFixture(); adjacent.set(adjacent.slice(200, 280), 280);
  new DataView(adjacent.buffer).setUint32(352, 364, true);
  bad(() => load(adjacent), 'TRUNCATED');
  bad(() => edit((b, v) => {v.setUint16(46, 1, true); v.setUint16(54, 2, true);
    v.setUint32(56, 364, true);}), 'TRUNCATED');
  bad(() => edit((b, v) => {v.setUint16(46, 1, true); v.setUint16(54, 3, true);
    v.setUint32(56, 364, true);}), 'TRUNCATED');
  bad(() => edit((b, v) => {v.setUint16(46, 1, true); v.setUint16(54, 3, true);
    v.setUint32(56, 280, true);}), 'INVALID');
  // Minimal pointer-only patterns/instruments exercise table bounds without
  // requiring this sample stage to interpret their contents.
  const structures = new Uint8Array(766), sv = new DataView(structures.buffer);
  structures.set(Buffer.from('IMPM')); sv.setUint16(34, 1, true); sv.setUint16(38, 1, true);
  sv.setUint16(42, 0x214, true); sv.setUint32(192, 200, true); sv.setUint32(196, 754, true);
  sv.setUint16(754, 4, true);
  assert.equal(load(structures).totalFrames, 0);
  sv.setUint16(754, 5, true); bad(() => load(structures), 'TRUNCATED');
  sv.setUint32(196, 0, true); assert.equal(load(structures).patternOffsets[0], 0);
  sv.setUint32(192, 0, true); assert.equal(load(structures).instrumentOffsets[0], 0);
  const short = moduleFixture().subarray(0, 364);
  bad(() => load(short), 'TRUNCATED');
  bad(() => load(new Uint8Array(191)), 'TRUNCATED');
  bad(() => load(new Uint8Array(192)), 'INVALID');
  bad(() => d.parseSampleHeader(new Uint8Array(79)), 'TRUNCATED');
  bad(() => d.parseSampleHeader(new Uint8Array(80)), 'INVALID');
  assert.equal(d.parseSampleHeader(moduleFixture(), 200).length, 3);
  const noSamples = new Uint8Array(192); noSamples.set(Buffer.from('IMPM'));
  new DataView(noSamples.buffer).setUint16(42, 0x214, true);
  assert.equal(load(noSamples).samples.length, 0);
  return true;
}

function main() {
  suite(decoder);
  const source = fs.readFileSync(require.resolve('../lib/it-sample-decoder'), 'utf8');
  // Execute the same suite through the browser UMD export.
  const context = {Uint8Array, Int8Array, SharedArrayBuffer, DataView, Object, Number};
  vm.runInNewContext(source, context); suite(context.ITSampleDecoder);
  // Real decoder corruptions must make the very same literal-vector suite red.
  const mutations = [
    ['absent decoder', 'return Object.freeze({decodeIT214,', 'return Object.freeze({decodeIT214: undefined,'],
    ['zero PCM', 'pcm[written++] = delta;', 'pcm[written++] = 0;'],
    ['double delta', 'pcm[written++] = delta;', 'pcm[written] = delta + (written ? pcm[written - 1] : 0); written++;'],
    ['width control', 'next = (value & 255) + 1;', 'next = (value & 255) + 2;'],
    ['block reset', 'let bit = 0, width = 9, delta = 0;', 'let bit = 0, width = 9, delta = written ? pcm[written - 1] : 0;'],
    ['block size off by one', 'written + 0x8000', 'written + 0x7fff'],
    ['frame count off by one', 'while (written < target)', 'while (written + 1 < target)'],
    ['payload end', 'pos = payloadEnd;', 'pos = payloadEnd - 1;'],
    ['drop pingpong', 'pingPong: !!(flags & 64)', 'pingPong: false'],
  ];
  for (const [name, before, after] of mutations) {
    assert.ok(source.includes(before), 'mutation anchor ' + name);
    const c = {Uint8Array, Int8Array, SharedArrayBuffer, DataView, Object, Number};
    vm.runInNewContext(source.replace(before, after), c);
    assert.throws(() => suite(c.ITSampleDecoder), undefined, 'negative control ' + name);
    console.log('RED expected: ' + name);
  }
  console.log('PASS IT214 literal vectors, bounds, sample table, browser UMD and 9 negative controls');
}
if (require.main === module) main();
module.exports = {suite, vectors, resetFixture, moduleFixture};
