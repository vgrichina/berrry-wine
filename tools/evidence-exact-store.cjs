'use strict';

// Literal evidence transport. JSON is opaque bytes. Gzip is an optional,
// independently proved reversible transform, never a normalization policy.
// Review-only opt-in: decoder:'memory', decoderMemoryBytes:<finite budget>.
// This needs Node's zstd dictionary API. Omission retains the CLI format/path;
// ingester:'memory', ingestionMemoryBytes:<finite budget> optionally avoids
// raw disk dictionaries during compression AND independent new-source proof.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const { spawn } = require('node:child_process');
const { Readable, Transform, Writable } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const HWM = 65536, MAX = 32 * 1048576, LEVEL = 19;
// Optional physical-IO adapter contract. The adapter must enforce BOTH the
// supplied Store requirement and its own custody requirements immediately
// before issuing this one operation. It must not retain an admission across
// callbacks, promises, queueing, or short-write retries. No census is cached.
const WRITE_ADMISSION = Symbol.for('wine.evidence.write-admission.v1');
const WINDOW = 128 * 1048576, DECODER_BUFFERS = 16 * HWM;
// Single-thread compressor: window <=8MiB, hash/chain tables <=2^20 entries.
// A conservative 256MiB native workspace envelope also covers the sequential
// 128MiB proof decoder; two dictionary copies and stream buffers are separate.
const ENCODER_WORKSPACE = 256 * 1048576;
// Up to two accepted original-source chunks can be held by the byte proof.
const INGEST_BUFFERS = DECODER_BUFFERS + 2 * MAX;
const MEMORY_FORMAT = 'literal-zstd-dictionary-v2';
// Optional disk-write batching leaves codec input and all identity meters alone.
// Eight batches conservatively cover the accumulator and each readable/writable
// queue through the batcher, meters and file sink, including an in-flight write.
function writeBatchReservation(bytes) {
  if (bytes === undefined) return 0;
  if (!Number.isSafeInteger(bytes) || bytes < HWM || bytes > 1048576 || bytes % HWM) throw Error('bounded write batch required');
  return 8 * bytes;
}
function batchWrites(bytes) {
  let buffer, offset = 0;
  return new Transform({ highWaterMark: HWM,
    transform(b, enc, cb) {
      // Large upstream chunks already amortize a walk. Forward their remainder
      // without copying or splitting it into an unbounded queue of batches.
      if (offset) {
        const n = Math.min(bytes - offset, b.length);
        b.copy(buffer, offset, 0, n); offset += n; b = b.subarray(n);
        if (offset === bytes) { this.push(buffer); buffer = undefined; offset = 0; }
      }
      if (b.length >= bytes) this.push(b);
      else if (b.length) {
        buffer ||= Buffer.allocUnsafe(bytes); b.copy(buffer, offset); offset += b.length;
      }
      cb();
    },
    flush(cb) { if (offset) this.push(buffer.subarray(0, offset)); buffer = undefined; offset = 0; cb(); },
    destroy(error, cb) { buffer = undefined; offset = 0; cb(error); }
  });
}
const equal = (a, b) => a && b && a.bytes === b.bytes && a.sha256 === b.sha256;
const digest = () => crypto.createHash('sha256');
function pin(p) {
  if (!p || !Number.isSafeInteger(p.bytes) || p.bytes < 0 || p.bytes > MAX || !/^[a-f0-9]{64}$/.test(p.sha256)) throw Error('invalid identity/bound');
  return { bytes: p.bytes, sha256: p.sha256 };
}
function key(k) { if (!/^[a-zA-Z0-9_.-]{1,128}$/.test(k)) throw Error('unsafe key'); return k; }
function regular(file) { if (!fs.lstatSync(file).isFile()) throw Error('regular file required'); }
async function hash(file) {
  regular(file); const h = digest(); let bytes = 0;
  for await (const b of fs.createReadStream(file, { highWaterMark: HWM })) { bytes += b.length; h.update(b); }
  return { bytes, sha256: h.digest('hex') };
}
function sync(file) { const fd = fs.openSync(file, 'r'); try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); } }
// Conservative ext4/4KiB regular-file allocation envelope, including extent
// metadata. Each data block can require its own extent and at most one node
// at each of the five non-inode tree levels. This deliberately does not assume
// contiguous allocation or full tree nodes. One extra block covers a file's
// external attributes. Shared inode tables/bitmaps/journal are covered by the
// caller's real statfs floor and reserve, not by st_blocks or encoded length.
// Callers must verify ext4, 4KiB blocks, no bigalloc, and ordinary new files;
// this is a planning bound, never a substitute for actual allocated() checks.
function ext4AllocationBound(bytes) {
  if (!Number.isSafeInteger(bytes) || bytes < 0 || bytes > MAX) throw Error('bounded ext4 file length required');
  return (6 * Math.ceil(bytes / 4096) + 1) * 4096;
}
function allocationWalk(root, seen) {
  const s = fs.lstatSync(root), id = s.dev + ':' + s.ino + ':' + s.birthtimeMs + ':' + (s.mode & 0o170000);
  // Whole-scope custody may retain FIFO/socket/symlink metadata. Count lstat
  // blocks without following or opening any such endpoint.
  if (seen.has(id)) return 0;
  seen.add(id); let n = s.blocks * 512;
  // readdir returns one literal component; roots are absolute. Avoid repeatedly
  // normalizing the complete long evidence path at every freshly statted inode.
  if (s.isDirectory()) for (const name of fs.readdirSync(root)) n += allocationWalk(root === '/' ? root + name : root + '/' + name, seen);
  return n;
}
function allocated(root) {
  // Atomic JSON publication may rename a temporary entry between readdir and
  // lstat. Rescan from the root with a fresh inode set, rather than silently
  // skipping an entry and undercounting its replacement. Persistent churn and
  // every other filesystem error still fail closed.
  for (let attempt = 0; attempt < 8; attempt++) {
    try { return allocationWalk(root, new Set()); }
    catch (e) { if (e.code !== 'ENOENT' || attempt === 7) throw e; }
  }
}
// Compose requirements for ONE imminent physical operation. The map exists
// only on this synchronous stack; a subsequent operation always walks again.
// Repeated scopes are counted once per requirement and walked once per call.
// Separate roots are conservatively additive (including shared inodes).
function checkAllocations(requirements) {
  if (!Array.isArray(requirements) || !requirements.length) throw Error('allocation requirements required');
  const parsed = requirements.map(r => {
    const scopes = r.scopes || [r.scopeRoot];
    const alreadyChargedRoots = r.alreadyChargedRoots || [];
    if (!Array.isArray(scopes) || !scopes.length || scopes.some(p => typeof p !== 'string' || !path.isAbsolute(p)) ||
        !Array.isArray(alreadyChargedRoots) || alreadyChargedRoots.some(p => typeof p !== 'string' || !path.isAbsolute(p)) ||
        scopes.some(s => alreadyChargedRoots.some(a => path.resolve(s) === path.resolve(a) || path.resolve(s).startsWith(path.resolve(a) + '/') || path.resolve(a).startsWith(path.resolve(s) + '/'))) ||
        r.uniqueInodes !== undefined && typeof r.uniqueInodes !== 'boolean' ||
        !Number.isSafeInteger(r.totalCap) || r.totalCap <= 0 || !Number.isSafeInteger(r.reserveBytes) || r.reserveBytes < 0 ||
        !Number.isSafeInteger(r.additional) || r.additional < 0 || !Number.isSafeInteger(r.minimumFreeBytes) || r.minimumFreeBytes < 1500000000)
      throw Error('finite physical allocation requirement');
    return { ...r, scopes: [...new Set(scopes.map(p => path.resolve(p)))], alreadyChargedRoots: [...new Set(alreadyChargedRoots.map(p => path.resolve(p)))] };
  });
  const roots = [...new Set(parsed.flatMap(r => [...r.scopes, ...r.alreadyChargedRoots]))];
  // Only path topology survives a retry, never allocation or admission state.
  // Find requested ancestors once instead of testing every unrelated root at
  // every inode. dirname also keeps root-prefix collisions out of membership.
  const entries = new Set(roots);
  const tops = roots.filter(root => {
    for (let parent = path.dirname(root); parent !== root; parent = path.dirname(parent)) {
      if (entries.has(parent)) return false;
      if (parent === path.dirname(parent)) break;
    }
    return true;
  });
  let census, membership, blocks;
  for (let attempt = 0; attempt < 8; attempt++) {
    const seen = new Map(roots.map(root => [root, new Set()])), visited = new Set();
    membership = seen; blocks = new Map();
    census = new Map(roots.map(root => [root, 0]));
    const walk = (file, active) => {
      const st = fs.lstatSync(file), id = st.dev + ':' + st.ino + ':' + st.birthtimeMs + ':' + (st.mode & 0o170000);
      blocks.set(id, st.blocks * 512);
      if (entries.has(file)) { visited.add(file); active = [...active, file]; }
      for (const root of active) {
        // A separate inode set per requested scope preserves hardlink counts
        // even when a nested scope links to an inode outside that scope.
        if (!seen.get(root).has(id)) { seen.get(root).add(id); census.set(root, census.get(root) + st.blocks * 512); }
      }
      if (st.isDirectory()) for (const name of fs.readdirSync(file)) walk(file === '/' ? file + name : file + '/' + name, active);
    };
    try {
      for (const root of tops) walk(root, []);
      if (visited.size !== roots.length) throw Error('unvisited allocation scope');
      break;
    } catch (e) { if (e.code !== 'ENOENT' || attempt === 7) throw e; }
  }
  const floors = new Map();
  return parsed.map(r => {
    let used = 0;
    if (r.uniqueInodes || r.alreadyChargedRoots.length) {
      const charged = new Set(r.alreadyChargedRoots.flatMap(root => [...membership.get(root)]));
      for (const root of r.scopes) for (const id of membership.get(root)) if (!charged.has(id)) { charged.add(id); used += blocks.get(id); }
    } else for (const root of r.scopes) used += census.get(root);
    const root = r.scopes[0];
    if (!floors.has(root)) { const s = fs.statfsSync(root); floors.set(root, s.bavail * s.bsize); }
    const free = floors.get(root);
    if (used + r.additional + r.reserveBytes > r.totalCap) throw Error('TOTAL allocated cap');
    if (free - r.additional - r.reserveBytes < r.minimumFreeBytes) throw Error('owner disk floor');
    return { used, free, additional: r.additional, cap: r.totalCap, reserve: r.reserveBytes };
  });
}
// Optional enforced physical file quota, separate from encoded byte limits.
// Include one possibly unaligned data block and all five metadata levels.
// The caller must issue the write synchronously after this check.
function checkFileAllocation(fd, bytes, cap) {
  if (!Number.isSafeInteger(cap) || cap <= 0) throw Error('finite physical file cap');
  const additional = ext4AllocationBound(bytes) + 6 * 4096;
  const st = fs.fstatSync(fd);
  if (!st.isFile() || st.blocks * 512 + additional > cap) throw Error('physical file allocation cap');
  return { used: st.blocks * 512, additional, cap };
}
function meter(expected, done) {
  const h = digest(); let bytes = 0;
  return new Transform({ transform(b, enc, cb) {
    bytes += b.length; if (bytes > (expected?.bytes ?? MAX)) return cb(Error('stream overflow'));
    h.update(b); cb(null, b);
  }, flush(cb) {
    const actual = { bytes, sha256: h.digest('hex') };
    if (expected && !equal(actual, expected)) return cb(Error('stream identity mismatch'));
    done?.(actual); cb();
  }});
}
function nodeStream(s) { return s instanceof Readable ? s : Readable.from(s); }
async function* verified(source, expected) {
  const h = digest(); let bytes = 0;
  for await (const b of source) {
    bytes += b.length; if (bytes > expected.bytes) throw Error('stream overflow');
    h.update(b); yield b;
  }
  if (!equal({ bytes, sha256: h.digest('hex') }, expected)) throw Error('stream identity mismatch');
}
// Join the actual child and both EOFs even if the input, sink or deadline fails.
async function command(args, input, sink, timeoutMs) {
  const child = spawn('zstd', args, { stdio: [input ? 'pipe' : 'ignore', 'pipe', 'pipe'] });
  let error, stderr = '', stderrEOF = false;
  const closed = new Promise(resolve => {
    child.once('error', e => { error = e; });
    child.once('close', (code, signal) => resolve({ code, signal }));
  });
  child.stderr.on('data', b => { if (stderr.length + b.length > HWM) { error = Error('stderr bound'); child.kill('SIGKILL'); } else stderr += b; });
  child.stderr.once('end', () => { stderrEOF = true; });
  const timer = setTimeout(() => { error = Error('zstd deadline'); child.kill('SIGKILL'); }, timeoutMs);
  const tasks = [pipeline(child.stdout, ...sink)];
  if (input) tasks.push(pipeline(...input, child.stdin));
  const results = await Promise.all(tasks.map(p => p.catch(e => { child.kill('SIGKILL'); return e; })));
  const close = await closed; clearTimeout(timer);
  const failure = results.find(r => r instanceof Error);
  if (failure) throw Error(failure.message + ' zstd: ' + stderr, { cause: failure });
  if (error) throw error;
  if (close.code !== 0 || close.signal || !stderrEOF || !child.stdout.readableEnded) throw Error('zstd actual close/EOF failure ' + JSON.stringify({ ...close, stderr }));
  return { ...close, stdoutEOF: true, stderrEOF: true, actualAwaitedClose: true };
}
// RFC 8878 sections 3.1.1.1-2: check the complete ordinary-frame sequence
// independently of Node 24, whose streaming decoder can accept truncated EOF
// (nodejs/node#64592). Native zstd still verifies compressed content/checksum.
// This parser retains at most 18 header bytes and never changes encoded bytes.
function frameEnvelope() {
  const header = Buffer.alloc(18); let state = 'prefix', remaining = 5, have = 0, checksum = false, last = false, bytes = 0;
  const advance = () => {
    if (state === 'prefix') {
      if (header.readUInt32LE(0) !== 0xfd2fb528 || header[4] & 8) throw Error('zstd frame magic/reserved descriptor');
      const descriptor = header[4], single = !!(descriptor & 32), flag = descriptor >>> 6;
      checksum = !!(descriptor & 4);
      remaining = (single ? 0 : 1) + [0, 1, 2, 4][descriptor & 3] + (flag ? [0, 2, 4, 8][flag] : single ? 1 : 0);
      state = 'header';
    } else if (state === 'header') { state = 'block'; remaining = 3; have = 0; }
    else if (state === 'block') {
      const h = header.readUIntLE(0, 3), type = (h >>> 1) & 3, size = h >>> 3;
      if (type === 3 || size > 128 * 1024) throw Error('zstd frame block type/size');
      last = !!(h & 1); state = 'body'; remaining = type === 1 ? 1 : size;
    } else if (state === 'body') {
      if (last) { state = checksum ? 'checksum' : 'end'; remaining = checksum ? 4 : 0; }
      else { state = 'block'; remaining = 3; have = 0; }
    } else if (state === 'checksum') { state = 'end'; remaining = 0; }
  };
  return new Transform({ highWaterMark: HWM, transform(b, enc, cb) {
    try {
      bytes += b.length; if (bytes > MAX) throw Error('zstd frame encoded bound');
      let offset = 0;
      while (offset < b.length) {
        if (state === 'end') {
          if (b[offset] !== 0x28) throw Error('zstd frame trailing bytes');
          state = 'prefix'; remaining = 5; have = 0;
        }
        const n = Math.min(remaining, b.length - offset);
        if (state === 'prefix' || state === 'block') { b.copy(header, have, offset, offset + n); have += n; }
        offset += n; remaining -= n;
        while (!remaining && state !== 'end') advance();
      }
      cb(null, b);
    } catch (e) { cb(e); }
  }, flush(cb) { cb(state === 'end' ? null : Error('zstd frame truncated/incomplete EOF')); } });
}
function validStreamClose(r, operation) {
  return r?.engine === 'node-zstd-streams' && r.operation === operation && r.pipelineJoined === true && r.closesJoined === true &&
    typeof r.node === 'string' && typeof r.zstd === 'string' && Number.isSafeInteger(r.timeoutMs) && r.timeoutMs >= 1 && r.timeoutMs <= 60000 && Number.isFinite(r.elapsedMs) && r.elapsedMs >= 0 && r.elapsedMs <= r.timeoutMs &&
    Number.isSafeInteger(r.abortAfterMs) && r.abortAfterMs >= 1 && r.abortAfterMs <= r.timeoutMs &&
    r.deadlineExpired === false && r.absoluteDeadlineExpired === false && r.aborted === false && r.error === null && Array.isArray(r.streams) && r.streams.length >= 2 &&
    r.streams.every(s => s.closed === true && s.errored === null && (s.readableEOF === null || s.readableEOF === true) &&
      (s.writableFinished === null || s.writableFinished === true));
}
// Finite deadlines and actual joins for Node stages; never child code/EOF fields.
async function nodePipeline(stages, operation, timeoutMs) {
  const started = performance.now();
  const controller = new AbortController(); let deadlineExpired = false, absoluteDeadlineExpired = false, failure, pipelineJoined = false, closesJoined = false;
  const destroyFinished = stream => {
    if (!stream.destroyed && (typeof stream.readableEnded !== 'boolean' || stream.readableEnded) &&
        (typeof stream.writableFinished !== 'boolean' || stream.writableFinished)) stream.destroy();
  };
  // Observe close BEFORE pipeline or destroy: finished() alone can resolve
  // before async _destroy completes on autoDestroy:false caller streams.
  const observers = stages.map(stream => {
    let listener;
    const onDone = () => { if (pipelineJoined) destroyFinished(stream); };
    stream.on('end', onDone); stream.on('finish', onDone);
    const promise = stream.closed ? Promise.resolve() : new Promise(resolve => {
      listener = () => resolve(); stream.once('close', listener);
    });
    return { stream, promise, remove() { if (listener) stream.off('close', listener); stream.off('end', onDone); stream.off('finish', onDone); } };
  });
  const destroy = () => { for (const stream of stages) if (!stream.destroyed) stream.destroy(); };
  const closeBudget = Math.min(1000, Math.max(1, Math.floor(timeoutMs / 4)));
  const abortAfterMs = Math.max(1, timeoutMs - closeBudget);
  // Both operation and cleanup fit INSIDE the supplied finite deadline.
  const abort = () => { deadlineExpired = true; controller.abort(Error('zstd deadline')); destroy(); };
  const abortTimer = setTimeout(abort, abortAfterMs);
  let deadlineTimer;
  const deadline = new Promise(resolve => { deadlineTimer = setTimeout(() => {
    absoluteDeadlineExpired = true; abort(); resolve();
  }, timeoutMs); });
  const running = pipeline(...stages, { signal: controller.signal }).catch(e => { failure = e; }).then(() => {
    pipelineJoined = true;
    if (failure) destroy(); else for (const stream of stages) destroyFinished(stream);
  });
  const closed = Promise.all(observers.map(o => o.promise)).then(() => { closesJoined = true; });
  try { await Promise.race([Promise.all([running, closed]), deadline]); }
  finally { clearTimeout(abortTimer); clearTimeout(deadlineTimer); if (closesJoined) for (const o of observers) o.remove(); }
  const elapsedMs = performance.now() - started;
  if (elapsedMs > timeoutMs) { absoluteDeadlineExpired = true; deadlineExpired = true; }
  // A downstream byte comparison can fail after pipeline() has fulfilled but
  // before the readable side closes. Preserve that actual stream error.
  if (!failure) failure = stages.find(s => s.errored)?.errored;
  const close = { engine: 'node-zstd-streams', operation, node: process.version, zstd: process.versions.zstd,
    timeoutMs, elapsedMs, abortAfterMs, pipelineJoined, closesJoined, deadlineExpired, absoluteDeadlineExpired, aborted: controller.signal.aborted,
    error: failure?.message || null, streams: stages.map(s => ({ closed: s.closed,
      readableEOF: typeof s.readableEnded === 'boolean' ? s.readableEnded : null,
      writableFinished: typeof s.writableFinished === 'boolean' ? s.writableFinished : null,
      errored: s.errored?.message || null })) };
  if (!failure && deadlineExpired) failure = Error(controller.signal.aborted ? 'zstd deadline aborted' : 'zstd deadline elapsed');
  if (!failure && (!pipelineJoined || !closesJoined)) failure = Error('Node streams not joined');
  if (!failure && !validStreamClose(close, operation)) failure = Error('Node stream close failure');
  if (failure) {
    close.error = failure.message; failure.streamClose = close;
    if (!pipelineJoined || !closesJoined) failure.pendingCleanup = Promise.all([running, closed]).then(() => {
      for (const o of observers) o.remove();
      return { engine: 'node-zstd-streams', operation, actualLateJoin: true, pipelineJoined, closesJoined,
        elapsedMs: performance.now() - started, error: failure.message,
        streams: stages.map(s => ({ closed: s.closed, errored: s.errored?.message || null })) };
    });
    throw failure;
  }
  return close;
}
async function compareStreams(a, b) {
  const x = nodeStream(a)[Symbol.asyncIterator](), y = nodeStream(b)[Symbol.asyncIterator]();
  let left = Buffer.alloc(0), right = Buffer.alloc(0), xe = false, ye = false;
  try {
    for (;;) {
      if (!left.length && !xe) { const r = await x.next(); xe = !!r.done; left = r.done ? Buffer.alloc(0) : r.value; }
      if (!right.length && !ye) { const r = await y.next(); ye = !!r.done; right = r.done ? Buffer.alloc(0) : r.value; }
      if (xe && ye && !left.length && !right.length) return;
      const n = Math.min(left.length, right.length);
      if (!n || !left.subarray(0, n).equals(right.subarray(0, n))) throw Error('literal byte comparison failed');
      left = left.subarray(n); right = right.subarray(n);
    }
  } finally { await Promise.allSettled([x.return?.(), y.return?.()]); }
}
class Store {
  constructor(root, options) {
    this.root = path.resolve(root); this.options = options; this.validateOptions();
    fs.mkdirSync(this.root); if (fs.realpathSync(this.root) !== this.root) throw Error('canonical store required');
    for (const n of ['objects', 'bases', 'work']) fs.mkdirSync(this.root + '/' + n);
    this.save(this.root + '/store.json', { format: 'literal-zstd-patch-v1', options });
  }
  validateOptions() {
    const o = this.options;
    if (!o || !Number.isSafeInteger(o.totalCap) || o.totalCap <= 0 || !Number.isSafeInteger(o.reserveBytes) || o.reserveBytes < HWM || o.reserveBytes >= o.totalCap ||
        !path.isAbsolute(o.scopeRoot) || !this.root.startsWith(path.resolve(o.scopeRoot) + '/') ||
        !Number.isSafeInteger(o.minimumFreeBytes) || o.minimumFreeBytes < 1500000000 || !Number.isSafeInteger(o.timeoutMs) || o.timeoutMs < 1 || o.timeoutMs > 60000) throw Error('finite scope/cap/floor/deadline required');
    writeBatchReservation(o.writeBatchBytes);
    if (o.dictionaryPhysicalCap !== undefined && (!Number.isSafeInteger(o.dictionaryPhysicalCap) || o.dictionaryPhysicalCap < 4096 || o.dictionaryPhysicalCap > o.totalCap || !o.writeBatchBytes)) throw Error('bounded physical dictionary quota requires batched physical writes');
    if (o.receipts !== undefined && o.receipts !== 'literal-gzip-v1') throw Error('literal receipt mode required');
    if (o.ingester !== undefined && !['cli', 'memory'].includes(o.ingester)) throw Error('ingester required');
    if (o.ingester === 'memory' && (typeof zlib.createZstdCompress !== 'function' || typeof zlib.createZstdDecompress !== 'function' ||
        !Number.isSafeInteger(o.ingestionMemoryBytes) || o.ingestionMemoryBytes < 1 || o.ingestionMemoryBytes > 512 * 1048576)) throw Error('bounded Node zstd ingester required');
    if (o.decoder !== undefined && !['cli', 'memory'].includes(o.decoder)) throw Error('decoder required');
    if (o.decoder === 'memory' && (typeof zlib.createZstdDecompress !== 'function' ||
        !Number.isSafeInteger(o.decoderMemoryBytes) || o.decoderMemoryBytes < 1 || o.decoderMemoryBytes > 512 * 1048576)) throw Error('bounded Node zstd decoder required');
  }
  static open(root, recoveryOptions) {
    const s = Object.create(Store.prototype); s.root = path.resolve(root);
    if (fs.realpathSync(s.root) !== s.root) throw Error('canonical store required');
    const m = JSON.parse(fs.readFileSync(s.root + '/store.json'));
    if (m.format !== 'literal-zstd-patch-v1') throw Error('store format');
    // A later restore can have a newly admitted scope and cap. The historical
    // manifest and all byte identities stay unchanged; bounds are revalidated.
    s.options = recoveryOptions ? { ...recoveryOptions, ...(m.options.receipts ? { receipts: m.options.receipts } : {}) } : m.options;
    if (s.options.receipts !== m.options.receipts) throw Error('receipt layout override');
    s.validateOptions(); return s;
  }
  check(additional = 0) {
    if (!Number.isSafeInteger(additional) || additional < 0) throw Error('invalid reservation');
    const used = allocated(this.options.scopeRoot), st = fs.statfsSync(this.root), free = st.bavail * st.bsize;
    if (used + additional + this.options.reserveBytes > this.options.totalCap) throw Error('TOTAL allocated cap');
    if (free - additional - this.options.reserveBytes < this.options.minimumFreeBytes) throw Error('owner disk floor');
    this.observedPeak = Math.max(this.observedPeak || 0, used);
    this.minimumFree = Math.min(this.minimumFree ?? Infinity, free);
    return { used, free, additional, cap: this.options.totalCap, reserve: this.options.reserveBytes };
  }
  save(file, value) {
    const b = Buffer.from(JSON.stringify(value, null, 2) + '\n');
    if (b.length > HWM) throw Error('receipt bound');
    if (this.packedReceipt(file)) return require('./evidence-exact-receipts.cjs').publish(this, file, b);
    const adapter = fs.writeFileSync[WRITE_ADMISSION];
    if (typeof adapter === 'function') {
      const o = this.options;
      adapter({ scopeRoot: o.scopeRoot, totalCap: o.totalCap, reserveBytes: o.reserveBytes,
        minimumFreeBytes: o.minimumFreeBytes, additional: ext4AllocationBound(b.length) }, file, b, { flag: 'wx', mode: 0o400 });
    } else {
      this.check(Math.ceil(b.length / 4096) * 4096 + 4096);
      fs.writeFileSync(file, b, { flag: 'wx', mode: 0o400 });
    }
    sync(file); sync(path.dirname(file));
  }
  saveMany(entries) {
    if (this.options.receipts !== 'literal-gzip-v1') throw Error('literal receipt batch requires opt-in');
    return require('./evidence-exact-receipts.cjs').publishMany(this, entries.map(({ file, value }) => {
      if (!this.packedReceipt(file)) throw Error('foreign literal batch receipt');
      const raw = Buffer.from(JSON.stringify(value, null, 2) + '\n');
      if (raw.length > HWM) throw Error('receipt bound');
      return { target: file, raw };
    }));
  }
  packedReceipt(file) {
    return this.options.receipts === 'literal-gzip-v1' &&
      (file.startsWith(this.root + '/bases/') || file.startsWith(this.root + '/journal/') || file.endsWith('/complete.json') && file.startsWith(this.root + '/objects/'));
  }
  hasReceipt(file) {
    return this.packedReceipt(file) ? require('./evidence-exact-receipts.cjs').has(this.root, file) : fs.existsSync(file);
  }
  receiptBytes(file) {
    if (this.packedReceipt(file)) return require('./evidence-exact-receipts.cjs').read(this.root, file);
    regular(file); if (fs.statSync(file).size > HWM) throw Error('receipt bound');
    return fs.readFileSync(file);
  }
  writer(file, expected) {
    if (this.options.writeBatchBytes) {
      // Check at the actual filesystem write, after backpressure/queueing.
      // Buffered batches are not leases against an earlier allocation census.
      const issue = (operation, args, n, cb) => {
        // Optional CLI dictionary quota is checked at each actual write,
        // including short-write retries, before the enclosing adapter.
        if (file.endsWith('/base.raw') && this.options.dictionaryPhysicalCap !== undefined && typeof args[0] === 'number') {
          try { checkFileAllocation(args[0], n, this.options.dictionaryPhysicalCap); }
          catch (e) { queueMicrotask(() => cb(e)); return; }
        }
        const additional = ext4AllocationBound(n) + 6 * 4096;
        const adapter = operation[WRITE_ADMISSION];
        // The adapter receives values, never a reusable successful check.
        // Reading it here also keeps replacements between writes observable.
        if (typeof adapter === 'function') {
          const o = this.options;
          try { return adapter({ scopeRoot: o.scopeRoot, totalCap: o.totalCap,
            reserveBytes: o.reserveBytes, minimumFreeBytes: o.minimumFreeBytes,
            additional }, ...args); }
          catch (e) { queueMicrotask(() => cb(e)); return; }
        }
        try { this.check(additional); }
        catch (e) { queueMicrotask(() => cb(e)); return; }
        return operation(...args);
      };
      const io = { open(file, flags, mode, cb) {
        return issue(fs.open, [file, flags, mode, cb], 0, cb);
      }, close: fs.close.bind(fs),
        write(fd, b, offset, length, position, cb) {
          return issue(fs.write, [fd, b, offset, length, position, cb], length, cb);
        },
        writev(fd, buffers, position, cb) {
          return issue(fs.writev, [fd, buffers, position, cb], buffers.reduce((n, b) => n + b.length, 0), cb);
        }
      };
      return [meter(expected), batchWrites(this.options.writeBatchBytes), fs.createWriteStream(file,
        { flags: 'wx', highWaterMark: this.options.writeBatchBytes, fs: io })];
    }
    const guard = new Transform({ transform: (b, enc, cb) => {
      try { this.check(Math.ceil(b.length / 4096) * 4096 + 4096); cb(null, b); } catch (e) { cb(e); }
    }});
    return [meter(expected), guard, fs.createWriteStream(file, { flags: 'wx', highWaterMark: HWM })];
  }
  async exclusive(work) {
    const dir = this.root + '/work/active'; this.check(8192); fs.mkdirSync(dir);
    let failure;
    try { return await work(dir); }
    catch (e) { failure = e; throw e; }
    finally {
      if (failure?.pendingCleanup) {
        // Never retire directories/files while a stream may still hold them.
        // Reopened stores encounter the same active sentinel. Preserve failed
        // object areas; release only work custody after a durable ACTUAL join.
        const prefix = this.root + '/work/quarantine-' + crypto.randomUUID();
        failure.scopeCustody = { quarantined: true, active: dir, receipt: prefix + '.json' };
        try {
          this.save(prefix + '.json', { format: 'literal-stream-quarantine-v1', state: 'pending',
            at: new Date().toISOString(), retainedPaths: failure.pendingPaths || [], error: failure.message, close: failure.streamClose || null });
          this.pendingCleanup = Promise.resolve(failure.pendingCleanup).then(close => {
            this.save(prefix + '.joined.json', { format: 'literal-stream-quarantine-v1', state: 'joined',
              at: new Date().toISOString(), actualClose: close });
            fs.rmSync(dir, { recursive: true }); return close;
          });
          this.pendingCleanup.catch(() => {}); // Failure keeps the sentinel.
        } catch (e) { failure.scopeCustody.receiptError = e.message; }
      } else fs.rmSync(dir, { recursive: true });
    }
  }
  recipe(file) {
    if (!/^[a-f0-9]{64}\/complete\.json$/.test(path.relative(this.root + '/objects', file)) ||
        (this.packedReceipt(file) ? fs.realpathSync(path.dirname(file)) !== path.dirname(path.resolve(file)) : fs.realpathSync(file) !== path.resolve(file))) throw Error('foreign recipe');
    const r = JSON.parse(this.receiptBytes(file));
    if (!['literal-zstd-patch-v1', MEMORY_FORMAT].includes(r.format) || !['raw', 'gzip6'].includes(r.transform)) throw Error('recipe format');
    pin(r.pin); pin(r.raw); pin(r.payload);
    if (r.pin.sha256 !== path.basename(path.dirname(file)) || r.proof?.byteCompared !== true || r.proof?.newSourceStream !== true || r.proof?.exactOriginalIdentity !== true ||
        !(r.format === MEMORY_FORMAT ?
          r.compression?.engine === 'node-zstd' && r.compression.codec === 'zstd' && r.compression.level === LEVEL && r.compression.threads === 1 &&
          r.compression.windowLog === 23 && r.compression.chainLog === 20 && r.compression.hashLog === 20 &&
          r.compression.dictionaryBytes === (r.base?.raw.bytes || 0) && r.compression.reservedBytes === 2 * (r.base?.raw.bytes || 0) + ENCODER_WORKSPACE + INGEST_BUFFERS + writeBatchReservation(r.compression.writeBatchBytes) && validStreamClose(r.close, 'compression') &&
          validStreamClose(r.proof?.recoveryClose, 'independent-recovery') && validStreamClose(r.proof?.sourceClose, 'new-source') &&
          (r.base ? validStreamClose(r.dictionaryClose, 'decompression') && validStreamClose(r.proof?.dictionaryClose, 'decompression') : r.dictionaryClose === null && r.proof?.dictionaryClose === null) &&
          (r.transform === 'gzip6' ? validStreamClose(r.prepassClose, 'gzip-prepass') : r.prepassClose === null) :
          r.close?.actualAwaitedClose === true && r.close?.stdoutEOF === true && r.close?.stderrEOF === true && r.close?.code === 0 && r.close?.signal === null)) throw Error('incomplete/foreign object identity');
    if (r.base && (!/^[a-f0-9]{64}$/.test(r.base.id) || !equal(pin(r.base.raw), r.base.raw))) throw Error('base identity');
    return r;
  }
  baseReservation(r) { return this.options.decoder === 'memory' || !r.base ? 0 : this.options.dictionaryPhysicalCap ?? ext4AllocationBound(r.base.raw.bytes); }
  memoryReservation(r) {
    // The native decoder copies the supplied dictionary. Keep one JS buffer,
    // one native dictionary, a capped window, and bounded stream buffers.
    const bytes = 2 * (r.base?.raw.bytes || 0) + WINDOW + DECODER_BUFFERS + writeBatchReservation(this.options.writeBatchBytes);
    if (bytes > this.options.decoderMemoryBytes) throw Error('decoder memory budget');
    return bytes;
  }
  async baseRecipe(base) {
    const file = this.root + '/bases/' + base.id + '.json';
    const b = JSON.parse(this.receiptBytes(file));
    if (!equal(pin(b.raw), base.raw) || b.object !== base.id || b.permanent !== true) throw Error('wrong base');
    const rfile = this.root + '/objects/' + b.object + '/complete.json', r = this.recipe(rfile);
    if (r.base || !equal(r.raw, base.raw)) throw Error('base must be permanent independent object');
    const payload = path.dirname(rfile) + '/payload.zst';
    if (!equal(await hash(payload), r.payload)) throw Error('base corruption');
    return { r, payload };
  }
  async memoryBase(base, reuse, receipt) {
    if (!base) return undefined;
    if (!/^[a-f0-9]{64}$/.test(base.id)) throw Error('base identity');
    pin(base.raw);
    const { r, payload } = await this.baseRecipe(base);
    const dictionary = reuse || Buffer.allocUnsafe(r.raw.bytes);
    if (dictionary.length !== r.raw.bytes) throw Error('base length');
    dictionary.fill(0); let offset = 0;
    const close = await this.memoryDecode(payload, r.raw, undefined, [new Writable({ highWaterMark: HWM,
      write(b, enc, cb) { b.copy(dictionary, offset); offset += b.length; cb(); } })]);
    if (offset !== dictionary.length) throw Error('base length');
    receipt?.(close); return dictionary;
  }
  ingestionReservation(base) {
    const bytes = 2 * (base?.raw.bytes || 0) + ENCODER_WORKSPACE + INGEST_BUFFERS + writeBatchReservation(this.options.writeBatchBytes);
    if (bytes > this.options.ingestionMemoryBytes) throw Error('ingestion memory budget');
    return bytes;
  }
  async compressMemory(open, expected, decodedPin, dictionary, gzip, createSink) {
    this.ingestionReservation(dictionary ? { raw: { bytes: dictionary.length } } : null);
    let raw;
    const input = [await this.ingestSource(open), meter(expected)];
    if (gzip) input.push(zlib.createGunzip({ chunkSize: HWM }));
    input.push(meter(decodedPin, p => { raw = p; }));
    const compressor = zlib.createZstdCompress({ dictionary, chunkSize: HWM, pledgedSrcSize: decodedPin?.bytes ?? expected.bytes,
      params: { [zlib.constants.ZSTD_c_compressionLevel]: LEVEL, [zlib.constants.ZSTD_c_windowLog]: 23,
        [zlib.constants.ZSTD_c_chainLog]: 20, [zlib.constants.ZSTD_c_hashLog]: 20, [zlib.constants.ZSTD_c_nbWorkers]: 0 } });
    const close = await nodePipeline([...input, compressor, ...createSink()], 'compression', this.options.timeoutMs);
    return { close, raw };
  }
  async baseFile(base, dir, observe) {
    const { r, payload } = await this.baseRecipe(base);
    const dest = dir + '/base.raw';
    const close = await command(['-q', '-d', '-c', '--memory=128MB', payload], null, this.writer(dest, r.raw), this.options.timeoutMs);
    observe?.(close);
    sync(dest); return dest;
  }
  async memoryDecode(payload, expected, dictionary, sink) {
    const decoder = zlib.createZstdDecompress({ dictionary, chunkSize: HWM,
      params: { [zlib.constants.ZSTD_d_windowLogMax]: 27 } });
    const input = fs.createReadStream(payload, { highWaterMark: HWM });
    const close = await nodePipeline([input, frameEnvelope(), decoder, meter(expected), ...sink], 'decompression', this.options.timeoutMs);
    return { ...close, decoder: 'node-zstd', windowLimitBytes: WINDOW, streamChunkBytes: HWM,
      inputClosed: input.closed, decoderClosed: decoder.closed, readableEOF: decoder.readableEnded };
  }
  async decodeMemory(r, payload, sink) {
    const reservedBytes = this.memoryReservation(r);
    let dictionaryClose;
    const dictionary = await this.memoryBase(r.base, undefined, close => { dictionaryClose = close; });
    const transforms = [];
    if (r.transform === 'gzip6') transforms.push(zlib.createGzip({ level: 6, chunkSize: HWM }));
    transforms.push(meter(r.pin), ...sink);
    const close = await this.memoryDecode(payload, r.raw, dictionary, transforms);
    return { ...close, reservedBytes, dictionaryBytes: dictionary?.length || 0, dictionaryClose: dictionaryClose || null };
  }
  async decode(recipeFile, dir, sink, preparedBase) {
    const r = this.recipe(recipeFile), payload = path.dirname(recipeFile) + '/payload.zst';
    if (!equal(await hash(payload), r.payload)) throw Error('payload corruption/identity');
    if (this.options.decoder === 'memory') return this.decodeMemory(r, payload, sink);
    if (preparedBase && (!r.base || fs.realpathSync(preparedBase) !== path.resolve(dir, 'base.raw') ||
        path.resolve(preparedBase) !== path.resolve(dir, 'base.raw'))) throw Error('foreign prepared dictionary');
    if (preparedBase) await this.baseRecipe(r.base);
    const verifyDictionary = () => nodePipeline([fs.createReadStream(preparedBase, { highWaterMark: HWM }),
      meter(r.base.raw), new Writable({ write(b, enc, cb) { cb(); } })], 'cli-dictionary', this.options.timeoutMs);
    const before = preparedBase ? await verifyDictionary() : null;
    const base = preparedBase || (r.base ? await this.baseFile(r.base, dir) : null);
    const transforms = [meter(r.raw)];
    if (r.transform === 'gzip6') transforms.push(zlib.createGzip({ level: 6 }));
    transforms.push(meter(r.pin), ...sink);
    const close = await command(['-q', '-d', '-c', '--memory=128MB', ...(base ? ['--patch-from=' + base] : []), payload], null, transforms, this.options.timeoutMs);
    return preparedBase ? { ...close, preparedDictionary: true, dictionaryBefore: before, dictionaryAfter: await verifyDictionary() } : close;
  }
  async verify(recipeFile) {
    return this.exclusive(dir => this.decode(recipeFile, dir, [new Writable({ write(b, e, cb) { cb(); } })]));
  }
  async recover(recipeFile, output) {
    // At most one bounded final file, plus a bounded decoded base; no raw target.
    if (!path.resolve(output).startsWith(this.options.scopeRoot + '/') || fs.realpathSync(path.dirname(output)) !== path.resolve(path.dirname(output)) || fs.existsSync(output)) throw Error('exclusive owned new output required');
    return this.exclusive(async dir => {
      try {
        const r = this.recipe(recipeFile); this.check(ext4AllocationBound(r.pin.bytes) + this.baseReservation(r) + HWM);
        const close = await this.decode(recipeFile, dir, this.writer(output, r.pin)); sync(output);
        if (!equal(await hash(output), r.pin)) throw Error('durable recovered identity');
        return { path: output, ...r.pin, actualNewPath: true, close };
      } catch (e) {
        if (e.pendingCleanup) e.pendingPaths = [output];
        else if (fs.existsSync(output)) fs.unlinkSync(output);
        throw e;
      }
    });
  }
  async ingestSource(open, { bounded = false } = {}) {
    if (this.options.ingester !== 'memory' && !bounded) return nodeStream(await open());
    let timer, expired = false, finishCleanup;
    const pendingCleanup = new Promise(resolve => { finishCleanup = resolve; });
    const source = Promise.resolve().then(open).then(value => {
      const stream = nodeStream(value);
      if (expired) {
        let error = null;
        const onError = e => { error = e.message; };
        const closed = () => {
          stream.off('error', onError);
          finishCleanup({ engine: 'node-source-open', lateSourceResolved: true,
            streamClosed: stream.closed, error, at: new Date().toISOString() });
        };
        stream.on('error', onError);
        if (stream.closed) closed();
        else { stream.once('close', closed); stream.destroy(); }
      }
      return stream;
    }, e => {
      if (expired) finishCleanup({ engine: 'node-source-open', lateSourceRejected: true,
        streamCreated: false, error: e.message, at: new Date().toISOString() });
      throw e;
    });
    try {
      return await Promise.race([source, new Promise((resolve, reject) => {
        timer = setTimeout(() => {
          expired = true; const error = Error('source open deadline'); error.pendingCleanup = pendingCleanup; reject(error);
        }, this.options.timeoutMs);
      })]);
    } finally { clearTimeout(timer); }
  }
  async ingest(open, expected, { group, gzip = false, provenance, receiptProducer } = {}) {
    expected = pin(expected); if (typeof open !== 'function' || !provenance || typeof provenance !== 'object') throw Error('stream source/provenance required');
    if (receiptProducer) require('./evidence-exact-receipts.cjs').producerState(receiptProducer, this);
    if (group) key(group);
    return this.exclusive(async dir => {
      const id = expected.sha256, area = this.root + '/objects/' + id, recipeFile = area + '/complete.json';
      if (this.hasReceipt(recipeFile)) {
        const r = this.recipe(recipeFile); if (!equal(r.pin, expected)) throw Error('duplicate identity');
        const sink = () => new Writable({ write(b, e, cb) { cb(); } });
        if (this.options.ingester === 'memory') {
          this.ingestionReservation(r.base);
          await nodePipeline([await this.ingestSource(open), meter(expected), sink()], 'duplicate-source', this.options.timeoutMs);
          const payload = area + '/payload.zst';
          if (!equal(await hash(payload), r.payload)) throw Error('payload corruption/identity');
          const dictionary = await this.memoryBase(r.base), transforms = [];
          if (r.transform === 'gzip6') transforms.push(zlib.createGzip({ level: 6, chunkSize: HWM }));
          await this.memoryDecode(payload, r.raw, dictionary, [...transforms, meter(r.pin), sink()]);
        } else {
          await pipeline(await this.ingestSource(open), meter(expected), sink());
          await this.decode(recipeFile, dir, [sink()]);
        }
        return { recipeFile, pin: expected, duplicate: true };
      }
      this.check(16384); fs.mkdirSync(area); // Interrupted objects never count as completed.
      let published = false;
      try {
        const groupFile = group ? this.root + '/bases/' + key(group) + '.group.json' : null;
        let base = groupFile && this.hasReceipt(groupFile) ? JSON.parse(this.receiptBytes(groupFile)) : null;
        if (this.options.ingester === 'memory') this.ingestionReservation(base);
        const donor = this.options.ingester !== 'memory' && base ? await this.baseFile(base, dir) : null;
        let raw, decodedPin, prepassClose, dictionaryClose;
        if (gzip) {
          const stages = [await this.ingestSource(open), meter(expected), zlib.createGunzip({ chunkSize: HWM }), meter(null, p => { decodedPin = p; }), new Writable({ write(b, e, cb) { cb(); } })];
          if (this.options.ingester === 'memory') prepassClose = await nodePipeline(stages, 'gzip-prepass', this.options.timeoutMs);
          else await pipeline(...stages);
        }
        let dictionary = this.options.ingester === 'memory' ? await this.memoryBase(base, undefined, close => { dictionaryClose = close; }) : undefined;
        const payload = area + '/payload.zst';
        let close;
        if (this.options.ingester === 'memory') {
          ({ close, raw } = await this.compressMemory(open, expected, decodedPin, dictionary, gzip, () => this.writer(payload)));
        } else {
          const input = [await this.ingestSource(open), meter(expected)];
          if (gzip) input.push(zlib.createGunzip());
          input.push(meter(decodedPin, p => { raw = p; }));
          close = await command(['-q', '-' + LEVEL, '-T1', '-c', '--stream-size=' + (decodedPin?.bytes ?? expected.bytes), ...(donor ? ['--patch-from=' + donor] : [])], input, this.writer(payload), this.options.timeoutMs);
        }
        sync(payload); fs.chmodSync(payload, 0o400);
        const memory = this.options.ingester === 'memory';
        const r = { format: memory ? MEMORY_FORMAT : 'literal-zstd-patch-v1',
          compression: { codec: 'zstd', level: LEVEL, threads: 1, ...(memory ? { engine: 'node-zstd', windowLog: 23, chainLog: 20, hashLog: 20,
            ...(this.options.writeBatchBytes ? { writeBatchBytes: this.options.writeBatchBytes } : {}),
            reservedBytes: this.ingestionReservation(base), dictionaryBytes: base?.raw.bytes || 0 } : {}) },
          pin: expected, raw, transform: gzip ? 'gzip6' : 'raw', payload: await hash(payload), base, provenance, close,
          ...(memory ? { dictionaryClose: dictionaryClose || null, prepassClose: prepassClose || null } : {}) };
        // A temporary manifest is private. Publication requires independent
        // recovery and every-byte comparison against a NEW source stream.
        const pending = area + '/pending.json';
        if (!this.options.receipts) this.save(pending, r);
        const { PassThrough } = require('node:stream');
        let proof;
        if (memory) {
          // Reopen and verify the permanent dictionary independently of the
          // compressor. Refill the same bounded storage from zero, verifying
          // every dictionary byte anew; no compressor state or stream is reused.
          let proofDictionaryClose;
          const proofDictionary = await this.memoryBase(base, dictionary, close => { proofDictionaryClose = close; });
          const proofInput = await this.ingestSource(open);
          const recovered = new PassThrough({ highWaterMark: HWM });
          const reference = new PassThrough({ highWaterMark: HWM });
          const endpointsClosed = [recovered, reference].map(stream => {
            stream.on('error', () => {});
            return new Promise(resolve => stream.once('close', resolve));
          });
          const stop = e => { recovered.destroy(e); reference.destroy(e); throw e; };
          const transforms = [];
          if (gzip) transforms.push(zlib.createGzip({ level: 6, chunkSize: HWM }));
          const source = nodePipeline([proofInput, meter(expected), reference], 'new-source', this.options.timeoutMs).catch(stop);
          const decoder = zlib.createZstdDecompress({ dictionary: proofDictionary, chunkSize: HWM,
            params: { [zlib.constants.ZSTD_d_windowLogMax]: 27 } });
          const decoded = nodePipeline([fs.createReadStream(payload, { highWaterMark: HWM }), frameEnvelope(), decoder, meter(raw),
            ...transforms, meter(expected), recovered], 'independent-recovery', this.options.timeoutMs).catch(stop);
          const compared = compareStreams(recovered, reference).catch(e => { recovered.destroy(e); reference.destroy(e); throw e; });
          const results = await Promise.allSettled([source, decoded, compared]);
          await Promise.all(endpointsClosed);
          const failed = results.find(v => v.status === 'rejected');
          if (failed) {
            // Iterator return/peer destruction may report AbortError after a
            // real byte mismatch. Retain every actual cause and join instead
            // of arbitrarily presenting the first stream's teardown error.
            const errors = results.filter(v => v.status === 'rejected').map(v => v.reason);
            const error = new AggregateError(errors, 'independent proof failed: ' + errors.map(e => e.message).join('; '), { cause: failed.reason });
            const pending = errors.filter(e => e.pendingCleanup).map(e => e.pendingCleanup);
            if (pending.length) error.pendingCleanup = Promise.all(pending);
            error.proofJoins = results.map(v => v.status === 'fulfilled' ? { joined: true, close: v.value || null } : { joined: true, error: v.reason.message, close: v.reason.streamClose || null });
            throw error;
          }
          proof = { sourceClose: results[0].value, recoveryClose: results[1].value, dictionaryClose: proofDictionaryClose || null };
        } else {
          const recovered = new PassThrough({ highWaterMark: HWM });
          const transforms = [meter(raw)]; if (gzip) transforms.push(zlib.createGzip({ level: 6 }));
          const compared = compareStreams(recovered, verified(await open(), expected));
          const decoded = command(['-q', '-d', '-c', '--memory=128MB', ...(donor ? ['--patch-from=' + donor] : []), payload], null, [...transforms, meter(expected), recovered], this.options.timeoutMs);
          const results = await Promise.allSettled([compared, decoded]);
          const failed = results.find(v => v.status === 'rejected'); if (failed) throw failed.reason;
          if (donor && !equal(await hash(donor), base.raw)) throw Error('base changed');
        }
        const complete = { ...r, proof: { byteCompared: true, newSourceStream: true, exactOriginalIdentity: true, ...proof } };
        if (this.options.receipts) {
          // Commit the complete object and its permanent/group base pointers
          // with ONE durable watermark, after every independent proof closes.
          const entries = [{ file: recipeFile, value: complete }];
          if (group && !base) {
            base = { id, raw };
            entries.push({ file: this.root + '/bases/' + id + '.json', value: { object: id, raw, permanent: true, provenance } },
              { file: groupFile, value: base });
          }
          if (receiptProducer && entries.length === 1) {
            require('./evidence-exact-receipts.cjs').deferProof(receiptProducer, this, recipeFile, complete);
            // Retain proved payloads even if a later directory sync fails.
            // They are explicitly pending until the producer's durable finish.
            published = true;
          } else this.saveMany(entries);
        } else this.save(recipeFile, complete);
        sync(this.root + '/objects');
        published = true;
        if (!this.options.receipts) fs.unlinkSync(pending);
        if (group && !base) {
          base = { id, raw };
          this.save(this.root + '/bases/' + id + '.json', { object: id, raw, permanent: true, provenance });
          this.save(groupFile, base);
        }
        return { recipeFile, pin: expected, byteCompared: true,
          ...(receiptProducer && !(group && !r.base) ? { pendingReceipt: true, receipt: complete } : {}) };
      } catch (e) {
        // A later pin/cleanup error must not destroy an independently proved
        // durable object, particularly after its permanent base pin exists.
        if (e.pendingCleanup) e.pendingPaths = [area];
        if (!published && !e.pendingCleanup) {
          let possiblyCommitted = false;
          if (this.options.receipts) {
            try { possiblyCommitted = this.hasReceipt(recipeFile); }
            catch { possiblyCommitted = true; } // Ambiguous pack stays quarantined.
          }
          if (!possiblyCommitted) fs.rmSync(area, { recursive: true });
        }
        throw e;
      }
    });
  }
}
module.exports = { Store, hash, pin, equal, allocated, ext4AllocationBound, checkFileAllocation, checkAllocations, WRITE_ADMISSION, compareStreams, frameEnvelope, joinStreams: nodePipeline, MAX, HWM, LEVEL };
