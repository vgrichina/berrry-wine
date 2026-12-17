'use strict';
// Exact encoded-span storage. Ordinary WSNP bytes remain the authority: this
// envelope references immutable, SHA-pinned raw base spans and owns only changes.
// A mismatch consumes its real bounded payload budget or refuses; it is never
// replaced with a semantic mask. No reference chains or metadata rewriting.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { MAX_LENGTH } = require('node:buffer').constants;
const hash = b => crypto.createHash('sha256').update(b).digest('hex');
const check = (v, m) => { if (!v) throw Error('snapshot references: ' + m); };
const integer = n => Number.isSafeInteger(n) && n >= 0;
function pinned(file, expected) {
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  let bytes;
  try { check(fs.fstatSync(fd).isFile(), 'regular input required'); bytes = fs.readFileSync(fd); }
  finally { fs.closeSync(fd); }
  const pin = { path: path.resolve(file), bytes: bytes.length, sha256: hash(bytes) };
  if (expected) check(JSON.stringify(pin) === JSON.stringify(expected), 'pinned input drift');
  return { pin, bytes };
}
function spans(buf) {
  check(buf.length >= 44 && buf.toString('latin1', 0, 4) === 'WSNP' && buf.readUInt32LE(4) === 1, 'raw version-1 base required');
  const out = new Map([['header', { offset: 0, length: 8 }]]); let p = 8;
  while (buf.toString('latin1', p, p + 4) !== 'WEND') {
    const offset = p; check(p + 8 <= buf.length, 'base framing');
    const tag = buf.toString('latin1', p, p + 4), idLen = buf.readUInt32LE(p + 4); p += 8;
    check(p + idLen + 52 <= buf.length, 'base framing');
    const id = buf.toString('utf8', p, p + idLen); p += idLen;
    const n = buf.readUInt32LE(p + 12) + buf.readUInt32LE(p + 16) * 2 ** 32;
    check(integer(n) && n <= buf.length - p - 52, 'base span length'); p += 52 + n;
    const key = tag + '/' + id;
    check(!out.has(key), 'duplicate base key'); out.set(key, { offset, length: p - offset });
  }
  check(buf.length - p === 36, 'base trailer framing'); out.set('trailer', { offset: p, length: 36 });
  return out;
}
function read(file, encoded = fs.readFileSync(file)) {
  const m = JSON.parse(encoded);
  check(m.schema === 1 && m.kind === 'exact-snapshot-encoded-spans' && Array.isArray(m.parts), 'envelope schema');
  check(m.base && path.isAbsolute(m.base.path), 'absolute base pin required');
  const base = pinned(m.base.path, m.base).bytes; spans(base);
  const payload = m.payload ? pinned(m.payload.path, m.payload).bytes : Buffer.alloc(0);
  check(m.original && integer(m.original.bytes) && m.original.bytes <= MAX_LENGTH, 'original bound');
  const out = Buffer.allocUnsafe(m.original.bytes); let at = 0;
  for (const p of m.parts) {
    check(integer(p.length) && p.length <= out.length - at && /^[a-f0-9]{64}$/.test(p.sha256), 'part bound');
    check(['baseOffset', 'payloadOffset', 'inline'].filter(k => Object.hasOwn(p, k)).length === 1, 'one part source required');
    let b;
    if (Object.hasOwn(p, 'inline')) {
      check(typeof p.inline === 'string' && p.inline.length <= 32768, 'bounded inline part');
      b = Buffer.from(p.inline, 'base64');
    } else {
      const from = Object.hasOwn(p, 'baseOffset') ? base : payload;
      const offset = Object.hasOwn(p, 'baseOffset') ? p.baseOffset : p.payloadOffset;
      check(integer(offset) && offset + p.length <= from.length, 'source span bound');
      b = from.subarray(offset, offset + p.length);
    }
    check(b.length === p.length && hash(b) === p.sha256, 'part hash/length'); b.copy(out, at); at += b.length;
  }
  check(at === out.length && hash(out) === m.original.sha256, 'complete encoded bytes');
  return out;
}
function write(file, source, options) {
  const { base: basePath, maxOutputBytes, minimumFreeBytes } = options;
  check(integer(maxOutputBytes) && maxOutputBytes > 0, 'finite output cap required');
  check(integer(minimumFreeBytes) && minimumFreeBytes >= 1500000000, 'disk floor required');
  const base = pinned(basePath), offsets = spans(base.bytes);
  const finalPayload = file + '.payload', tmp = file + '.tmp-' + crypto.randomUUID();
  check(!fs.existsSync(file) && !fs.existsSync(finalPayload), 'fresh output required');
  let fd = null, manifestFD = null, bytes = 0, originalBytes = 0, publishedPayload = false, publishedManifest = false;
  const originalHash = crypto.createHash('sha256'), parts = [];
  const admit = n => {
    check(bytes + n <= maxOutputBytes, 'output cap exceeded');
    const s = fs.statfsSync(path.dirname(file));
    check(s.bavail * s.bsize - n - 8192 >= minimumFreeBytes, 'actual free disk floor'); bytes += n;
  };
  try {
    admit(0); fd = fs.openSync(tmp + '.payload', 'wx+'); let payloadBytes = 0;
    for (const { key, bytes: b } of source) {
      const p = { key, length: b.length, sha256: hash(b) }, span = offsets.get(key);
      if (span && span.length === b.length && base.bytes.subarray(span.offset, span.offset + span.length).equals(b)) p.baseOffset = span.offset;
      else if (b.length <= 16384) p.inline = b.toString('base64');
      else {
        admit(b.length); p.payloadOffset = payloadBytes; fs.writeFileSync(fd, b); payloadBytes += b.length;
        const checkBytes = Buffer.allocUnsafe(b.length);
        check(fs.readSync(fd, checkBytes, 0, b.length, p.payloadOffset) === b.length && checkBytes.equals(b), 'written payload differs');
      }
      parts.push(p); originalBytes += b.length; originalHash.update(b);
    }
    fs.fsyncSync(fd); fs.closeSync(fd); fd = null;
    const m = { schema: 1, kind: 'exact-snapshot-encoded-spans', base: base.pin,
      original: { bytes: originalBytes, sha256: originalHash.digest('hex') }, parts };
    if (payloadBytes) {
      const pin = pinned(tmp + '.payload').pin; pin.path = path.resolve(finalPayload); m.payload = pin;
      fs.renameSync(tmp + '.payload', finalPayload); publishedPayload = true;
    } else fs.unlinkSync(tmp + '.payload');
    pinned(basePath, base.pin);
    const encoded = Buffer.from(JSON.stringify(m) + '\n'); admit(encoded.length);
    manifestFD = fs.openSync(tmp, 'wx'); fs.writeFileSync(manifestFD, encoded); fs.fsyncSync(manifestFD);
    fs.closeSync(manifestFD); manifestFD = null;
    // Independent full reconstruction authenticates every original byte before
    // publishing the envelope. It creates no duplicate file on disk.
    read(file, encoded);
    fs.renameSync(tmp, file); publishedManifest = true;
    const dir = fs.openSync(path.dirname(file), 'r'); try { fs.fsyncSync(dir); } finally { fs.closeSync(dir); }
    return { bytes, originalBytes, originalSha256: m.original.sha256 };
  } catch (e) {
    if (fd !== null) try { fs.closeSync(fd); } catch {}
    if (manifestFD !== null) try { fs.closeSync(manifestFD); } catch {}
    for (const f of [tmp, tmp + '.payload', ...(publishedPayload ? [finalPayload] : []), ...(publishedManifest ? [file] : [])]) try { fs.unlinkSync(f); } catch {}
    throw e;
  }
}
module.exports = { write, read };
