'use strict';

// Caller recovers and admits the original route once, BEFORE installing this
// loader. Transfer its verified bytes rather than inheriting recovery --require
// preloads inside ProcessDesktop's synchronous three-second Worker handshake.
// Self-contained because native Workers execute the same loader.
function runtime(records, originalWorkerData, inWorker = false) {
  const M = require('node:module'), path = require('node:path');
  const crypto = require('node:crypto'), vm = require('node:vm');
  const threads = require('node:worker_threads');
  const NativeWorker = threads.Worker, sources = new Map(), cache = new Map(), audit = [];
  records = records.map(({file, base64, sha256}) => ({file, base64, sha256}));
  const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
  for (const row of records) {
    const bytes = Buffer.from(row.base64, 'base64');
    if (!path.isAbsolute(row.file) || path.normalize(row.file) !== row.file ||
        sources.has(row.file) || hash(bytes) !== row.sha256)
      throw Error('SOLITAIRE_SOURCE_IDENTITY ' + row.file);
    sources.set(row.file, bytes);
  }
  const workerThreads = {...threads, ...(inWorker ? {workerData: originalWorkerData} : {})};
  workerThreads.Worker = class extends NativeWorker {
    constructor(file, options = {}) {
      if (typeof file !== 'string' || !sources.has(file) ||
          Object.keys(options).some(k => k !== 'workerData'))
        throw Error('SOLITAIRE_UNPREPARED_WORKER');
      const env = {...process.env}; delete env.NODE_OPTIONS;
      const code = `const {workerData}=require('node:worker_threads');
        (${runtime.toString()})(workerData.records,workerData.original,true).load(workerData.entry);`;
      super(code, {eval: true, execArgv: [], env,
        workerData: {records, entry: file, original: options.workerData}});
    }
  };
  function resolve(request, parent) {
    if (request.startsWith('.') || path.isAbsolute(request)) {
      const base = path.resolve(path.dirname(parent), request);
      const file = [base, base + '.js', base + '.cjs', base + '.json', path.join(base, 'index.js')]
        .find(p => sources.has(p));
      if (file) return file;
    } else {
      // Node may resolve package metadata, but never execute unprepared bytes.
      try {
        const file = M.createRequire(parent).resolve(request);
        if (sources.has(file)) return file;
      } catch (error) { if (error.code !== 'MODULE_NOT_FOUND') throw error; }
    }
    throw Error('SOLITAIRE_UNPREPARED_IMPORT ' + request);
  }
  function load(file) {
    if (cache.has(file)) return cache.get(file).exports;
    const bytes = sources.get(file);
    if (!bytes) throw Error('SOLITAIRE_UNPREPARED_ENTRY ' + file);
    if (!/\.(?:js|cjs|json)$/.test(file)) throw Error('SOLITAIRE_SOURCE_FORMAT ' + file);
    const mod = new M(file); mod.filename = file; mod.paths = [];
    cache.set(file, mod);
    const req = request => {
      if (request === 'node:worker_threads' || request === 'worker_threads') return workerThreads;
      if (M.isBuiltin(request)) return require(request);
      return load(resolve(request, file));
    };
    req.resolve = request => M.isBuiltin(request) ? request : resolve(request, file);
    req.cache = Object.create(null); mod.require = req;
    audit.push({file, sha256: hash(bytes)});
    try {
      const code = bytes.toString().replace(/^\uFEFF/, '');
      if (file.endsWith('.json')) mod.exports = JSON.parse(code);
      else vm.runInThisContext(M.wrap(code.replace(/^#![^\n]*/, '')), {filename: file})
        .call(mod.exports, mod.exports, req, mod, file, path.dirname(file));
      mod.loaded = true;
      return mod.exports;
    } catch (error) { cache.delete(file); throw error; }
  }
  return {load, audit, Worker: workerThreads.Worker};
}

// Parent keeps ordinary package resolution; mapped extensions compile admitted
// bytes. Install before importing desktop/guest modules that capture Worker.
// Restore only after all owned Workers close. No game, WASM or save is loaded.
// If records includes this helper, the caller must verify ALL records first,
// then compile the admitted helper bytes with new Module(helper)._compile(...)
// without inserting that bootstrap module into Module._cache. Calling
// require(helper).install(records) would cache a prepared module too early.
// Keep the cache refusal below: excluding the helper from records or exempting
// cached modules would weaken the parent's/Workers' byte-pinned closure.
function install(records) {
  const M = require('node:module'), threads = require('node:worker_threads');
  const prepared = runtime(records);
  const sources = new Map(records.map(row => [row.file, Buffer.from(row.base64, 'base64')]));
  // Cached modules bypass extension hooks and may already hold NativeWorker.
  // Refuse late installation before changing any process-global hook.
  for (const file of sources.keys()) {
    if (M._cache[file]) throw Error('SOLITAIRE_ALREADY_LOADED ' + file);
  }
  const originals = new Map(), NativeWorker = threads.Worker;
  for (const ext of ['.js', '.cjs', '.json']) {
    const original = M._extensions[ext] || M._extensions['.js'];
    originals.set(ext, M._extensions[ext]);
    M._extensions[ext] = (mod, file) => {
      const bytes = sources.get(file);
      if (!bytes) return original(mod, file);
      prepared.audit.push({file, sha256: require('node:crypto').createHash('sha256').update(bytes).digest('hex')});
      if (ext === '.json') mod.exports = JSON.parse(bytes.toString().replace(/^\uFEFF/, ''));
      else mod._compile(bytes.toString(), file);
    };
  }
  threads.Worker = prepared.Worker;
  let restored = false;
  return {audit: prepared.audit, restore() {
    if (restored) return;
    restored = true;
    threads.Worker = NativeWorker;
    for (const [ext, original] of originals) {
      if (original) M._extensions[ext] = original;
      else delete M._extensions[ext];
    }
  }};
}
module.exports = {runtime, install};
