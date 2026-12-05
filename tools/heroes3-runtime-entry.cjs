'use strict';
// Windows 98 emulator preparation. Closed run helpers are recovery DATA only.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const cp = require('node:child_process');
const {launch} = require('./heroes3-runtime-launch.cjs');
const {authenticate: authenticatePngjs} = require('./quake2-authenticated-package.cjs');
const {parsePatch, applyPatch} = require('./ra95-runtime-entry.cjs');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const identities = Object.freeze({
  node: {path: '/usr/bin/node', version: 'v20.20.2', sha256: '6295488653f0d93b0a157841746fef7e72cc4328cfb60c4bbe0ca2668a836ffd'},
  module: {path: 'scratch/runs/heroes3-tls-fix-20261205T0408/candidate-final.wasm', sha256: 'a3fcf80caa8229a279b3db2090a9f7782c87840c82d77c6928a5509b69b3ccba'},
  save: {path: 'scratch/runs/heroes3-progress-20261205T044349/authentic-progress.gm1', bytes: 36620, sha256: '1d294594804e3335e9be28b6c5993c5eafb0f1883d98a10a5ae57dee6ab92909'},
});
function checked(pin) {
  const b = fs.readFileSync(pin.path);
  if (sha(b) !== pin.sha256 || (pin.bytes !== undefined && pin.bytes !== b.length))
    throw Error('INPUT_IDENTITY ' + pin.path);
  return b;
}
// Recover every host row, not just selected imports, before a runtime exists.
// Recipes and patches must themselves carry caller-selected expected hashes.
function recoverHost({manifest, patches}) {
  const old = JSON.parse(checked(manifest));
  if (!/^[a-f0-9]{40}$/.test(old.head)) throw Error('HOST_GIT_IDENTITY');
  const patchFiles = patches.map(p => parsePatch(checked(p)));
  const sources = new Map();
  for (const row of old.rows) {
    if (!/^[\w./-]+$/.test(row.path) || row.path.split('/').includes('..')) throw Error('HOST_PATH');
    let b = row.tracked ? cp.execFileSync('git', ['show', old.head + ':' + row.path],
      {timeout: 10000, maxBuffer: 8000000, stdio: ['ignore', 'pipe', 'pipe']}) : Buffer.alloc(0);
    for (const patch of patchFiles) b = applyPatch(b, patch.get(row.path));
    if (b.length !== row.bytes || sha(b) !== row.sha256) throw Error('HOST_RECOVERY ' + row.path);
    const file = path.resolve(row.path);
    if (sources.has(file)) throw Error('DUPLICATE_HOST');
    sources.set(file, {source: b, sha256: row.sha256});
  }
  return sources;
}
// Serialized verbatim into the child; all relative imports use private bytes.
// No require.cache or filesystem fallback for JS, JSON, or native packages.
function authenticatedHost(bundle) {
  const fs = require('node:fs'), path = require('node:path'), M = require('node:module');
  const crypto = require('node:crypto'), vm = require('node:vm');
  const hash = b => crypto.createHash('sha256').update(b).digest('hex');
  const imports = [], reads = [];
  let fatal = null;
  const fail = message => { fatal ||= Error(message); throw fatal; };
  const sources = new Map(), cache = new Map(), external = new Map(bundle.externals.map(p => [p.path, p]));
  if (process.version !== bundle.node.version || process.execPath !== bundle.node.path ||
      hash(fs.readFileSync(process.execPath)) !== bundle.node.sha256) throw Error('CHILD_NODE_IDENTITY');
  for (const pin of bundle.inputs) {
    const b = fs.readFileSync(pin.path);
    if (hash(b) !== pin.sha256 || (pin.bytes !== undefined && pin.bytes !== b.length))
      throw Error('CHILD_INPUT_IDENTITY ' + pin.path);
  }
  for (const row of bundle.records) {
    const b = Buffer.from(row.base64, 'base64');
    if (sources.has(row.path) || hash(b) !== row.sha256) throw Error('CHILD_HOST_IDENTITY');
    sources.set(row.path, b);
  }
  // Dependency probes execute the ORIGINAL CLI bytes. They refuse guest VM
  // creation and every unpinned disk read; they cannot become a game boot.
  if (bundle.dependencyProbe) {
    function refuseGuest() { return fail('DEPENDENCY_PROBE_GUEST_REFUSED'); }
    for (const key of ['compile', 'compileStreaming', 'instantiate', 'instantiateStreaming', 'Module', 'Instance', 'Memory'])
      WebAssembly[key] = refuseGuest;
  }
  process.once('exit', () => {
    if (fatal) process.exitCode = 1;
    if (bundle.reportImports) console.log('[authenticated-host] ' + JSON.stringify({entry: bundle.entry,
      imports, reads, fatal: fatal?.message || null, dependencyProbe: bundle.dependencyProbe}));
  });
  // Host data such as api_table.json is sometimes consumed through fs instead
  // of require. Those reads must consume the same authenticated private bytes.
  const readFileSync = fs.readFileSync.bind(fs);
  fs.readFileSync = function(file, options) {
    const key = typeof file === 'string' ? path.resolve(file) : null;
    if (!sources.has(key)) {
      if (bundle.dependencyProbe && !bundle.inputs.some(pin => path.resolve(pin.path) === key))
        throw Error('DEPENDENCY_PROBE_UNPINNED_READ ' + key);
      // Host source/data is never recovered from the working tree.
      if (key && /\.(?:js|cjs|mjs|json)$/.test(key) &&
          !bundle.inputs.some(pin => path.resolve(pin.path) === key))
        return fail('UNPREPARED_HOST_READ ' + key);
      const pin = bundle.inputs.find(pin => path.resolve(pin.path) === key);
      if (pin) {
        const b = readFileSync(file);
        if (hash(b) !== pin.sha256 || (pin.bytes !== undefined && pin.bytes !== b.length))
          return fail('CHILD_INPUT_DRIFT ' + key);
        reads.push(key);
        const encoding = typeof options === 'string' ? options : options?.encoding;
        return encoding ? b.toString(encoding) : b;
      }
      return readFileSync(file, options);
    }
    const b = Buffer.from(sources.get(key));
    const encoding = typeof options === 'string' ? options : options?.encoding;
    return encoding ? b.toString(encoding) : b;
  };
  function resolve(q, file) {
    const base = path.resolve(path.dirname(file), q);
    const target = [base, base + '.js', base + '.cjs', base + '.json', path.join(base, 'index.js')]
      .find(p => sources.has(p) || external.has(p));
    if (!target) return fail('UNPREPARED_HOST_IMPORT ' + q);
    return target;
  }
  function load(file) {
    if (cache.has(file)) return cache.get(file).exports;
    if (external.has(file)) {
      const pin = external.get(file);
      if (hash(fs.readFileSync(file)) !== pin.sha256) throw Error('EXTERNAL_IDENTITY');
      const m = new M(file); m.filename = file;
      process.dlopen(m, file); return m.exports;
    }
    const b = sources.get(file);
    if (!b) return fail('UNPREPARED_HOST_ENTRY ' + file);
    imports.push({path: file, bytes: b.length, sha256: hash(b)});
    const m = new M(file); m.filename = file; cache.set(file, m);
    const ordinary = M.createRequire(file);
    const req = q => {
      if (M.isBuiltin(q)) return ordinary(q);
      if (q.startsWith('.') || path.isAbsolute(q)) return load(resolve(q, file));
      const target = bundle.packages[q];
      if (!target) return fail('UNPREPARED_PACKAGE ' + q);
      return load(target);
    };
    req.resolve = q => M.isBuiltin(q) ? q : q.startsWith('.') || path.isAbsolute(q)
      ? resolve(q, file) : bundle.packages[q] || fail('UNPREPARED_PACKAGE ' + q);
    req.main = cache.get(bundle.entry); req.cache = Object.create(null); m.require = req;
    try {
      if (file.endsWith('.json')) m.exports = JSON.parse(b.toString());
      else {
        const code = b.toString().replace(/^\uFEFF/, '').replace(/^#![^\n]*/, '');
        const fn = vm.runInThisContext(M.wrap(code), {filename: file, importModuleDynamically: () => fail('DYNAMIC_HOST_NOT_PREPARED')});
        fn.call(m.exports, m.exports, req, m, file, path.dirname(file));
      }
      m.loaded = true; return m.exports;
    } catch (e) { cache.delete(file); throw e; }
  }
  // Nested hosts would lose this authenticated closure and its cancellation
  // boundary. A future threaded route must supply its own authenticated bridge.
  const refuse = () => { throw Error('NESTED_HOST_NOT_PREPARED'); };
  const cp = require('node:child_process');
  for (const k of ['spawn', 'spawnSync', 'fork', 'exec', 'execSync', 'execFile', 'execFileSync']) cp[k] = refuse;
  require('node:worker_threads').Worker = class { constructor() { refuse(); } };
  process.argv = [process.execPath, bundle.entry, ...bundle.args];
  load(bundle.entry);
  if (fatal) throw fatal;
}
function finishPreflight({root, sources, write, packageIdentity = null}) {
  const helpers = ['heroes3-runtime-entry.cjs', 'heroes3-runtime-launch.cjs', 'heroes3-runtime-writer.cjs'];
  const rows = [], chunks = [];
  for (const name of helpers) {
    const file = path.join(__dirname, name), b = fs.readFileSync(file);
    rows.push({path: file, bytes: b.length, sha256: sha(b)});
    const text = b.toString();
    if (!text.endsWith('\n')) throw Error('HELPER_FINAL_NEWLINE');
    const lines = text.slice(0, -1).split('\n');
    chunks.push(`diff --git a/${name} b/${name}\nnew file mode 100644\n--- /dev/null\n+++ b/${name}\n@@ -0,0 +1,${lines.length} @@\n` + lines.map(l => '+' + l + '\n').join(''));
  }
  // This is the original1554 finish-preflight contract: pin the REPAIRED
  // startup writer before spawn and retain exact fresh helper recovery bytes.
  const report = {root, helpers: rows, packageIdentity, hosts: [...sources].map(([file, r]) =>
    ({path: file, sha256: r.sha256, bytes: r.source.length})), identities,
    dependencies: ['ra95-runtime-entry.cjs', 'quake2-authenticated-package.cjs'].map(name => {
      const file = path.join(__dirname, name), b = fs.readFileSync(file);
      return {path: file, bytes: b.length, sha256: sha(b)};
    })};
  write('harness-new-files.patch', chunks.join(''));
  write('harness-recovery-before.json', JSON.stringify(report, null, 2) + '\n');
  return report;
}
function create({root, guard: rawGuard, host, sources: supplied, inputs = [], externals = [], pngjs}) {
  if (typeof rawGuard !== 'function') throw Error('EXPLICIT_STORAGE_GUARD_REQUIRED');
  root = path.resolve(root);
  let state = 'new', refusal = null;
  function guard(n, closure = false) {
    if (refusal) throw refusal;
    if (!Number.isSafeInteger(n) || n < 0) throw Error('EXPLICIT_BYTE_COUNT_REQUIRED');
    try { return rawGuard(n, closure); } catch (e) { refusal = e; throw e; }
  }
  function write(name, data, closure = false) {
    const b = Buffer.from(data); guard(b.length + 4096, closure);
    fs.writeFileSync(path.join(root, name), b, {flag: 'wx', mode: 0o600});
  }
  return Object.freeze({state: () => state, async run({entry, args = [], signal,
    timeoutMs = 10000, graceMs = 500, closeMs = 2000, dependencyProbe = false, reportImports = false, setup = () => {}, onChild = () => {}}) {
    if (state !== 'new') throw Error('ENTRY_ALREADY_CLOSED');
    state = 'preparing';
    const aborter = new AbortController();
    const abort = () => aborter.abort();
    signal?.addEventListener('abort', abort, {once: true});
    const signals = ['SIGTERM', 'SIGINT', 'SIGHUP'];
    for (const sig of signals) process.on(sig, abort);
    let sources;
    try {
      guard(0);
      if (signal?.aborted) abort();
      if (aborter.signal.aborted) throw Error('ENTRY_CANCELLED');
      if (process.execPath !== identities.node.path || process.version !== identities.node.version) throw Error('NODE_IDENTITY');
      for (const pin of externals) {
        if (!path.isAbsolute(pin.path) || !pin.path.endsWith('.node')) throw Error('EXPLICIT_NATIVE_ADDON_REQUIRED');
      }
      for (const pin of [identities.node, identities.module, identities.save, ...inputs, ...externals]) checked(pin);
      sources = host ? recoverHost(host) : new Map([...supplied].map(([file, row]) =>
        [file, {source: Buffer.from(row.source), sha256: row.sha256}]));
      for (const [file, row] of sources) {
        if (!path.isAbsolute(file) || sha(row.source) !== row.sha256) throw Error('HOST_IDENTITY ' + file);
      }
      entry = path.resolve(entry);
      if (entry.includes('/scratch/runs/') || !sources.has(entry)) throw Error('FRESH_HOST_ENTRY_REQUIRED');
      if (!Array.isArray(args) || args.some(a => typeof a !== 'string')) throw Error('LITERAL_ARGS_REQUIRED');
      const hostCount = sources.size, packages = {};
      let packageIdentity = null;
      if (pngjs) {
        if (sha(pngjs.lock.source) !== pngjs.lock.sha256) throw Error('PACKAGE_LOCK_IDENTITY');
        const authenticated = authenticatePngjs(pngjs.lock.source, pngjs.archive);
        for (const [file, b] of authenticated.files) {
          const key = path.resolve(file);
          if (sources.has(key)) throw Error('PACKAGE_HOST_COLLISION');
          sources.set(key, {source: b, sha256: sha(b)});
        }
        packages.pngjs = path.resolve(authenticated.main);
        packageIdentity = {name: 'pngjs', version: '7.0.0',
          lockSha256: authenticated.lockSha256, archiveSha256: authenticated.archiveSha256,
          main: packages.pngjs, fileCount: authenticated.files.size};
      }
      guard(4096); fs.mkdirSync(root);
      const preflight = finishPreflight({root, sources, write, packageIdentity});
      const bundle = Buffer.from(JSON.stringify({entry, args, node: identities.node, externals, packages, dependencyProbe, reportImports,
        inputs: [identities.module, identities.save, ...inputs],
        records: [...sources].map(([file, row]) => ({path: file, sha256: row.sha256,
          base64: row.source.toString('base64')}))}));
      const program = `const fs=require('node:fs');const chunks=[];const s=fs.createReadStream(null,{fd:3});s.on('data',b=>chunks.push(b));s.on('error',e=>{throw e});s.on('end',()=>(${authenticatedHost.toString()})(JSON.parse(Buffer.concat(chunks))));`;
      // Memory-only source transfer. No copied source tree or transfer files.
      state = 'running'; guard(0);
      const receipt = await launch({command: identities.node.path, args: ['-e', program],
        root: path.join(root, 'startup-logs'), timeoutMs, graceMs, closeMs,
        signal: aborter.signal, extraStdio: ['pipe'], writerOptions: {guard}, onChild,
        spawnOptions: {env: {...process.env, NODE_OPTIONS: '', WINE_RUN_EXTRA_ARGS: ''}},
        setup(child, logs) {
          child.stdio[3].on('error', e => logs.stop(e));
          child.stdio[3].end(bundle);
          return setup(child, logs);
        }});
      for (const pin of [...preflight.helpers, ...preflight.dependencies]) checked(pin);
      const success = receipt.exit?.code === 0 && !receipt.exit?.signal && !receipt.failure &&
        !receipt.cleanupFailure && !receipt.writerReceipt?.failure && !receipt.writerReceipt?.terminalError;
      const result = {status: success ? 'success' : 'failed', receipt, hostCount, packageCount: Object.keys(packages).length};
      if (!refusal) write('entry-terminal.json', JSON.stringify(result) + '\n', true);
      return result;
    } finally {
      state = 'closed'; sources?.clear();
      signal?.removeEventListener('abort', abort);
      for (const sig of signals) process.removeListener(sig, abort);
    }
  }});
}
module.exports = {create, recoverHost, finishPreflight, identities, sha};
