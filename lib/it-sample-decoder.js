/* Bounded Impulse Tracker sample data reader; no sequencer or audio side effects.
 * Format: Jeffrey Lim's ITTECH.TXT; compression checked against libxmp's
 * public-domain itsex.c (Olivier Lapicque, stream rewrite Alice Rowan).
 * Independently implemented here, including stricter failure/budget handling.
 * IT214 is single delta; compressed conversion 5 selects IT215 double delta.
 * Stereo is a complete left plane then right plane, including compressed blocks.
 */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ITSampleDecoder = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // Callers may lower these ceilings, never raise them. Output is native signed
  // 8/16-bit PCM, one/two bytes per frame. Module budgets cover ALL samples.
  const LIMITS = Object.freeze({maxInputBytes: 32 * 1024 * 1024,
    maxFrames: 4 * 1024 * 1024, maxTotalFrames: 16 * 1024 * 1024,
    maxSampleBytes: 8 * 1024 * 1024, maxDecodedBytes: 32 * 1024 * 1024,
    maxWork: 128 * 1024 * 1024, maxSamples: 256, maxPointers: 1024});
  class ITSampleError extends Error {
    constructor(code, message) { super(message); this.name = 'ITSampleError'; this.code = code; }
  }
  function fail(code, message) { throw new ITSampleError(code, message); }
  function integer(n, name) {
    if (!Number.isSafeInteger(n) || n < 0) fail('INVALID', name + ' must be a nonnegative safe integer');
    return n;
  }
  function limits(options) {
    const out = {};
    for (const key of Object.keys(LIMITS)) {
      const n = options[key] === undefined ? LIMITS[key] : integer(options[key], key);
      if (n > LIMITS[key]) fail('LIMIT', key + ' exceeds hard ceiling');
      out[key] = n;
    }
    return out;
  }
  function inputView(input, cap) {
    // Uint8Array includes Node Buffer and respects a sliced buffer's bounds.
    if (!(input instanceof Uint8Array)) fail('INVALID', 'input must be Uint8Array');
    if (input.length > cap.maxInputBytes) fail('LIMIT', 'input byte cap');
    // Refuse concurrent mutation. Callers must copy shared guest data first.
    if (typeof SharedArrayBuffer !== 'undefined' && input.buffer instanceof SharedArrayBuffer)
      fail('UNSUPPORTED', 'shared input requires a private copy');
    return new DataView(input.buffer, input.byteOffset, input.byteLength);
  }
  function range(offset, size, end) {
    integer(offset, 'offset'); integer(size, 'size');
    if (offset > end || size > end - offset) fail('TRUNCATED', 'input range');
  }
  function budget(cap) { return {left: cap.maxWork, used: 0}; }
  function charge(b, n) {
    if (n > b.left) fail('LIMIT', 'work cap');
    b.left -= n; b.used += n;
  }
  function signature(v, offset, s) {
    range(offset, s.length, v.byteLength);
    for (let i = 0; i < s.length; i++)
      if (v.getUint8(offset + i) !== s.charCodeAt(i)) fail('INVALID', 'expected ' + s);
  }

  function decompress(v, frames, offset, end, cap, work, doubleDelta = false) {
    integer(frames, 'frame count');
    if (frames > cap.maxFrames) fail('LIMIT', 'sample frame cap');
    range(offset, 0, end);
    // At least one data bit per frame is needed even at width 1; fail before
    // allocating if that lower bound already exceeds remaining work.
    if (frames > work.left) fail('LIMIT', 'work cap before allocation');
    if (doubleDelta) {
      if (frames > cap.maxSampleBytes || frames > cap.maxDecodedBytes)
        fail('LIMIT', 'sample decoded byte cap');
      compressedExtent(v, frames, offset, end, 0x8000);
      charge(work, frames);
    }
    const pcm = new Int8Array(frames), blocks = [];
    let written = 0, pos = offset;
    while (written < frames) {
      range(pos, 2, end); charge(work, 16);
      const size = v.getUint16(pos, true), headerOffset = pos;
      pos += 2;
      if (size === 0) fail('INVALID', 'empty compressed block');
      range(pos, size, end);
      const payload = pos, payloadEnd = pos + size;
      let bit = 0, width = 9, delta = 0;
      let second = 0;
      const target = Math.min(frames, written + 0x8000), firstFrame = written;
      function read(n) {
        if (n > size * 8 - bit) fail('TRUNCATED', 'compressed block bits');
        charge(work, n);
        let value = 0;
        for (let i = 0; i < n; i++, bit++)
          value |= ((v.getUint8(payload + (bit >>> 3)) >>> (bit & 7)) & 1) << i;
        return value;
      }
      while (written < target) {
        const value = read(width);
        let next = 0;
        if (width <= 6 && value === (1 << (width - 1))) {
          next = read(3) + 1;
          if (next >= width) next++;
        } else if (width === 7 || width === 8) {
          const lower = (1 << (width - 1)) - 4;
          if (value >= lower && value < lower + 8) {
            next = value - lower + 1;
            if (next >= width) next++;
          }
        } else if (width === 9 && (value & 256)) {
          next = (value & 255) + 1;
        }
        if (next) {
          if (next > 9) fail('INVALID', 'compressed bit width outside 1..9');
          width = next;
          continue;
        }
        // Width 9's ninth bit is control, and its low byte is a signed delta.
        const signedWidth = Math.min(width, 8);
        const step = (value << (32 - signedWidth)) >> (32 - signedWidth);
        delta = (delta + step) << 24 >> 24;
        if (doubleDelta) {
          second = (second + delta) << 24 >> 24;
          pcm[written++] = second;
        } else pcm[written++] = delta;
      }
      blocks.push({headerOffset, payloadOffset: payload, endOffset: payloadEnd,
        bitsRead: bit, firstFrame, frames: written - firstFrame});
      // The length word owns the entire block including byte/bit padding.
      // Never refill from the next block to satisfy truncated sample bits.
      pos = payloadEnd;
    }
    return {pcm, frames, endOffset: pos, bytesRead: pos - offset, blocks};
  }

  // Validate every length-prefixed 16-bit block extent before PCM allocation.
  // A partial last block still owns its entire declared payload and padding.
  function compressed16Extent(v, frames, offset, end) {
    compressedExtent(v, frames, offset, end, 0x4000);
  }

  function compressedExtent(v, frames, offset, end, blockFrames) {
    range(offset, 0, end);
    let pos = offset;
    for (let left = frames; left > 0; left -= Math.min(left, blockFrames)) {
      range(pos, 2, end);
      const size = v.getUint16(pos, true);
      if (!size) fail('INVALID', 'empty compressed16 block');
      range(pos + 2, size, end);
      pos += 2 + size;
    }
    return pos;
  }

  function decompress16(v, frames, offset, end, cap, work, doubleDelta = false) {
    integer(frames, 'frame count');
    if (frames > cap.maxFrames) fail('LIMIT', 'sample frame cap');
    const bytes = frames * 2;
    if (bytes > cap.maxSampleBytes || bytes > cap.maxDecodedBytes)
      fail('LIMIT', 'sample decoded byte cap');
    if (bytes > work.left) fail('LIMIT', 'work cap before allocation');
    compressed16Extent(v, frames, offset, end);
    charge(work, bytes);
    const pcm = new Int16Array(frames), blocks = [];
    let written16 = 0, pos16 = offset;
    while (written16 < frames) {
      charge(work, 16);
      const size = v.getUint16(pos16, true), headerOffset = pos16;
      const payload = pos16 + 2, payloadEnd = payload + size;
      let bit16 = 0, width16 = 17, delta16 = 0;
      let second16 = 0;
      const target = Math.min(frames, written16 + 0x4000), firstFrame = written16;
      function read16(n) {
        if (n > size * 8 - bit16) fail('TRUNCATED', 'compressed16 block bits');
        charge(work, n);
        let value = 0;
        for (let i = 0; i < n; i++, bit16++)
          value |= ((v.getUint8(payload + (bit16 >>> 3)) >>> (bit16 & 7)) & 1) << i;
        return value;
      }
      while (written16 < target) {
        const value = read16(width16);
        let next16 = 0;
        if (width16 <= 6 && value === (1 << (width16 - 1))) {
          next16 = read16(4) + 1;
          if (next16 >= width16) next16++;
        } else if (width16 >= 7 && width16 <= 16) {
          const lower16 = (1 << (width16 - 1)) - 8;
          if (value >= lower16 && value < lower16 + 16) {
            next16 = value - lower16 + 1;
            if (next16 >= width16) next16++;
          }
        } else if (width16 === 17 && (value & 0x10000)) {
          next16 = (value & 255) + 1;
        }
        if (next16) {
          if (next16 > 17) fail('INVALID', 'compressed16 bit width outside 1..17');
          width16 = next16;
          continue;
        }
        const signedWidth16 = Math.min(width16, 16);
        const step16 = (value << (32 - signedWidth16)) >> (32 - signedWidth16);
        delta16 = (delta16 + step16) << 16 >> 16;
        if (doubleDelta) {
          second16 = (second16 + delta16) << 16 >> 16;
          pcm[written16++] = second16;
        } else pcm[written16++] = delta16;
      }
      blocks.push({headerOffset, payloadOffset: payload, endOffset: payloadEnd,
        bitsRead: bit16, firstFrame, frames: written16 - firstFrame});
      pos16 = payloadEnd;
    }
    return {pcm, frames, endOffset: pos16, bytesRead: pos16 - offset, blocks};
  }

  function decodeIT214(input, frames, options = {}) {
    return decodeCompressed(input, frames, options, false);
  }

  function decodeIT215(input, frames, options = {}) {
    return decodeCompressed(input, frames, options, true);
  }

  function decodeCompressed(input, frames, options, doubleDelta) {
    const cap = limits(options), v = inputView(input, cap), work = budget(cap);
    const offset = options.offset === undefined ? 0 : integer(options.offset, 'offset');
    const end = options.endOffset === undefined ? v.byteLength : integer(options.endOffset, 'endOffset');
    range(end, 0, v.byteLength);
    const bits = options.bits === undefined ? 8 : options.bits;
    if (bits !== 8 && bits !== 16) fail('UNSUPPORTED', 'compressed sample bits');
    const result = (bits === 16 ? decompress16 : decompress)(v, frames, offset, end, cap, work, doubleDelta);
    result.work = work.used;
    return result;
  }

  function header(v, offset) {
    range(offset, 80, v.byteLength); signature(v, offset, 'IMPS');
    const u8 = n => v.getUint8(offset + n), u32 = n => v.getUint32(offset + n, true);
    const flags = u8(18), length = u32(48);
    const loop = {enabled: !!(flags & 16), pingPong: !!(flags & 64), start: u32(52), end: u32(56)};
    const sustainLoop = {enabled: !!(flags & 32), pingPong: !!(flags & 128), start: u32(64), end: u32(68)};
    for (const l of [loop, sustainLoop]) {
      // Disabled loop coordinates/direction bits are retained verbatim.
      if (l.enabled && (l.start >= l.end || l.end > length)) fail('INVALID', 'sample loop range');
    }
    const present = !!(flags & 1);
    if (!present && length !== 0) fail('INVALID', 'absent sample has nonzero length');
    return {headerOffset: offset, rawHeader: new Uint8Array(v.buffer, v.byteOffset + offset, 80).slice(),
      present, flags, conversion: u8(46), length, dataOffset: u32(72),
      bits: flags & 2 ? 16 : 8, channels: flags & 4 ? 2 : 1, compressed: !!(flags & 8),
      globalVolume: u8(17), defaultVolume: u8(19), defaultPan: u8(47), c5Speed: u32(60),
      loop, sustainLoop, vibrato: {speed: u8(76), depth: u8(77), rate: u8(78), waveform: u8(79)}};
  }

  function parseSampleHeader(input, offset = 0, options = {}) {
    return header(inputView(input, limits(options)), offset);
  }

  // ITTECH Cvt bit1 orders 16-bit file words independently of bit0 signedness.
  // Center unsigned words exactly once; every consumer receives native signed PCM.
  function rawBigEndian16(v, offset, conversion) {
    return conversion === 2 ? v.getUint16(offset, false) - 32768 : v.getInt16(offset, false);
  }

  // OpenMPT DecodeInt16Delta8 / PTM8Dto16: one byte accumulator,
  // low byte first, then high byte. Only the source-backed mono route is admitted.
  function rawByteDelta16(v, offset, pcm) {
    let accumulator = 0;
    for (let i = 0; i < pcm.length; i++) {
      accumulator = (accumulator + v.getUint8(offset + i * 2)) & 255;
      const low = accumulator;
      accumulator = (accumulator + v.getUint8(offset + i * 2 + 1)) & 255;
      pcm[i] = low | (accumulator << 8);
    }
  }

  function integrateRawDelta(s) {
    if (s.conversion !== 5) return;
    // RAW Cvt5 is ONE scalar-width wrapping sum, over each complete plane.
    // Unlike compressed Cvt5, there is no second sum or IT214 block reset.
    for (const plane of s.channels === 2 ? s.pcmChannels : [s.pcm]) {
      let accumulator = 0;
      for (let i = 0; i < plane.length; i++) {
        plane[i] = accumulator + plane[i];
        accumulator = plane[i]; // signed Int8/Int16 assignment wraps at width
      }
    }
  }

  function loadITSampleTable(input, options = {}) {
    const cap = limits(options), v = inputView(input, cap), work = budget(cap);
    range(0, 192, v.byteLength); signature(v, 0, 'IMPM');
    const orders = v.getUint16(32, true), instruments = v.getUint16(34, true);
    const sampleCount = v.getUint16(36, true), patterns = v.getUint16(38, true);
    const compatibleVersion = v.getUint16(42, true);
    if (compatibleVersion < 0x214 || compatibleVersion > 0x215)
      fail('UNSUPPORTED', 'module compatible version');
    const pointers = instruments + sampleCount + patterns;
    if (sampleCount > cap.maxSamples || pointers > cap.maxPointers || orders > 256)
      fail('LIMIT', 'module table cap');
    const tableEnd = 192 + orders + 4 * pointers;
    range(0, tableEnd, v.byteLength); charge(work, tableEnd);
    const boundaries = [tableEnd, v.byteLength], protectedRanges = [[0, tableEnd]];
    // The optional song message is also a structure, never sample payload.
    const messageLength = v.getUint16(54, true), messageOffset = v.getUint32(56, true);
    if ((v.getUint16(46, true) & 1) && messageLength) {
      range(messageOffset, messageLength, v.byteLength);
      boundaries.push(messageOffset); protectedRanges.push([messageOffset, messageOffset + messageLength]);
    }
    let p = 192 + orders;
    const instrumentOffsets = [], sampleOffsets = [], patternOffsets = [];
    for (const [count, list, size] of [[instruments, instrumentOffsets, 554],
      [sampleCount, sampleOffsets, 80], [patterns, patternOffsets, 8]]) {
      for (let i = 0; i < count; i++, p += 4) {
        const ptr = v.getUint32(p, true); list.push(ptr);
        if (ptr === 0 && list !== sampleOffsets) continue;
        if (ptr < tableEnd) fail('INVALID', 'module pointer overlaps table');
        range(ptr, size, v.byteLength);
        // Only structural extents are read here; instrument/pattern semantics
        // remain outside this sample loader. Packed patterns include 8-byte header.
        const extent = list === patternOffsets ? 8 + v.getUint16(ptr, true) : size;
        range(ptr, extent, v.byteLength);
        boundaries.push(ptr); protectedRanges.push([ptr, ptr + extent]);
      }
    }
    // Reject overlapping structures, including duplicate sample headers.
    protectedRanges.sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < protectedRanges.length; i++)
      if (protectedRanges[i][0] < protectedRanges[i - 1][1]) fail('INVALID', 'overlapping module structures');
    const samples = sampleOffsets.map((ptr, i) => {
      charge(work, 80);
      return Object.assign(header(v, ptr), {index: i + 1});
    });
    let totalFrames = 0, decodedBytes = 0;
    for (const s of samples) {
      if (!s.present) continue;
      if ((s.bits !== 8 && s.bits !== 16) ||
          (s.channels !== 1 && s.channels !== 2) ||
          (s.compressed ? s.conversion !== 1 && s.conversion !== 5 : (s.conversion !== 0 && s.conversion !== 1 && s.conversion !== 5 &&
            !(s.bits === 16 && (s.conversion === 2 || s.conversion === 3)) &&
            !(s.bits === 16 && s.channels === 1 && s.conversion === 9))))
        fail('UNSUPPORTED', 'sample ' + s.index + ': requires raw8/16 (0/1/5), raw16 big-endian (2/3), raw16 mono byte-delta (9), or signed compressed (1/5)');
      // Cwt identifies the writer; cmwt bounds the format. Neither selects
      // integration: only compressed Cvt bit 2 does (it2play LoadIT).
      if (s.length > cap.maxFrames) fail('LIMIT', 'sample frame cap');
      totalFrames += s.length;
      if (totalFrames > cap.maxTotalFrames) fail('LIMIT', 'module frame cap');
      const bytes = s.length * (s.bits / 8) * s.channels;
      if (bytes > cap.maxSampleBytes) fail('LIMIT', 'sample byte cap');
      decodedBytes += bytes;
      if (decodedBytes > cap.maxDecodedBytes) fail('LIMIT', 'module decoded byte cap');
      if (s.length) {
        range(s.dataOffset, 1, v.byteLength);
        if (protectedRanges.some(([a, b]) => s.dataOffset >= a && s.dataOffset < b))
          fail('INVALID', 'sample data overlaps structure');
        boundaries.push(s.dataOffset);
      }
    }
    // All lengths/formats/aggregate allocation are checked before any PCM.
    if (decodedBytes > work.left) fail('LIMIT', 'module work cap before allocation');
    boundaries.sort((a, b) => a - b);
    // Raw data has no block prefix or next-data-pointer delimiter: ITTECH's
    // frame count gives its exact byte extent. Independent sample pointers may
    // alias (including interior starts), as in it2play's per-sample seek/read.
    // Retain our structural exclusion and validate ALL raw extents before PCM.
    for (const s of samples) if (s.present && s.length && !s.compressed) {
      const bytes = s.length * (s.bits / 8) * s.channels;
      if (s.channels === 2) range(s.dataOffset, bytes, v.byteLength);
      else if (s.bits === 16) range(s.dataOffset, bytes, v.byteLength);
      else range(s.dataOffset, s.length, v.byteLength);
      if (protectedRanges.some(([a, b]) => s.dataOffset < b && a < s.dataOffset + bytes))
        fail('INVALID', 'sample data overlaps structure');
    }
    // Both planes' complete declared block lengths (including padding) must
    // fit before any PCM allocation. A right plane follows ALL left blocks;
    // its byte offset cannot be inferred from decoded frame/byte counts.
    for (const s of samples) if (s.present && s.length && s.compressed && s.channels === 2) {
      const end = boundaries.find(n => n > s.dataOffset), blockFrames = s.bits === 16 ? 0x4000 : 0x8000;
      const right = compressedExtent(v, s.length, s.dataOffset, end, blockFrames);
      compressedExtent(v, s.length, right, end, blockFrames);
    }
    for (const s of samples) if (s.present && s.length && s.compressed && s.channels === 1 && s.bits === 16)
      compressed16Extent(v, s.length, s.dataOffset, boundaries.find(n => n > s.dataOffset));
    for (const s of samples) if (s.present && s.length && s.compressed && s.channels === 1 && s.bits === 8 && s.conversion === 5)
      compressedExtent(v, s.length, s.dataOffset, boundaries.find(n => n > s.dataOffset), 0x8000);
    for (const s of samples) {
      if (!s.present || !s.length) {
        s.pcm = s.bits === 16 ? new Int16Array(0) : new Int8Array(0); s.frames = 0; s.blocks = []; s.endOffset = s.dataOffset; s.bytesRead = 0;
        if (s.present && s.channels === 2) {
          s.pcmChannels = [s.pcm, s.bits === 16 ? new Int16Array(0) : new Int8Array(0)];
          delete s.pcm;
        }
        continue;
      }
      if (!s.compressed && s.channels === 2) {
        const planeBytes = s.length * (s.bits / 8), bytes = planeBytes * 2;
        charge(work, bytes);
        // IT raw stereo is two complete planes, not interleaved file data.
        // Length and loop coordinates count frames in EACH plane.
        const PCM = s.bits === 16 ? Int16Array : Int8Array;
        s.pcmChannels = [new PCM(s.length), new PCM(s.length)];
        for (let channel = 0; channel < 2; channel++) {
          const offset = s.dataOffset + channel * planeBytes;
          for (let i = 0; i < s.length; i++) s.pcmChannels[channel][i] = s.bits === 16 ?
            (s.conversion === 2 || s.conversion === 3 ? rawBigEndian16(v, offset + i * 2, s.conversion) :
              s.conversion === 0 ? v.getUint16(offset + i * 2, true) - 32768 : v.getInt16(offset + i * 2, true)) :
            (s.conversion === 0 ? v.getUint8(offset + i) - 128 : v.getInt8(offset + i));
        }
        Object.assign(s, {frames: s.length, blocks: [], endOffset: s.dataOffset + bytes, bytesRead: bytes});
        integrateRawDelta(s);
        continue;
      }
      if (!s.compressed) {
        charge(work, s.length);
        if (s.bits === 16) {
          charge(work, s.length);
          // File offsets (and sliced input byteOffsets) need not be aligned.
          // DataView supplies explicit little-endian signed words on any host.
          s.pcm = new Int16Array(s.length);
          if (s.conversion === 9) rawByteDelta16(v, s.dataOffset, s.pcm);
          else for (let i = 0; i < s.length; i++) s.pcm[i] = s.conversion === 2 || s.conversion === 3 ?
            rawBigEndian16(v, s.dataOffset + i * 2, s.conversion) : s.conversion === 0 ?
            v.getUint16(s.dataOffset + i * 2, true) - 32768 : v.getInt16(s.dataOffset + i * 2, true);
        } else {
          s.pcm = new Int8Array(s.length);
          if (s.conversion === 0) {
            // Offset binary has a unique zero at the midpoint. Center once;
            // all consumers retain the existing private signed PCM contract.
            for (let i = 0; i < s.length; i++) s.pcm[i] = v.getUint8(s.dataOffset + i) - 128;
          } else s.pcm.set(new Int8Array(v.buffer, v.byteOffset + s.dataOffset, s.length));
        }
        const bytes = s.length * (s.bits / 8);
        s.frames = s.length; s.blocks = []; s.endOffset = s.dataOffset + bytes; s.bytesRead = bytes;
        integrateRawDelta(s);
        continue;
      }
      const end = boundaries.find(n => n > s.dataOffset);
      if (s.channels === 2) {
        const decode = s.bits === 16 ? decompress16 : decompress;
        // Mono IT2148 accounting is historical; stereo charges every output
        // byte, as IT2158 and both 16-bit decoders already do internally.
        if (s.bits === 8 && s.conversion === 1) charge(work, s.length * 2);
        const left = decode(v, s.length, s.dataOffset, end, cap, work, s.conversion === 5);
        const right = decode(v, s.length, left.endOffset, end, cap, work, s.conversion === 5);
        s.pcmChannels = [left.pcm, right.pcm];
        s.frames = s.length; s.endOffset = right.endOffset; s.bytesRead = right.endOffset - s.dataOffset;
        s.blocks = [left, right].flatMap((plane, channel) => plane.blocks.map(b => ({...b, channel})));
        continue;
      }
      Object.assign(s, (s.bits === 16 ? decompress16 : decompress)(v, s.length, s.dataOffset, end, cap, work, s.conversion === 5));
    }
    return {samples, totalFrames, work: work.used, compatibleVersion,
      createdVersion: v.getUint16(40, true), flags: v.getUint16(44, true),
      orders, instruments, patterns, instrumentOffsets, patternOffsets};
  }

  return Object.freeze({decodeIT214, decodeIT215, parseSampleHeader, loadITSampleTable, ITSampleError, LIMITS});
});
