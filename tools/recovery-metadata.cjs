'use strict';
// File-only recovery metadata. No guest execution, replay or network access.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const cp = require('node:child_process');
const check = (v, m) => { if (!v) throw Error('recovery metadata: ' + m); };
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const json = v => Buffer.from(JSON.stringify(v, null, 2) + '\n');
const fingerprint = s => [s.dev, s.ino, s.size, s.mtimeNs, s.ctimeNs].join(':');
const stat = f => fs.statSync(f, {bigint: true});
function syncDirectory(dir) {
  const fd = fs.openSync(dir, 'r');
  try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
}
function durableWrite(file, b) {
  const fd = fs.openSync(file, 'wx', 0o600);
  try { fs.writeFileSync(fd, b); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
}
function pin(file) {
  const b = fs.readFileSync(file);
  return {path: path.resolve(file), bytes: b.length, sha256: sha(b)};
}

// Preserve the declared identity when transport bytes have moved. Resolution
// never makes an absent or corrupt origin acceptable: Closure still hashes it.
function originResolver(files, fallback = x => x.path) {
  check(Array.isArray(files) && typeof fallback === 'function', 'origin map');
  const mapped = new Map();
  for (const f of files) {
    check(f && path.isAbsolute(f.path) && path.normalize(f.path) === f.path &&
      Number.isSafeInteger(f.bytes) && f.bytes >= 0 && /^[a-f0-9]{64}$/.test(f.sha256) &&
      typeof f.origin === 'string' && !mapped.has(f.path), 'unique exact origin entry');
    mapped.set(f.path, {...f});
  }
  return x => {
    const f = mapped.get(x.path);
    if (!f) return fallback(x);
    check(f.sha256 === x.sha256 && (x.bytes === undefined || f.bytes === x.bytes),
      'conflicting mapped pin ' + x.path);
    return f.origin;
  };
}

class Closure {
  constructor({resolve = x => x.path, gitRoot, maxFiles = 10000,
    maxReferences = 200000, maxNodes = 20000000, maxDepth = 256,
    maxJsonBytes = 64 * 1024 * 1024, maxBytes = 16 * 1024 ** 3,
    timeoutMs = 120000} = {}) {
    this.resolve = resolve; this.gitRoot = gitRoot;
    this.limits = {maxFiles, maxReferences, maxNodes, maxDepth, maxJsonBytes, maxBytes};
    check(Object.values(this.limits).every(n => Number.isSafeInteger(n) && n > 0), 'finite positive limits');
    check(Number.isSafeInteger(timeoutMs) && timeoutMs > 0, 'finite timeout');
    this.deadline = Date.now() + timeoutMs;
    this.files = new Map(); this.identities = new Map(); this.scanned = new Set();
    this.transportReceipts = new Map();
    this.observedMediaReceipts = new Map();
    this.evidenceLeaves = new Map();
    this.stats = {references: 0, nodes: 0, hashedFiles: 0, hashedBytes: 0, jsonFiles: 0};
  }
  guard() { check(Date.now() <= this.deadline, 'closure deadline'); }
  add(x, scan = true) {
    check(!this.failed, 'failed closure cannot be reused');
    try { return this.addValidated(x, scan); }
    catch (error) { this.failed = true; throw error; }
  }
  addValidated(x, scan) {
    this.guard();
    check(++this.stats.references <= this.limits.maxReferences, 'reference bound');
    check(x && path.isAbsolute(x.path) && path.normalize(x.path) === x.path &&
      /^[a-f0-9]{64}$/.test(x.sha256), 'absolute normalized pin');
    check(x.bytes === undefined || (Number.isSafeInteger(x.bytes) && x.bytes >= 0), 'pin length');
    const old = this.files.get(x.path);
    // A seen path is never permission to accept a different expected identity.
    if (old) check(old.sha256 === x.sha256 && (x.bytes === undefined || old.bytes === x.bytes),
      'conflicting pin ' + x.path);
    const origin = this.resolve(x);
    check(typeof origin === 'string', 'origin ' + x.path);
    let b, identity, record;
    const git = /^git:([a-f0-9]{40}):(.+)$/.exec(origin);
    if (git) {
      check(this.gitRoot && !git[2].startsWith('/') && !git[2].split('/').includes('..'), 'Git origin');
      identity = origin;
      record = this.identities.get(identity);
      if (!record) b = cp.execFileSync('git', ['show', git[1] + ':' + git[2]],
        {cwd: this.gitRoot, maxBuffer: this.limits.maxJsonBytes, timeout: Math.max(1, this.deadline - Date.now())});
    } else {
      check(path.isAbsolute(origin), 'absolute permanent origin');
      const before = stat(origin);
      check(before.isFile(), 'regular origin ' + origin);
      identity = fingerprint(before);
      record = this.identities.get(identity);
      if (!record) {
        const size = Number(before.size);
        check(Number.isSafeInteger(size) && this.stats.hashedBytes + size <= this.limits.maxBytes, 'byte bound');
        const isJson = x.path.endsWith('.json');
        check(!isJson || size <= this.limits.maxJsonBytes, 'JSON byte bound');
        const fd = fs.openSync(origin, 'r'), h = crypto.createHash('sha256');
        const buf = Buffer.allocUnsafe(Math.min(8 * 1024 * 1024, Math.max(1, size)));
        const parts = []; let bytes = 0;
        try {
          for (;;) {
            this.guard(); const n = fs.readSync(fd, buf, 0, buf.length, null); if (!n) break;
            bytes += n; check(bytes <= size, 'origin grew'); h.update(buf.subarray(0, n));
            if (isJson) parts.push(Buffer.from(buf.subarray(0, n)));
          }
          check(fingerprint(fs.fstatSync(fd, {bigint: true})) === identity && bytes === size,
            'origin changed while hashing ' + origin);
          fs.fsyncSync(fd);
        } finally { fs.closeSync(fd); }
        check(fingerprint(stat(origin)) === identity, 'origin replaced ' + origin);
        record = {bytes, sha256: h.digest('hex'), json: isJson ? Buffer.concat(parts) : undefined};
      }
    }
    if (!record) record = {bytes: b.length, sha256: sha(b), json: x.path.endsWith('.json') ? b : undefined};
    check(record.sha256 === x.sha256 && (x.bytes === undefined || record.bytes === x.bytes), 'artifact drift ' + x.path);
    // Memoize only after the actual length/hash have satisfied this pin.
    if (!this.identities.has(identity)) {
      check(this.stats.hashedBytes + record.bytes <= this.limits.maxBytes, 'byte bound');
      this.stats.hashedFiles++; this.stats.hashedBytes += record.bytes;
      this.identities.set(identity, record);
    }
    if (!old) {
      check(this.files.size < this.limits.maxFiles, 'file bound');
      this.files.set(x.path, {path: x.path, bytes: record.bytes, sha256: record.sha256, origin});
    } else check(old.origin === origin, 'origin changed ' + x.path);
    if (scan && x.path.endsWith('.json') && !this.scanned.has(x.path)) {
      check(record.bytes <= this.limits.maxJsonBytes, 'JSON byte bound');
      // A hardlink first visited as a non-JSON file may have no retained JSON bytes.
      const data = record.json || (git ? b : fs.readFileSync(origin));
      check(data && data.length === record.bytes && (record.json || sha(data) === record.sha256), 'JSON identity');
      const value = JSON.parse(data); this.scanned.add(x.path); this.stats.jsonFiles++;
      const historical = this.transportReceipts.get(x.path);
      const observed = this.observedMediaReceipts.get(x.path);
      const leaf = this.evidenceLeaves.get(x.path);
      if (leaf) {
        check(leaf.sha256 === x.sha256 && leaf.bytes === record.bytes, 'evidence leaf identity');
      } else if (observed) {
        check(observed.sha256 === x.sha256 && observed.bytes === record.bytes &&
          sha(json(value.media)) === observed.mediaSha256, 'observed receipt identity');
        // Only the explicitly contracted media array is observational. Every
        // other field, and every ordinary media pin elsewhere, stays strict.
        this.scan(Object.fromEntries(Object.entries(value).filter(([key]) => key !== 'media')));
      } else if (historical) {
        check(historical.sha256 === x.sha256 && historical.bytes === record.bytes,
          'transport receipt identity');
        // Only this exact receipt's declarations are historical. An ordinary
        // pin for any container elsewhere still takes the normal strict path.
        check(Array.isArray(value) && value.every(row => row &&
          Object.keys(row).sort().join(',') === 'bytes,objects,path,sha256' &&
          Array.isArray(row.objects) && row.objects.every(n => typeof n === 'string')),
        'transport declaration schema');
        this.scan(value.map(({path: containerFile, ...row}) => ({containerFile, ...row})));
      } else this.scan(value);
    }
    return this.files.get(x.path);
  }
  historicalTransportReceipt(x) {
    check(!this.scanned.has(x.path), 'transport role must precede traversal');
    const f = this.add(x, false);
    const previous = this.transportReceipts.get(x.path);
    check(!previous || (previous.bytes === f.bytes && previous.sha256 === f.sha256),
      'conflicting transport role');
    this.transportReceipts.set(x.path, {bytes: f.bytes, sha256: f.sha256});
  }
  observedMediaReceipt(x, media) {
    check(!this.scanned.has(x.path) && !this.transportReceipts.has(x.path) && !this.evidenceLeaves.has(x.path),
      'observed role must precede traversal');
    const f = this.add(x, false);
    const role = {bytes: f.bytes, sha256: f.sha256, mediaSha256: sha(json(media))};
    const previous = this.observedMediaReceipts.get(x.path);
    check(!previous || JSON.stringify(previous) === JSON.stringify(role), 'conflicting observed role');
    this.observedMediaReceipts.set(x.path, role);
  }
  evidenceLeaf(x) {
    check(!this.scanned.has(x.path) && !this.transportReceipts.has(x.path) &&
      !this.observedMediaReceipts.has(x.path), 'evidence role must precede traversal');
    const f = this.add(x, false), previous = this.evidenceLeaves.get(x.path);
    check(!previous || (previous.bytes === f.bytes && previous.sha256 === f.sha256),
      'conflicting evidence role');
    this.evidenceLeaves.set(x.path, {bytes: f.bytes, sha256: f.sha256});
  }
  scan(value) {
    check(!this.failed, 'failed closure cannot be reused');
    try { return this.scanValidated(value); }
    catch (error) { this.failed = true; throw error; }
  }
  scanValidated(value) {
    if (!this.queue) this.queue = [];
    this.queue.push([value, 0]);
    if (this.draining) return;
    this.draining = true;
    const stack = this.queue;
    try {
    while (stack.length) {
      this.guard(); const [v, depth] = stack.pop();
      if (!v || typeof v !== 'object') continue;
      check(++this.stats.nodes <= this.limits.maxNodes && depth <= this.limits.maxDepth, 'JSON traversal bound');
      if (typeof v.path === 'string' && path.isAbsolute(v.path) && /^[a-f0-9]{64}$/.test(v.sha256 || '')) this.add(v);
      for (const x of Object.values(v)) stack.push([x, depth + 1]);
    }
    } finally { this.draining = false; }
  }
  assertUnchanged() {
    check(!this.failed, 'failed closure cannot be reused');
    for (const f of this.files.values()) if (!f.origin.startsWith('git:')) {
      this.guard(); const record = this.identities.get(fingerprint(stat(f.origin)));
      check(record && record.sha256 === f.sha256 && record.bytes === f.bytes,
        'origin changed after validation ' + f.origin);
    }
  }
}

// Readers resolve CURRENT once, then use that immutable directory. No reader
// observes a combination of files from different generations. Incomplete private
// directories and complete unselected generations are safe after a process kill.
function publish({directory, generation, files, validate = () => {}, hook = () => {}}) {
  check(/^[A-Za-z0-9_-]+$/.test(generation), 'generation name');
  fs.mkdirSync(path.join(directory, 'generations'), {recursive: true});
  const final = path.join(directory, 'generations', generation);
  check(!fs.existsSync(final), 'generation already exists');
  const pending = path.join(directory, 'generations', '.pending-' + crypto.randomUUID());
  fs.mkdirSync(pending);
  const entries = [];
  for (const [name, data] of Object.entries(files)) {
    check(/^[A-Za-z0-9_.-]+$/.test(name) && !['.', '..', 'generation.json'].includes(name), 'metadata filename');
    const b = Buffer.isBuffer(data) ? data : Buffer.from(data);
    durableWrite(path.join(pending, name), b);
    const actual = pin(path.join(pending, name));
    check(actual.bytes === b.length && actual.sha256 === sha(b), 'metadata write');
    entries.push({name, bytes: b.length, sha256: actual.sha256}); hook('file', name);
  }
  validate(pending);
  // Semantic validation must not leave the bytes different from the manifest
  // about to be committed. Check again before any generation becomes visible.
  for (const f of entries) {
    const file = path.join(pending, f.name), actual = pin(file);
    check(actual.bytes === f.bytes && actual.sha256 === f.sha256, 'metadata changed during validation');
    const fd = fs.openSync(file, 'r');
    try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  }
  hook('validated');
  const manifest = json({schemaVersion: 1, generation, files: entries});
  durableWrite(path.join(pending, 'generation.json'), manifest); syncDirectory(pending);
  hook('sealed');
  fs.renameSync(pending, final); syncDirectory(path.dirname(final)); hook('renamed');
  const pointer = path.join(directory, '.CURRENT-' + crypto.randomUUID());
  durableWrite(pointer, json({schemaVersion: 1, generation, manifestSha256: sha(manifest)}));
  hook('before-visible');
  fs.renameSync(pointer, path.join(directory, 'CURRENT.json')); syncDirectory(directory);
  return readGeneration(directory);
}
function readGeneration(directory) {
  const current = JSON.parse(fs.readFileSync(path.join(directory, 'CURRENT.json')));
  check(current.schemaVersion === 1 && /^[A-Za-z0-9_-]+$/.test(current.generation), 'current pointer');
  const dir = path.join(directory, 'generations', current.generation);
  const b = fs.readFileSync(path.join(dir, 'generation.json'));
  check(sha(b) === current.manifestSha256, 'generation manifest');
  const manifest = JSON.parse(b);
  check(manifest.schemaVersion === 1 && manifest.generation === current.generation, 'generation identity');
  const names = new Set();
  for (const f of manifest.files) {
    check(/^[A-Za-z0-9_.-]+$/.test(f.name) && !['.', '..'].includes(f.name) && !names.has(f.name), 'generation file');
    names.add(f.name); const actual = pin(path.join(dir, f.name));
    check(actual.bytes === f.bytes && actual.sha256 === f.sha256, 'generation file drift ' + f.name);
  }
  return {directory: dir, manifest};
}
module.exports = {Closure, originResolver, publish, readGeneration, pin, sha, json, durableWrite, syncDirectory};
