'use strict';
// Storage only: dictionary pages are addressed by their actual memory page.
// Decoding must reproduce the ORIGINAL encoded WSNP, including compressed
// bytes and every header. Noncanonical codec output refuses; no state edits.
const fs = require('node:fs');
const path = require('node:path');
const z = require('node:zlib');
const crypto = require('node:crypto');
const { MAX_LENGTH } = require('node:buffer').constants;
const { Readable, Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const P = require('./phase-storage');
const hash = b => crypto.createHash('sha256').update(b).digest('hex');
const check = (v, m) => { if (!v) throw Error('snapshot page delta: ' + m); };
const integer = n => Number.isSafeInteger(n) && n >= 0;
const PAGE = 4096;
function raw(file) {
  const b = fs.readFileSync(file);
  if (b.toString('latin1', 0, 4) === 'WSNP') return b;
  const m = JSON.parse(b);
  return m.kind === 'exact-snapshot-zstd-delta' ? P.readBuffer(m)
    : m.kind === 'exact-snapshot-page-delta' ? read(m) : require('./references').read(file, b);
}
function spans(b) {
  check(b.length >= 44 && b.toString('latin1', 0, 4) === 'WSNP' && b.readUInt32LE(4) === 1, 'raw version1 dictionary required');
  const out = [{ key: 'header', offset: 0, bytes: b.subarray(0, 8) }]; let at = 8;
  while (b.toString('latin1', at, at + 4) !== 'WEND') {
    const start = at; check(at + 8 <= b.length, 'chunk framing');
    const tag = b.toString('latin1', at, at + 4), idLength = b.readUInt32LE(at + 4); at += 8;
    check(at + idLength + 52 <= b.length, 'chunk header bound');
    const id = b.toString('utf8', at, at + idLength); at += idLength;
    const codec = b[at], rawLength = b.readUInt32LE(at + 4) + b.readUInt32LE(at + 8) * 2 ** 32;
    const length = b.readUInt32LE(at + 12) + b.readUInt32LE(at + 16) * 2 ** 32;
    check(integer(length) && length <= b.length - at - 52 && integer(rawLength) && rawLength <= MAX_LENGTH, 'chunk length bound');
    const digest = b.subarray(at + 20, at + 52); at += 52;
    out.push({ key: tag + '/' + id, tag, codec, rawLength, digest, offset: start,
      header: b.subarray(start, at), payload: b.subarray(at, at + length), bytes: b.subarray(start, at + length) }); at += length;
  }
  check(b.length - at === 36, 'trailer bound');
  out.push({ key: 'trailer', offset: at, bytes: b.subarray(at) });
  check(new Set(out.map(s => s.key)).size === out.length, 'duplicate chunk key');
  return out;
}
function decoded(s) {
  check(s && s.payload && [0, 1, 2].includes(s.codec), 'supported chunk required');
  const options = { maxOutputLength: Math.max(1, s.rawLength) };
  const b = s.codec === 0 ? s.payload : s.codec === 1 ? z.zstdDecompressSync(s.payload, options) : z.inflateSync(s.payload, options);
  check(b.length === s.rawLength && hash(b) === s.digest.toString('hex'), 'raw chunk length/hash'); return b;
}
function pages(b) {
  check(b.length >= 8, 'MEMM header'); const n = b.readUInt32LE(0), count = b.readUInt32LE(4);
  check(n > 0 && n <= MAX_LENGTH / PAGE && count <= n, 'memory bounds');
  const head = 8 + Math.ceil(n / 8); check(head + count * PAGE === b.length, 'MEMM exact length');
  const map = new Map(); let at = head;
  for (let pg = 0; pg < n; pg++) if (b[8 + (pg >> 3)] & (1 << (pg & 7))) { map.set(pg, b.subarray(at, at + PAGE)); at += PAGE; }
  check(map.size === count, 'MEMM bitmap count'); return { n, count, head: b.subarray(0, head), map };
}
function sharedPayload(m) {
  const s = m.payloadSpans;
  check(s?.schema === 1 && integer(s.baseRawBytes) && s.baseRawBytes <= MAX_LENGTH && Array.isArray(s.changes), 'shared payload schema');
  P.verified(s.base);
  const base = z.gunzipSync(fs.readFileSync(s.base.path), { maxOutputLength: Math.max(1, s.baseRawBytes) });
  check(base.length === s.baseRawBytes && hash(base) === s.baseRawSHA256, 'shared payload dictionary');
  const raw = Buffer.alloc(m.payloadRawBytes); base.copy(raw); let end = 0;
  for (const change of s.changes) {
    check(integer(change.offset) && change.offset >= end && typeof change.data === 'string', 'ordered payload spans');
    const b = Buffer.from(change.data, 'base64');
    check(b.length > 0 && b.toString('base64') === change.data && change.offset + b.length <= raw.length, 'payload span bound');
    b.copy(raw, change.offset); end = change.offset + b.length;
  }
  check(hash(raw) === m.payloadRawSHA256, 'every original payload byte');
  const encoded = z.gzipSync(raw);
  check(encoded.length === m.payload.bytes && hash(encoded) === m.payload.sha256, 'original gzip bytes not reproducible');
  P.verified(s.base); return encoded;
}
// Derive a storage recipe in memory. The caller must durably publish its
// recovery receipt and new envelope before retiring the original gzip file.
function makePayloadSpans(m, basePath, options) {
  check(!m.payloadSpans && !m.payloadRecovery, 'raw payload required');
  check(integer(options.maxOutputBytes) && options.maxOutputBytes > 0 &&
    integer(options.maximumRawBytes) && options.maximumRawBytes > 0 && options.maximumRawBytes <= MAX_LENGTH, 'finite shared payload bounds');
  P.verified(m.payload); const encoded = fs.readFileSync(m.payload.path);
  check(m.payloadRawBytes <= options.maximumRawBytes, 'target payload bound');
  const target = z.gunzipSync(encoded, { maxOutputLength: Math.max(1, m.payloadRawBytes) });
  check(target.length === m.payloadRawBytes && hash(target) === m.payloadRawSHA256, 'target payload identity');
  const basePin = P.identity(basePath); P.verified(basePin);
  check(basePin.path !== path.resolve(m.payload.path), 'distinct shared dictionary required');
  const base = z.gunzipSync(fs.readFileSync(basePath), { maxOutputLength: options.maximumRawBytes });
  const changes = []; let encodedChanges = 0;
  for (let at = 0; at < target.length;) {
    if (at < base.length && target[at] === base[at]) { at++; continue; }
    const start = at++;
    while (at < target.length && (at >= base.length || target[at] !== base[at])) at++;
    const data = target.subarray(start, at).toString('base64'); encodedChanges += data.length + 64;
    check(encodedChanges <= options.maxOutputBytes, 'shared payload output cap'); changes.push({ offset: start, data });
  }
  const next = { ...m, payloadSpans: { schema: 1, base: basePin, baseRawBytes: base.length, baseRawSHA256: hash(base), changes } };
  check(Buffer.byteLength(JSON.stringify(next)) + 1 <= options.maxOutputBytes, 'shared envelope output cap');
  check(sharedPayload(next).equals(encoded), 'EVERY original gzip byte');
  check(read(next).equals(read(m)), 'EVERY original encoded snapshot byte');
  P.verified(m.payload); P.verified(basePin); return next;
}
function compactPayload(file, basePath, options) {
  check(integer(options.minimumFreeBytes) && options.minimumFreeBytes >= 1500000000, 'shared payload disk floor');
  const original = P.identity(file), m = JSON.parse(fs.readFileSync(file));
  const next = makePayloadSpans(m, basePath, options), encoded = Buffer.from(JSON.stringify(next) + '\n');
  const receipt = { schema: 1, originalEnvelope: original, originalCapsule: m.original,
    retiredPayload: m.payload, currentEnvelopeSHA256: hash(encoded), everyOriginalEncodedByteCompared: true,
    recovery: 'The current payloadSpans reconstructs every original gzip byte. Remove payloadSpans and JSON.stringify plus LF to restore the original envelope.' };
  const recipe = Buffer.from(JSON.stringify(receipt) + '\n');
  check(encoded.length + recipe.length + 8192 <= options.maxOutputBytes, 'shared publication cap');
  const admit = bytes => { const s = fs.statfsSync(path.dirname(file)); check(s.bavail * s.bsize - bytes - 8192 >= options.minimumFreeBytes, 'actual shared publication disk floor'); };
  const durable = (target, bytes) => { admit(bytes.length); const fd = fs.openSync(target, 'wx'); try { fs.writeFileSync(fd, bytes); fs.fsyncSync(fd); } finally { fs.closeSync(fd); } };
  const recipeFile = file + '.payload-spans-recovery.json', temp = file + '.payload-spans-tmp';
  check(!fs.existsSync(recipeFile) && !fs.existsSync(temp), 'fresh shared publication required');
  P.verified(original); P.verified(m.payload);
  durable(recipeFile, recipe); durable(temp, encoded);
  // The durable recovery recipe precedes both publication and retirement.
  fs.renameSync(temp, file);
  const fd = fs.openSync(path.dirname(file), 'r'); try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  check(raw(file).equals(read(m)), 'published original encoded bytes');
  P.verified(m.payload); fs.unlinkSync(m.payload.path);
  check(raw(file).length === m.original.bytes, 'cold shared recovery');
  return { file, recipeFile, retiredBytes: m.payload.bytes, envelopeBytes: encoded.length,
    changedBytes: next.payloadSpans.changes.reduce((n, r) => n + Buffer.from(r.data, 'base64').length, 0) };
}
function read(m) {
  check(m.schema === 1 && m.kind === 'exact-snapshot-page-delta' && Array.isArray(m.parts), 'envelope schema');
  check(m.original && integer(m.original.bytes) && m.original.bytes > 0 && m.original.bytes <= MAX_LENGTH, 'original bound');
  P.verified(m.base); const base = fs.readFileSync(m.base.path), baseSpans = spans(base);
  // Ordinary parser authenticates every dictionary chunk and trailer too.
  require('./format').readSnapshot(m.base.path);
  const byKey = new Map(baseSpans.map(s => [s.key, s]));
  check(integer(m.payloadRawBytes) && m.payloadRawBytes <= MAX_LENGTH, 'payload bound');
  check(!(m.payloadRecovery && m.payloadSpans), 'one payload representation');
  let encodedPayload;
  if (Object.hasOwn(m, 'payloadSpans')) encodedPayload = sharedPayload(m);
  else if (Object.hasOwn(m, 'payloadRecovery')) {
    check(m.payloadRecovery?.original?.path === m.payload.path &&
      m.payloadRecovery.original.bytes === m.payload.bytes &&
      m.payloadRecovery.original.sha256 === m.payload.sha256, 'exact payload recovery identity');
    encodedPayload = P.readBuffer(m.payloadRecovery);
  } else { P.verified(m.payload); encodedPayload = fs.readFileSync(m.payload.path); }
  const payload = z.gunzipSync(encodedPayload, { maxOutputLength: Math.max(1, m.payloadRawBytes) });
  check(payload.length === m.payloadRawBytes && hash(payload) === m.payloadRawSHA256, 'complete payload');
  const take = (offset, length) => { check(integer(offset) && integer(length) && offset + length <= payload.length, 'payload span'); return payload.subarray(offset, offset + length); };
  const out = []; let total = 0;
  for (const p of m.parts) {
    check(integer(p.length) && p.length <= m.original.bytes - total && /^[a-f0-9]{64}$/.test(p.sha256), 'part bound');
    check(['base', 'payloadOffset', 'memory'].filter(k => Object.hasOwn(p, k)).length === 1, 'one part source');
    let b;
    if (p.base) { const s = byKey.get(p.key); check(s, 'dictionary chunk absent'); b = s.bytes; }
    else if (Object.hasOwn(p, 'payloadOffset')) b = take(p.payloadOffset, p.length);
    else {
      check(p.key === 'MEMM/', 'only MEMM page storage');
      const s = byKey.get(p.key), old = pages(decoded(s)), v = p.memory;
      check(Array.isArray(v.overrides) && [0, 1, 2].includes(v.codec), 'page recipe');
      const head = take(v.headerOffset, v.headerLength), n = head.readUInt32LE(0), count = head.readUInt32LE(4);
      check(n === old.n && head.length === 8 + Math.ceil(n / 8) && integer(count) && count <= n && head.length + count * PAGE <= MAX_LENGTH, 'page header bound');
      const overrides = new Map();
      for (const r of v.overrides) { check(integer(r.page) && r.page < n && !overrides.has(r.page) && !!(head[8 + (r.page >> 3)] & (1 << (r.page & 7))), 'unique active page override'); overrides.set(r.page, take(r.offset, PAGE)); }
      const data = Buffer.allocUnsafe(head.length + count * PAGE); head.copy(data); let at = head.length, used = 0;
      for (let pg = 0; pg < n; pg++) if (head[8 + (pg >> 3)] & (1 << (pg & 7))) { const page = overrides.get(pg) || old.map.get(pg); check(page, 'new page needs bytes'); page.copy(data, at); at += PAGE; used++; }
      check(used === count && at === data.length && hash(data) === v.rawSHA256, 'every original memory byte');
      const stored = v.codec === 0 ? data : v.codec === 1 ? z.zstdCompressSync(data, { params: { [z.constants.ZSTD_c_compressionLevel]: 3 } }) : z.deflateSync(data);
      check(hash(stored) === v.storedSHA256, 'original codec bytes not reproducible');
      b = Buffer.concat([take(v.encodedHeaderOffset, v.encodedHeaderLength), stored]);
    }
    check(b.length === p.length && hash(b) === p.sha256, 'exact encoded chunk'); out.push(b); total += b.length;
  }
  const result = Buffer.concat(out); check(total === m.original.bytes && hash(result) === m.original.sha256, 'complete ORIGINAL encoded capsule');
  P.verified(m.base);
  if (Object.hasOwn(m, 'payloadSpans')) P.verified(m.payloadSpans.base);
  else if (Object.hasOwn(m, 'payloadRecovery')) {
    P.verified(m.payloadRecovery.base); P.verified(m.payloadRecovery.patch);
  } else P.verified(m.payload);
  return result;
}
async function write(file, target, options) {
  const { base: basePath, maxOutputBytes, minimumFreeBytes } = options;
  check(integer(maxOutputBytes) && maxOutputBytes > 0 && integer(minimumFreeBytes) && minimumFreeBytes >= 1500000000, 'finite cap/floor required');
  const basePin = P.identity(basePath); P.verified(basePin); const base = fs.readFileSync(basePath), old = new Map(spans(base).map(s => [s.key, s]));
  require('./format').readSnapshot(basePath); // all dictionary chunks authenticate
  const input = Buffer.isBuffer(target) ? target : raw(target), inputSpans = spans(input);
  const chunks = [], parts = []; let offset = 0;
  const append = b => { const at = offset; chunks.push(b); offset += b.length; return at; };
  for (const s of inputSpans) {
    const p = { key: s.key, length: s.bytes.length, sha256: hash(s.bytes) }, previous = old.get(s.key);
    if (previous?.bytes.equals(s.bytes)) p.base = true;
    else if (s.key === 'MEMM/' && previous) {
      const a = pages(decoded(previous)), data = decoded(s), b = pages(data); check(a.n === b.n, 'same full memory extent');
      const overrides = []; for (const [pg, bytes] of b.map) if (!a.map.get(pg)?.equals(bytes)) overrides.push({ page: pg, offset: append(bytes) });
      p.memory = { codec: s.codec, headerOffset: append(b.head), headerLength: b.head.length,
        encodedHeaderOffset: append(s.header), encodedHeaderLength: s.header.length,
        rawSHA256: hash(data), storedSHA256: hash(s.payload), overrides };
    } else p.payloadOffset = append(s.bytes);
    parts.push(p);
  }
  const payloadHash = crypto.createHash('sha256'); for (const b of chunks) payloadHash.update(b);
  const payloadFile = file + '.payload.gz', temp = file + '.tmp-' + crypto.randomUUID(); let published = false;
  check(!fs.existsSync(file) && !fs.existsSync(payloadFile), 'fresh output required');
  const admit = bytes => { check(bytes <= maxOutputBytes, 'output cap exceeded'); const s = fs.statfsSync(path.dirname(file)); check(s.bavail * s.bsize - bytes - 8192 >= minimumFreeBytes, 'actual free disk floor'); };
  try {
    let compressedBytes = 0;
    const gate = new Transform({ transform(b, enc, done) { try { check(compressedBytes + b.length + 8192 <= maxOutputBytes, 'output cap exceeded'); admit(b.length + 8192); compressedBytes += b.length; done(null, b); } catch (e) { done(e); } } });
    admit(8192);
    await pipeline(Readable.from(chunks), z.createGzip(), gate, fs.createWriteStream(payloadFile, { flags: 'wx' }));
    const fd = fs.openSync(payloadFile, 'r'); try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    const m = { schema: 1, kind: 'exact-snapshot-page-delta', base: basePin,
      original: { bytes: input.length, sha256: hash(input) }, payload: P.identity(payloadFile),
      payloadRawBytes: offset, payloadRawSHA256: payloadHash.digest('hex'), parts };
    const encoded = Buffer.from(JSON.stringify(m) + '\n'); admit(encoded.length);
    check(encoded.length + compressedBytes <= maxOutputBytes, 'total output cap');
    check(read(m).equals(input), 'independent reconstruction EVERY original encoded byte');
    const mf = fs.openSync(temp, 'wx'); try { fs.writeFileSync(mf, encoded); fs.fsyncSync(mf); } finally { fs.closeSync(mf); }
    fs.renameSync(temp, file); published = true;
    const dir = fs.openSync(path.dirname(file), 'r'); try { fs.fsyncSync(dir); } finally { fs.closeSync(dir); }
    return { bytes: encoded.length + compressedBytes, originalBytes: input.length, originalSha256: m.original.sha256, changedPages: parts.find(p => p.memory)?.memory.overrides.length || 0 };
  } catch (e) { for (const f of [temp, payloadFile, ...(published ? [file] : [])]) try { fs.unlinkSync(f); } catch {} throw e; }
}
module.exports = { write, read, raw, makePayloadSpans, compactPayload };
