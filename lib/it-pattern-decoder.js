/* Bounded Impulse Tracker order/pattern reader, independently implemented from
 * Jeffrey Lim's ITTECH.TXT. No sequencing, effect execution or audio effects.
 * Raw field bytes survive decoding; absent fields are null, including notes.
 */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ITPatternDecoder = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const LIMITS = Object.freeze({maxInputBytes: 32 * 1024 * 1024,
    maxOrders: 256, maxPatterns: 254, maxPointers: 1024, maxRows: 200,
    maxTotalRows: 50800, maxPackedBytes: 4 * 1024 * 1024,
    maxEvents: 262144, maxWork: 8 * 1024 * 1024});
  class ITPatternError extends Error {
    constructor(code, message) { super(message); this.name = 'ITPatternError'; this.code = code; }
  }
  function fail(code, message) { throw new ITPatternError(code, message); }
  function integer(n, name) {
    if (!Number.isSafeInteger(n) || n < 0) fail('INVALID', name + ' must be a nonnegative safe integer');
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
    return {v: new DataView(input.buffer, input.byteOffset, input.byteLength), cap,
      work: 0, events: 0, totalRows: 0, packedBytes: 0};
  }
  function range(offset, size, end) {
    integer(offset, 'offset'); integer(size, 'size');
    if (offset > end || size > end - offset) fail('TRUNCATED', 'input range');
  }
  function charge(c, n) {
    if (n > c.cap.maxWork - c.work) fail('LIMIT', 'work cap');
    c.work += n;
  }
  function reserve(c, rows, bytes) {
    integer(rows, 'rows');
    if (rows < 32 || rows > 200) fail('UNSUPPORTED', 'IT rows must be 32..200');
    if (rows > c.cap.maxRows || rows > c.cap.maxTotalRows - c.totalRows)
      fail('LIMIT', 'row cap');
    if (bytes > c.cap.maxPackedBytes - c.packedBytes) fail('LIMIT', 'packed byte cap');
    // Reserve all row-array and input inspection work before allocating rows.
    charge(c, rows + bytes); c.totalRows += rows; c.packedBytes += bytes;
  }
  function noteKind(n) { return n < 120 ? 'pitch' : n === 255 ? 'off' : n === 254 ? 'cut' : 'fade'; }
  function packed(c, offset, end, rowCount, indexLimit) {
    const {v} = c;
    const rows = Array.from({length: rowCount}, () => []);
    const masks = new Uint8Array(64);
    const last = Array.from({length: 64}, () => [null, null, null, null]);
    let pos = offset;
    function byte() {
      if (pos >= end) fail('TRUNCATED', 'packed pattern field/row terminator');
      return v.getUint8(pos++);
    }
    for (let row = 0; row < rowCount; row++) {
      const cells = new Map();
      for (;;) {
        const marker = byte();
        if (!marker) break;
        const channel = (marker - 1) & 63;
        if (marker & 128) masks[channel] = byte();
        const mask = masks[channel], values = [null, null, null, null];
        for (let field = 0; field < 4; field++) {
          if (mask & (1 << field)) {
            const value = field === 3 ? [byte(), byte()] : byte();
            if (field === 1 && (value > 99 || (indexLimit !== undefined && value > indexLimit)))
              fail('INVALID', 'instrument/sample index out of range');
            if (field === 2 && !((value <= 124) || (value >= 128 && value <= 212)))
              fail('UNSUPPORTED', 'undefined volume-column byte');
            if (field === 3 && value[0] > 31) fail('UNSUPPORTED', 'effect command outside 0..31');
            last[channel][field] = value; values[field] = value;
          }
          if (mask & (16 << field)) {
            // The documented format gives no initial raw value. Refuse rather
            // than inventing C-0/volume 0 when reuse precedes any literal.
            if (last[channel][field] === null) fail('UNSUPPORTED', 'reuse before literal field');
            values[field] = last[channel][field];
          }
        }
        if (!values.some(n => n !== null)) continue;
        let event = cells.get(channel);
        if (!event) {
          if (c.events >= c.cap.maxEvents) fail('LIMIT', 'event cap');
          c.events++; charge(c, 1);
          event = {channel, note: null, noteKind: null, instrument: null,
            volume: null, command: null, parameter: null};
          cells.set(channel, event);
        }
        // Multiple markers for one row/channel update that cell in stream order.
        if (values[0] !== null) { event.note = values[0]; event.noteKind = noteKind(values[0]); }
        if (values[1] !== null) event.instrument = values[1];
        if (values[2] !== null) event.volume = values[2];
        if (values[3] !== null) [event.command, event.parameter] = values[3];
      }
      rows[row] = Array.from(cells.values()).sort((a, b) => a.channel - b.channel);
    }
    if (pos !== end) fail('INVALID', 'bytes after final row');
    return {rowCount, rows, packedBytes: end - offset, endOffset: end};
  }
  function decodePackedPattern(input, rowCount, options = {}) {
    const c = context(input, options), offset = options.offset === undefined ? 0 : options.offset;
    const end = options.endOffset === undefined ? c.v.byteLength : options.endOffset;
    range(end, 0, c.v.byteLength); range(offset, 0, end);
    if (end - offset > 65527) fail('LIMIT', 'IT pattern including header must be below 64KiB');
    reserve(c, rowCount, end - offset);
    return Object.assign(packed(c, offset, end, rowCount), {work: c.work, eventCount: c.events});
  }
  function loadITPatternTable(input, options = {}) {
    const c = context(input, options), {v, cap} = c;
    range(0, 192, v.byteLength);
    if (v.getUint32(0, false) !== 0x494d504d) fail('INVALID', 'expected IMPM');
    const u16 = p => v.getUint16(p, true), u32 = p => v.getUint32(p, true);
    const orderCount = u16(32), instrumentCount = u16(34), sampleCount = u16(36), patternCount = u16(38);
    const compatibleVersion = u16(42), flags = u16(44), special = u16(46);
    if (compatibleVersion < 0x214 || compatibleVersion > 0x215)
      fail('UNSUPPORTED', 'module compatible version');
    if ((flags & ~63) || (special & ~7)) fail('UNSUPPORTED', 'MIDI/extended module features');
    const pointerCount = instrumentCount + sampleCount + patternCount;
    if (orderCount > cap.maxOrders || patternCount > cap.maxPatterns || pointerCount > cap.maxPointers ||
        instrumentCount > 99 || sampleCount > 256) fail('LIMIT', 'module table cap');
    const tableEnd = 192 + orderCount + 4 * pointerCount;
    range(0, tableEnd, v.byteLength); charge(c, tableEnd);
    const orders = []; let endOrder = null;
    for (let i = 0; i < orderCount; i++) {
      const value = v.getUint8(192 + i), kind = value === 255 ? 'end' : value === 254 ? 'skip' : 'pattern';
      if (kind === 'pattern' && value >= patternCount) fail('INVALID', 'order pattern index out of range');
      orders.push({index: i, value, kind, pattern: kind === 'pattern' ? value : null});
      if (kind === 'end' && endOrder === null) endOrder = i;
    }
    const extents = [[0, tableEnd]], descriptors = [], dataStarts = [];
    function structure(ptr, size) {
      if (ptr < tableEnd) fail('INVALID', 'pointer overlaps module table');
      range(ptr, size, v.byteLength); extents.push([ptr, ptr + size]);
    }
    if ((special & 1) && u16(54)) structure(u32(56), u16(54));
    let p = 192 + orderCount;
    for (let i = 0; i < instrumentCount; i++, p += 4) {
      const ptr = u32(p); if (ptr) structure(ptr, 554);
    }
    for (let i = 0; i < sampleCount; i++, p += 4) {
      const ptr = u32(p); structure(ptr, 80);
      if (v.getUint32(ptr, false) !== 0x494d5053) fail('INVALID', 'expected IMPS');
      if (u32(ptr + 48)) { const start = u32(ptr + 72); range(start, 1, v.byteLength); dataStarts.push(start); }
    }
    for (let i = 0; i < patternCount; i++, p += 4) {
      const ptr = u32(p);
      if (!ptr) { reserve(c, 64, 0); descriptors.push({index: i, headerOffset: 0, rowCount: 64, packedBytes: 0}); continue; }
      range(ptr, 8, v.byteLength);
      const size = u16(ptr), rowCount = u16(ptr + 2);
      if (size > 65527) fail('LIMIT', 'IT pattern size');
      structure(ptr, 8 + size); reserve(c, rowCount, size);
      descriptors.push({index: i, headerOffset: ptr, rowCount, packedBytes: size});
    }
    extents.sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < extents.length; i++)
      if (extents[i][0] < extents[i - 1][1]) fail('INVALID', 'overlapping module structures');
    for (const start of dataStarts)
      if (extents.some(([a, b]) => start >= a && start < b)) fail('INVALID', 'sample data overlaps structure');
    // All pointer extents and aggregate row/byte budgets pass before rows exist.
    const patterns = descriptors.map(d => Object.assign(d, d.headerOffset ?
      packed(c, d.headerOffset + 8, d.headerOffset + 8 + d.packedBytes, d.rowCount,
        flags & 4 ? instrumentCount : sampleCount) :
      {rows: Array.from({length: 64}, () => []), endOffset: 0}));
    return {orders, endOrder, patterns, compatibleVersion, createdVersion: u16(40), flags,
      instrumentCount, sampleCount, totalRows: c.totalRows, eventCount: c.events, work: c.work};
  }
  return Object.freeze({decodePackedPattern, loadITPatternTable, ITPatternError, LIMITS});
});
