'use strict';
// Metadata inspection only. Never substitutes for format.readSnapshot/restore.
// Extracted from the perf-gate raw-META reader; scan framing through EOF rather
// than returning at META. Payloads other than META are never read or decoded.
const fs = require('node:fs');
const crypto = require('node:crypto');
const { FORMAT_VERSION, sha } = require('./format');

const MAX_METADATA_BYTES = 1024 * 1024;
const MAX_ID_BYTES = 64 * 1024;
const MAX_CHUNKS = 100000;
const check = (v, message) => { if (!v) throw Error(`snapshot metadata: ${message}`); };

function readSnapshotMetadata(file) {
  const fd = fs.openSync(file, 'r');
  try {
    const stat = fs.fstatSync(fd);
    const size = stat.size;
    check(stat.isFile() && Number.isSafeInteger(size), 'unsupported file type/size');
    // Subtraction checks precede every read and seek; no unchecked u64 sum is
    // ever used as a file offset. Fixed headers and raw META bound allocations.
    const span = (pos, n) => check(Number.isSafeInteger(pos) && Number.isSafeInteger(n) &&
      pos >= 0 && n >= 0 && pos <= size && n <= size - pos, 'truncated input or invalid span');
    const bytes = (n, pos) => {
      span(pos, n);
      const b = Buffer.alloc(n);
      let done = 0;
      while (done < n) {
        const got = fs.readSync(fd, b, done, n - done, pos + done);
        check(got > 0, 'short read (input truncated while reading)');
        done += got;
      }
      return b;
    };
    const header = bytes(8, 0);
    check(header.toString('latin1', 0, 4) === 'WSNP', 'not a WASNAP file');
    check(header.readUInt32LE(4) === FORMAT_VERSION, 'unsupported format version');
    const trailerHash = crypto.createHash('sha256');
    let pos = 8, chunkCount = 0, skippedChunks = 0, skippedStoredBytes = 0;
    let metadata, seenMeta = false;
    while (true) {
      const tag = bytes(4, pos).toString('latin1');
      if (tag === 'WEND') {
        check(size - pos === 36, 'truncated trailer or trailing bytes');
        check(trailerHash.digest().equals(bytes(32, pos + 4)), 'trailer digest mismatch');
        check(seenMeta, 'required META missing');
        break;
      }
      check(++chunkCount <= MAX_CHUNKS, 'chunk count limit exceeded');
      const idLength = bytes(4, pos + 4).readUInt32LE(0);
      check(idLength <= MAX_ID_BYTES, 'chunk id length limit exceeded');
      pos += 8;
      span(pos, idLength); pos += idLength;
      const lens = bytes(52, pos); pos += 52;
      const raw = lens.readUInt32LE(4) + lens.readUInt32LE(8) * 2 ** 32;
      const stored = lens.readUInt32LE(12) + lens.readUInt32LE(16) * 2 ** 32;
      check(Number.isSafeInteger(raw) && Number.isSafeInteger(stored), 'unsafe chunk length');
      span(pos, stored);
      if (lens[0] === 0) check(raw === stored, 'raw/stored length mismatch');
      const digest = lens.subarray(20, 52);
      trailerHash.update(digest);
      if (tag === 'META') {
        check(!seenMeta, 'duplicate META'); seenMeta = true;
        check(lens[0] === 0, `unsupported META codec ${lens[0]} (raw codec 0 required)`);
        check(raw <= MAX_METADATA_BYTES, 'META size limit exceeded');
        const data = bytes(stored, pos);
        check(sha(data).equals(digest), 'META hash/digest mismatch');
        metadata = JSON.parse(data.toString('utf8'));
      } else {
        skippedChunks++;
        check(Number.isSafeInteger(skippedStoredBytes + stored), 'unsafe skipped byte total');
        skippedStoredBytes += stored;
      }
      pos += stored;
    }
    // Detect ordinary concurrent truncation/growth. This is not a lock or an
    // authenticity guarantee; inspect immutable checkpoints.
    check(fs.fstatSync(fd).size === size, 'file size changed during inspection');
    return { metadata, verification: {
      scope: 'metadata-only', framing: 'checked through exact trailer/end',
      metadataDigest: 'verified', trailerDigest: 'verified against declared chunk digests only',
      skippedChunkPayloads: 'NOT verified (not read or decompressed)',
      restoreValidation: 'not performed', chunkCount, skippedChunks, skippedStoredBytes,
    } };
  } finally { fs.closeSync(fd); }
}

module.exports = { readSnapshotMetadata, MAX_METADATA_BYTES, MAX_ID_BYTES, MAX_CHUNKS };
