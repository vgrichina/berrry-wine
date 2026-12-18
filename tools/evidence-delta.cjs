'use strict';

// Storage only: no parsing or normalization of native code. Inputs are never
// changed. A caller may retire its staging copy only after pack's NEW-path proof.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const z = require('node:zlib');
const { pipeline } = require('node:stream/promises');
const { Readable } = require('node:stream');
const HWM = 65536, MAX_RAW = 32 * 1024 * 1024, MAX_ENTRIES = 262144;
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const equal = (a, b) => a.bytes === b.bytes && a.sha256 === b.sha256;
function sync(file) { const fd = fs.openSync(file, 'r'); try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); } }
async function hash(file) {
  const h = crypto.createHash('sha256'); let bytes = 0;
  for await (const b of fs.createReadStream(file, { highWaterMark: HWM })) { bytes += b.length; h.update(b); }
  return { bytes, sha256: h.digest('hex') };
}
function decoded(file) { return fs.createReadStream(file, { highWaterMark: HWM }).compose(z.createGunzip()); }
async function* bounded(source, limit) {
  let bytes = 0;
  for await (const b of source) { bytes += b.length; if (bytes > limit) throw Error('byte bound exceeded'); yield b; }
}
async function* chunks(source) {
  let b = Buffer.alloc(1024), n = 0, h = 0;
  for await (const input of bounded(source, MAX_RAW)) for (const byte of input) {
    b[n++] = byte; h = ((h << 1) + ((byte * 2654435761) >>> 0)) >>> 0;
    if (n >= 32 && ((h & 127) === 0 || n === 1024)) {
      yield Buffer.from(b.subarray(0, n)); n = 0; h = 0;
    }
  }
  if (n) yield Buffer.from(b.subarray(0, n));
}
async function index(file) {
  const map = new Map(); let offset = 0, entries = 0;
  for await (const b of chunks(decoded(file))) {
    if (++entries > MAX_ENTRIES) throw Error('donor index bound exceeded');
    const key = sha(b); if (!map.has(key)) map.set(key, { offset, bytes: b.length });
    offset += b.length;
  }
  return map;
}
async function write(source, dest, limit) {
  try { await pipeline(Readable.from(bounded(source, limit)), fs.createWriteStream(dest, { flags: 'wx', highWaterMark: HWM })); sync(dest); }
  catch (e) { throw e; } // Partial files belong to the exclusive transaction directory.
}
// Each operation owns an exclusive directory. SIGKILL leaves an explicitly
// incomplete directory; public restore requires the final proof.json receipt.
async function transaction(dir, work) {
  fs.mkdirSync(dir); // Never clean up an existing caller/peer path.
  try { const r = await work(); sync(dir); return r; }
  catch (e) { fs.rmSync(dir, { recursive: true }); throw e; }
}
function validate(m) {
  if (m.format !== 'native-gzip-delta-v1' || m.gzipLevel !== 6) throw Error('unknown format');
  for (const p of [m.donor, m.target, m.raw, m.payload]) {
    if (!p || !Number.isSafeInteger(p.bytes) || p.bytes < 0 || !/^[a-f0-9]{64}$/.test(p.sha256)) throw Error('invalid pin');
  }
  if (m.raw.bytes > MAX_RAW || m.payload.bytes > MAX_RAW + HWM) throw Error('archive bound exceeded');
}
async function recover(archive, donor, outputDir) {
  if (fs.statSync(path.join(archive, 'manifest.json')).size > 65536) throw Error('manifest bound exceeded');
  const m = JSON.parse(fs.readFileSync(path.join(archive, 'manifest.json'), 'utf8'));
  validate(m);
  if (!equal(await hash(donor), m.donor)) throw Error('donor identity mismatch');
  const payload = path.join(archive, 'delta.gz');
  if (!equal(await hash(payload), m.payload)) throw Error('payload identity mismatch');
  return transaction(outputDir, async () => {
    const rawDonor = path.join(outputDir, 'donor.raw');
    await write(decoded(donor), rawDonor, MAX_RAW);
    const fd = fs.openSync(rawDonor, 'r'), donorBytes = fs.fstatSync(fd).size;
    const rawHash = crypto.createHash('sha256'); let rawBytes = 0;
    async function* reconstruct() {
      // Parse records incrementally, retaining at most one 1024-byte chunk.
      let pending = Buffer.alloc(0), expect = 9, header = null;
      for await (const b of bounded(decoded(payload), MAX_RAW * 2)) {
        let pos = 0;
        while (pos < b.length) {
          const take = Math.min(expect - pending.length, b.length - pos);
          pending = Buffer.concat([pending, b.subarray(pos, pos + take)]); pos += take;
          if (pending.length !== expect) continue;
          if (!header) {
            const type = pending[0], offset = pending.readUInt32LE(1), bytes = pending.readUInt32LE(5);
            if ((type !== 0 && type !== 1) || bytes < 1 || bytes > 1024) throw Error('invalid record');
            pending = Buffer.alloc(0);
            if (type === 0) { if (offset !== 0) throw Error('invalid literal'); header = { bytes }; expect = bytes; continue; }
            if (offset + bytes > donorBytes) throw Error('donor range');
            const out = Buffer.alloc(bytes);
            if (fs.readSync(fd, out, 0, bytes, offset) !== bytes) throw Error('short donor read');
            rawHash.update(out); rawBytes += bytes;
            if (rawBytes > m.raw.bytes) throw Error('output bound exceeded');
            yield out;
          } else {
            rawHash.update(pending); rawBytes += pending.length;
            if (rawBytes > m.raw.bytes) throw Error('output bound exceeded');
            yield pending; pending = Buffer.alloc(0); header = null; expect = 9;
          }
        }
      }
      if (pending.length || header) throw Error('truncated record');
      if (!equal({ bytes: rawBytes, sha256: rawHash.digest('hex') }, m.raw)) throw Error('raw reconstruction mismatch');
    }
    const output = path.join(outputDir, 'restored.gz');
    try { await write(Readable.from(reconstruct()).compose(z.createGzip({ level: 6 })), output, m.target.bytes); }
    finally { fs.closeSync(fd); }
    const actual = await hash(output);
    if (!equal(actual, m.target)) throw Error('compressed reconstruction mismatch (including gzip headers)');
    if (!equal(await hash(donor), m.donor)) throw Error('donor changed during recovery');
    fs.unlinkSync(rawDonor);
    return { ...actual, path: output, actualNewPath: true };
  });
}
async function pack(target, donor, archive, provenance) {
  if (!provenance || typeof provenance !== 'object') throw Error('provenance required');
  return transaction(archive, async () => {
    const targetPin = await hash(target), donorPin = await hash(donor), map = await index(donor);
    const rawHash = crypto.createHash('sha256'); let bytes = 0, references = 0, literals = 0;
    async function* records() {
      for await (const b of chunks(decoded(target))) {
        rawHash.update(b); bytes += b.length;
        const match = map.get(sha(b)), record = Buffer.alloc(9);
        record[0] = match ? 1 : 0; record.writeUInt32LE(match ? match.offset : 0, 1); record.writeUInt32LE(b.length, 5);
        yield record;
        if (match) references += b.length; else { literals += b.length; yield b; }
      }
    }
    const payload = path.join(archive, 'delta.gz');
    await write(Readable.from(records()).compose(z.createGzip({ level: 6 })), payload, MAX_RAW + HWM);
    if (!equal(await hash(donor), donorPin) || !equal(await hash(target), targetPin)) throw Error('input changed');
    const m = { format: 'native-gzip-delta-v1', gzipLevel: 6, zlib: process.versions.zlib,
      donor: donorPin, target: targetPin, raw: { bytes, sha256: rawHash.digest('hex') }, payload: await hash(payload),
      provenance, references, literals,
      bounds: { maxDecodedBytes: MAX_RAW, maxIndexEntries: MAX_ENTRIES, streamBytes: HWM, maxChunkBytes: 1024,
        // Pack+proof overlap: payload, manifest, NEW compressed reconstruction,
        // and one decoded donor. Inputs and permanent donor pins are additional.
        additionalDiskBytes: MAX_RAW + MAX_RAW + HWM + targetPin.bytes + 65536 } };
    const manifest = JSON.stringify(m, null, 2) + '\n';
    if (Buffer.byteLength(manifest) > 65536) throw Error('manifest bound exceeded');
    fs.writeFileSync(path.join(archive, 'manifest.json'), manifest, { flag: 'wx' }); sync(path.join(archive, 'manifest.json'));
    const proofDir = path.join(archive, 'proof');
    const proof = await recover(archive, donor, proofDir);
    // Both files exist here; compare bytes independently of SHA before removal.
    const a = fs.openSync(target, 'r'), b = fs.openSync(proof.path, 'r');
    try {
      const x = Buffer.alloc(HWM), y = Buffer.alloc(HWM); let n;
      while ((n = fs.readSync(a, x)) > 0) { if (fs.readSync(b, y, 0, n) !== n || !x.subarray(0, n).equals(y.subarray(0, n))) throw Error('byte comparison failed'); }
      if (fs.readSync(b, y, 0, 1)) throw Error('reconstruction has trailing byte');
    } finally { fs.closeSync(a); fs.closeSync(b); }
    fs.rmSync(proofDir, { recursive: true });
    const receipt = { ...proof, byteCompared: true, inputRetained: true };
    fs.writeFileSync(path.join(archive, 'proof.json'), JSON.stringify(receipt, null, 2) + '\n', { flag: 'wx' }); sync(path.join(archive, 'proof.json'));
    return { ...m, proof: receipt };
  });
}
async function restore(archive, donor, outputDir) {
  const file = path.join(archive, 'proof.json');
  if (fs.statSync(file).size > 65536) throw Error('proof bound exceeded');
  const proof = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (proof.byteCompared !== true || proof.actualNewPath !== true) throw Error('incomplete archive');
  return recover(archive, donor, outputDir);
}
module.exports = { pack, restore, hash, MAX_RAW, MAX_ENTRIES };
