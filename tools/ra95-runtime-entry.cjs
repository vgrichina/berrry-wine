'use strict';
// RA95 preparation owns the source Map through admission. Historical launch and
// guest controllers are evidence, never executable entrypoints here.
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const crypto = require('node:crypto');
const Module = require('node:module');
const vm = require('node:vm');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
// Node strips these before CommonJS wrapping. Keep the authenticated Buffer
// untouched; normalization belongs only to the compilation view.
const compileText = bytes => bytes.toString('utf8').replace(/^\uFEFF/, '').replace(/^#![^\n]*/, '');

// Byte-preserving unified patch recovery, including terminal empty lines and
// Git's no-final-newline marker (RA1258 recovery repair).
function parsePatch(bytes) {
  const files = new Map(); let file, hunk, last;
  const lines = Buffer.from(bytes).toString('latin1').split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.startsWith('diff --git ')) { file = hunk = last = null; continue; }
    if (line.startsWith('+++ ')) {
      if (!line.startsWith('+++ b/')) throw Error('patch destination');
      const name = line.slice(6);
      if (files.has(name)) throw Error('duplicate patch destination');
      file = {hunks: []}; files.set(name, file); continue;
    }
    const match = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line);
    if (match) {
      if (!file) throw Error('patch file missing');
      hunk = {oldStart: +match[1], oldCount: +(match[2] ?? 1),
        newStart: +match[3], newCount: +(match[4] ?? 1), rows: []};
      file.hunks.push(hunk); last = null; continue;
    }
    if (line === '\\ No newline at end of file') {
      if (!last || !last.bytes.endsWith('\n')) throw Error('patch newline marker');
      last.bytes = last.bytes.slice(0, -1); last = null; continue;
    }
    if (hunk && [' ', '+', '-'].includes(line[0])) {
      if (i === lines.length - 1) throw Error('unterminated patch row');
      last = {kind: line[0], bytes: line.slice(1) + '\n'};
      hunk.rows.push(last);
    } else if (hunk && line !== '') throw Error('unknown patch row');
  }
  for (const f of files.values()) for (const h of f.hunks) {
    if (h.rows.filter(r => r.kind !== '+').length !== h.oldCount ||
        h.rows.filter(r => r.kind !== '-').length !== h.newCount) throw Error('patch counts');
  }
  return files;
}
function applyPatch(bytes, file) {
  if (!file) return Buffer.from(bytes);
  const rows = Buffer.from(bytes).toString('latin1').match(/[^\n]*\n|[^\n]+$/g) || [];
  const out = []; let pos = 0;
  for (const h of file.hunks) {
    const at = h.oldStart === 0 ? 0 : h.oldStart - 1;
    if (at < pos || at > rows.length) throw Error('patch range');
    out.push(...rows.slice(pos, at)); pos = at;
    if (out.length !== (h.newStart === 0 ? 0 : h.newStart - 1)) throw Error('patch position');
    for (const row of h.rows) {
      if (row.kind !== '+') {
        if (rows[pos++] !== row.bytes) throw Error('patch context');
      }
      if (row.kind !== '-') out.push(row.bytes);
    }
  }
  out.push(...rows.slice(pos)); return Buffer.from(out.join(''), 'latin1');
}

// Private CommonJS cache: prepared relative imports cannot fall back to the
// working tree or require.cache. Builtins/packages keep normal Node semantics.
// This function is also the exact loader used by the supervised runtime child.
function sourceLoader(records, root, mainEntry, builtins = {}) {
  const fs = require('node:fs'), path = require('node:path'), M = require('node:module');
  const crypto = require('node:crypto');
  const sources = new Map(), cache = new Map();
  for (const r of records) {
    const b = Buffer.from(r.base64, 'base64');
    if (sources.has(r.file) || crypto.createHash('sha256').update(b).digest('hex') !== r.sha256)
      throw Error('transferred source mismatch ' + r.file);
    sources.set(r.file, b);
  }
  function resolve(request, parent) {
    const base = path.resolve(path.dirname(parent), request);
    for (const name of [base, base + '.js', base + '.cjs', base + '.json', path.join(base, 'index.js')])
      if (sources.has(name)) return name;
    throw Error('unprepared import ' + request + ' from ' + parent);
  }
  function load(file) {
    if (cache.has(file)) return cache.get(file).exports;
    const bytes = sources.get(file);
    if (!bytes) throw Error('unprepared entry ' + file);
    const mod = new M(file); mod.filename = file; mod.paths = M._nodeModulePaths(path.dirname(file));
    cache.set(file, mod);
    const ordinary = M.createRequire(file);
    function preparedRequire(request) {
      if (Object.hasOwn(builtins, request)) return builtins[request];
      if (request.startsWith('.') || path.isAbsolute(request)) return load(resolve(request, file));
      if (!M.isBuiltin(request)) {
        const target = ordinary.resolve(request);
        if (target.startsWith(root + path.sep) && !target.includes(path.sep + 'node_modules' + path.sep))
          return load(target);
      }
      return ordinary(request);
    }
    preparedRequire.resolve = request => request.startsWith('.') || path.isAbsolute(request)
      ? resolve(request, file) : ordinary.resolve(request);
    preparedRequire.cache = Object.create(null);
    preparedRequire.main = mainEntry ? cache.get(mainEntry) : undefined;
    mod.require = preparedRequire;
    try {
      if (file.endsWith('.json')) mod.exports = JSON.parse(bytes.toString('utf8'));
      else {
        const code = bytes.toString('utf8').replace(/^\uFEFF/, '').replace(/^#![^\n]*/, '');
        const wrapped = require('node:vm').runInThisContext(M.wrap(code), {filename: file});
        wrapped.call(mod.exports, mod.exports, preparedRequire, mod, file, path.dirname(file));
      }
      mod.loaded = true; return mod.exports;
    } catch (e) { cache.delete(file); throw e; }
  }
  return {load};
}

// Same-process bounded queue. Uses the authenticated original runner's actual
// weighted acquisition, without its command-forking admitted() API or any WIP.
async function admission(options, enter, {runner, proc, guard, acquire = runner.trySlots}) {
  const {memoryMiB = 512, queueSeconds = 900, runtimeSeconds, signal, pollMs = 100} = options;
  if (!(queueSeconds > 0 && queueSeconds <= 900 && Number.isFinite(queueSeconds)) ||
      !(runtimeSeconds > 0 && runtimeSeconds <= 86400 && Number.isFinite(runtimeSeconds)) ||
      !(pollMs >= 1 && pollMs <= 1000)) throw Error('finite queue/runtime limits required');
  const weight = runner.weightFor(memoryMiB), until = proc.monotonic() + queueSeconds;
  let allocation, cancelled = false;
  const cancel = () => { cancelled = true; };
  const signals = ['SIGTERM', 'SIGINT', 'SIGHUP'];
  for (const sig of signals) process.on(sig, cancel);
  signal?.addEventListener('abort', cancel);
  try {
    while (!allocation) {
      if (cancelled || signal?.aborted) return {exit: 130, status: 'cancelled'};
      if (proc.monotonic() >= until) return {exit: 75, status: 'queue-timeout'};
      guard('queue'); allocation = acquire(weight);
      if (!allocation) await new Promise(r => setTimeout(r, pollMs));
    }
    await new Promise(r => setImmediate(r));
    if (cancelled || signal?.aborted) return {exit: 130, status: 'cancelled'};
    if (proc.monotonic() >= until) return {exit: 75, status: 'queue-timeout'};
    guard('admission');
    return await enter({...allocation, signal, runtimeSeconds});
  } finally {
    allocation?.release();
    for (const sig of signals) process.removeListener(sig, cancel);
    signal?.removeEventListener('abort', cancel);
  }
}

function childProgram(loader) {
  return `'use strict';const fs=require('node:fs');
const bundle=JSON.parse(fs.readFileSync(3,'utf8'));fs.closeSync(3);
if(process.version!==bundle.nodeVersion)throw Error('runtime Node version');
// Nested Node/Worker starts would lose the prepared source closure. This bounded
// serial RA route refuses them instead of silently consuming live sources.
const cp=require('node:child_process'),wt=require('node:worker_threads');
const refuse=()=>{throw Error('unprepared nested runtime');};
cp.fork=refuse;wt.Worker=class{constructor(){refuse();}};
for(const name of ['spawn','spawnSync','execFile','execFileSync']){
 const original=cp[name];cp[name]=function(command,...args){
  if(/(?:^|[/\\\\])node(?:[.-][^/\\\\]*)?$/.test(command))refuse();
  return original.call(this,command,...args);
 };
}
process.argv=[process.execPath,bundle.entry,...bundle.args];
(${loader.toString()})(bundle.records,bundle.root,bundle.entry).load(bundle.entry);`;
}

// Observe the authentic supervisor's spawn without replacing its supervision
// or modifying Node's shared builtin object. Register everything before a
// fallible setup guard; even that failure must collect close/EOF/absence.
function observeChild(child, deadline, setup) {
  const state = {pid: child.pid ?? null, closed: false, stdoutEOF: false, stderrEOF: false,
    stdout: '', stderr: '', absent: false};
  let failure, settle, size = 0;
  const fail = e => { failure ||= e; child.kill('SIGKILL'); };
  const timer = setTimeout(() => {
    fail(Error('native child close deadline'));
    child.stdout?.destroy(); child.stderr?.destroy();
    // A held inherited pipe must never turn a cleanup failure into an
    // unbounded wait. This state remains incomplete and cannot return success.
    settle({state, failure});
  }, Math.max(1, deadline * 1000 - Date.now()));
  const done = new Promise(resolve => {
    settle = resolve;
    child.once('error', e => { failure ||= e; });
    child.once('close', (exit, signal) => {
      state.closed = true; state.exit = exit; state.signal = signal;
      clearTimeout(timer);
      if (state.pid) {
        try { process.kill(state.pid, 0); }
        catch (e) { if (e.code === 'ESRCH') state.absent = true; else failure ||= e; }
        state.procAbsent = process.platform === 'linux' ? !fs.existsSync('/proc/' + state.pid) : null;
      }
      if (!state.stdoutEOF || !state.stderrEOF || !state.absent || state.procAbsent === false)
        failure ||= Error('native child closure incomplete');
      resolve({state, failure});
    });
  });
  for (const name of ['stdout', 'stderr']) {
    const stream = child[name];
    if (!stream) { fail(Error('native child pipe missing')); continue; }
    stream.on('error', fail);
    stream.on('data', b => {
      size += b.length;
      if (size > 65536) fail(Error('native child output limit'));
      else state[name] += b.toString('utf8');
    });
    stream.once('end', () => { state[name + 'EOF'] = true; });
  }
  try { setup(); } catch (e) { fail(e); }
  return done;
}
function create(options) {
  // The trusted caller pins its recipe and every recovery input. Receipts are
  // never accepted as authorization or as a substitute for checking bytes.
  const o = structuredClone({...options, guard: undefined, admission: undefined,
    acquire: undefined, supervise: undefined});
  const root = path.resolve(o.root), guard = options.guard;
  if (typeof guard !== 'function') throw Error('whole-batch resource guard required');
  let started = false, poison = null, entered = false;
  const pins = new Map(), sources = new Map(), helpers = new Map();
  const absolute = file => path.isAbsolute(file) ? file : path.resolve(root, file);
  function checked(pin) {
    const file = absolute(pin.file), b = fs.readFileSync(file);
    if (sha(b) !== pin.sha256 || (pin.bytes !== undefined && b.length !== pin.bytes))
      throw Error('input mismatch ' + file);
    if (pins.has(file) && pins.get(file).sha256 !== pin.sha256) throw Error('conflicting input pin');
    pins.set(file, {...pin, file}); return b;
  }
  function records() {
    return [...sources].map(([file, bytes]) => ({file, base64: bytes.toString('base64'), sha256: sha(bytes)}));
  }
  function verify() {
    for (const pin of pins.values()) checked(pin);
    for (const s of o.sources) if (sha(sources.get(absolute(s.file))) !== s.sha256)
      throw Error('prepared memory mismatch ' + s.file);
    for (const h of o.helpers) if (sha(helpers.get(absolute(h.file))) !== h.sha256)
      throw Error('prepared helper mismatch ' + h.file);
  }
  return {async run(runtime) {
    if (started) throw Error('RA entry already closed or used');
    started = true;
    try {
      guard('preparation');
      if (process.version !== o.node.version || process.execPath !== o.node.file) throw Error('Node identity');
      checked(o.node);
      for (const pin of o.provenance) checked(pin);
      for (const pin of o.inputs) checked(pin);
      const patches = new Map();
      for (const pin of o.patches) patches.set(pin.file, parsePatch(checked(pin)));
      function recover(s) {
        guard('recover ' + s.file);
        let b;
        if (s.head === null) b = Buffer.alloc(0);
        else {
          if (!/^[a-f0-9]{40}$/.test(s.head) || !/^[\w./-]+$/.test(s.file) || s.file.includes('..'))
            throw Error('invalid Git recovery location');
          b = cp.execFileSync('git', ['show', s.head + ':' + s.file],
            {cwd: root, timeout: 10000, maxBuffer: 8000000, stdio: ['ignore', 'pipe', 'pipe']});
        }
        for (const p of s.patches || []) {
          if (!patches.has(p)) throw Error('unpinned patch ' + p);
          b = applyPatch(b, patches.get(p).get(s.file));
        }
        if (sha(b) !== s.sha256 || (s.bytes !== undefined && b.length !== s.bytes))
          throw Error('source recovery mismatch ' + s.file);
        return b;
      }
      for (const h of o.helpers) {
        if (helpers.has(absolute(h.file))) throw Error('duplicate helper');
        const b = Object.hasOwn(h, 'head') ? recover(h) : checked(h);
        new vm.Script(Module.wrap(compileText(b)), {filename: h.file});
        helpers.set(absolute(h.file), b);
      }
      for (const s of o.sources) {
        if (sources.has(absolute(s.file))) throw Error('duplicate source');
        const b = recover(s);
        // The authenticated closure also contains browser-only ES modules.
        // Compile only consumed CommonJS imports in sourceLoader; unselected
        // sources still require exact byte authentication before any import.
        sources.set(absolute(s.file), b);
      }
      // All native runtime imports below consume the authenticated Map.
      let spawnObserver = null;
      const scopedCP = {...cp, spawn(...args) {
        const child = cp.spawn(...args);
        if (spawnObserver) spawnObserver(child);
        return child;
      }};
      const prepared = sourceLoader(records(), root, undefined,
        {'node:child_process': scopedCP, child_process: scopedCP});
      const native = prepared.load(absolute(o.native));
      const runner = prepared.load(absolute(o.runner));
      const proc = prepared.load(absolute(o.proc));
      guard('before-queue');
      const queue = options.admission || admission;
      const result = await queue(runtime, async allocation => {
        if (entered || poison) { poison ||= Error('repeated admission'); throw poison; }
        entered = true;
        try {
          guard('postqueue'); verify(); // Read-only: never repair after waiting.
          const entry = absolute(runtime.entry);
          if (!sources.has(entry)) throw Error('unprepared runtime entry');
          if (!Array.isArray(runtime.args) || runtime.args.some(a => typeof a !== 'string'))
            throw Error('literal runtime args required');
          const bundle = Buffer.from(JSON.stringify({root, entry, args: runtime.args,
            nodeVersion: o.node.version, records: records()}));
          guard('before-transfer', bundle.length);
          // One temporary authenticated transfer, not a source-tree snapshot.
          // Keep the exclusive file visible to measured-allocation guards until
          // cleanup: an unlinked open fd would hide its still-allocated blocks.
          const name = path.join(o.transferDir, 'ra-source-' + crypto.randomUUID());
          let fd;
          try {
            fd = fs.openSync(name, 'wx+', 0o600);
            let offset = 0;
            while (offset < bundle.length) offset += fs.writeSync(fd, bundle, offset, bundle.length - offset, offset);
            guard('before-child'); verify();
            const now = Date.now() / 1000;
            const supervise = options.supervise || native.supervise;
            const onAbort = () => process.emit('SIGTERM', 'SIGTERM');
            allocation.signal?.addEventListener('abort', onAbort, {once: true});
            try {
              if (allocation.signal?.aborted) throw Error('cancelled before child');
              // Bound the authentic supervisor's small receipt/events allocation
              // before it creates its directory or child. No game logs/captures.
              guard('before-native', 262144);
              let observed, multiple = false;
              if (!options.supervise) spawnObserver = child => {
                if (observed) multiple = true;
                const pending = observeChild(child, now + allocation.runtimeSeconds + 8,
                  () => guard('native-child', 0));
                observed = observed ? Promise.all([observed, pending]).then(([a]) => a) : pending;
              };
              let receipt, supervisionError;
              try { receipt = await supervise(runtime.run,
                [o.node.file, '-e', childProgram(sourceLoader)], {
                  deadline: now + allocation.runtimeSeconds, cleanup_deadline: now + allocation.runtimeSeconds + 8,
                  grace: 1, cwd: root, stdio: ['ignore', 'pipe', 'pipe', fd, ...allocation.fds],
                  disk: {path: '/home', minFreeBytes: 6000000000, pollMs: 100},
                }); } catch (e) { supervisionError = e; }
              finally { spawnObserver = null; }
              const observation = observed ? await observed : null;
              const failure = supervisionError || observation?.failure ||
                (multiple ? Error('multiple native runtime children') : null) ||
                (!options.supervise && !observation ? Error('native supervisor did not spawn') : null);
              if (failure) {
                failure.observation ||= observation?.state ?? null;
                failure.receipt ||= receipt;
                throw failure;
              }
              return {status: 'closed', exit: native.exitStatus(receipt), receipt,
                observation: observation?.state ?? null,
                sources: sources.size, helpers: o.helpers.length, inputs: o.inputs.length, slots: allocation.slots};
            } finally { allocation.signal?.removeEventListener('abort', onAbort); }
          } finally {
            if (fd !== undefined) {
              try { fs.closeSync(fd); } finally { fs.unlinkSync(name); }
            }
          }
        } catch (e) { poison ||= e; throw e; }
      }, {runner, proc, guard, acquire: options.acquire});
      if (poison) throw poison;
      if (!entered && result.exit === 0) throw Error('queue returned success without admission');
      return result;
    } finally { sources.clear(); helpers.clear(); }
  }};
}
module.exports = {create, admission, parsePatch, applyPatch, sha};
