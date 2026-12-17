'use strict';

// Literal evidence transport. JSON is opaque bytes. Gzip is an optional,
// independently proved reversible transform, never a normalization policy.
// Review-only opt-in: decoder:'memory', decoderMemoryBytes:<finite budget>.
// This needs Node's zstd dictionary API. Omission retains the CLI format/path;
// compression and permanent independent base objects remain unchanged.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const { spawn } = require('node:child_process');
const { Readable, Transform, Writable } = require('node:stream');
const { pipeline, finished } = require('node:stream/promises');
const HWM = 65536, MAX = 32 * 1048576, LEVEL = 19;
const WINDOW = 128 * 1048576, DECODER_BUFFERS = 16 * HWM;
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
function allocationWalk(root, seen) {
  const s = fs.lstatSync(root), id = s.dev + ':' + s.ino;
  // Whole-scope custody may retain FIFO/socket/symlink metadata. Count lstat
  // blocks without following or opening any such endpoint.
  if (seen.has(id)) return 0;
  seen.add(id); let n = s.blocks * 512;
  if (s.isDirectory()) for (const name of fs.readdirSync(root)) n += allocationWalk(path.join(root, name), seen);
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
    s.options = recoveryOptions || m.options; s.validateOptions(); return s;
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
    this.check(Math.ceil(b.length / 4096) * 4096 + 4096);
    fs.writeFileSync(file, b, { flag: 'wx', mode: 0o400 }); sync(file); sync(path.dirname(file));
  }
  writer(file, expected) {
    const guard = new Transform({ transform: (b, enc, cb) => {
      try { this.check(Math.ceil(b.length / 4096) * 4096 + 4096); cb(null, b); } catch (e) { cb(e); }
    }});
    return [meter(expected), guard, fs.createWriteStream(file, { flags: 'wx', highWaterMark: HWM })];
  }
  async exclusive(work) {
    const dir = this.root + '/work/active'; this.check(8192); fs.mkdirSync(dir);
    try { return await work(dir); } finally { fs.rmSync(dir, { recursive: true }); }
  }
  recipe(file) {
    if (!/^[a-f0-9]{64}\/complete\.json$/.test(path.relative(this.root + '/objects', file)) || fs.realpathSync(file) !== path.resolve(file)) throw Error('foreign recipe');
    regular(file); if (fs.statSync(file).size > HWM) throw Error('receipt bound');
    const r = JSON.parse(fs.readFileSync(file));
    if (r.format !== 'literal-zstd-patch-v1' || !['raw', 'gzip6'].includes(r.transform)) throw Error('recipe format');
    pin(r.pin); pin(r.raw); pin(r.payload);
    if (r.pin.sha256 !== path.basename(path.dirname(file)) || r.proof?.byteCompared !== true || r.proof?.newSourceStream !== true || r.proof?.exactOriginalIdentity !== true ||
        r.close?.actualAwaitedClose !== true || r.close?.stdoutEOF !== true || r.close?.stderrEOF !== true || r.close?.code !== 0 || r.close?.signal !== null) throw Error('incomplete/foreign object identity');
    if (r.base && (!/^[a-f0-9]{64}$/.test(r.base.id) || !equal(pin(r.base.raw), r.base.raw))) throw Error('base identity');
    return r;
  }
  baseReservation(r) { return this.options.decoder === 'memory' ? 0 : (r.base?.raw.bytes || 0); }
  memoryReservation(r) {
    // The native decoder copies the supplied dictionary. Keep one JS buffer,
    // one native dictionary, a capped window, and bounded stream buffers.
    const bytes = 2 * (r.base?.raw.bytes || 0) + WINDOW + DECODER_BUFFERS;
    if (bytes > this.options.decoderMemoryBytes) throw Error('decoder memory budget');
    return bytes;
  }
  async baseRecipe(base) {
    const file = this.root + '/bases/' + base.id + '.json';
    regular(file); if (fs.statSync(file).size > HWM) throw Error('base receipt bound');
    const b = JSON.parse(fs.readFileSync(file));
    if (!equal(pin(b.raw), base.raw) || b.object !== base.id || b.permanent !== true) throw Error('wrong base');
    const rfile = this.root + '/objects/' + b.object + '/complete.json', r = this.recipe(rfile);
    if (r.base || !equal(r.raw, base.raw)) throw Error('base must be permanent independent object');
    const payload = path.dirname(rfile) + '/payload.zst';
    if (!equal(await hash(payload), r.payload)) throw Error('base corruption');
    return { r, payload };
  }
  async baseFile(base, dir) {
    const { r, payload } = await this.baseRecipe(base);
    const dest = dir + '/base.raw';
    await command(['-q', '-d', '-c', '--memory=128MB', payload], null, this.writer(dest, r.raw), this.options.timeoutMs);
    sync(dest); return dest;
  }
  async memoryDecode(payload, expected, dictionary, sink) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(Error('zstd deadline')), this.options.timeoutMs);
    let input, decoder;
    try {
      decoder = zlib.createZstdDecompress({ dictionary, chunkSize: HWM,
        params: { [zlib.constants.ZSTD_d_windowLogMax]: 27 } });
      input = fs.createReadStream(payload, { highWaterMark: HWM });
      await pipeline(input, decoder, meter(expected), ...sink, { signal: controller.signal });
      // These are actual joined Node streams, not fabricated child/pipe EOFs.
      return { decoder: 'node-zstd', node: process.version, zstd: process.versions.zstd,
        windowLimitBytes: WINDOW, streamChunkBytes: HWM, pipelineJoined: true,
        inputClosed: input.closed, decoderClosed: decoder.closed, readableEOF: decoder.readableEnded };
    } finally {
      clearTimeout(timer);
      const streams = [input, decoder].filter(Boolean);
      const joined = streams.map(s => finished(s, { cleanup: true }).catch(() => {}));
      for (const s of streams) s.destroy();
      await Promise.all(joined);
    }
  }
  async decodeMemory(r, payload, sink) {
    const reservedBytes = this.memoryReservation(r);
    let dictionary;
    if (r.base) {
      const base = await this.baseRecipe(r.base);
      dictionary = Buffer.allocUnsafe(base.r.raw.bytes); let offset = 0;
      await this.memoryDecode(base.payload, base.r.raw, undefined, [new Writable({ highWaterMark: HWM,
        write(b, enc, cb) { b.copy(dictionary, offset); offset += b.length; cb(); } })]);
      if (offset !== dictionary.length) throw Error('base length');
    }
    const transforms = [];
    if (r.transform === 'gzip6') transforms.push(zlib.createGzip({ level: 6, chunkSize: HWM }));
    transforms.push(meter(r.pin), ...sink);
    const close = await this.memoryDecode(payload, r.raw, dictionary, transforms);
    return { ...close, reservedBytes, dictionaryBytes: dictionary?.length || 0 };
  }
  async decode(recipeFile, dir, sink) {
    const r = this.recipe(recipeFile), payload = path.dirname(recipeFile) + '/payload.zst';
    if (!equal(await hash(payload), r.payload)) throw Error('payload corruption/identity');
    if (this.options.decoder === 'memory') return this.decodeMemory(r, payload, sink);
    const base = r.base ? await this.baseFile(r.base, dir) : null;
    const transforms = [meter(r.raw)];
    if (r.transform === 'gzip6') transforms.push(zlib.createGzip({ level: 6 }));
    transforms.push(meter(r.pin), ...sink);
    return command(['-q', '-d', '-c', '--memory=128MB', ...(base ? ['--patch-from=' + base] : []), payload], null, transforms, this.options.timeoutMs);
  }
  async verify(recipeFile) {
    return this.exclusive(dir => this.decode(recipeFile, dir, [new Writable({ write(b, e, cb) { cb(); } })]));
  }
  async recover(recipeFile, output) {
    // At most one bounded final file, plus a bounded decoded base; no raw target.
    if (!path.resolve(output).startsWith(this.options.scopeRoot + '/') || fs.realpathSync(path.dirname(output)) !== path.resolve(path.dirname(output)) || fs.existsSync(output)) throw Error('exclusive owned new output required');
    return this.exclusive(async dir => {
      try {
        const r = this.recipe(recipeFile); this.check(r.pin.bytes + this.baseReservation(r) + HWM);
        const close = await this.decode(recipeFile, dir, this.writer(output, r.pin)); sync(output);
        if (!equal(await hash(output), r.pin)) throw Error('durable recovered identity');
        return { path: output, ...r.pin, actualNewPath: true, close };
      } catch (e) { if (fs.existsSync(output)) fs.unlinkSync(output); throw e; }
    });
  }
  async ingest(open, expected, { group, gzip = false, provenance } = {}) {
    expected = pin(expected); if (typeof open !== 'function' || !provenance || typeof provenance !== 'object') throw Error('stream source/provenance required');
    if (group) key(group);
    return this.exclusive(async dir => {
      const id = expected.sha256, area = this.root + '/objects/' + id, recipeFile = area + '/complete.json';
      if (fs.existsSync(recipeFile)) {
        const r = this.recipe(recipeFile); if (!equal(r.pin, expected)) throw Error('duplicate identity');
        await pipeline(nodeStream(await open()), meter(expected), new Writable({ write(b, e, cb) { cb(); } }));
        await this.decode(recipeFile, dir, [new Writable({ write(b, e, cb) { cb(); } })]);
        return { recipeFile, pin: expected, duplicate: true };
      }
      this.check(16384); fs.mkdirSync(area); // Interrupted objects never count as completed.
      let published = false;
      try {
        const groupFile = group ? this.root + '/bases/' + key(group) + '.group.json' : null;
        if (groupFile && fs.existsSync(groupFile)) regular(groupFile);
        let base = groupFile && fs.existsSync(groupFile) ? JSON.parse(fs.readFileSync(groupFile)) : null;
        const donor = base ? await this.baseFile(base, dir) : null;
        let raw, decodedPin;
        if (gzip) {
          await pipeline(nodeStream(await open()), meter(expected), zlib.createGunzip(), meter(null, p => { decodedPin = p; }), new Writable({ write(b, e, cb) { cb(); } }));
        }
        const input = [nodeStream(await open()), meter(expected)];
        if (gzip) input.push(zlib.createGunzip());
        input.push(meter(decodedPin, p => { raw = p; }));
        const payload = area + '/payload.zst';
        const close = await command(['-q', '-' + LEVEL, '-T1', '-c', '--stream-size=' + (decodedPin?.bytes ?? expected.bytes), ...(donor ? ['--patch-from=' + donor] : [])], input, this.writer(payload), this.options.timeoutMs);
        sync(payload); fs.chmodSync(payload, 0o400);
        const r = { format: 'literal-zstd-patch-v1', compression: { codec: 'zstd', level: LEVEL, threads: 1 }, pin: expected, raw, transform: gzip ? 'gzip6' : 'raw', payload: await hash(payload), base, provenance, close };
        // A temporary manifest is private. Publication requires independent
        // recovery and every-byte comparison against a NEW source stream.
        const pending = area + '/pending.json'; this.save(pending, r);
        const transforms = [meter(raw)]; if (gzip) transforms.push(zlib.createGzip({ level: 6 }));
        const { PassThrough } = require('node:stream'), recovered = new PassThrough({ highWaterMark: HWM });
        const compared = compareStreams(recovered, verified(await open(), expected));
        const decoded = command(['-q', '-d', '-c', '--memory=128MB', ...(donor ? ['--patch-from=' + donor] : []), payload], null, [...transforms, meter(expected), recovered], this.options.timeoutMs);
        const results = await Promise.allSettled([compared, decoded]);
        const failed = results.find(v => v.status === 'rejected'); if (failed) throw failed.reason;
        if (donor && !equal(await hash(donor), base.raw)) throw Error('base changed');
        this.save(recipeFile, { ...r, proof: { byteCompared: true, newSourceStream: true, exactOriginalIdentity: true } });
        published = true;
        fs.unlinkSync(pending);
        if (group && !base) {
          base = { id, raw };
          this.save(this.root + '/bases/' + id + '.json', { object: id, raw, permanent: true, provenance });
          this.save(groupFile, base);
        }
        return { recipeFile, pin: expected, byteCompared: true };
      } catch (e) {
        // A later pin/cleanup error must not destroy an independently proved
        // durable object, particularly after its permanent base pin exists.
        if (!published) fs.rmSync(area, { recursive: true });
        throw e;
      }
    });
  }
}
module.exports = { Store, hash, pin, equal, allocated, compareStreams, MAX, HWM, LEVEL };
