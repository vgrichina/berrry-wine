'use strict';
// Authenticated in-memory runtime entry. No endpoint discovery or game policy.
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const crypto = require('node:crypto');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');

function parsePatch(bytes) {
  const files = new Map(); let file, hunk, last;
  const lines = Buffer.from(bytes).toString('latin1').split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.startsWith('diff --git ')) { file = hunk = last = null; continue; }
    if (line.startsWith('+++ ')) {
      if (!line.startsWith('+++ b/') || files.has(line.slice(6))) throw Error('patch destination');
      file = {hunks: []}; files.set(line.slice(6), file); continue;
    }
    const m = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line);
    if (m) {
      if (!file) throw Error('patch file');
      hunk = {oldStart: +m[1], oldCount: +(m[2] ?? 1), newStart: +m[3], newCount: +(m[4] ?? 1), rows: []};
      file.hunks.push(hunk); last = null; continue;
    }
    if (line === '\\ No newline at end of file') {
      if (!last || !last.bytes.endsWith('\n')) throw Error('patch newline');
      last.bytes = last.bytes.slice(0, -1); last = null; continue;
    }
    if (hunk && [' ', '+', '-'].includes(line[0])) {
      if (i === lines.length - 1) throw Error('patch truncated');
      last = {kind: line[0], bytes: line.slice(1) + '\n'}; hunk.rows.push(last);
    } else if (hunk && line !== '') throw Error('patch row');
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
      if (row.kind !== '+' && rows[pos++] !== row.bytes) throw Error('patch context');
      if (row.kind !== '-') out.push(row.bytes);
    }
  }
  out.push(...rows.slice(pos)); return Buffer.from(out.join(''), 'latin1');
}
// Caller authenticates recovery inputs, then supplies Git locations and patches.
// Only an explicitly new-file hunk permits an absent Git path.
function recover(root, pins, patches) {
  return pins.map(p => {
    if (!/^[\w./-]+$/.test(p.file) || p.file.split('/').includes('..') ||
        !/^[a-f0-9]{40}$/.test(p.head)) throw Error('recovery location');
    let b;
    try { b = cp.execFileSync('git', ['show', p.head + ':' + p.file],
      {cwd: root, timeout: 10000, maxBuffer: 8000000, stdio: ['ignore', 'pipe', 'ignore']}); }
    catch (e) {
      if (!p.patches?.some(k => patches.get(k)?.get(p.file)?.hunks[0]?.oldStart === 0)) throw e;
      b = Buffer.alloc(0);
    }
    for (const k of p.patches || []) {
      if (!patches.has(k)) throw Error('unpinned recovery patch');
      b = applyPatch(b, patches.get(k).get(p.file));
    }
    if (sha(b) !== p.sha256 || (p.bytes !== undefined && b.length !== p.bytes)) throw Error('recovered source drift ' + p.file);
    return {...p, file: path.resolve(root, p.file), base64: b.toString('base64')};
  });
}

// This exact loader runs in both the adapter and its child. Private caches and
// copied Buffers prevent live tree/require.cache fallback. Dynamic edges include
// the originating filename, literal specifier, target and target hash.
function sourceLoader(records, edges, overrides = {}, mainEntry) {
  const path = require('node:path'), vm = require('node:vm'), M = require('node:module');
  const hash = b => require('node:crypto').createHash('sha256').update(b).digest('hex');
  const sources = new Map(), cache = new Map(), modules = new Map(), dynamic = new Map();
  for (const r of records) {
    const b = Buffer.from(r.base64, 'base64');
    if (!path.isAbsolute(r.file) || path.normalize(r.file) !== r.file || sources.has(r.file) || hash(b) !== r.sha256 ||
        (r.bytes !== undefined && r.bytes !== b.length) || !['cjs', 'esm', 'json'].includes(r.format || 'cjs')) throw Error('source authentication ' + r.file);
    sources.set(r.file, {bytes: b, format: r.format || 'cjs', sha256: r.sha256});
  }
  for (const e of edges) {
    const key = e.from + '\0' + e.specifier;
    if (!sources.has(e.from) || !sources.has(e.to) || sources.get(e.to).sha256 !== e.sha256 || dynamic.has(key)) throw Error('dynamic import pin');
    dynamic.set(key, e.to);
  }
  function resolve(request, parent) {
    const base = path.resolve(path.dirname(parent), request);
    for (const file of [base, base + '.js', base + '.cjs', base + '.json', path.join(base, 'index.js')]) if (sources.has(file)) return file;
    throw Error('missing private source ' + request + ' from ' + parent);
  }
  const text = b => b.toString('utf8').replace(/^\uFEFF/, '').replace(/^#![^\n]*/, '');
  async function importPinned(specifier, parent) {
    const target = dynamic.get(parent + '\0' + specifier);
    if (!target) throw Error('unpinned dynamic import ' + specifier + ' from ' + parent);
    const mod = moduleFor(target);
    if (mod.status === 'unlinked') await mod.link((s, ref) => {
      const dest = dynamic.get(ref.identifier + '\0' + s);
      if (!dest) throw Error('unpinned ESM import ' + s);
      return moduleFor(dest);
    });
    if (mod.status === 'linked') await mod.evaluate();
    if (mod.status === 'errored') throw mod.error;
    return mod;
  }
  function moduleFor(file) {
    if (modules.has(file)) return modules.get(file);
    if (!vm.SyntheticModule) throw Error('Node --experimental-vm-modules required');
    const s = sources.get(file); if (!s) throw Error('missing private module');
    let mod;
    if (s.format === 'esm') mod = new vm.SourceTextModule(text(s.bytes), {
      identifier: file, importModuleDynamically: spec => importPinned(spec, file),
      initializeImportMeta: meta => { meta.url = require('node:url').pathToFileURL(file).href; },
    });
    else {
      const value = load(file), names = [...new Set(['default', ...Object.keys(value || {})])];
      mod = new vm.SyntheticModule(names, function() {
        this.setExport('default', value);
        for (const name of names) if (name !== 'default') this.setExport(name, value[name]);
      }, {identifier: file});
    }
    modules.set(file, mod); return mod;
  }
  function load(file) {
    if (cache.has(file)) return cache.get(file).exports;
    const s = sources.get(file); if (!s) throw Error('missing private entry ' + file);
    if (s.format === 'esm') throw Error('ESM requires pinned import');
    const mod = new M(file); mod.filename = file; cache.set(file, mod);
    function local(request) {
      if (Object.hasOwn(overrides, request)) return overrides[request];
      if (request.startsWith('.') || path.isAbsolute(request)) return load(resolve(request, file));
      if (!M.isBuiltin(request)) throw Error('unprepared package ' + request);
      return require(request);
    }
    local.resolve = request => {
      if (M.isBuiltin(request)) return request;
      return resolve(request, file);
    };
    local.cache = Object.create(null);
    local.main = mainEntry ? cache.get(mainEntry) : undefined;
    mod.require = local;
    try {
      if (s.format === 'json') mod.exports = JSON.parse(s.bytes);
      else vm.compileFunction(text(s.bytes), ['exports', 'require', 'module', '__filename', '__dirname'],
        {filename: file, importModuleDynamically: spec => importPinned(spec, file)})
        .call(mod.exports, mod.exports, local, mod, file, path.dirname(file));
      mod.loaded = true; return mod.exports;
    } catch (e) { cache.delete(file); throw e; }
  }
  return {load, close() { sources.clear(); cache.clear(); modules.clear(); dynamic.clear(); },
    async import(from, specifier) { return (await importPinned(specifier, from)).namespace; }};
}

function childProgram() {
  return `const fs=require('node:fs');let text='';const input=fs.createReadStream(null,{fd:3});
input.on('data',b=>{text+=b;if(text.length>32000000)process.exit(93)});
input.on('end',()=>{try{const b=JSON.parse(text);if(process.version!==b.version)throw Error('Node version');
process.argv=[process.execPath,b.entry,...b.args];
const refuse=()=>{throw Error('unprepared nested runtime')};
const cp=require('node:child_process');for(const k of ['spawn','spawnSync','fork','exec','execSync','execFile','execFileSync'])cp[k]=refuse;
require('node:worker_threads').Worker=class{constructor(){refuse()}};
(${sourceLoader.toString()})(b.records,b.edges,{},b.entry).load(b.entry);
}catch(e){console.error(e.stack);process.exitCode=1}});`;
}

function observe(child, timeoutMs) {
  const state = {pid: child.pid, close: null, stdoutEOF: false, stderrEOF: false, absent: false, stdout: '', stderr: ''};
  let failure, output = 0;
  const fail = e => { failure ||= e; child.kill('SIGKILL'); };
  const timer = setTimeout(() => fail(Error('independent child watchdog')), timeoutMs);
  const done = new Promise(resolve => {
    child.once('error', e => { failure ||= e; });
    child.once('close', (code, signal) => {
      clearTimeout(timer); state.close = {code, signal};
      try { process.kill(child.pid, 0); } catch (e) { if (e.code === 'ESRCH') state.absent = true; }
      state.procAbsent = process.platform === 'linux' ? !fs.existsSync('/proc/' + child.pid) : null;
      if (!state.stdoutEOF || !state.stderrEOF || !state.absent || state.procAbsent === false) failure ||= Error('child closure incomplete');
      resolve({state, failure});
    });
  });
  for (const name of ['stdout', 'stderr']) {
    child[name].once('end', () => { state[name + 'EOF'] = true; });
    child[name].on('error', fail);
    child[name].on('data', b => {
      output += b.length;
      state[name] = (state[name] + b.toString('utf8')).slice(-65536);
      if (output > 1048576) fail(Error('child output cap'));
    });
  }
  child.stdin.on('error', e => { if (e.code !== 'EPIPE') fail(e); });
  return {done, fail};
}

function create(options) {
  const {guard} = options;
  if (typeof guard !== 'function') throw Error('explicit byte guard required');
  // Copy caller-owned records before importing anything. No mutable Map escapes.
  const o = structuredClone({...options, guard: undefined});
  const loader = sourceLoader(o.records, o.dynamicImports || []);
  let used = false;
  const verify = () => {
    guard(0);
    for (const pin of [o.node, ...(o.inputs || [])]) {
      const h = crypto.createHash('sha256'), fd = fs.openSync(pin.file, 'r'), b = Buffer.alloc(65536);
      let n, count = 0;
      try { while ((n = fs.readSync(fd, b, 0, b.length, null))) { h.update(b.subarray(0, n)); count += n; } }
      finally { fs.closeSync(fd); }
      if (h.digest('hex') !== pin.sha256 || (pin.bytes !== undefined && count !== pin.bytes)) throw Error('input drift ' + pin.file);
    }
  };
  verify();
  return {load: file => { if (used) throw Error('runtime scope closed'); return loader.load(file); },
    async run(runtime) {
      if (used) throw Error('runtime scope already used'); used = true;
      const {signal} = runtime;
      const r = structuredClone({...runtime, signal: undefined});
      if (!(r.totalMs > 0 && r.totalMs <= 180000 && Number.isFinite(r.totalMs))) throw Error('finite runtime required');
      if (!Array.isArray(r.args) || r.args.some(s => typeof s !== 'string')) throw Error('literal args required');
      if (signal?.aborted) throw Error('cancelled before setup');
      verify();
      // Check entry presence/authentication before allocating a native scope.
      if (!o.records.some(x => x.file === r.entry)) throw Error('missing child source');
      const bundle = Buffer.from(JSON.stringify({version: o.node.version, entry: r.entry,
        args: r.args, records: o.records, edges: o.dynamicImports || []}));
      guard(bundle.length + 262144); // transfer pipe and finite native receipt
      let observation, dispatching, setupFailure, child, session;
      const scopedCP = {...cp, spawn(...args) {
        if (child) throw Error('multiple native children');
        child = cp.spawn(...args);
        const observer = observe(child, r.totalMs + 5000); observation = observer.done;
        // All closure observers exist before fallible setup or transfer.
        try {
          guard(0);
          const ctlCP = {...cp, spawn: () => child};
          const ctlLoader = sourceLoader(o.records, o.dynamicImports || [],
            {'child_process': ctlCP, 'node:child_process': ctlCP});
          const ctl = ctlLoader.load(o.control);
          session = ctl.startControlSession([], {ackTimeoutMs: r.ackMs || 1000,
            outputTailBytes: 65536, maxLineBytes: 65536});
          const originalSend = session.send.bind(session);
          session.send = command => {
            if (signal?.aborted || setupFailure) return Promise.reject(Error('cancelled runtime'));
            return originalSend(command);
          };
          child.stdio[3].on('error', observer.fail);
          child.stdio[3].end(bundle);
          if (signal?.aborted) throw Error('cancelled during setup');
          dispatching = loader.load(o.dispatcher).dispatch({session, plan: r.plan,
            outputRoot: r.outputRoot, totalMs: r.totalMs, ackMs: r.ackMs || 1000,
            graceMs: 100, drainMs: 1500, check: guard});
        } catch (e) { setupFailure = e; observer.fail(e); }
        return child;
      }};
      const native = sourceLoader(o.records, o.dynamicImports || [],
        {'node:child_process': scopedCP, 'child_process': scopedCP}).load(o.native);
      const onAbort = () => { setupFailure ||= Error('cancelled runtime'); child?.kill('SIGTERM'); };
      signal?.addEventListener('abort', onAbort, {once: true});
      let receipt, supervisionFailure;
      try {
        if (signal?.aborted) throw Error('cancelled before spawn');
        const now = Date.now() / 1000;
        try { receipt = await native.supervise(r.runDirectory,
          [o.node.file, '--experimental-vm-modules', '-e', childProgram()], {
            deadline: now + r.totalMs / 1000, cleanup_deadline: now + r.totalMs / 1000 + 4,
            grace: 0.1, cwd: o.root, stdio: ['pipe', 'pipe', 'pipe', 'pipe'],
            env: {...process.env, NODE_OPTIONS: '', NODE_PATH: ''},
            disk: {path: '/home', minFreeBytes: 6000000000, pollMs: 100},
          }); } catch (e) { supervisionFailure = e; }
        const dispatched = dispatching ? await dispatching : null;
        const observed = observation ? await observation : null;
        const result = {receipt, dispatched, observation: observed?.state || null};
        const failure = setupFailure || supervisionFailure || observed?.failure ||
          (!dispatched?.completed ? Error(dispatched?.error || 'dispatcher did not complete') : null) ||
          (!receipt || native.exitStatus(receipt) !== 0 ? Error('native runtime failed') : null);
        if (failure) { failure.result = result; throw failure; }
        return result;
      } finally {
        signal?.removeEventListener('abort', onAbort);
        loader.close(); o.records.length = 0;
      }
    }};
}
module.exports = {create, recover, parsePatch, applyPatch, sourceLoader, sha};
