'use strict';
// Lossless transport only: concatenated standard gzip members, never new WARP
// events. Reuse retention's bounded gzip mechanism without a raw staging file.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const { Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const L = require('./log-format.js');
const CHUNK = 1024 * 1024, MAX_SEGMENTS = 10000, FLOOR = 1500000000;
const check = (v, m) => { if (!v) throw Error('WARP gzip: ' + m); };
const hash = () => crypto.createHash('sha256');
function guard(file, bytes) {
  const s = fs.statfsSync(path.dirname(file));
  check(s.bavail * s.bsize - bytes - 4096 >= FLOOR, 'disk floor');
}
function writeAll(fd, b) {
  let at = 0;
  while (at < b.length) {
    const n = fs.writeSync(fd, b, at, b.length - at);
    check(n > 0, 'short write'); at += n;
  }
}
class GzipTransport {
  constructor(file) {
    this.file = file; this.rows = []; this.current = null;
    check(!fs.existsSync(file + '.transport.json'), 'destination manifest exists');
  }
  openSync(file) {
    check(!this.current && this.rows.length < MAX_SEGMENTS, 'segment limit or open segment');
    const index = this.rows.length;
    check(file === (index ? L.segmentPath(this.file, index) : this.file), 'segment order');
    guard(file, 0);
    const fd = fs.openSync(file, 'wx', 0o600);
    this.current = { fd, file, index, bytes: 0, gzipBytes: 0, raw: hash(), packed: hash() };
    return fd;
  }
  writeSync(fd, bytes) {
    const s = this.current; check(s && s.fd === fd, 'write descriptor');
    for (let at = 0; at < bytes.length; at += CHUNK) {
      const raw = bytes.subarray(at, at + CHUNK);
      const packed = zlib.gzipSync(raw, { level: 9 });
      guard(s.file, packed.length); writeAll(fd, packed);
      s.raw.update(raw); s.packed.update(packed);
      s.bytes += raw.length; s.gzipBytes += packed.length;
    }
  }
  closeSync(fd) {
    const s = this.current; check(s && s.fd === fd, 'close descriptor');
    try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); this.current = null; }
    this.rows.push({ index: s.index, bytes: s.bytes, gzipBytes: s.gzipBytes,
      sha256: s.raw.digest('hex'), gzipSha256: s.packed.digest('hex') });
  }
  finish() {
    check(!this.current && this.rows.length > 0, 'unfinished segment');
    const b = Buffer.from(JSON.stringify({ version: 1, codec: 'gzip', chunkBytes: CHUNK, segments: this.rows }) + '\n');
    const file = this.file + '.transport.json'; guard(file, b.length);
    const fd = fs.openSync(file, 'wx', 0o600);
    try { writeAll(fd, b); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  }
  abort() {
    if (this.current) {
      const fd = this.current.fd; this.current = null;
      fs.closeSync(fd);
    }
  }
}

// Explicit recovery to a NEW directory. Success is returned only after every
// compressed/decoded digest and segment boundary has been checked.
// The ordinary replayer remains responsible for semantic/end-state validation.
async function recover(file, output) {
  check(path.resolve(file) !== path.resolve(output), 'source equals destination');
  const manifestPath = file + '.transport.json';
  check(fs.statSync(manifestPath).size <= 4 * 1024 * 1024, 'manifest limit');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  check(manifest.version === 1 && manifest.codec === 'gzip' && manifest.chunkBytes === CHUNK &&
    Array.isArray(manifest.segments) && manifest.segments.length > 0 && manifest.segments.length <= MAX_SEGMENTS, 'manifest');
  const outputDir = path.dirname(path.resolve(output));
  // Require a new directory so failure cannot leave a misleading mixed chain.
  fs.mkdirSync(outputDir);
  let success = false, wasmFnv;
  try {
    for (let i = 0; i < manifest.segments.length; i++) {
      const row = manifest.segments[i];
      check(row.index === i && Number.isSafeInteger(row.bytes) && row.bytes >= (i ? 12 : 32) &&
        Number.isSafeInteger(row.gzipBytes) && row.gzipBytes > 0 &&
        /^[0-9a-f]{64}$/.test(row.sha256) && /^[0-9a-f]{64}$/.test(row.gzipSha256), 'segment metadata');
      const source = i ? L.segmentPath(file, i) : file, dest = i ? L.segmentPath(output, i) : output;
      check(fs.statSync(source).size === row.gzipBytes, 'compressed size ' + i);
      // Check compressed bytes BEFORE decompression (including gzip trailers).
      const packed = hash();
      for await (const b of fs.createReadStream(source, { highWaterMark: CHUNK })) packed.update(b);
      check(packed.digest('hex') === row.gzipSha256, 'compressed digest ' + i);
      let bytes = 0, head = Buffer.alloc(0), tail = Buffer.alloc(0); const raw = hash();
      const verify = new Transform({ transform(b, enc, cb) {
        try {
          bytes += b.length; check(bytes <= row.bytes, 'decoded size ' + i); guard(dest, b.length);
          raw.update(b);
          if (head.length < 32) head = Buffer.concat([head, b.subarray(0, 32 - head.length)]);
          tail = Buffer.concat([tail, b]).subarray(-8);
          cb(null, b);
        } catch (e) { cb(e); }
      } });
      await pipeline(fs.createReadStream(source, { highWaterMark: CHUNK }), zlib.createGunzip({ chunkSize: 64 * 1024 }),
        verify, fs.createWriteStream(dest, { flags: 'wx', mode: 0o600 }));
      check(bytes === row.bytes && raw.digest('hex') === row.sha256, 'decoded digest/size ' + i);
      if (!i) {
        check(head.readUInt32LE(0) === L.MAGIC && head.readUInt32LE(4) === L.VERSION, 'WARP v3 header');
        wasmFnv = head.readUInt32LE(28);
      } else check(head.readUInt32LE(0) === L.SEG_MAGIC && head.readUInt32LE(4) === i && head.readUInt32LE(8) === wasmFnv, 'segment linkage ' + i);
      if (i + 1 < manifest.segments.length) check(tail.readUInt32LE(0) === L.T_SEG && tail.readUInt32LE(4) === i + 1, 'SEG boundary ' + i);
      else check(tail.readUInt32LE(4) === L.T_END, 'missing END');
    }
    success = true;
    return { complete: true, segments: manifest.segments.length, decodedBytes: manifest.segments.reduce((n, r) => n + r.bytes, 0), output };
  } finally { if (!success) fs.rmSync(outputDir, { recursive: true, force: true }); }
}
module.exports = { GzipTransport, recover, CHUNK };
if (require.main === module) {
  const args = process.argv.slice(2), get = key => args.find(a => a.startsWith('--' + key + '='))?.slice(key.length + 3);
  if (args[0] !== 'recover' || !get('log') || !get('out')) {
    console.error('Usage: node tools/wasm-replay/gzip-transport.cjs recover --log=R.warp.gz --out=NEW_DIRECTORY/R.warp'); process.exitCode = 1;
  } else recover(get('log'), get('out')).then(r => console.log(JSON.stringify(r))).catch(e => { console.error(e.message); process.exitCode = 1; });
}
