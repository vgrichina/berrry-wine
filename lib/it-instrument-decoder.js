/* Bounded IT 2.14/2.15 module defaults and modern IMPI metadata reader.
 * ITTECH.TXT byte layout; no sequencer, envelope evaluation or audio handles.
 * Names are byte strings, not UTF-8. Raw structures are private copies.
 */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ITInstrumentDecoder = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const LIMITS = Object.freeze({maxInputBytes: 32 * 1024 * 1024, maxOrders: 256,
    maxInstruments: 99, maxSamples: 256, maxPatterns: 254, maxPointers: 1024,
    maxMessageBytes: 8000, maxTotalNodes: 7425, maxWork: 128 * 1024});
  class ITInstrumentError extends Error {
    constructor(code, message) { super(message); this.name = 'ITInstrumentError'; this.code = code; }
  }
  function fail(code, message) { throw new ITInstrumentError(code, message); }
  function integer(n, label) {
    if (!Number.isSafeInteger(n) || n < 0) fail('INVALID', label + ' must be a nonnegative safe integer');
    return n;
  }
  function context(input, options) {
    const cap = {};
    for (const key of Object.keys(LIMITS)) {
      cap[key] = options[key] === undefined ? LIMITS[key] : integer(options[key], key);
      if (cap[key] > LIMITS[key]) fail('LIMIT', key + ' exceeds hard ceiling');
    }
    if (!(input instanceof Uint8Array)) fail('INVALID', 'input must be Uint8Array');
    if (input.length > cap.maxInputBytes) fail('LIMIT', 'input byte cap');
    if (typeof SharedArrayBuffer !== 'undefined' && input.buffer instanceof SharedArrayBuffer)
      fail('UNSUPPORTED', 'shared input requires a private copy');
    return {v: new DataView(input.buffer, input.byteOffset, input.byteLength), cap, work: 0, nodes: 0};
  }
  function range(offset, size, end) {
    integer(offset, 'offset'); integer(size, 'size');
    if (offset > end || size > end - offset) fail('TRUNCATED', 'input range');
  }
  function charge(c, n) {
    if (n > c.cap.maxWork - c.work) fail('LIMIT', 'work cap');
    c.work += n;
  }
  function bounded(n, lo, hi, label) {
    if (n < lo || n > hi) fail('INVALID', label + ' out of range');
    return n;
  }
  function copy(v, p, n) { return new Uint8Array(new Uint8Array(v.buffer, v.byteOffset + p, n)); }
  function text(v, p, n) {
    const bytes = copy(v, p, n); let value = '';
    for (const b of bytes) { if (!b) break; value += String.fromCharCode(b); }
    return {bytes, value, encoding: 'byte-string'};
  }
  function version(n) {
    if (n < 0x214 || n > 0x215) fail('UNSUPPORTED', 'requires IT compatible version 2.14..2.15');
  }
  function signature(v, p, magic) {
    if (v.getUint32(p, false) !== magic) fail('INVALID', 'IT structure signature');
  }
  function envelope(c, p, kind) {
    const {v} = c, flags = v.getUint8(p), count = v.getUint8(p + 1);
    // Carry (bit3) is defined by IT's modern instrument format, also retained
    // by the pinned libxmp reader. Filter (bit7) belongs only to pitch.
    if (flags & ~(kind === 'pitch' ? 143 : 15)) fail('UNSUPPORTED', 'unknown envelope flags');
    bounded(count, 0, 25, 'envelope node count');
    if (count > c.cap.maxTotalNodes - c.nodes) fail('LIMIT', 'total envelope nodes');
    c.nodes += count;
    const enabled = !!(flags & 1), loop = {enabled: !!(flags & 2), start: v.getUint8(p + 2), end: v.getUint8(p + 3)};
    const sustainLoop = {enabled: !!(flags & 4), start: v.getUint8(p + 4), end: v.getUint8(p + 5)};
    if (enabled && !count) fail('INVALID', 'enabled envelope without nodes');
    for (const span of [loop, sustainLoop]) {
      if (span.enabled && (span.start > span.end || span.end >= count)) fail('INVALID', 'envelope loop indices');
    }
    const nodes = []; let lastTick = -1;
    for (let i = 0; i < count; i++) {
      const rawValue = v.getUint8(p + 6 + 3 * i), tick = v.getUint16(p + 7 + 3 * i, true);
      const value = kind === 'volume' ? rawValue : v.getInt8(p + 6 + 3 * i);
      bounded(value, kind === 'volume' ? 0 : -32, kind === 'volume' ? 64 : 32, 'envelope value');
      bounded(tick, 0, 9999, 'envelope tick');
      if (tick < lastTick) fail('INVALID', 'decreasing envelope ticks');
      lastTick = tick; nodes.push({tick, value, rawValue});
    }
    return {kind, flags, enabled, carry: !!(flags & 8), filter: !!(flags & 128),
      nodeCount: count, loop, sustainLoop, nodes, rawBytes: copy(v, p, 82)};
  }
  function instrument(c, p, sampleCount) {
    const {v} = c; range(p, 554, v.byteLength); charge(c, 554); signature(v, p, 0x494d5049);
    const u8 = n => v.getUint8(p + n), u16 = n => v.getUint16(p + n, true);
    if (u8(16)) fail('UNSUPPORTED', 'extended instrument header');
    const nna = bounded(u8(17), 0, 3, 'NNA'), dct = bounded(u8(18), 0, 3, 'DCT');
    const dca = bounded(u8(19), 0, 2, 'DCA'), fadeout = bounded(u16(20), 0, 128, 'fadeout');
    const pitchPanSeparation = bounded(v.getInt8(p + 22), -32, 32, 'pitch pan separation');
    const pitchPanCenter = bounded(u8(23), 0, 119, 'pitch pan center');
    const globalVolume = bounded(u8(24), 0, 128, 'instrument global volume');
    const pan = bounded(u8(25) & 127, 0, 64, 'instrument default pan');
    const randomVolume = bounded(u8(26), 0, 100, 'random volume');
    const randomPan = bounded(u8(27), 0, 64, 'random pan');
    if (u8(60)) fail('UNSUPPORTED', 'MIDI instrument channel');
    const noteMap = [];
    for (let key = 0; key < 120; key++) {
      const note = u8(64 + key * 2), sample = u8(65 + key * 2);
      // Special pattern notes are not documented keyboard-map pitches.
      if (note > 119) fail('UNSUPPORTED', 'special/extended keyboard-map note');
      bounded(sample, 0, Math.min(99, sampleCount), 'keyboard sample index');
      noteMap.push({key, note, sample});
    }
    return {present: true, headerOffset: p, rawHeader: copy(v, p, 554),
      dosFilename: text(v, p + 4, 12), name: text(v, p + 32, 26),
      nna, dct, dca, fadeout, pitchPanSeparation, pitchPanCenter, globalVolume,
      defaultPan: {raw: u8(25), enabled: !(u8(25) & 128), value: pan}, randomVolume, randomPan,
      trackerVersion: u16(28), associatedSampleCount: u8(30), reserved: u8(31),
      initialFilterCutoff: {raw: u8(58), enabled: !!(u8(58) & 128), value: u8(58) & 127},
      initialFilterResonance: {raw: u8(59), enabled: !!(u8(59) & 128), value: u8(59) & 127},
      midi: {channel: u8(60), program: u8(61), bank: u16(62)}, noteMap,
      envelopes: {volume: envelope(c, p + 304, 'volume'), pan: envelope(c, p + 386, 'pan'),
        pitch: envelope(c, p + 468, 'pitch')}};
  }
  function parseInstrumentHeader(input, offset = 0, options = {}) {
    const c = context(input, options);
    version(options.compatibleVersion === undefined ? 0x214 : integer(options.compatibleVersion, 'compatibleVersion'));
    const sampleCount = options.sampleCount === undefined ? 99 : integer(options.sampleCount, 'sampleCount');
    if (sampleCount > c.cap.maxSamples) fail('LIMIT', 'sample count cap');
    if (!c.cap.maxInstruments) fail('LIMIT', 'instrument count cap');
    return Object.assign(instrument(c, offset, sampleCount), {work: c.work});
  }
  function loadITInstrumentTable(input, options = {}) {
    const c = context(input, options), {v, cap} = c; range(0, 192, v.byteLength); signature(v, 0, 0x494d504d);
    const u8 = p => v.getUint8(p), u16 = p => v.getUint16(p, true), u32 = p => v.getUint32(p, true);
    const orderCount = u16(32), instrumentCount = u16(34), sampleCount = u16(36), patternCount = u16(38);
    const compatibleVersion = u16(42), flags = u16(44), special = u16(46); version(compatibleVersion);
    if ((flags & ~63) || (special & ~7)) fail('UNSUPPORTED', 'MIDI/extended module features');
    const pointers = instrumentCount + sampleCount + patternCount;
    if (orderCount > cap.maxOrders || instrumentCount > cap.maxInstruments || sampleCount > cap.maxSamples ||
        patternCount > cap.maxPatterns || pointers > cap.maxPointers) fail('LIMIT', 'module table cap');
    const tableEnd = 192 + orderCount + 4 * pointers;
    range(0, tableEnd, v.byteLength); charge(c, tableEnd);
    const globalVolume = bounded(u8(48), 0, 128, 'global volume'), mixVolume = bounded(u8(49), 0, 128, 'mix volume');
    const initialSpeed = bounded(u8(50), 1, 255, 'initial speed'), initialTempo = bounded(u8(51), 32, 255, 'initial tempo');
    const panSeparation = bounded(u8(52), 0, 128, 'pan separation');
    const channels = [];
    for (let i = 0; i < 64; i++) {
      const rawPan = u8(64 + i), pan = rawPan & 127, volume = bounded(u8(128 + i), 0, 64, 'channel volume');
      if (pan > 64 && pan !== 100) fail('INVALID', 'channel pan');
      channels.push({index: i, rawPan, muted: !!(rawPan & 128), surround: pan === 100, pan, volume});
    }
    const extents = [[0, tableEnd]], dataStarts = [];
    function structure(p, n) {
      if (p < tableEnd) fail('INVALID', 'pointer overlaps module table');
      range(p, n, v.byteLength); extents.push([p, p + n]);
    }
    const messageLength = u16(54), messageOffset = u32(56), messagePresent = !!(special & 1);
    if (messagePresent && messageLength) {
      if (messageLength > cap.maxMessageBytes) fail('LIMIT', 'message byte cap');
      structure(messageOffset, messageLength); charge(c, messageLength);
    }
    const instrumentOffsets = [], sampleOffsets = [], patternOffsets = []; let p = 192 + orderCount;
    for (let i = 0; i < instrumentCount; i++, p += 4) {
      const ptr = u32(p); instrumentOffsets.push(ptr); if (ptr) structure(ptr, 554);
    }
    for (let i = 0; i < sampleCount; i++, p += 4) {
      const ptr = u32(p); sampleOffsets.push(ptr); structure(ptr, 80); charge(c, 80); signature(v, ptr, 0x494d5053);
      if (u32(ptr + 48)) { const start = u32(ptr + 72); range(start, 1, v.byteLength); dataStarts.push(start); }
    }
    for (let i = 0; i < patternCount; i++, p += 4) {
      const ptr = u32(p); patternOffsets.push(ptr); if (!ptr) continue;
      range(ptr, 8, v.byteLength); charge(c, 8);
      const size = u16(ptr), rows = u16(ptr + 2);
      if (size > 65527 || rows < 32 || rows > 200) fail('UNSUPPORTED', 'extended pattern header');
      structure(ptr, 8 + size);
    }
    extents.sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < extents.length; i++)
      if (extents[i][0] < extents[i - 1][1]) fail('INVALID', 'overlapping module structures');
    for (const start of dataStarts)
      if (extents.some(([a, b]) => start >= a && start < b)) fail('INVALID', 'sample data overlaps structure');
    // Reserve fixed instrument-byte work before any note/envelope descriptors.
    if (instrumentOffsets.filter(Boolean).length * 554 > cap.maxWork - c.work) fail('LIMIT', 'instrument work cap');
    const instruments = instrumentOffsets.map((ptr, i) => Object.assign(ptr ? instrument(c, ptr, sampleCount) :
      {present: false, headerOffset: 0}, {index: i + 1}));
    return {mode: flags & 4 ? 'instrument' : 'sample', rawHeader: copy(v, 0, 192), name: text(v, 4, 26),
      highlight: {minor: u8(30), major: u8(31)}, orderCount, instrumentCount, sampleCount, patternCount,
      createdVersion: u16(40), compatibleVersion, flags, special, stereo: !!(flags & 1),
      volumeZeroOptimization: !!(flags & 2), linearSlides: !!(flags & 8), oldEffects: !!(flags & 16),
      compatibleG: !!(flags & 32), globalVolume, mixVolume, initialSpeed, initialTempo, panSeparation,
      pitchWheelDepth: u8(53), reserved: u32(60), channels, instruments, instrumentOffsets, sampleOffsets, patternOffsets,
      message: {present: messagePresent, length: messageLength, offset: messageOffset,
        text: messagePresent ? text(v, messageLength ? messageOffset : 0, messageLength) : null},
      totalNodes: c.nodes, work: c.work};
  }
  return Object.freeze({parseInstrumentHeader, loadITInstrumentTable, ITInstrumentError, LIMITS});
});
