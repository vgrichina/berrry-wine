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
// working tree or require.cache. Only builtins use ordinary Node resolution.
// This function is also the exact loader used by the supervised runtime child.
function sourceLoader(records, root, mainEntry, builtins = {}, onPackage) {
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
    const mod = new M(file); mod.filename = file; mod.paths = [];
    cache.set(file, mod);
    function preparedRequire(request) {
      if (Object.hasOwn(builtins, request)) return builtins[request];
      if (request.startsWith('.') || path.isAbsolute(request)) return load(resolve(request, file));
      if (M.isBuiltin(request)) return require(request);
      const target = packageTarget(request);
      const value = load(target);
      onPackage?.(request, file, value);
      return value;
    }
    function packageTarget(request) {
      const pkg = path.join(root, 'node_modules/pngjs/package.json');
      if (request !== 'pngjs' || !sources.has(pkg)) throw Error('unprepared package ' + request);
      return resolve('./' + JSON.parse(sources.get(pkg)).main, pkg);
    }
    preparedRequire.resolve = request => request.startsWith('.') || path.isAbsolute(request)
      ? resolve(request, file) : M.isBuiltin(request) ? request : packageTarget(request);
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
      mod.loaded = true; builtins.__startupLoaded?.push(file); return mod.exports;
    } catch (e) { cache.delete(file); throw e; }
  }
  return {load};
}

// pngjs is the concrete external dependency of the original RA95 runner and
// raster renderer. The caller authenticates the lock; SRI precedes extraction.
function pngPackage(lockBytes, archive, root) {
  const lock = JSON.parse(lockBytes);
  const pin = lock.packages?.['node_modules/pngjs'];
  const URL = 'https://registry.npmjs.org/pngjs/-/pngjs-7.0.0.tgz';
  const zlib = require('node:zlib'), path = require('node:path').posix;
  const crypto = require('node:crypto');
  if (!pin || pin.version !== '7.0.0' || pin.resolved !== URL ||
      !/^sha512-[A-Za-z0-9+/]{86}==$/.test(pin.integrity))
    throw Error('LOCK_PIN_MISMATCH');
  if (!Buffer.isBuffer(archive) || archive.length > 2000000) throw Error('ARCHIVE_LIMIT');
  const actual = 'sha512-' + crypto.createHash('sha512').update(archive).digest('base64');
  if (actual !== pin.integrity) throw Error('ARCHIVE_INTEGRITY');
  // Integrity precedes decompression and every interpretation of tar bytes.
  const tar = zlib.gunzipSync(archive, {maxOutputLength: 8000000});
  const files = new Map();
  const string = b => b.toString('utf8').replace(/\0.*$/s, '');
  const octal = b => {
    const s = string(b).trim();
    if (!/^[0-7]+$/.test(s)) throw Error('TAR_OCTAL');
    return parseInt(s, 8);
  };
  let end = false;
  for (let at = 0; at + 512 <= tar.length;) {
    const h = tar.subarray(at, at + 512);
    if (h.every(x => x === 0)) {end = true; break;}
    const expected = octal(h.subarray(148, 156));
    let sum = 0;
    for (let i = 0; i < 512; i++) sum += i >= 148 && i < 156 ? 32 : h[i];
    if (sum !== expected) throw Error('TAR_CHECKSUM');
    const prefix = string(h.subarray(345, 500));
    const name = (prefix ? prefix + '/' : '') + string(h.subarray(0, 100));
    const size = octal(h.subarray(124, 136));
    const type = h[156];
    const rootDirectory = name === 'package' && type === 53 && size === 0;
    if ((!rootDirectory && !name.startsWith('package/')) || name.includes('\\') || name.split('/').includes('..') ||
        path.normalize(name) !== name || at + 512 + size > tar.length)
      throw Error('TAR_PATH_OR_SIZE ' + JSON.stringify({name, size, at, type}));
    if (type !== 0 && type !== 48 && type !== 53) throw Error('TAR_ENTRY_TYPE');
    if (type !== 53) {
      const key = 'node_modules/pngjs/' + name.slice(8);
      if (files.has(key)) throw Error('TAR_DUPLICATE');
      files.set(key, Buffer.from(tar.subarray(at + 512, at + 512 + size)));
    }
    at += 512 + Math.ceil(size / 512) * 512;
  }
  if (!end) throw Error('TAR_UNTERMINATED');
  const pkg = JSON.parse(files.get('node_modules/pngjs/package.json'));
  if (pkg.name !== 'pngjs' || pkg.version !== '7.0.0' || Object.keys(pkg.dependencies || {}).length)
    throw Error('PACKAGE_METADATA');
  const main = path.normalize('node_modules/pngjs/' + (pkg.main || 'index.js'));
  if (!main.startsWith('node_modules/pngjs/')) throw Error('PACKAGE_MAIN_PATH');
  if (!files.has(main)) throw Error('PACKAGE_MAIN_MISSING');
  return [...files].map(([file, bytes]) => ({file: require('node:path').resolve(root, file),
    base64: bytes.toString('base64'), sha256: crypto.createHash('sha256').update(bytes).digest('hex')}));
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

// Read-only startup view. Source reads consume prepared bytes; file inputs
// reopen and authenticate their exact descriptor. No working-tree fallback.
function startupFilesystem(records, pins, fence, report, preallocation = false) {
  const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
  const sources = new Map(records.map(r => [r.file, Buffer.from(r.base64, 'base64')]));
  const inputs = new Map(pins.map(p => [p.file, p]));
  const opened = new Map(), reads = []; let nextFD = -1;
  const hash = b => crypto.createHash('sha256').update(b).digest('hex');
  const absolute = p => { if (typeof p !== 'string') throw Error('startup path must be literal'); return path.resolve(p); };
  function input(file) {
    const pin = inputs.get(file);
    if (!pin) throw Error('unprepared startup read ' + file);
    const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NONBLOCK);
    try {
      const st = fs.fstatSync(fd);
      if (!st.isFile() || (pin.bytes !== undefined && st.size !== pin.bytes)) throw Error('startup input size ' + file);
      const bytes = Buffer.alloc(st.size); let n = 0;
      while (n < bytes.length) { const count = fs.readSync(fd, bytes, n, bytes.length - n, n); if (!count) break; n += count; }
      if (n !== st.size || hash(bytes) !== pin.sha256) throw Error('startup input mismatch ' + file);
      fs.closeSync(fd); return bytes;
    } catch (e) { fs.closeSync(fd); throw e; }
  }
  function access(file, kind) {
    reads.push({file, kind});
    if (preallocation) report(reads);
    if (file === fence && !preallocation) { report(reads); process.exit(0); }
  }
  const api = {
    constants: fs.constants,
    readFileSync(p, options) {
      const file = absolute(p);
      // Original ChildObservation authenticates this process, never another PID.
      if (file === '/proc/' + process.pid + '/stat' || file === '/proc/sys/kernel/random/boot_id') {
        access(file, 'native-identity'); return fs.readFileSync(file, options);
      }
      if (file === fence) { input(file); access(file, 'readFileSync'); }
      else access(file, 'readFileSync');
      let bytes;
      if (sources.has(file)) bytes = Buffer.from(sources.get(file));
      else bytes = input(file);
      const encoding = typeof options === 'string' ? options : options?.encoding;
      return encoding ? bytes.toString(encoding) : bytes;
    },
    openSync(p, flags) {
      const file = absolute(p);
      if (flags !== 'r' && flags !== (fs.constants.O_RDONLY | fs.constants.O_NONBLOCK) && flags !== fs.constants.O_RDONLY)
        throw Error('startup write refused');
      const bytes = input(file); access(file, 'openSync');
      const fd = nextFD--; opened.set(fd, {bytes, offset: 0}); return fd;
    },
    readSync(fd, buffer, offset, length, position) {
      const row = opened.get(fd); if (!row) throw Error('unprepared startup descriptor');
      const at = position === null ? row.offset : position;
      const n = row.bytes.copy(buffer, offset, at, Math.min(row.bytes.length, at + length));
      if (position === null) row.offset += n; return n;
    },
    fstatSync(fd) { const row = opened.get(fd); if (!row) throw Error('unprepared startup descriptor'); return {size: row.bytes.length, isFile: () => true}; },
    closeSync(fd) { if (!opened.delete(fd)) throw Error('unprepared startup descriptor'); },
    existsSync(p) { const file = absolute(p); return sources.has(file) || inputs.has(file); },
    realpathSync(p) { const file = absolute(p); if (!sources.has(file) && !inputs.has(file)) throw Error('unprepared startup realpath ' + file); return file; },
  };
  return new Proxy(api, {get(target, name) {
    if (Object.hasOwn(target, name)) return target[name];
    throw Error('unsupported startup filesystem operation ' + String(name));
  }});
}

// Private desktop socket roots and the two authenticated transport roles are
// one capability. No Worker filename is ever opened from the live checkout.
function desktopScope(records, root, directory, loader, startupFS, pins, fence, preallocation) {
  const fs = require('node:fs'), path = require('node:path'), wt = require('node:worker_threads');
  const crypto = require('node:crypto'), os = require('node:os');
  const roots = new Set(), workers = [], boundaries = [];
  const inside = p => typeof p === 'string' && roots.has(path.dirname(path.resolve(p))) && path.basename(p) === 'socket';
  const privateFS = {
    mkdtempSync(prefix) {
      if (prefix !== path.join(directory, 'wine-desktop-')) throw Error('unowned desktop temp prefix');
      const p = fs.mkdtempSync(prefix); fs.chmodSync(p, 0o700); roots.add(p); return p;
    },
    chmodSync(p, mode) { if (!roots.has(p) || mode !== 0o700) throw Error('unowned desktop chmod'); fs.chmodSync(p, mode); },
    rmSync(p, options) {
      if (!roots.has(p) || options?.recursive !== true || options?.force !== true) throw Error('unowned desktop removal');
      fs.rmSync(p, options); roots.delete(p);
    },
  };
  const text = JSON.stringify(records), digest = crypto.createHash('sha256').update(text).digest('hex');
  const program = "'use strict';const wt=require('node:worker_threads'),crypto=require('node:crypto');\n" +
    "const data=wt.workerData;if(crypto.createHash('sha256').update(data.text).digest('hex')!==" + JSON.stringify(digest) +
    ")throw Error('desktop transfer mismatch');const records=JSON.parse(data.text);\n" +
    "if(!['desktop-authority','desktop-client','replay-scanner'].includes(data.role))throw Error('desktop worker role');\n" +
    "const view=(" + startupFS.toString() + ")(records,data.pins,null,()=>{});\n" +
    "const threads={...wt,workerData:data.roleData,Worker:class{constructor(){throw Error('nested desktop worker refused')}}};const builtins={'node:worker_threads':threads,'worker_threads':threads,fs:view,'node:fs':view};\n" +
    "(" + loader.toString() + ")(records,data.root,data.entry,builtins).load(data.entry);";
  class DesktopWorker extends wt.Worker {
    constructor(filename, options) {
      const scan = filename === path.join(root, 'tools/wasm-replay/scan-worker.js');
      const d = options?.workerData;
      if (scan) {
        if (preallocation || Object.keys(options).some(k => k !== 'workerData') ||
            !d || Object.keys(d).sort().join(',') !== 'chunk,ctlBuf,hi,lo,memBuf,shadowBuf' ||
            ![d.memBuf,d.shadowBuf,d.ctlBuf].every(b => b instanceof SharedArrayBuffer) ||
            d.memBuf.byteLength !== d.shadowBuf.byteLength || d.chunk !== 65536 ||
            !Number.isInteger(d.lo) || !Number.isInteger(d.hi) || d.lo < 0 || d.hi <= d.lo ||
            d.hi * d.chunk > d.memBuf.byteLength ||
            d.ctlBuf.byteLength !== 16 + d.memBuf.byteLength / d.chunk * 4 ||
            workers.filter(w => w.scan).length >= 4)
          throw Error('unprepared replay scanner Worker');
      } else if (filename !== path.join(root, 'lib/process-desktop.js') ||
          !['desktop-authority','desktop-client'].includes(options?.workerData?.role) ||
          Object.keys(options).some(k => k !== 'workerData') || !inside(options.workerData.endpoint?.path) ||
          typeof options.workerData.endpoint?.token !== 'string' || options.workerData.observeDirectory)
        throw Error('unprepared desktop Worker');
      const data = options.workerData;
      if (data.role === 'desktop-authority' && !(data.buffer instanceof SharedArrayBuffer)) throw Error('desktop ready buffer');
      super(program, {eval:true, execArgv:[], workerData:{text, role:scan?'replay-scanner':data.role, roleData:data, pins, root, entry:filename}});
      const row = {role:scan?'replay-scanner':data.role, threadId:this.threadId, requests:0, shared:true, ready:data.buffer};
      boundaries.push(row);
      this.on('error', () => {}); // Original owner still receives the error.
      workers.push({worker:this, scan, exited:new Promise(resolve => this.once('exit', code => {row.exit=code; resolve();}))});
      this.desktopBoundary = row;
    }
    postMessage(message, ...rest) {
      if (message.request) {
        this.desktopBoundary.requests++;
        this.desktopBoundary.shared &&= message.buffer instanceof SharedArrayBuffer;
        this.desktopBoundary.response = message.buffer;
      }
      return super.postMessage(message, ...rest);
    }
  }
  return {fs:privateFS, os:{...os,tmpdir:()=>directory}, wt:{...wt,Worker:DesktopWorker},
    async close() {
      await Promise.all(workers.map(async w => { await w.worker.terminate(); await w.exited; }));
      for (const p of roots) fs.rmSync(p, {recursive:true,force:true}); roots.clear();
      return boundaries.map(({ready,response,...r}) => ({...r,
        readyCompleted:ready ? Atomics.load(new Int32Array(ready,0,2),0) : null,
        responseCompleted:response ? Atomics.load(new Int32Array(response,0,2),0) : null}));
    }};
}

function childProgram(loader, authenticatePackage, startupFS, desktop, digest) {
  return `'use strict';const fs=require('node:fs');
const transfer=fs.readFileSync(3);fs.closeSync(3);
if(require('node:crypto').createHash('sha256').update(transfer).digest('hex')!==${JSON.stringify(digest)})
 throw Error('transferred bundle mismatch');
const bundle=JSON.parse(require('node:zlib').gunzipSync(transfer,{maxOutputLength:64000000}));
if(process.version!==bundle.nodeVersion)throw Error('runtime Node version');
// Nested Node/Worker starts would lose the prepared source closure. This bounded
// serial RA route refuses them instead of silently consuming live sources.
const cp=require('node:child_process'),wt=require('node:worker_threads');
const refuse=()=>{throw Error('unprepared nested runtime');};
cp.fork=refuse;
for(const name of ['spawn','spawnSync','execFile','execFileSync']){
 const original=cp[name];cp[name]=function(command,...args){
  if(/(?:^|[/\\\\])node(?:[.-][^/\\\\]*)?$/.test(command))refuse();
  return original.call(this,command,...args);
 };
}
process.argv=[process.execPath,bundle.entry,...bundle.args];
// Recheck lock identity and archive SRI independently at the process boundary.
let packageRecords=[];
if(bundle.packageProbe&&!bundle.pngjs)throw Error('missing transferred package');
if(bundle.pngjs){
 const lock=Buffer.from(bundle.pngjs.lock,'base64');
 if(require('node:crypto').createHash('sha256').update(lock).digest('hex')!==bundle.pngjs.lockSha256)
  throw Error('transferred package lock mismatch');
 packageRecords=(${authenticatePackage.toString()})(lock,Buffer.from(bundle.pngjs.archive,'base64'),bundle.root);
}
const probe=bundle.packageProbe?(request,parent,value)=>{
 const PNG=value.PNG, pixels=Buffer.from([1,2,3,255,4,5,6,255]);
 const image=PNG.sync.read(PNG.sync.write({width:2,height:1,data:pixels}));
 if(!image.data.equals(pixels))throw Error('package probe pixel mismatch');
 console.log(JSON.stringify({packageProbe:request,parent,entry:bundle.entry,pixels:[...image.data],
  packageRecords:packageRecords.map(r=>({file:r.file,sha256:r.sha256}))}));
 process.exit(0);
}:undefined;
// Some runner metadata reads use fs rather than require. Preserve the same
// authenticated bytes for those reads; leave non-source I/O to Node.
const preparedBytes=new Map(bundle.records.map(r=>[r.file,Buffer.from(r.base64,'base64')]));
const sourceFS=Object.create(fs);
sourceFS.readFileSync=function(file,options){
 const name=typeof file==='string'?require('node:path').resolve(file):null;
 if(!preparedBytes.has(name))return fs.readFileSync(file,options);
 const bytes=Buffer.from(preparedBytes.get(name));
 const encoding=typeof options==='string'?options:options?.encoding;
 return encoding?bytes.toString(encoding):bytes;
};
const scope=(${desktop.toString()})([...bundle.records,...packageRecords],bundle.root,bundle.desktopRoot,
 (${loader.toString()}),(${startupFS.toString()}),bundle.inputPins,bundle.startupFence,bundle.preallocationFence);
let builtins={fs:sourceFS,'node:fs':sourceFS,'node:worker_threads':scope.wt,worker_threads:scope.wt,'node:os':scope.os,os:scope.os};
for(const [name,fn] of Object.entries(scope.fs))sourceFS[name]=fn;
process.once('beforeExit',()=>{scope.close().then(desktop=>{if(desktop.length)console.log('RA95_DESKTOP_CLOSE '+JSON.stringify(desktop));},e=>{console.error(e);process.exitCode=1;});});
if(bundle.startupFence){
 const loaded=[];
 let startupReads;
 const view=(${startupFS.toString()})(bundle.records,bundle.inputPins,bundle.startupFence,reads=>{
  startupReads=reads;
  if(!bundle.preallocationFence)fs.writeSync(1,JSON.stringify({startupFence:bundle.startupFence,entry:bundle.entry,reads,loaded,packageSources:packageRecords.length})+'\\n');
 },bundle.preallocationFence);
 const privateView=new Proxy(view,{get(target,name){return Object.hasOwn(scope.fs,name)?scope.fs[name]:target[name];}});
 builtins={...builtins,fs:privateView,'node:fs':privateView};
 function refuseExecution(){throw Error('startup execution refused');}
 for(const name of ['compile','compileStreaming','instantiate','instantiateStreaming','Memory','Module','Instance','Table'])WebAssembly[name]=refuseExecution;
 if(bundle.preallocationFence)WebAssembly.Memory=function(){
  // The runner reached allocation, but no guest Memory is constructed.
  // Reauthenticate the module and report only after the actual bootstrap.
  if(!startupReads?.some(r=>r.file===bundle.startupFence))throw Error('startup module not read before allocation');
  view.readFileSync(bundle.startupFence);
  const stop=Error('RA95 preallocation stop');
  setImmediate(async()=>{
   try {const desktop=await scope.close();
    fs.writeSync(1,'RA95_PREALLOCATION '+JSON.stringify({startupFence:bundle.startupFence,entry:bundle.entry,boundary:'WebAssembly.Memory',reads:startupReads,loaded,packageSources:packageRecords.length,desktop})+'\\n');
    process.exit(0);
   }catch(e){console.error(e);process.exit(1);}
  });
  process.once('uncaughtException',e=>{if(e!==stop){console.error(e);process.exit(1);}});
  throw stop;
 };
 for(const name of ['spawn','spawnSync','exec','execSync','execFile','execFileSync'])cp[name]=refuseExecution;
 builtins.__startupLoaded=loaded;
}
(${loader.toString()})([...bundle.records,...packageRecords],bundle.root,bundle.entry,builtins,probe).load(bundle.entry);`;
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
    acquire: undefined, supervise: undefined, onChild: undefined});
  const root = path.resolve(o.root), guard = options.guard;
  if (typeof guard !== 'function') throw Error('whole-batch resource guard required');
  let started = false, poison = null, entered = false;
  const pins = new Map(), sources = new Map(), helpers = new Map();
  let packageTransfer, packageRecords = [];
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
        if (s.file.split(/[\\/]/).includes('node_modules')) throw Error('package source requires SRI closure');
        if (sources.has(absolute(s.file))) throw Error('duplicate source');
        const b = recover(s);
        // The authenticated closure also contains browser-only ES modules.
        // Compile only consumed CommonJS imports in sourceLoader; unselected
        // sources still require exact byte authentication before any import.
        sources.set(absolute(s.file), b);
      }
      if (o.pngjs) {
        const lock = recover(o.pngjs.lock), archive = checked(o.pngjs.archive);
        packageRecords = pngPackage(lock, archive, root);
        packageTransfer = {lock: lock.toString('base64'), archive: archive.toString('base64'), lockSha256: sha(lock)};
      }
      // All native runtime imports below consume the authenticated Map.
      let spawnObserver = null;
      const scopedCP = {...cp, spawn(...args) {
        const child = cp.spawn(...args);
        if (spawnObserver) spawnObserver(child);
        return child;
      }};
      const prepared = sourceLoader([...records(), ...packageRecords], root, undefined,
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
          if (runtime.controlStdin !== undefined && runtime.controlStdin !== true)
            throw Error('controlStdin must be true');
          if (runtime.controlStdin && (typeof options.onChild !== 'function' || options.supervise))
            throw Error('controlStdin requires observed native child callback');
          if (runtime.packageProbe !== undefined && runtime.packageProbe !== true)
            throw Error('packageProbe must be true');
          if (runtime.packageProbe && !packageTransfer) throw Error('packageProbe requires authenticated pngjs');
          let startupFence;
          if (runtime.preallocationFence !== undefined && runtime.preallocationFence !== true)
            throw Error('preallocationFence must be true');
          if (runtime.preallocationFence && runtime.startupFence === undefined)
            throw Error('preallocationFence requires startup fence');
          if (runtime.startupFence !== undefined) {
            startupFence = absolute(runtime.startupFence);
            if (!pins.has(startupFence) || !o.inputs.some(p => absolute(p.file) === startupFence))
              throw Error('startup fence requires pinned input');
            if (!runtime.args.includes('--no-build') || !runtime.args.includes('--wasm=' + startupFence) || runtime.packageProbe)
              throw Error('startup fence requires explicit no-build wasm args');
            if (process.env.WINE_RUN_EXTRA_ARGS || process.env.WINE_ASSEMBLY_WASM)
              throw Error('startup inherited argument override refused');
          }
          if (process.env.WINE_PROCESS_DESKTOP || process.env.WINE_PROCESS_DESKTOP_OBSERVE || process.env.WINE_PROCESS_DESKTOP_CLAIM)
            throw Error('inherited desktop endpoint refused');
          const desktopRoot = path.join('/tmp', 'ra95-' + crypto.randomUUID());
          const rawBundle = Buffer.from(JSON.stringify({root, entry, args: runtime.args,
            nodeVersion: o.node.version, desktopRoot, records: records(), pngjs: packageTransfer,
            packageProbe: runtime.packageProbe, startupFence, preallocationFence: runtime.preallocationFence,
            inputPins: o.inputs.map(p => ({...p, file: absolute(p.file)}))}));
          if (rawBundle.length > 64000000) throw Error('transfer decoded limit');
          const bundle = require('node:zlib').gzipSync(rawBundle);
          guard('before-transfer', bundle.length + 8192);
          // One temporary authenticated transfer, not a source-tree snapshot.
          // Keep the exclusive file visible to measured-allocation guards until
          // cleanup: an unlinked open fd would hide its still-allocated blocks.
          const name = path.join(o.transferDir, 'ra-source-' + crypto.randomUUID());
          let fd;
          try {
            fs.mkdirSync(desktopRoot, {mode:0o700});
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
                  () => { guard('native-child', 0); options.onChild?.(child); });
                observed = observed ? Promise.all([observed, pending]).then(([a]) => a) : pending;
              };
              let receipt, supervisionError;
              try { receipt = await supervise(runtime.run,
                [o.node.file, '-e', childProgram(sourceLoader, pngPackage, startupFilesystem, desktopScope, sha(bundle))], {
                  deadline: now + allocation.runtimeSeconds, cleanup_deadline: now + allocation.runtimeSeconds + 8,
                  grace: 1, cwd: root, stdio: [runtime.controlStdin ? 'pipe' : 'ignore', 'pipe', 'pipe', fd, ...allocation.fds],
                  disk: {path: '/home', minFreeBytes: 1560000000, pollMs: 100},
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
              let startup;
              if (startupFence && native.exitStatus(receipt) === 0) {
                try {
                  const output = observation?.state.stdout ?? receipt.stdout;
                  startup = runtime.preallocationFence
                    ? JSON.parse(output.trim().split('\n').at(-1).replace(/^RA95_PREALLOCATION /, ''))
                    : JSON.parse(output);
                  if (startup.startupFence !== startupFence || startup.entry !== entry ||
                      (runtime.preallocationFence ? startup.boundary !== 'WebAssembly.Memory' :
                        !Array.isArray(startup.reads) || startup.reads.at(-1)?.file !== startupFence))
                    throw Error('missing startup fence');
                } catch {
                  const error = Error('startup exited without authenticated fence');
                  error.observation = observation?.state ?? null; error.receipt = receipt; throw error;
                }
              }
              return {status: 'closed', exit: native.exitStatus(receipt), receipt, startup,
                observation: observation?.state ?? null,
                sources: sources.size, packageSources: packageRecords.length,
                helpers: o.helpers.length, inputs: o.inputs.length, slots: allocation.slots};
            } finally { allocation.signal?.removeEventListener('abort', onAbort); }
          } finally {
            fs.rmSync(desktopRoot, {recursive:true, force:true});
            if (fd !== undefined) {
              try { fs.closeSync(fd); } finally { fs.unlinkSync(name); }
            }
          }
        } catch (e) { poison ||= e; throw e; }
      }, {runner, proc, guard, acquire: options.acquire});
      if (poison) throw poison;
      if (!entered && result.exit === 0) throw Error('queue returned success without admission');
      return result;
    } finally { sources.clear(); helpers.clear(); packageRecords = []; packageTransfer = undefined; }
  }};
}
module.exports = {create, admission, parsePatch, applyPatch, sha, startupFilesystem, desktopScope, sourceLoader};
