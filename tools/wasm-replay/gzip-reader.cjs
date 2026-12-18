'use strict';

// Node's maintained replay consumer can decode one authenticated segment in
// RAM. No raw file, cache, source mutation or OutputBudget reservation: this
// reader writes nothing. Callers still account for their own output receipts.
const fs = require('node:fs');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const L = require('./log-format.js');
const { CHUNK } = require('./gzip-transport.cjs');
const DEFAULT_MAX_SEGMENT_BYTES = 128 * 1024 * 1024;
const MAX_SEGMENT_BYTES = 512 * 1024 * 1024;
const MANIFEST_LIMIT = 4 * 1024 * 1024;
const check = (v, m) => { if (!v) throw Error('WARP gzip reader: ' + m); };
const sha = b => crypto.createHash('sha256').update(b).digest('hex');

// Bound allocations before reading, even if a source changes after stat. A
// short/growing file fails rather than accepting a prefix or an unbounded read.
function readExact(file, size) {
  const fd = fs.openSync(file, 'r');
  try {
    check(fs.fstatSync(fd).isFile() && fs.fstatSync(fd).size === size, 'file size ' + file);
    const b = Buffer.allocUnsafe(size);
    let at = 0;
    while (at < size) {
      const n = fs.readSync(fd, b, at, size - at, null);
      check(n > 0, 'truncated file ' + file); at += n;
    }
    check(fs.readSync(fd, Buffer.alloc(1), 0, 1, null) === 0, 'growing file ' + file);
    return b;
  } finally { fs.closeSync(fd); }
}

function createGzipReader(file, opts = {}) {
  const limit = opts.maxSegmentBytes ?? DEFAULT_MAX_SEGMENT_BYTES;
  check(Number.isSafeInteger(limit) && limit >= 32 && limit <= MAX_SEGMENT_BYTES,
    'maxSegmentBytes must be an integer in 32..' + MAX_SEGMENT_BYTES);
  const manifestFile = file + '.transport.json', size = fs.statSync(manifestFile).size;
  check(size > 0 && size <= MANIFEST_LIMIT, 'manifest limit');
  const manifest = JSON.parse(readExact(manifestFile, size));
  check(manifest.version === 1 && manifest.codec === 'gzip' && manifest.chunkBytes === CHUNK &&
    Array.isArray(manifest.segments) && manifest.segments.length > 0 && manifest.segments.length <= 10000, 'manifest');
  // Validate ALL rows before loading anything. Both stored and decoded byte
  // sizes have the same finite cap; compression is never assumed to shrink.
  manifest.segments.forEach((r, i) => {
    check(r && r.index === i && Number.isSafeInteger(r.bytes) && r.bytes >= (i ? 12 : 32) && r.bytes % 4 === 0 &&
      Number.isSafeInteger(r.gzipBytes) && r.gzipBytes > 0 &&
      /^[0-9a-f]{64}$/.test(r.sha256) && /^[0-9a-f]{64}$/.test(r.gzipSha256), 'segment metadata ' + i);
    check(r.bytes <= limit && r.gzipBytes <= limit, 'segment size limit ' + i);
  });
  let next = 0, wasmFnv;
  function segment(index) {
    check(index === next && index < manifest.segments.length, 'segment order ' + index);
    const row = manifest.segments[index], source = index ? L.segmentPath(file, index) : file;
    const store = require('./snapshot-gzip-store.cjs');
    const packed = store.isStored(source) ? store.readPacked(source, row.gzipBytes) : readExact(source, row.gzipBytes);
    check(sha(packed) === row.gzipSha256, 'compressed digest ' + index);
    // gunzip accepts concatenated members and validates their trailers. Its
    // output limit is the exact declared size, bounded above before any read.
    const raw = zlib.gunzipSync(packed, { maxOutputLength: row.bytes });
    check(raw.length === row.bytes && sha(raw) === row.sha256, 'decoded digest/size ' + index);
    if (!index) {
      check(raw.readUInt32LE(0) === L.MAGIC && raw.readUInt32LE(4) === L.VERSION, 'WARP v3 header');
      wasmFnv = raw.readUInt32LE(28);
    } else check(raw.readUInt32LE(0) === L.SEG_MAGIC && raw.readUInt32LE(4) === index &&
      raw.readUInt32LE(8) === wasmFnv, 'segment linkage ' + index);
    if (index + 1 < manifest.segments.length)
      check(raw.readUInt32LE(raw.length - 8) === L.T_SEG && raw.readUInt32LE(raw.length - 4) === index + 1, 'SEG boundary ' + index);
    else check(raw.readUInt32LE(raw.length - 4) === L.T_END, 'missing END');
    next++;
    // Buffer offsets from native zlib are word aligned. Keep an explicit
    // fallback rather than silently dropping bytes on a different allocator.
    if (raw.byteOffset % 4) return new Uint32Array(Uint8Array.from(raw).buffer);
    return new Uint32Array(raw.buffer, raw.byteOffset, raw.length / 4);
  }
  // Preflight the complete authenticated chain before a native shell starts.
  // Discard each allocation immediately. Replay reads verify the SAME pinned
  // manifest again, so a changed source cannot slip in after preflight.
  function verifyAll(checkpoint = () => {}) {
    check(next === 0, 'preflight after reads');
    for (let i = 0; i < manifest.segments.length; i++) { checkpoint(); segment(i); }
    checkpoint();
    next = 0;
  }
  return { segment, verifyAll, segments: manifest.segments.length, maxSegmentBytes: limit };
}

module.exports = { createGzipReader, DEFAULT_MAX_SEGMENT_BYTES, MAX_SEGMENT_BYTES };
