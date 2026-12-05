'use strict';

// Recovered BG2 host bytes are prepared and pinned by the caller ONCE. Inherited
// --require recovery preloads must not run inside the synchronous desktop wait.
// Keep this function self-contained: the same loader runs in native Workers.
function runtime(records, originalWorkerData, inWorker = false) {
  const M = require('node:module'), path = require('node:path');
  const crypto = require('node:crypto'), vm = require('node:vm');
  const threads = require('node:worker_threads');
  const NativeWorker = threads.Worker, sources = new Map(), cache = new Map();
  const audit = [];
  records = records.map(row => ({file: row.file, base64: row.base64, sha256: row.sha256}));
  for (const row of records) {
    const bytes = Buffer.from(row.base64, 'base64');
    if (!path.isAbsolute(row.file) || sources.has(row.file) ||
        crypto.createHash('sha256').update(bytes).digest('hex') !== row.sha256)
      throw Error('BG2_SOURCE_IDENTITY ' + row.file);
    sources.set(row.file, bytes);
  }
  const workerThreads = {...threads, ...(inWorker ? {workerData: originalWorkerData} : {})};
  workerThreads.Worker = class extends NativeWorker {
    constructor(file, options = {}) {
      if (typeof file !== 'string' || !sources.has(file) ||
          Object.keys(options).some(k => k !== 'workerData'))
        throw Error('BG2_UNPREPARED_WORKER');
      const env = {...process.env}; delete env.NODE_OPTIONS;
      const code = `const {workerData}=require('node:worker_threads');
        (${runtime.toString()})(workerData.records,workerData.original,true).load(workerData.entry);`;
      super(code, {eval: true, execArgv: [], env,
        workerData: {records, entry: file, original: options.workerData}});
    }
  };
  function resolve(request, parent) {
    const base = path.resolve(path.dirname(parent), request);
    const file = [base, base + '.js', base + '.cjs', base + '.json', path.join(base, 'index.js')]
      .find(p => sources.has(p));
    if (!file) throw Error('BG2_UNPREPARED_IMPORT ' + request);
    return file;
  }
  function load(file) {
    if (cache.has(file)) return cache.get(file).exports;
    const bytes = sources.get(file);
    if (!bytes) throw Error('BG2_UNPREPARED_ENTRY ' + file);
    const mod = new M(file); mod.filename = file; mod.paths = [];
    cache.set(file, mod);
    const req = request => {
      if (request === 'node:worker_threads' || request === 'worker_threads') return workerThreads;
      if (M.isBuiltin(request)) return require(request);
      if (request.startsWith('.') || path.isAbsolute(request)) return load(resolve(request, file));
      throw Error('BG2_UNPREPARED_PACKAGE ' + request);
    };
    req.resolve = request => M.isBuiltin(request) ? request : resolve(request, file);
    req.cache = Object.create(null); mod.require = req;
    audit.push({file, sha256: crypto.createHash('sha256').update(bytes).digest('hex')});
    try {
      if (file.endsWith('.json')) mod.exports = JSON.parse(bytes.toString());
      else {
        const code = bytes.toString().replace(/^\uFEFF/, '').replace(/^#![^\n]*/, '');
        vm.runInThisContext(M.wrap(code), {filename: file})
          .call(mod.exports, mod.exports, req, mod, file, path.dirname(file));
      }
      mod.loaded = true;
      return mod.exports;
    } catch (error) { cache.delete(file); throw error; }
  }
  return {load, audit, Worker: workerThreads.Worker};
}

// Install only after caller recovery/admission has completed. Ordinary Node
// resolution in the parent retains package behavior; mapped host extensions
// compile the verified originals. Workers use the private loader above.
function install(records) {
  const M = require('node:module'), threads = require('node:worker_threads');
  const prepared = runtime(records);
  const sources = new Map(records.map(row => [row.file, Buffer.from(row.base64, 'base64')]));
  const originals = new Map(), NativeWorker = threads.Worker;
  for (const ext of ['.js', '.cjs', '.json']) {
    const original = M._extensions[ext] || M._extensions['.js'];
    originals.set(ext, M._extensions[ext]);
    M._extensions[ext] = (mod, file) => {
      const bytes = sources.get(file);
      if (!bytes) return original(mod, file);
      prepared.audit.push({file, sha256: require('node:crypto').createHash('sha256').update(bytes).digest('hex')});
      if (ext === '.json') mod.exports = JSON.parse(bytes.toString());
      else mod._compile(bytes.toString(), file);
    };
  }
  threads.Worker = prepared.Worker;
  return {audit: prepared.audit, restore() {
    threads.Worker = NativeWorker;
    for (const [ext, original] of originals) {
      if (original) M._extensions[ext] = original;
      else delete M._extensions[ext];
    }
  }};
}
module.exports = {runtime, install};
