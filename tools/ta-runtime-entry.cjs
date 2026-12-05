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
function sourceLoader(records, edges, overrides = {}, mainEntry, packageImports = []) {
  const path = require('node:path'), vm = require('node:vm'), M = require('node:module');
  const hash = b => require('node:crypto').createHash('sha256').update(b).digest('hex');
  const sources = new Map(), cache = new Map(), modules = new Map(), dynamic = new Map(), packages = new Map();
  const imported = [], loaded = [], failures = [];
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
  for (const e of packageImports) {
    const key = e.from + '\0' + e.specifier;
    if (!sources.has(e.from) || !sources.has(e.to) || sources.get(e.to).sha256 !== e.sha256 ||
        e.specifier.startsWith('.') || path.isAbsolute(e.specifier) || M.isBuiltin(e.specifier) || packages.has(key))
      throw Error('package import pin');
    packages.set(key, e.to);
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
      if (request.startsWith('.') || path.isAbsolute(request)) {
        const to = resolve(request, file); imported.push({from: file, specifier: request, to}); return load(to);
      }
      const target = packages.get(file + '\0' + request);
      if (target) { imported.push({from: file, specifier: request, to: target}); return load(target); }
      if (!M.isBuiltin(request)) throw Error('unprepared package ' + request);
      return require(request);
    }
    local.resolve = request => {
      if (M.isBuiltin(request)) return request;
      if (packages.has(file + '\0' + request)) return packages.get(file + '\0' + request);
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
      mod.loaded = true; loaded.push(file); return mod.exports;
    } catch (e) { failures.push({file, message:e.message}); cache.delete(file); throw e; }
  }
  return {load, get imported() { return structuredClone(imported); }, get loaded() { return [...loaded]; },
    get failures() { return structuredClone(failures); },
    close() { sources.clear(); cache.clear(); modules.clear(); dynamic.clear(); packages.clear(); },
    async import(from, specifier) { return (await importPinned(specifier, from)).namespace; }};
}

// Reuse the maintained SRI-before-decompression parser. Only authenticated
// package bytes become source records; installed node_modules is never read.
function preparePngjs({root, records, lockBytes, archive, guard}) {
  guard(8000000);
  const authenticated = require('./quake2-authenticated-package.cjs').authenticate(lockBytes, archive);
  const packageRecords = [...authenticated.files].filter(([p]) => p.endsWith('.js') || p.endsWith('.json'))
    .map(([p, b]) => ({file: path.resolve(root, p), bytes: b.length, sha256: sha(b),
      base64: b.toString('base64'), format: p.endsWith('.json') ? 'json' : 'cjs'}));
  const to = path.resolve(root, authenticated.main);
  const pin = packageRecords.find(r => r.file === to);
  const packageImports = ['test/run.js', 'lib/raster-canvas.js'].map(file => {
    const from = path.resolve(root, file);
    if (!records.some(r => r.file === from)) throw Error('missing selected package consumer ' + file);
    return {from, specifier: 'pngjs', to, sha256: pin.sha256};
  });
  return {records: packageRecords, packageImports, archiveSha256: authenticated.archiveSha256,
    lockSha256: authenticated.lockSha256};
}

function renderingProbe(loader, b) {
  // The actual original CLI executes its top-level imports. This existing
  // validation stops before auto-build, main(), WASM allocation or game work.
  let stopped;
  try { loader.load(b.entry); } catch (e) { stopped = e.message; }
  if (stopped !== '--gl-renderer must be software (the JS webgl renderer is retired; --headless-gl puts GL on the WebGL executor)')
    throw Error('original runner probe boundary: ' + stopped);
  const path = require('node:path'), root = path.dirname(path.dirname(b.entry));
  const canvasFile = path.join(root, 'lib/canvas-compat.js'), rendererFile = path.join(root, 'lib/renderer.js');
  for (const file of [canvasFile, rendererFile]) if (!loader.loaded.includes(file))
    throw Error('original rendering import failed ' + file + ': ' + JSON.stringify(loader.failures));
  const edges = loader.imported.filter(e => e.specifier === 'pngjs');
  if (!edges.some(e => e.from === b.entry) || !edges.some(e => e.from === path.join(root, 'lib/raster-canvas.js')))
    throw Error('original PNG imports incomplete');
  const {createCanvas} = loader.load(canvasFile), {Win98Renderer} = loader.load(rendererFile);
  const {PNG} = loader.load(edges[0].to);
  const canvas = createCanvas(2, 1), renderer = new Win98Renderer(canvas), back = renderer._createOffscreen(2, 1);
  const pixels = [17, 34, 51, 255, 68, 85, 102, 255];
  const ctx = back.getContext('2d'), image = ctx.createImageData(2, 1);
  image.data.set(pixels); ctx.putImageData(image, 0, 0); renderer.ctx.drawImage(back, 0, 0);
  const encoded = canvas.toBufferSync('png'), decoded = PNG.sync.read(encoded);
  if (decoded.width !== 2 || decoded.height !== 1 || !Buffer.from(decoded.data).equals(Buffer.from(pixels))) throw Error('original PNG roundtrip');
  return {entry: b.entry, boundary: stopped, pixels, pngBytes: encoded.length,
    pngSha256: require('node:crypto').createHash('sha256').update(encoded).digest('hex'),
    imported: loader.imported.filter(e => e.specifier === 'pngjs' || e.from === b.entry),
    loaded: loader.loaded, gameBoot: false};
}

// Execute the unmodified registered CLI through snapshot-session setup. The
// module read is an explicit fence: no WASM bytes reach the CLI or guest VM.
async function startupProbe(b) {
  const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
  const p = b.startup, digest = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
  const argvBytes = Buffer.from(p.arguments.base64, 'base64');
  if (digest(argvBytes) !== p.arguments.sha256 || argvBytes.length !== p.arguments.bytes)
    throw Error('startup arguments authentication');
  const original = JSON.parse(argvBytes);
  // The historical preload is data, never an executable recovery helper.
  if (!Array.isArray(original) || original.some(x => typeof x !== 'string') ||
      original[0] !== '--require' || !path.isAbsolute(original[1]) || original[2] !== 'test/run.js')
    throw Error('original startup argv prefix');
  const args = original.slice(3);
  const allowed = /^(?:--(?:wasm|app|screen|batch-size|tick-ms-per-batch|repaint-every|snapshot-load|max-seconds|max-batches|input)=[^\0]+|--(?:control-stdin|frozen|snapshot-control|quiet-api|quiet-blocks|no-close|no-build))$/;
  if (args.some(arg => !allowed.test(arg))) throw Error('unsupported startup probe arguments');
  const values = name => args.filter(x => x.startsWith('--' + name + '='));
  for (const [name, pin] of [['wasm', p.module], ['snapshot-load', p.snapshot]]) {
    if (values(name).length !== 1 || values(name)[0] !== '--' + name + '=' + pin.file)
      throw Error('startup path binding ' + name);
    const h = crypto.createHash('sha256'), fd = fs.openSync(pin.file, 'r'), chunk = Buffer.alloc(65536);
    let count = 0, n;
    try { while ((n = fs.readSync(fd, chunk, 0, chunk.length, null))) { h.update(chunk.subarray(0,n)); count += n; } }
    finally { fs.closeSync(fd); }
    if (h.digest('hex') !== pin.sha256 || count !== pin.bytes) throw Error('startup input drift ' + name);
  }
  if (values('app').length !== 1 || !args.includes('--no-build'))
    throw Error('unsupported startup probe arguments');
  // The fresh desktop is selected by its explicit environment endpoint below.
  // Do not add --spawned-child: it changes the snapshot execution fingerprint
  // and process-tree semantics. This probe must preserve the original argv.
  process.argv = [process.execPath, b.entry, ...args];
  const accesses = [], boundary = new Error('TA_STARTUP_MODULE_READ_FENCE');
  let fenced = false, snapshot, caughtBoundary = false, caught;
  const boundaryCaught = new Promise(resolve => { caught = resolve; });
  const errorOutput = console.error;
  const deny = name => (...args) => { throw Error('unprepared startup filesystem ' + name + ' ' + String(args[0])); };
  // No host source, package, media or cache fallback through filesystem APIs.
  const privateFS = new Proxy({}, {get(_, key) {
    if (key === 'constants') return fs.constants;
    if (key === 'existsSync') return file => { accesses.push({op:'exists',file:String(file)});
      if (file !== p.module.file) throw Error('unprepared startup exists ' + file); return true; };
    if (key === 'readFileSync') return file => { accesses.push({op:'read',file:String(file)});
      if (file !== p.module.file) throw Error('unprepared startup read ' + file);
      fenced = true; throw boundary; };
    return deny(String(key));
  }});
  const workerRuntime = b.workerProbe ? privateWorkers(b, NativeWorker) : null;
  const loader = sourceLoader(b.records, b.edges, {'fs':privateFS,'node:fs':privateFS,
    ...(workerRuntime ? workerRuntime.overrides : {})}, b.entry, b.packageImports);
  let desktop, desktopLoader;
  try {
    const root = path.dirname(path.dirname(b.entry)), app = values('app')[0].slice(6);
    if (workerRuntime) {
      // Separate private cache: desktop transport needs only its fresh socket
      // directory, whereas the CLI filesystem remains fenced at module read.
      desktopLoader = sourceLoader(b.records,b.edges,workerRuntime.overrides,undefined,b.packageImports);
      const {ProcessDesktop} = desktopLoader.load(path.join(root,'lib/process-desktop.js'));
      desktop = new ProcessDesktop();
      process.env.WINE_PROCESS_DESKTOP = JSON.stringify(desktop.endpoint);
      if (!Number.isInteger(desktop.processId) || desktop.processId <= 0) throw Error('desktop hello failed');
    }
    const apps = loader.load(path.join(root,'lib/apps.js'));
    const entry = apps.APPS[app];
    if (!entry || !entry.exe || !entry.requiredFiles || !Array.isArray(entry.files)) throw Error('original registered manifest missing');
    const session = loader.load(path.join(root,'lib/snapshot/session.js')), create = session.createSnapshotSession;
    session.createSnapshotSession = options => {
      const actual = create(options);
      snapshot = {active:actual.active, loadPath:options.getArg('snapshot-load',null),
        meta:options.meta, fingerprint:options.fingerprint};
      return actual;
    };
    console.error = (...args) => { if (args[0] === boundary) { caughtBoundary = true; caught(); } errorOutput(...args); };
    loader.load(b.entry);
    // main() and its original failure-cleanup/catch settle before qualification.
    // Failure cleanup can await the fresh desktop Workers. Observe the actual
    // original catch, not a single event-loop turn that can race that cleanup.
    let timer;
    try { await Promise.race([boundaryCaught,new Promise((_,reject) => {
      timer=setTimeout(()=>reject(Error('original startup catch deadline')),2000);
    })]); } finally { clearTimeout(timer); }
    if (!fenced || !caughtBoundary || !snapshot?.active || snapshot.loadPath !== p.snapshot.file ||
        snapshot.meta.app !== app || snapshot.meta.exe !== path.resolve(root,entry.exe) || process.exitCode !== 1)
      throw Error('original startup boundary not reached: ' + JSON.stringify({fenced,snapshot,exitCode:process.exitCode,failures:loader.failures}));
    process.exitCode = 0;
    return {entry:b.entry, app, manifest:entry, snapshot, args, argumentSha256:p.arguments.sha256,
      historicalPreloadExecuted:false, moduleReadFenced:true, accesses, loaded:loader.loaded,
      guestAllocated:false, snapshotRestored:false, gameBoot:false, originalEnvironmentKnown:false,
      workerTransfer:workerRuntime ? {entry:workerRuntime.entry, starts:workerRuntime.starts,
        cliClient:workerRuntime.starts.some(s=>s.role==='desktop-client'&&s.ordinal===3),
        cliPreparedClient:false,
        explicitFreshChildContext:true, historicalEnvironment:'UNKNOWN'} : null};
  } finally {
    console.error = errorOutput; loader.close();
    try { if (desktop) await desktop.close(); }
    finally {
      desktopLoader?.close();
      try { if (workerRuntime) await workerRuntime.close(); }
      finally { delete process.env.WINE_PROCESS_DESKTOP; }
    }
  }
}

// Node's Worker reads no source from disk: each launch gets a fresh private Map
// and a digest bound outside workerData. The original entry and roles are the
// only admitted nested route. A bounded atomic bootstrap works even while the
// original desktop constructor waits synchronously for its authority.
function privateWorkers(b, NativeWorker) {
  const wt = require('node:worker_threads'), path = require('node:path'), fs = require('node:fs');
  const crypto = require('node:crypto');
  const entry = path.join(path.dirname(path.dirname(b.entry)),'lib/process-desktop.js');
  if (!b.records.some(r=>r.file===entry)) throw Error('missing private Worker entry');
  const directory = b.workerProbe.directory;
  if (!path.isAbsolute(directory) || fs.existsSync(directory)) throw Error('fresh Worker directory required');
  fs.mkdirSync(directory,{mode:0o700});
  const originalOS = require('node:os');
  // Unix sockets have a small pathname limit. Keep the actual directory in the
  // admitted run root, with a fresh short alias used only by this transport.
  const alias = fs.mkdtempSync(path.join(originalOS.tmpdir(),'ta-w-'));
  const transport = path.join(alias,'d');
  try { fs.symlinkSync(directory,transport,'dir'); }
  catch (error) { fs.rmSync(alias,{recursive:true,force:true}); fs.rmdirSync(directory); throw error; }
  const starts=[], workers=[], exits=[];
  const overrides = {'node:os':{...originalOS,tmpdir:()=>transport}};
  overrides['node:worker_threads'] = {...wt,Worker:class extends NativeWorker {
    constructor(file, options) {
      const data=options?.workerData;
      if (file!==entry || !['desktop-authority','desktop-client'].includes(data?.role) ||
          !data.endpoint || ![directory,transport].some(base=>path.resolve(data.endpoint.path).startsWith(base+path.sep)) || workers.length>=3)
        throw Error('unprepared nested Worker');
      // Source text has a stable launch digest. Runtime data instead uses
      // Node's structured clone: JSON would turn the authority's shared ready
      // buffer into {}, so the real constructor could never observe listen().
      const payload=JSON.stringify({records:b.records,edges:b.edges,packageImports:b.packageImports,entry,
        role:data.role,endpoint:data.endpoint,observeDirectory:data.observeDirectory ?? null,
        bufferBytes:data.buffer?.byteLength ?? null});
      const digest=crypto.createHash('sha256').update(payload).digest('hex');
      const ready=new SharedArrayBuffer(4), state=new Int32Array(ready);
      const program=`const wt=require('node:worker_threads'),s=new Int32Array(wt.workerData.ready);
try{const p=wt.workerData.payload;
if(require('node:crypto').createHash('sha256').update(p).digest('hex')!==${JSON.stringify(digest)})throw Error('Worker transfer digest');
const b=JSON.parse(p),data=wt.workerData.data;
if(data.role!==b.role||JSON.stringify(data.endpoint)!==JSON.stringify(b.endpoint)||
   (data.observeDirectory??null)!==b.observeDirectory||
   (data.role==='desktop-authority'&&!(data.buffer instanceof SharedArrayBuffer))||
   (data.buffer?.byteLength??null)!==b.bufferBytes||data.buffer!==wt.workerData.buffer)throw Error('Worker runtime data');
const refuse=()=>{throw Error('unprepared nested runtime')};
const cp=require('node:child_process');for(const k of ['spawn','spawnSync','fork','exec','execSync','execFile','execFileSync'])cp[k]=refuse;
const sourceLoader=(${sourceLoader.toString()});
const loader=sourceLoader(b.records,b.edges,{'node:worker_threads':{...wt,workerData:data,Worker:class{constructor(){refuse()}}}},b.entry,b.packageImports);
loader.load(b.entry);Atomics.store(s,0,1);Atomics.notify(s,0);
}catch(e){console.error(e.stack);Atomics.store(s,0,-1);Atomics.notify(s,0);process.exitCode=1;}`;
      super(program,{eval:true,workerData:{payload,data,buffer:data.buffer,ready},env:{...process.env,NODE_OPTIONS:'',NODE_PATH:''}});
      workers.push(this);
      exits.push(new Promise(resolve=>{this.once('exit',code=>resolve({code}));}));
      this.on('error',()=>{});
      const status=Atomics.wait(state,0,0,2000);
      starts.push({ordinal:workers.length,role:data.role,threadId:this.threadId,
        entry,sourceSha256:b.records.find(r=>r.file===entry).sha256,transferSha256:digest,
        bootstrap:Atomics.load(state,0)===1,wait:status});
      if (Atomics.load(state,0)!==1) {void this.terminate();throw Error('private Worker bootstrap failed');}
    }
  }};
  return {entry,overrides,starts,async close(){
    await Promise.all(workers.map(w=>w.terminate()));
    await Promise.all(exits);
    fs.rmSync(directory,{recursive:true,force:true});
    fs.rmSync(alias,{recursive:true,force:true});
  }};
}

function childProgram(expected) {
  return `const fs=require('node:fs');let text='';const input=fs.createReadStream(null,{fd:3});
input.on('data',b=>{text+=b;if(text.length>32000000)process.exit(93)});
input.on('end',async()=>{try{
if(require('node:crypto').createHash('sha256').update(text).digest('hex')!==${JSON.stringify(expected)})throw Error('runtime transfer digest');
const b=JSON.parse(text);if(process.version!==b.version)throw Error('Node version');
process.argv=[process.execPath,b.entry,...b.args];
const refuse=()=>{throw Error('unprepared nested runtime')};
const cp=require('node:child_process');for(const k of ['spawn','spawnSync','fork','exec','execSync','execFile','execFileSync'])cp[k]=refuse;
const NativeWorker=require('node:worker_threads').Worker;
require('node:worker_threads').Worker=class{constructor(){refuse()}};
const sourceLoader=(${sourceLoader.toString()});
const privateWorkers=(${privateWorkers.toString()});
const loader=sourceLoader(b.records,b.edges,{},b.entry,b.packageImports);
if(b.startup)console.log('[ta-dependency] '+JSON.stringify(await (${startupProbe.toString()})(b)));
else if(b.probe)console.log('[ta-dependency] '+JSON.stringify((${renderingProbe.toString()})(loader,b)));
else loader.load(b.entry);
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
  const loader = sourceLoader(o.records, o.dynamicImports || [], {}, undefined, o.packageImports || []);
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
      const probe = !!(r.dependencyProbe || r.startupProbe);
      if (r.dependencyProbe && r.startupProbe) throw Error('one probe required');
      if (probe && (r.entry !== path.join(o.root, 'test/run.js') || r.args.length)) throw Error('original runner probe requires empty args');
      if (r.startupProbe) {
        const p = r.startupProbe, a = p.arguments, bytes = Buffer.from(a.base64, 'base64');
        if (!path.isAbsolute(a.file) || sha(bytes) !== a.sha256 || bytes.length !== a.bytes) throw Error('startup arguments authentication');
        for (const pin of [a, p.module, p.snapshot]) if (!o.inputs?.some(x =>
          x.file === pin.file && x.sha256 === pin.sha256 && x.bytes === pin.bytes)) throw Error('unpinned startup input');
      }
      if (r.workerProbe && (!r.startupProbe || !path.isAbsolute(r.workerProbe.directory)))
        throw Error('Worker probe requires original startup and fresh directory');
      if (signal?.aborted) throw Error('cancelled before setup');
      verify();
      // Check entry presence/authentication before allocating a native scope.
      if (!o.records.some(x => x.file === r.entry)) throw Error('missing child source');
      const bundle = Buffer.from(JSON.stringify({version: o.node.version, entry: r.entry,
        args: r.dependencyProbe ? ['--no-build', '--gl-renderer=ta-dependency-probe'] : r.args,
        probe: !!r.dependencyProbe, startup:r.startupProbe, workerProbe:r.workerProbe,
        records: o.records, edges: o.dynamicImports || [], packageImports: o.packageImports || []}));
      guard(bundle.length + 262144 + (r.workerProbe ? 65536 : 0)); // pipe, receipts and fresh socket directory
      let observation, dispatching, setupFailure, child, session;
      const scopedCP = {...cp, spawn(...args) {
        if (child) throw Error('multiple native children');
        child = cp.spawn(...args);
        const observer = observe(child, r.totalMs + 5000); observation = observer.done;
        // All closure observers exist before fallible setup or transfer.
        try {
          guard(0);
          if (probe) {
            child.stdio[3].on('error', observer.fail); child.stdio[3].end(bundle);
            return child;
          }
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
          [o.node.file, '--experimental-vm-modules', '-e', childProgram(sha(bundle))], {
            deadline: now + r.totalMs / 1000, cleanup_deadline: now + r.totalMs / 1000 + 4,
            grace: 0.1, cwd: o.root, stdio: ['pipe', 'pipe', 'pipe', 'pipe'],
            env: {...Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('WINE_'))), NODE_OPTIONS: '', NODE_PATH: ''},
            disk: {path: '/home', minFreeBytes: 1560000000, pollMs: 100},
          }); } catch (e) { supervisionFailure = e; }
        const dispatched = dispatching ? await dispatching : null;
        const observed = observation ? await observation : null;
        let dependency = null;
        if (probe && observed?.state.close?.code === 0) {
          const lines = observed.state.stdout.split('\n').filter(l => l.startsWith('[ta-dependency] '));
          if (lines.length === 1) dependency = JSON.parse(lines[0].slice(16));
        }
        // A protocol EOF alone hides startup errors. Keep the bounded streams
        // on the result, and propagate the final stderr after close/drain.
        // Do not parse a cause from guest output or change any admission guard.
        const startupExit = !probe && dispatched && !dispatched.receipts?.length &&
          Number.isInteger(observed?.state.close?.code) && observed.state.close.code !== 0;
        const startupFailure = startupExit ? {
          phase: 'before-first-control-reply', ...observed.state.close,
          stderrTail: observed.state.stderr.slice(-4096),
        } : null;
        const result = {receipt, dispatched, observation: observed?.state || null, dependency, startupFailure};
        const failure = setupFailure || supervisionFailure || observed?.failure ||
          (startupFailure ? Error('runtime child exit before first control reply (exit ' +
            startupFailure.code + ', signal ' + startupFailure.signal + ')\n' + startupFailure.stderrTail) : null) ||
          (probe ? (!dependency ? Error('dependency probe failed') : null) :
            (!dispatched?.completed ? Error(dispatched?.error || 'dispatcher did not complete') : null)) ||
          (!receipt || native.exitStatus(receipt) !== 0 ? Error('native runtime failed') : null);
        if (failure) { failure.result = result; throw failure; }
        return result;
      } finally {
        signal?.removeEventListener('abort', onAbort);
        loader.close(); o.records.length = 0;
      }
    }};
}
// Select mounts through the authenticated original modules. These are fresh
// launch pins, never claims about the historical machine's installed data.
// Filesystem consumers of source hashes must see the same exact bytes as the
// private loader. Authenticate the whole set before exposing any byte, retain
// private copies, and delegate only to the caller's separately restricted data
// filesystem. No live filesystem fallback is implied by a source identity.
function sourceFilesystem(records, fallback = {}) {
  const sources = new Map();
  for (const r of records) {
    const b = Buffer.from(r.base64, 'base64');
    if (!path.isAbsolute(r.file) || path.normalize(r.file) !== r.file || sources.has(r.file) ||
        sha(b) !== r.sha256 || (r.bytes !== undefined && r.bytes !== b.length))
      throw Error('source authentication ' + r.file);
    sources.set(r.file, b);
  }
  let closed = false;
  const accesses = [];
  const api = new Proxy({}, {get(_, key) {
    if (key === 'readFileSync' || key === 'existsSync') return (file, options) => {
      if (closed) throw Error('source filesystem closed');
      if (typeof file === 'string' && sources.has(file)) {
        accesses.push({op: key, file, sha256: sha(sources.get(file))});
        if (key === 'existsSync') return true;
        const encoding = typeof options === 'string' ? options : options?.encoding;
        return encoding ? sources.get(file).toString(encoding) : Buffer.from(sources.get(file));
      }
      if (typeof fallback[key] !== 'function') throw Error('unprepared source filesystem ' + key + ' ' + String(file));
      return fallback[key](file, options);
    };
    if (closed) throw Error('source filesystem closed');
    return fallback[key];
  }});
  return {fs: api, get accesses() { return structuredClone(accesses); },
    close() { closed = true; sources.clear(); }};
}

function prepareSystemData({root, records, readFile = file => fs.readFileSync(file),
  exists = file => fs.existsSync(file), codePage = 1252}) {
  const loader = sourceLoader(records, []);
  const boot = loader.load(path.join(root, 'lib/process-boot.js'));
  const fonts = loader.load(path.join(root, 'lib/font-substitutions.js'));
  const pins = new Map(), absent = [], failures = [];
  function admit(relative, optional = false) {
    const file = path.resolve(root, relative);
    if (!file.startsWith(root + path.sep)) throw Error('system data path');
    if (pins.has(file)) return;
    try {
      if (optional && !exists(file)) { absent.push(file); return; }
      const b = Buffer.from(readFile(file));
      pins.set(file, {file, bytes: b.length, sha256: sha(b), base64: b.toString('base64')});
    } catch (e) { failures.push({file, error: e.message}); }
  }
  for (const item of boot.SYSTEM_DATA_FILES) admit(item.url, !!item.localOnly);
  for (const name of fonts.BUNDLED_BITMAP_FONTS) admit('fonts/' + name);
  admit('fonts/substitutions.json');
  const substitutions = pins.get(path.join(root, 'fonts/substitutions.json'));
  if (substitutions) {
    const config = JSON.parse(Buffer.from(substitutions.base64, 'base64'));
    for (const mount of fonts.fontMounts(config, {subset: true})) admit('fonts/' + mount.file);
    for (const mount of fonts.optionalFontMounts(config, {codePage,
      isAvailable: relative => exists(path.join(root, 'fonts', relative))})) admit('fonts/' + mount.file);
  }
  if (failures.length) {
    const error = Error('system data preflight failed: ' + failures.map(x => x.file).join(', '));
    error.failures = failures; throw error;
  }
  return {pins: [...pins.values()], absent: [...new Set(absent)],
    provenance: 'fresh launch context; original authenticated mount selection', codePage};
}
module.exports = {create, recover, parsePatch, applyPatch, sourceLoader, preparePngjs, privateWorkers, prepareSystemData, sourceFilesystem, sha};
