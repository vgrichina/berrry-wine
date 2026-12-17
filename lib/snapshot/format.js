'use strict';
// snapshot/format.js -- the WASNAP container (Node; stage D adds a browser codec).
//
//   tl;dr
//   'WSNP' u32 formatVersion
//   chunk* { tag[4] u32 idLen id u8 codec(0 raw,1 zstd,2 zlib/DEFLATE) u8 pad[3]
//            u32 rawLenLo u32 rawLenHi u32 storedLenLo u32 storedLenHi
//            sha256(raw)[32] payload }
//   'WEND' sha256(concat of chunk sha256s)
//
//   Tags: META (JSON) . MEMM (pages) . GLOB (JSON globals per instance)
//         HOST (one per registered part: u32 jsonLen json u32 nBlobs {u32 len bytes}*)
//   writeSnapshot(path, chunks)  readSnapshot(path) -> chunks (sha-checked)
const fs = require('fs');
const zlib = require('zlib');
const crypto = require('crypto');
const { MAX_LENGTH } = require('buffer').constants;

const MAGIC = 'WSNP', TRAILER = 'WEND', FORMAT_VERSION = 1;
const sha = b => crypto.createHash('sha256').update(b).digest();

function u32(n) { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0); return b; }

function encodeHost(json, blobs) {
  const j = Buffer.from(JSON.stringify(json === undefined ? null : json));
  const parts = [u32(j.length), j, u32(blobs.length)];
  for (const b of blobs) { parts.push(u32(b.length), Buffer.from(b.buffer, b.byteOffset, b.length)); }
  return Buffer.concat(parts);
}
function decodeHost(buf) {
  let p = 0;
  // All spans belong to this Buffer view, not its backing ArrayBuffer:
  // raw chunks can share that allocation with the following chunk/trailer.
  const take = (length, field) => {
    if (length > buf.length - p) throw new Error(`snapshot: truncated HOST ${field}`);
    const start = p; p += length;
    return start;
  };
  const jl = buf.readUInt32LE(take(4, 'JSON length'));
  const jp = take(jl, 'JSON');
  const json = JSON.parse(buf.toString('utf8', jp, jp + jl));
  const n = buf.readUInt32LE(take(4, 'blob count'));
  const blobs = [];
  for (let i = 0; i < n; i++) {
    const l = buf.readUInt32LE(take(4, 'blob length'));
    const start = take(l, 'blob');
    blobs.push(new Uint8Array(buf.buffer, buf.byteOffset + start, l).slice());
  }
  if (p !== buf.length) throw new Error('snapshot: trailing HOST bytes');
  return { json, blobs };
}

// One byte-identical encoder serves ordinary files and exact reference storage.
function* encodedSnapshot(chunks) {
  const digests = crypto.createHash('sha256');
  yield { key: "header", bytes: Buffer.concat([Buffer.from(MAGIC), u32(FORMAT_VERSION)]) };
  for (const c of chunks) {
    const raw = c.data;
    const d = sha(raw);
    digests.update(d);
    // Codec 2 is zlib-wrapped DEFLATE (not raw DEFLATE or gzip). Version 1
    // reserves explicit codec tags; older readers reject this new tag.
    const codecId = !c.compress ? 0 : typeof zlib.zstdCompressSync === 'function' ? 1 : 2;
    const stored = codecId === 1 ? zlib.zstdCompressSync(raw, {
      params: { [zlib.constants.ZSTD_c_compressionLevel]: 3 } })
      : codecId === 2 ? zlib.deflateSync(raw) : raw;
    const id = Buffer.from(c.id || '');
    const head = Buffer.alloc(4 + 4);
    head.write(c.tag, 0, 4, 'latin1');
    head.writeUInt32LE(id.length, 4);
    const lens = Buffer.alloc(4 + 16);
    lens[0] = codecId;
    lens.writeUInt32LE(raw.length >>> 0, 4); lens.writeUInt32LE(Math.floor(raw.length / 2 ** 32), 8);
    lens.writeUInt32LE(stored.length >>> 0, 12); lens.writeUInt32LE(Math.floor(stored.length / 2 ** 32), 16);
    yield { key: c.tag + "/" + (c.id || ""), bytes: Buffer.concat([head, id, lens, d, stored]) };
  }
  yield { key: "trailer", bytes: Buffer.concat([Buffer.from(TRAILER), digests.digest()]) };
}

// Storage options affect only representation, never snapshot state or admission.
function writeSnapshot(file, chunks, reference) {
  if (reference?.kind === 'page-delta') return require('./page-delta').write(file,
    Buffer.concat(Array.from(encodedSnapshot(chunks), p => p.bytes)), reference);
  if (reference?.kind === 'delta') return writeDeltaSnapshot(file, chunks, reference);
  if (reference) return require('./references').write(file, encodedSnapshot(chunks), reference);
  const tmp = file + '.tmp-' + crypto.randomUUID();
  let fd = fs.openSync(tmp, 'wx');
  try {
    for (const { bytes } of encodedSnapshot(chunks)) fs.writeFileSync(fd, bytes);
    fs.closeSync(fd); fd = null;
    fs.renameSync(tmp, file);
  } catch (error) {
    if (fd !== null) { try { fs.closeSync(fd); } catch {} }
    try { fs.unlinkSync(tmp); } catch {}
    throw error;
  }
}

async function writeDeltaSnapshot(file, chunks, options) {
  const storage = require('./phase-storage'), patch = file + '.patch.zst';
  if (fs.existsSync(file) || fs.existsSync(patch)) throw Error('snapshot delta: fresh output required');
  const tmp = file + '.tmp-' + crypto.randomUUID(); let manifestFD, published = false;
  try {
    // Reserve room for the complete receipt within the same output cap.
    const receiptBytes = 8192;
    if (!Number.isSafeInteger(options.maxOutputBytes) || options.maxOutputBytes <= receiptBytes)
      throw Error('snapshot delta: finite output cap must include receipt');
    const manifest = await storage.archiveChunks(Array.from(encodedSnapshot(chunks), p => p.bytes),
      options.base, patch, { ...options, maxOutputBytes: options.maxOutputBytes - receiptBytes });
    const encoded = Buffer.from(JSON.stringify(manifest) + '\n');
    if (encoded.length > receiptBytes) throw Error('snapshot delta: receipt bound');
    const disk = fs.statfsSync(require('node:path').dirname(file));
    if (disk.bavail * disk.bsize - encoded.length - 8192 < options.minimumFreeBytes)
      throw Error('snapshot delta: actual free disk floor');
    manifestFD = fs.openSync(tmp, 'wx'); fs.writeFileSync(manifestFD, encoded); fs.fsyncSync(manifestFD);
    fs.closeSync(manifestFD); manifestFD = null;
    storage.verified(manifest.base); storage.verified(manifest.patch);
    fs.renameSync(tmp, file); published = true;
    const dir = fs.openSync(require('node:path').dirname(file), 'r');
    try { fs.fsyncSync(dir); } finally { fs.closeSync(dir); }
    return { bytes: manifest.patch.bytes + encoded.length, originalBytes: manifest.original.bytes,
      originalSha256: manifest.original.sha256 };
  } catch (e) {
    if (manifestFD !== undefined && manifestFD !== null) try { fs.closeSync(manifestFD); } catch {}
    for (const f of [tmp, patch, ...(published ? [file] : [])]) try { fs.unlinkSync(f); } catch {}
    throw e;
  }
}

function readSnapshot(file, { verify = true } = {}) {
  const stored = fs.readFileSync(file);
  const buf = stored.toString('latin1', 0, 4) === MAGIC ? stored
    : JSON.parse(stored).kind === 'exact-snapshot-zstd-delta'
      ? require('./phase-storage').readBuffer(JSON.parse(stored))
      : JSON.parse(stored).kind === 'exact-snapshot-page-delta'
        ? require('./page-delta').read(JSON.parse(stored)) : require('./references').read(file, stored);
  if (buf.toString('latin1', 0, 4) !== MAGIC) throw new Error(`snapshot: ${file} is not a WASNAP file`);
  const ver = buf.readUInt32LE(4);
  if (ver !== FORMAT_VERSION) throw new Error(`snapshot: format version ${ver} != ${FORMAT_VERSION}`);
  let p = 8;
  const chunks = [], digests = [];
  while (true) {
    const tag = buf.toString('latin1', p, p + 4);
    if (tag === TRAILER) {
      // Framing is mandatory even when callers opt out of hash verification.
      if (buf.length - p < 36) throw new Error('snapshot: truncated trailer');
      if (buf.length - p > 36) throw new Error('snapshot: trailing bytes');
      const want = buf.subarray(p + 4, p + 36);
      if (verify && !sha(Buffer.concat(digests)).equals(want)) throw new Error('snapshot: trailer digest mismatch');
      break;
    }
    if (p + 8 > buf.length) throw new Error('snapshot: truncated file');
    const idLen = buf.readUInt32LE(p + 4); p += 8;
    const id = buf.toString('utf8', p, p + idLen); p += idLen;
    const codecId = buf[p];
    const rawLen = buf.readUInt32LE(p + 4) + buf.readUInt32LE(p + 8) * 2 ** 32;
    const storedLen = buf.readUInt32LE(p + 12) + buf.readUInt32LE(p + 16) * 2 ** 32;
    p += 20;
    const d = buf.subarray(p, p + 32); p += 32;
    if (p + storedLen > buf.length) throw new Error(`snapshot: truncated chunk ${tag}/${id}`);
    const stored = buf.subarray(p, p + storedLen); p += storedLen;
    if (!Number.isSafeInteger(rawLen) || rawLen > MAX_LENGTH)
      throw new Error(`snapshot: chunk ${tag}/${id} unsupported raw length`);
    if (codecId === 1 && typeof zlib.zstdDecompressSync !== 'function')
      throw new Error('snapshot: zstd-compressed snapshot requires a Node host with zstd support');
    // Node's convenience codecs require a positive output limit. Empty chunks
    // use the minimum of one byte and still require an exact zero length below.
    const maxOutputLength = Math.max(1, rawLen);
    let data;
    try {
      if (codecId === 2) {
        const inflated = zlib.inflateSync(stored, { info: true, maxOutputLength });
        // inflate stops at the first zlib stream, leaving any suffix unread.
        // Encoded framing, like rawLen below, is checked even without hashes.
        if (inflated.engine.bytesWritten !== storedLen)
          throw new Error(`snapshot: chunk ${tag}/${id} compressed length mismatch`);
        data = inflated.buffer;
      } else {
        data = codecId === 1 ? zlib.zstdDecompressSync(stored, { maxOutputLength }) : codecId === 0 ? stored : null;
      }
    } catch (error) {
      if (error.code === 'ERR_BUFFER_TOO_LARGE')
        throw new Error(`snapshot: chunk ${tag}/${id} length mismatch`, { cause: error });
      throw error;
    }
    if (!data) throw new Error(`snapshot: unknown codec ${codecId}`);
    if (data.length !== rawLen) throw new Error(`snapshot: chunk ${tag}/${id} length mismatch`);
    if (verify && !sha(data).equals(d)) throw new Error(`snapshot: chunk ${tag}/${id} digest mismatch`);
    digests.push(Buffer.from(d));
    chunks.push({ tag, id, data, stored: storedLen });
  }
  return chunks;
}

module.exports = { writeSnapshot, readSnapshot, encodeHost, decodeHost, FORMAT_VERSION, sha };
