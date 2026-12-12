'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const decoder = require('../lib/it-instrument-decoder');
const plain = x => JSON.parse(JSON.stringify(x, (_, v) => v instanceof Uint8Array ? [...v] : v));

function instrumentFixture() {
  const b = new Uint8Array(554);
  b.set([73, 77, 80, 73, 65, 46, 73, 84, 73, 0, 88, 255, 0, 0, 0, 0]);
  // All modern fields, with signed PPS and disabled default pan. Version,
  // NoS and reserved bytes are metadata, not defaults or allocation counts.
  b.set([0, 3, 2, 1, 128, 0, 224, 119, 111, 192, 100, 64, 20, 2, 99, 173], 16);
  // IT strings are bytes (including an apparent UTF-8 pair), ending at NUL.
  b.set([65, 195, 169, 255, 0, 90], 32);
  b.set([255, 145, 0, 127, 52, 18], 58);
  for (let i = 0; i < 120; i++) b.set([i, 1], 64 + i * 2);
  b.set([119, 0, 0, 2, 60, 99], 64); // no sample, transpose, high sample
  // Volume: enabled, carry, loop 1..2, sustain 0..1. 0,64,17 at 0,256,9999.
  b.set([15, 3, 1, 2, 0, 1, 0, 0, 0, 64, 0, 1, 17, 15, 39], 304);
  // Pan: disabled, but sustain/loop/carry and all stored nodes survive.
  b.set([14, 3, 0, 2, 1, 1, 224, 0, 0, 0, 43, 0, 32, 101, 0], 386);
  // Pitch/filter: enabled, signed values, single-node sustain; unused bytes
  // and four padding bytes must survive without turning into extra nodes.
  b.set([133, 2, 255, 254, 1, 1, 255, 0, 0, 32, 139, 0], 468);
  b[549] = 201; b.set([1, 2, 3, 4], 550);
  return b;
}
function moduleFixture() {
  // 3 instrument slots, including absent slot; 2 stored identical headers
  // at distinct offsets, 99 real empty sample headers, one empty pattern.
  const b = new Uint8Array(9726), v = new DataView(b.buffer);
  b.set([73, 77, 80, 77, 88, 255, 0, 65]); b.set([4, 16], 30);
  v.setUint16(32, 2, true); v.setUint16(34, 3, true); v.setUint16(36, 99, true);
  v.setUint16(38, 1, true); v.setUint16(40, 0x216, true); v.setUint16(42, 0x214, true);
  v.setUint16(44, 63, true); v.setUint16(46, 7, true);
  b.set([128, 48, 4, 125, 128, 12], 48); v.setUint16(54, 6, true);
  v.setUint32(56, 9720, true); v.setUint32(60, 0x1234abcd, true);
  b.fill(32, 64, 128); b.fill(64, 128, 192);
  b[64] = 228; b[65] = 192; b[66] = 0; b[128] = 17;
  b.set([0, 255], 192);
  v.setUint32(194, 608, true); v.setUint32(202, 1162, true);
  for (let i = 0; i < 99; i++) {
    const ptr = 1716 + 80 * i; v.setUint32(206 + i * 4, ptr, true);
    b.set([73, 77, 80, 83], ptr);
  }
  b.set(instrumentFixture(), 608); b.set(instrumentFixture(), 1162);
  b.set([65, 13, 195, 169, 0, 90], 9720);
  return b;
}
function suite(d) {
  const bad = (fn, code) => assert.throws(fn, e => e.name === 'ITInstrumentError' && (!code || e.code === code));
  const parse = (b, opts) => d.parseInstrumentHeader(b, 0, opts);
  const src = instrumentFixture(), s = parse(src);
  assert.equal(s.present, true); assert.equal(s.headerOffset, 0); assert.equal(s.work, 554);
  assert.deepEqual(plain(s.rawHeader), [...src]);
  assert.deepEqual(plain(s.dosFilename), {bytes: [65, 46, 73, 84, 73, 0, 88, 255, 0, 0, 0, 0], value: 'A.ITI', encoding: 'byte-string'});
  assert.equal(s.name.value, 'A\u00c3\u00a9\u00ff'); assert.equal(s.name.bytes[5], 90);
  for (const [k, value] of Object.entries({nna: 3, dct: 2, dca: 1, fadeout: 128, pitchPanSeparation: -32,
    pitchPanCenter: 119, globalVolume: 111, randomVolume: 100, randomPan: 64, trackerVersion: 0x214,
    associatedSampleCount: 99, reserved: 173})) assert.equal(s[k], value, k);
  assert.deepEqual(plain(s.defaultPan), {raw: 192, enabled: false, value: 64});
  assert.deepEqual(plain(s.initialFilterCutoff), {raw: 255, enabled: true, value: 127});
  assert.deepEqual(plain(s.initialFilterResonance), {raw: 145, enabled: true, value: 17});
  assert.deepEqual(plain(s.midi), {channel: 0, program: 127, bank: 4660});
  assert.equal(s.noteMap.length, 120);
  assert.deepEqual(plain(s.noteMap.slice(0, 3)), [{key: 0, note: 119, sample: 0}, {key: 1, note: 0, sample: 2}, {key: 2, note: 60, sample: 99}]);
  for (let i = 3; i < 120; i++) assert.deepEqual(plain(s.noteMap[i]), {key: i, note: i, sample: 1});
  const {volume, pan, pitch} = s.envelopes;
  assert.deepEqual(plain(volume.nodes), [{tick: 0, value: 0, rawValue: 0}, {tick: 256, value: 64, rawValue: 64}, {tick: 9999, value: 17, rawValue: 17}]);
  assert.deepEqual(plain(pan.nodes), [{tick: 0, value: -32, rawValue: 224}, {tick: 43, value: 0, rawValue: 0}, {tick: 101, value: 32, rawValue: 32}]);
  assert.deepEqual(plain(pitch.nodes), [{tick: 0, value: -1, rawValue: 255}, {tick: 139, value: 32, rawValue: 32}]);
  for (const [env, kind, flags, on, carry, filter, loop, sus] of [
    [volume, 'volume', 15, true, true, false, [true, 1, 2], [true, 0, 1]],
    [pan, 'pan', 14, false, true, false, [true, 0, 2], [true, 1, 1]],
    [pitch, 'pitch', 133, true, false, true, [false, 255, 254], [true, 1, 1]],
  ]) {
    assert.equal(env.kind, kind); assert.equal(env.flags, flags); assert.equal(env.enabled, on);
    assert.equal(env.carry, carry); assert.equal(env.filter, filter); assert.equal(env.nodeCount, env.nodes.length);
    assert.deepEqual(plain(env.loop), {enabled: loop[0], start: loop[1], end: loop[2]});
    assert.deepEqual(plain(env.sustainLoop), {enabled: sus[0], start: sus[1], end: sus[2]});
    assert.equal(env.rawBytes.length, 82);
  }
  assert.equal(pitch.rawBytes[81], 201);
  src.fill(0); assert.equal(s.rawHeader[0], 73); assert.equal(pitch.nodes[1].tick, 139);
  s.rawHeader[32] = 0; assert.equal(s.name.bytes[0], 65);
  const edit = (fn, opts) => {const b = instrumentFixture(); fn(b, new DataView(b.buffer)); return parse(b, opts);};
  for (const n of [0, 1, 2, 3]) assert.equal(edit(b => {b[17] = n; b[18] = n;}).nna, n);
  for (const n of [0, 1, 2]) assert.equal(edit(b => {b[19] = n;}).dca, n);
  assert.equal(edit(b => {b[22] = 32; b[25] = 0; b[468] = 1;}).envelopes.pitch.filter, false);
  assert.equal(edit(b => {b[25] = 32;}).defaultPan.enabled, true);
  // Fully disabled envelope: coordinates and unused slots can be arbitrary;
  // declared nodes remain checked even when off. No fabricated zero node.
  const off = edit(b => {b.set([0, 0, 255, 254, 253, 252, 255, 255, 255], 304);});
  assert.deepEqual(plain(off.envelopes.volume.nodes), []); assert.equal(off.envelopes.volume.loop.start, 255);
  const maximum = edit((b, v) => {
    b.set([7, 25, 0, 24, 24, 24], 304);
    for (let i = 0; i < 25; i++) { b[310 + i * 3] = i; v.setUint16(311 + i * 3, i * 400, true); }
  });
  assert.equal(maximum.envelopes.volume.nodes.length, 25);
  assert.deepEqual(plain(maximum.envelopes.volume.nodes[24]), {tick: 9600, value: 24, rawValue: 24});
  const fullName = edit(b => {b.fill(255, 32, 58);});
  assert.equal(fullName.name.value, '\u00ff'.repeat(26)); // fixed-width, no NUL required
  for (const [p, n, code] of [[0, 0, 'INVALID'], [16, 1, 'UNSUPPORTED'], [17, 4, 'INVALID'], [18, 4, 'INVALID'],
    [19, 3, 'INVALID'], [20, 129, 'INVALID'], [22, 33, 'INVALID'], [22, 223, 'INVALID'], [23, 120, 'INVALID'],
    [24, 129, 'INVALID'], [25, 193, 'INVALID'], [26, 101, 'INVALID'], [27, 65, 'INVALID'], [60, 1, 'UNSUPPORTED'],
    [64, 120, 'UNSUPPORTED'], [64, 253, 'UNSUPPORTED'], [64, 254, 'UNSUPPORTED'], [64, 255, 'UNSUPPORTED'],
    [65, 100, 'INVALID'], [304, 128, 'UNSUPPORTED'], [386, 16, 'UNSUPPORTED'], [468, 32, 'UNSUPPORTED'],
    [305, 26, 'INVALID'], [305, 0, 'INVALID'], [306, 3, 'INVALID'], [307, 0, 'INVALID'],
    [308, 3, 'INVALID'], [309, 255, 'INVALID'], [310, 65, 'INVALID'], [392, 223, 'INVALID'], [474, 33, 'INVALID']])
    bad(() => edit(b => {b[p] = n;}), code);
  bad(() => edit((b, v) => v.setUint16(314, 10000, true)), 'INVALID');
  bad(() => edit((b, v) => {v.setUint16(314, 100, true); v.setUint16(317, 99, true);}), 'INVALID');
  assert.equal(edit((b, v) => {v.setUint16(314, 0, true);}).envelopes.volume.nodes[1].tick, 0);
  for (let i = 0; i < 554; i++) bad(() => parse(instrumentFixture().subarray(0, i)), 'TRUNCATED');
  for (const opts of [{maxInputBytes: 553}, {maxWork: 553}, {maxTotalNodes: 7}, {maxInstruments: 0}]) bad(() => parse(instrumentFixture(), opts), 'LIMIT');
  bad(() => parse(instrumentFixture(), {sampleCount: 98}), 'INVALID');
  for (const ver of [0x100, 0x200, 0x213, 0x216]) bad(() => parse(instrumentFixture(), {compatibleVersion: ver}), 'UNSUPPORTED');
  assert.equal(parse(instrumentFixture(), {compatibleVersion: 0x215}).fadeout, 128);
  for (const n of [-1, NaN, 1.5, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    bad(() => d.parseInstrumentHeader(instrumentFixture(), n), 'INVALID');
    bad(() => parse(instrumentFixture(), {maxWork: n}), 'INVALID');
  }
  bad(() => d.parseInstrumentHeader(instrumentFixture(), 0xffffffff), 'TRUNCATED');
  bad(() => parse([], {}), 'INVALID'); bad(() => parse(new Uint8Array(new SharedArrayBuffer(554))), 'UNSUPPORTED');
  bad(() => parse(instrumentFixture(), {maxWork: d.LIMITS.maxWork + 1}), 'LIMIT');
  const sliced = new Uint8Array(560); sliced.set(instrumentFixture(), 3);
  assert.equal(parse(sliced.subarray(3, 557)).fadeout, 128); assert.equal(d.parseInstrumentHeader(sliced, 3).headerOffset, 3);

  const b = moduleFixture(), m = d.loadITInstrumentTable(b);
  assert.equal(m.mode, 'instrument'); assert.equal(m.instruments.length, 3); assert.equal(m.totalNodes, 16);
  assert.deepEqual(plain(m.instruments[1]), {present: false, headerOffset: 0, index: 2});
  assert.equal(m.instruments[2].index, 3); assert.equal(m.instruments[0].noteMap[2].sample, 99);
  for (const [key, value] of Object.entries({orderCount: 2, instrumentCount: 3, sampleCount: 99, patternCount: 1,
    createdVersion: 0x216, compatibleVersion: 0x214, flags: 63, special: 7, globalVolume: 128,
    mixVolume: 48, initialSpeed: 4, initialTempo: 125, panSeparation: 128, pitchWheelDepth: 12, reserved: 0x1234abcd})) assert.equal(m[key], value, key);
  for (const k of ['stereo', 'volumeZeroOptimization', 'linearSlides', 'oldEffects', 'compatibleG']) assert.equal(m[k], true);
  assert.equal(m.name.value, 'X\u00ff'); assert.deepEqual(plain(m.highlight), {minor: 4, major: 16});
  assert.deepEqual(plain(m.channels[0]), {index: 0, rawPan: 228, muted: true, surround: true, pan: 100, volume: 17});
  assert.deepEqual(plain(m.channels[1]), {index: 1, rawPan: 192, muted: true, surround: false, pan: 64, volume: 64});
  assert.equal(m.channels[2].pan, 0); assert.equal(m.channels[2].muted, false);
  for (let i = 3; i < 64; i++) assert.deepEqual(plain(m.channels[i]), {index: i, rawPan: 32, muted: false, surround: false, pan: 32, volume: 64});
  assert.equal(m.message.present, true); assert.equal(m.message.length, 6); assert.equal(m.message.offset, 9720);
  assert.deepEqual(plain(m.message.text.bytes), [65, 13, 195, 169, 0, 90]); assert.equal(m.message.text.value, 'A\r\u00c3\u00a9');
  const modEdit = (fn, opts) => {const a = moduleFixture(); fn(a, new DataView(a.buffer)); return d.loadITInstrumentTable(a, opts);};
  assert.equal(modEdit((a, v) => v.setUint16(44, 0, true)).mode, 'sample'); // stored metadata remains stored
  const storedPattern = modEdit((a, v) => {v.setUint32(602, 9636, true); v.setUint16(9636, 32, true); v.setUint16(9638, 32, true);});
  assert.deepEqual(plain(storedPattern.patternOffsets), [9636]);
  bad(() => modEdit((a, v) => {v.setUint32(602, 9636, true); v.setUint16(9636, 65535, true); v.setUint16(9638, 32, true);}), 'UNSUPPORTED');
  bad(() => modEdit((a, v) => {v.setUint32(602, 9636, true); v.setUint16(9636, 100, true); v.setUint16(9638, 32, true);}), 'TRUNCATED');
  const sampleMode = new Uint8Array(192); sampleMode.set([73, 77, 80, 77]);
  new DataView(sampleMode.buffer).setUint16(42, 0x214, true); sampleMode.set([0, 0, 1, 32], 48);
  const sm = d.loadITInstrumentTable(sampleMode); assert.equal(sm.mode, 'sample'); assert.deepEqual(plain(sm.instruments), []);
  assert.equal(sm.instrumentCount, 0); assert.equal(sm.message.text, null);
  assert.equal(modEdit((a, v) => {v.setUint16(54, 0, true); v.setUint32(56, 0xffffffff, true);}).message.text.value, '');
  assert.equal(modEdit((a, v) => {v.setUint16(46, 0, true); v.setUint32(56, 0xffffffff, true);}).message.text, null);
  // Independent output copies for duplicate contents, and no input aliases.
  m.instruments[0].noteMap[0].note = 8; assert.equal(m.instruments[2].noteMap[0].note, 119);
  b.fill(0); assert.equal(m.rawHeader[0], 73); assert.equal(m.instruments[0].rawHeader[0], 73); assert.equal(m.message.text.bytes[0], 65);
  for (const [p, n, code] of [[0, 0, 'INVALID'], [44, 64, 'UNSUPPORTED'], [46, 8, 'UNSUPPORTED'], [48, 129, 'INVALID'],
    [49, 129, 'INVALID'], [50, 0, 'INVALID'], [51, 31, 'INVALID'], [52, 129, 'INVALID'], [64, 65, 'INVALID'], [128, 65, 'INVALID']])
    bad(() => modEdit(a => {a[p] = n;}), code);
  for (const [p, n, code] of [[32, 257, 'LIMIT'], [34, 100, 'LIMIT'], [36, 257, 'LIMIT'], [38, 255, 'LIMIT'], [42, 0x200, 'UNSUPPORTED']])
    bad(() => modEdit((a, v) => v.setUint16(p, n, true)), code);
  for (const [p, n, code] of [[194, 1, 'INVALID'], [198, 608, 'INVALID'], [202, 609, 'INVALID'], [194, 0xffffffff, 'TRUNCATED'],
    [206, 608, 'INVALID'], [206, 0, 'INVALID'], [602, 608, 'UNSUPPORTED'], [56, 608, 'INVALID'], [56, 0xffffffff, 'TRUNCATED']])
    bad(() => modEdit((a, v) => v.setUint32(p, n, true)), code);
  bad(() => modEdit((a, v) => {v.setUint32(1764, 1, true); v.setUint32(1788, 609, true);}), 'INVALID');
  bad(() => modEdit(a => {a[1716] = 0;}), 'INVALID');
  for (const opts of [{maxInstruments: 2}, {maxSamples: 98}, {maxPatterns: 0}, {maxOrders: 1}, {maxPointers: 102},
    {maxMessageBytes: 5}, {maxTotalNodes: 15}, {maxWork: m.work - 1}, {maxInputBytes: 9725}])
    bad(() => d.loadITInstrumentTable(moduleFixture(), opts), 'LIMIT');
  for (const cut of [0, 1, 191, 192, 607, 608, 1161, 1715, 9635, 9725])
    bad(() => d.loadITInstrumentTable(moduleFixture().subarray(0, cut)), 'TRUNCATED');
}
function main() {
  suite(decoder);
  const source = fs.readFileSync(require.resolve('../lib/it-instrument-decoder'), 'utf8');
  const sandbox = {Uint8Array, DataView, SharedArrayBuffer}; vm.runInNewContext(source, sandbox); suite(sandbox.ITInstrumentDecoder);
  const mutations = [
    ['signed pan', s => s.replace("v.getInt8(p + 6 + 3 * i)", "v.getUint8(p + 6 + 3 * i)")],
    ['map note', s => s.replace('noteMap.push({key, note, sample})', 'noteMap.push({key, note: key, sample})')],
    ['map sample', s => s.replace('noteMap.push({key, note, sample})', 'noteMap.push({key, note, sample: 1})')],
    ['NNA', s => s.replace('nna, dct, dca, fadeout,', 'nna: 0, dct, dca, fadeout,')],
    ['fadeout', s => s.replace('nna, dct, dca, fadeout,', 'nna, dct, dca, fadeout: 0,')],
    ['default pan flag', s => s.replace('enabled: !(u8(25) & 128)', 'enabled: !!(u8(25) & 128)')],
    ['filter flag', s => s.replace('filter: !!(flags & 128)', 'filter: false')],
    ['sustain', s => s.replace('end: v.getUint8(p + 5)', 'end: 0')],
    ['carry', s => s.replace('carry: !!(flags & 8)', 'carry: false')],
    ['node tick', s => s.replace('lastTick = tick; nodes.push({tick, value, rawValue})', 'lastTick = tick; nodes.push({tick: 0, value, rawValue})')],
    ['muted', s => s.replace('muted: !!(rawPan & 128)', 'muted: false')],
    ['mode', s => s.replace("flags & 4 ? 'instrument' : 'sample'", "'instrument'")],
    ['alias', s => s.replace('new Uint8Array(new Uint8Array(v.buffer, v.byteOffset + p, n))', 'new Uint8Array(v.buffer, v.byteOffset + p, n)')],
  ];
  for (const [name, change] of mutations) {
    const changed = change(source); assert.notEqual(changed, source, name);
    const box = {module: {exports: {}}, Uint8Array, DataView, SharedArrayBuffer}; vm.runInNewContext(changed, box);
    assert.throws(() => suite(box.module.exports), undefined, 'negative control ' + name);
  }
  console.log('PASS IT header/instrument/envelope literal fields, bounds, browser API; 13 corruption controls rejected');
}
if (require.main === module) main();
module.exports = {instrumentFixture, moduleFixture, suite};
