'use strict';

// Optional append-only literal receipt transport. Each committed frame carries
// the ORIGINAL JSON bytes, including unknown fields, whitespace and number
// spellings. No decoded-object cache or JSON reserialization on recovery.
// A torn final frame is invisible; earlier frames remain readable. Writers
// refuse a torn tail rather than truncating evidence or appending past it.
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const crypto = require('node:crypto');
const MAGIC = Buffer.from('WERC0001'), LIMIT = 65536, PACK_LIMIT = 32 * 1048576, ROW_LIMIT = 4096;
const NAME = /^(objects\/[a-f0-9]{64}\/complete\.json|bases\/[a-zA-Z0-9_.-]{1,140}\.json|journal\/[a-zA-Z0-9_.-]{1,140}\.json)$/;
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const file = root => path.join(root, 'receipts.literal');
function name(root, target) {
  const n = path.relative(root, path.resolve(target));
  let parent = path.dirname(path.resolve(target));
  while (!fs.existsSync(parent) && parent !== root) parent = path.dirname(parent);
  if (!NAME.test(n) ||
      fs.realpathSync(parent) !== parent) throw Error('foreign literal receipt');
  return n;
}
function exact(fd, n, offset) {
  const b = Buffer.alloc(n); let i = 0;
  while (i < n) { const got = fs.readSync(fd, b, i, n - i, offset + i); if (!got) throw Error('receipt truncated'); i += got; }
  return b;
}
// Reopen on EVERY call. Offsets and frame bounds are checked against the actual
// file, never accepted from a caller or retained as an allocation admission.
function scan(root, visit = () => {}) {
  const p = file(root);
  if (!fs.existsSync(p)) {
    if (fs.existsSync(p + '.head')) throw Error('literal committed pack missing/truncated');
    return { bytes: 0, committedBytes: 0, rows: 0, tornTail: false };
  }
  if (!fs.lstatSync(p).isFile() || fs.realpathSync(p) !== p) throw Error('regular literal pack required');
  const fd = fs.openSync(p, 'r');
  try {
    const bytes = fs.fstatSync(fd).size;
    if (bytes > PACK_LIMIT) throw Error('literal pack bound');
    const head = p + '.head';
    let committed = 0;
    if (fs.existsSync(head)) {
      if (!fs.lstatSync(head).isFile() || fs.realpathSync(head) !== head || fs.statSync(head).size > 128) throw Error('literal head bound');
      const h = JSON.parse(fs.readFileSync(head));
      if (h.version !== 1 || !Number.isSafeInteger(h.bytes) || h.bytes < 0 || h.bytes > bytes) throw Error('literal committed offset/truncation');
      committed = h.bytes;
    }
    // One bounded encoded window per scan, freshly read from THIS descriptor.
    // Immutable windows keep returned frame slices valid across a refill. No
    // bytes, offsets, decoded objects or successful admissions survive a call.
    let window = Buffer.alloc(0), windowStart = 0;
    function windowBytes(n, at) {
      if (at >= windowStart && at + n <= windowStart + window.length)
        return window.subarray(at - windowStart, at - windowStart + n);
      const out = Buffer.alloc(n); let copied = 0;
      while (copied < n) {
        const position = at + copied;
        if (position < windowStart || position >= windowStart + window.length) {
          windowStart = position;
          window = exact(fd, Math.min(LIMIT, committed - position), position);
        }
        const take = Math.min(n - copied, windowStart + window.length - position);
        window.copy(out, copied, position - windowStart, position - windowStart + take);
        copied += take;
      }
      return out;
    }
    let offset = 0, rows = 0; const names = new Set();
    while (offset < committed) {
      if (committed - offset < 16) throw Error('literal committed prefix truncation');
      const prefix = windowBytes(16, offset);
      if (!prefix.subarray(0, 8).equals(MAGIC)) throw Error('literal frame magic/offset');
      const headerBytes = prefix.readUInt32LE(8), packedBytes = prefix.readUInt32LE(12);
      if (headerBytes < 2 || headerBytes > 4096 || packedBytes < 20 || packedBytes > LIMIT + 1024) throw Error('literal frame bound/offset');
      const end = offset + 16 + headerBytes + packedBytes + 32;
      if (end > committed) throw Error('literal committed frame truncation');
      if (++rows > ROW_LIMIT) throw Error('literal row bound');
      const header = windowBytes(headerBytes, offset + 16), packed = windowBytes(packedBytes, offset + 16 + headerBytes);
      const seal = windowBytes(32, end - 32);
      const hash = crypto.createHash('sha256').update(prefix).update(header).update(packed).digest();
      if (!seal.equals(hash)) throw Error('literal frame seal');
      const r = JSON.parse(header);
      if (typeof r.name !== 'string' || !NAME.test(r.name) || names.has(r.name) ||
          !Number.isSafeInteger(r.bytes) || r.bytes < 0 || r.bytes > LIMIT || !/^[a-f0-9]{64}$/.test(r.sha256)) throw Error('literal receipt identity');
      names.add(r.name);
      visit(r, () => {
        const raw = zlib.gunzipSync(packed, { maxOutputLength: LIMIT });
        if (raw.length !== r.bytes || sha(raw) !== r.sha256) throw Error('literal receipt bytes/SHA');
        return raw;
      });
      offset = end;
    }
    return { bytes, committedBytes: offset, rows, tornTail: offset !== bytes };
  } finally { fs.closeSync(fd); }
}
function read(root, target) {
  const n = name(root, target); let result;
  scan(root, (row, decode) => { if (row.name === n) result = decode(); });
  if (result === undefined) throw Object.assign(Error('literal receipt absent: ' + n), { code: 'ENOENT' });
  return result;
}
function has(root, target) {
  const n = name(root, target); let found = false;
  scan(root, row => { if (row.name === n) found = true; });
  return found;
}
function publish(store, target, raw) { return publishMany(store, [{ target, raw }]); }
function publishMany(store, entries) {
  if (!Array.isArray(entries) || !entries.length || entries.length > 64) throw Error('bounded literal receipt batch');
  const wanted = new Map(); let rawBytes = 0;
  for (const { target, raw } of entries) {
    const n = name(store.root, target);
    if (!Buffer.isBuffer(raw) || raw.length > LIMIT || (rawBytes += raw.length) > 512 * 1024) throw Error('literal receipt batch bound');
    if (wanted.has(n)) throw Object.assign(Error('literal receipt exists'), { code: 'EEXIST' });
    wanted.set(n, raw);
  }
  const prior = scan(store.root, r => { if (wanted.has(r.name)) throw Object.assign(Error('literal receipt exists'), { code: 'EEXIST' }); });
  if (prior.tornTail) throw Error('literal pack quarantined: interrupted publication');
  const frames = [];
  for (const [n, raw] of wanted) {
    const packed = zlib.gzipSync(raw, { level: 9 });
    const header = Buffer.from(JSON.stringify({ name: n, bytes: raw.length, sha256: sha(raw) }));
    const prefix = Buffer.alloc(16); MAGIC.copy(prefix); prefix.writeUInt32LE(header.length, 8); prefix.writeUInt32LE(packed.length, 12);
    const body = Buffer.concat([prefix, header, packed]);
    frames.push(body, crypto.createHash('sha256').update(body).digest());
  }
  const frame = Buffer.concat(frames);
  if (prior.bytes + frame.length > PACK_LIMIT || prior.rows + wanted.size > ROW_LIMIT) throw Error('literal pack bound');
  const E = require('./evidence-exact-store.cjs');
  const requirement = n => ({ scopeRoot: store.options.scopeRoot, totalCap: store.options.totalCap,
    reserveBytes: store.options.reserveBytes, minimumFreeBytes: store.options.minimumFreeBytes,
    additional: E.ext4AllocationBound(n) + 6 * 4096 });
  const physical = (operation, args) => {
    const adapter = operation[E.WRITE_ADMISSION];
    if (typeof adapter === 'function') return adapter(requirement(0), ...args);
    store.check(requirement(0).additional); return operation(...args);
  };
  const write = (fd, bytes) => {
    for (let offset = 0; offset < bytes.length;) {
      // One bounded syscall window; every short retry still re-enters the
      // physical adapter. Splitting a window into filesystem-sized pieces
      // needlessly repeats the complete fresh allocation census.
      const b = bytes.subarray(offset, Math.min(offset + LIMIT, bytes.length));
      const adapter = fs.writeFileSync[E.WRITE_ADMISSION];
      if (typeof adapter === 'function') { adapter(requirement(b.length), fd, b, {}); offset += b.length; }
      else {
        store.check(requirement(b.length).additional);
        const written = fs.writeSync(fd, b, 0, b.length, null);
        if (!written) throw Error('literal zero short write');
        offset += written;
      }
    }
  };
  // Use the physical convenience adapter on an OPEN FD. It lowers to guarded
  // short-write retries, composing Store and enclosing whole-scope constraints.
  const lock = file(store.root) + '.publishing';
  physical(fs.mkdirSync, [lock]); // Failures preserve quarantine.
  // An existing append-only open cannot create/truncate/allocate the file.
  // Its FIRST and EVERY subsequent actual write still receives the composed
  // fresh Store+enclosing admission; no earlier successful check is reused.
  const fd = fs.existsSync(file(store.root)) ?
    fs.openSync(file(store.root), fs.constants.O_WRONLY | fs.constants.O_APPEND | fs.constants.O_NOFOLLOW) :
    physical(fs.openSync, [file(store.root), 'a', 0o600]);
  try {
    if (fs.fstatSync(fd).size !== prior.bytes) throw Error('literal concurrent publication');
    write(fd, frame);
    fs.fsyncSync(fd);
  } finally { fs.closeSync(fd); }
  const head = file(store.root) + '.head', temporary = head + '.pending';
  const watermark = Buffer.from(JSON.stringify({ version: 1, bytes: prior.bytes + frame.length }) + '\n');
  const hfd = physical(fs.openSync, [temporary, 'wx', 0o400]);
  try { write(hfd, watermark); fs.fsyncSync(hfd); } finally { fs.closeSync(hfd); }
  physical(fs.renameSync, [temporary, head]);
  const dir = fs.openSync(store.root, 'r'); try { fs.fsyncSync(dir); } finally { fs.closeSync(dir); }
  // Fresh FD, checksum and literal bytes before reporting publication success.
  let recovered = 0;
  scan(store.root, (r, decode) => { if (wanted.has(r.name)) { if (!decode().equals(wanted.get(r.name))) throw Error('literal durable publication'); recovered++; } });
  if (recovered !== wanted.size) throw Error('literal durable publication missing row');
  fs.rmdirSync(lock);
}
// A producer may defer only independently proved, non-base completions. Its
// bounded buffers are not a publication or allocation lease. Permanent bases
// still commit immediately; finish() is the durable producer boundary.
const producers = new WeakMap();
function createProducer(store, { maxObjects = 16, maxRawBytes = 512 * 1024, memoryBytes } = {}) {
  if (store.options.receipts !== 'literal-gzip-v1' || store.options.ingester !== 'memory' ||
      !Number.isSafeInteger(maxObjects) || maxObjects < 1 || maxObjects > 64 ||
      !Number.isSafeInteger(maxRawBytes) || maxRawBytes < LIMIT || maxRawBytes > 512 * 1024 ||
      !Number.isSafeInteger(memoryBytes) || memoryBytes < 8 * maxRawBytes + maxObjects * LIMIT || memoryBytes > 16 * 1048576)
    throw Error('bounded literal producer memory required');
  const state = { store, status: 'open', busy: false, entries: [], bytes: 0,
    objects: 0, deferred: 0, committed: 0, batches: 0, peakRawBytes: 0, maxObjects, maxRawBytes, memoryBytes };
  function flush() {
    if (!state.entries.length) return;
    // publishMany freshly checks every physical operation and reopens every
    // committed literal byte before it returns. A failed batch is never retried.
    publishMany(store, state.entries);
    state.committed += state.entries.length; state.batches++;
    state.entries = []; state.bytes = 0;
  }
  const producer = Object.freeze({
    async ingest(open, expected, options = {}) {
      if (state.status !== 'open' || state.busy) throw Error('literal producer closed/busy');
      state.busy = true;
      try {
        if (state.objects >= ROW_LIMIT) throw Error('literal producer object bound');
        const result = await store.ingest(open, expected, { ...options, receiptProducer: producer });
        state.objects++; return result;
      } catch (e) { state.status = 'failed'; throw e; }
      finally { state.busy = false; }
    },
    finish() {
      if (state.status !== 'open' || state.busy) throw Error('literal producer closed/busy');
      try {
        flush();
        if (state.committed !== state.deferred) throw Error('literal producer incomplete');
        state.status = 'complete';
        return { pass: true, objects: state.objects, deferredObjects: state.deferred,
          committedObjects: state.committed, batches: state.batches, peakRawBytes: state.peakRawBytes,
          memoryBytes, durable: true };
      } catch (e) { state.status = 'failed'; throw e; }
    }
  });
  state.flush = flush; producers.set(producer, state); return producer;
}
function producerState(producer, store) {
  const state = producers.get(producer);
  if (!state || state.store !== store || state.status !== 'open' || !state.busy)
    throw Error('foreign/closed literal producer');
  return state;
}
function deferProof(producer, store, file, value) {
  const state = producerState(producer, store), raw = Buffer.from(JSON.stringify(value, null, 2) + '\n');
  name(store.root, file);
  if (raw.length > LIMIT) throw Error('receipt bound');
  if (state.entries.length >= state.maxObjects || state.bytes + raw.length > state.maxRawBytes) state.flush();
  state.entries.push({ target: file, raw }); state.bytes += raw.length;
  state.peakRawBytes = Math.max(state.peakRawBytes, state.bytes); state.deferred++;
}
module.exports = { read, has, scan, publish, publishMany, file, LIMIT, PACK_LIMIT, ROW_LIMIT,
  createProducer, producerState, deferProof };
