'use strict';
// Finite dependency consumer, not a game launcher. All source comes from the
// caller's provenance-authenticated Maps; fd 3 transfers one private envelope.
const fs = require('node:fs');
const cp = require('node:child_process');
const crypto = require('node:crypto');
const vm = require('node:vm');
const path = require('node:path').posix;
const Module = require('node:module');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const LIMIT = 16000000;

function privateLoader(sources, pins, overrides = {}) {
  const cache = new Map();
  function check() {
    if (!(sources instanceof Map) || !(pins instanceof Map) || sources.size !== pins.size)
      throw Error('MAP_IDENTITY');
    for (const [file, pin] of pins) {
      if (typeof file !== 'string' || path.normalize(file) !== file || file.startsWith('/') || file.startsWith('../') || file.includes('\\')) throw Error('SOURCE_IDENTITY');
      const b = sources.get(file);
      if (!Buffer.isBuffer(b)) throw Error('MISSING_PRIVATE_BYTES ' + file);
      if (sha(b) !== pin) throw Error('PRIVATE_BYTES_DRIFT ' + file);
    }
  }
  function load(file) {
    check();
    if (!pins.has(file)) throw Error('UNPINNED_ENTRY ' + file);
    if (cache.has(file)) return cache.get(file).exports;
    const mod = {exports: {}}; cache.set(file, mod);
    const local = request => {
      check();
      if (Object.hasOwn(overrides, request)) return overrides[request];
      if (Module.isBuiltin(request)) return require(request);
      if (!request.startsWith('.')) throw Error('NO_LIVE_PACKAGE ' + request);
      const base = path.normalize(path.join(path.dirname(file), request));
      const choices = [base, base + '.js', base + '.cjs', base + '.json', base + '/index.js'].filter(x => pins.has(x));
      if (choices.length !== 1) throw Error('PRIVATE_IMPORT_IDENTITY ' + request);
      return load(choices[0]);
    };
    try {
      if (file.endsWith('.json')) mod.exports = JSON.parse(sources.get(file));
      else vm.compileFunction(sources.get(file).toString(), ['exports', 'require', 'module', '__filename', '__dirname'],
        {filename: 'private:/' + file})(mod.exports, local, mod, '/quake2-original/' + file, '/quake2-original/' + path.dirname(file));
      check(); return mod.exports;
    } catch (e) { cache.delete(file); throw e; }
  }
  check(); return {load, check};
}

// Read only bounded metadata and hash the retained artifacts in chunks. Never
// instantiate the module or restore/decompress guest memory at this fence.
function retainedArtifact(pin, kind) {
  if (!pin || typeof pin.file !== 'string' || !pin.file.startsWith('/') || path.normalize(pin.file) !== pin.file ||
      !Number.isSafeInteger(pin.bytes) || pin.bytes <= 0 || !/^[a-f0-9]{64}$/.test(pin.sha256 || '')) throw Error('ARTIFACT_PIN_REQUIRED');
  const fd = fs.openSync(pin.file, 'r');
  try {
    if (!fs.fstatSync(fd).isFile() || fs.fstatSync(fd).size !== pin.bytes) throw Error('ARTIFACT_SIZE');
    const chunk = Buffer.alloc(65536), hash = crypto.createHash('sha256'); let n;
    while ((n = fs.readSync(fd, chunk, 0, chunk.length, null))) hash.update(chunk.subarray(0, n));
    if (hash.digest('hex') !== pin.sha256) throw Error('ARTIFACT_DRIFT');
    const read = (at, length) => {
      if (!Number.isSafeInteger(length) || length < 0 || length > 65536 || at + length > pin.bytes) throw Error('ARTIFACT_METADATA_LIMIT');
      const b = Buffer.alloc(length); if (fs.readSync(fd, b, 0, length, at) !== length) throw Error('ARTIFACT_TRUNCATED'); return b;
    };
    if (kind === 'module') {
      if (read(0, 8).toString('hex') !== '0061736d01000000') throw Error('MODULE_HEADER');
      let p = 8, layout;
      const leb = end => {let value = 0, scale = 1; for (let i = 0; i < 5; i++) {
        if (p >= end) throw Error('MODULE_SECTION'); const b = read(p++, 1)[0]; value += (b & 127) * scale;
        if (!(b & 128)) return value; scale *= 128;
      } throw Error('MODULE_SECTION');};
      while (p < pin.bytes) {
        const id = read(p++, 1)[0], size = leb(pin.bytes), end = p + size;
        if (end > pin.bytes) throw Error('MODULE_SECTION');
        if (id === 0) {
          const len = leb(end); if (p + len > end) throw Error('MODULE_SECTION');
          const name = len <= 128 ? read(p, len).toString() : ''; p += len;
          if (name === 'wine-region-layout') {if (layout) throw Error('DUPLICATE_REGION_METADATA'); layout = read(p, end - p).toString();}
        }
        p = end;
      }
      if (!/^[a-f0-9]{16}$/.test(layout || '')) throw Error('MODULE_REGION_METADATA');
      return {layout};
    }
    const h = read(0, 68);
    if (h.toString('latin1', 0, 4) !== 'WSNP' || h.readUInt32LE(4) !== 1 || h.toString('latin1', 8, 12) !== 'META' ||
        h.readUInt32LE(12) !== 0 || h[16] !== 0 || h.readUInt32LE(24) !== 0 || h.readUInt32LE(32) !== 0 ||
        h.readUInt32LE(20) !== h.readUInt32LE(28)) throw Error('SNAPSHOT_META_FRAMING');
    const bytes = read(68, h.readUInt32LE(20));
    if (sha(bytes) !== h.subarray(36, 68).toString('hex')) throw Error('SNAPSHOT_META_DIGEST');
    const trailer = read(pin.bytes - 36, 36);
    if (trailer.toString('latin1', 0, 4) !== 'WEND') throw Error('SNAPSHOT_TRAILER');
    return JSON.parse(bytes);
  } finally {fs.closeSync(fd);}
}

function launchPolicy({launchContext: c, launchContextPin, manifest, manifestPin, pins, sources, helpers, helperPins, nodeVersion, node}) {
  if (!c || sha(Buffer.from(JSON.stringify(c))) !== launchContextPin) throw Error('LAUNCH_CONTEXT_AUTHENTICATION');
  if (c.kind !== 'new-caller-supplied-quake2-v1' || !/^new:[A-Za-z0-9._-]{1,100}$/.test(c.id || '') || c.app !== 'quake2_demo' ||
      c.originalManifestPin !== manifestPin || manifest.sites?.regionOverride?.state !== 'unknown' ||
      sha(Buffer.from(JSON.stringify(manifest))) !== manifestPin || !Object.hasOwn(c, 'regionOverride') ||
      c.regionOverride !== null && (typeof c.regionOverride !== 'string' || !c.regionOverride.startsWith('/quake2-original/'))) throw Error('LAUNCH_CONTEXT_IDENTITY');
  const graph = sha(Buffer.from(JSON.stringify([...pins].sort(([a], [b]) => a.localeCompare(b)))));
  if (c.sourceGraphSha256 !== graph) throw Error('LAUNCH_GRAPH_MISMATCH');
  const module = retainedArtifact(c.module, 'module'), snapshot = retainedArtifact(c.snapshot, 'snapshot');
  if (snapshot.moduleSha !== c.module.sha256 || snapshot.meta?.app !== c.app || snapshot.node !== c.nodeVersion || c.nodeVersion !== (nodeVersion || node?.version) ||
      !Array.isArray(c.argv) || c.argv.some(a => typeof a !== 'string') ||
      JSON.stringify(c.argv) !== JSON.stringify(['--app=quake2_demo', '--args=+set vid_ref soft +map demo1', '--batch-size=100000',
        '--screen=800x600', '--tick-ms-per-batch=20', '--no-build', '--wasm=' + c.module.file, '--snapshot-load=' + c.snapshot.file]))
    throw Error('LAUNCH_SNAPSHOT_CONTEXT_MISMATCH');
  const policy = JSON.parse(JSON.stringify(manifest));
  policy.route = c.id; policy.evidence = 'NEW explicit caller context ' + launchContextPin + '; original0532 environment UNKNOWN';
  policy.sites.regionOverride = c.regionOverride === null
    ? {state: 'inactive', reason: 'NEW caller explicitly selects no override', bindings: []}
    : {state: 'selected', reason: 'NEW caller explicitly selects retained override', bindings: [{request: c.regionOverride, target: c.regionOverride}]};
  const computed = privateLoader(helpers, helperPins).load('tools/quake2-computed-imports.cjs');
  const resolution = computed.createResolution({sources, pins, manifest: policy,
    manifestPin: sha(Buffer.from(JSON.stringify(policy))), environment: c.regionOverride === null ? {} : {WINE_REGION_MAP: c.regionOverride}});
  const map = resolution.load(computed.PARENTS.regionOverride);
  // The compiler fingerprint includes spans absent from the JS mirror's
  // declaration list. Compare its authenticated stamp, as the original host does.
  if (map.LAYOUT_HASH !== module.layout) throw Error('MODULE_REGION_CONTEXT_MISMATCH');
  // The unchanged original selector evaluates the supplied environment. Other
  // seven sites keep precisely the original selected import policy.
  return {policy, module, snapshot, environment: c.regionOverride === null ? {} : {WINE_REGION_MAP: c.regionOverride}};
}

function startupHandoff(data, context) {
  const manifest = JSON.parse(JSON.stringify({app: data.APP_ID, exe: data.APP_ENTRY.exe, dlls: data.APP_ENTRY.dlls,
    files: data.APP_ENTRY.files, requiredFiles: data.APP_ENTRY.requiredFiles}));
  const exePath = typeof manifest.exe === 'string'
    ? (path.isAbsolute(manifest.exe) ? manifest.exe : path.join('/quake2-original', manifest.exe)) : null;
  if (sha(Buffer.from(JSON.stringify(manifest))) !== context.appManifestSha256 || data.WASM_PATH !== context.module.file ||
      !exePath || data.EXE_PATH !== exePath || data.snap.active !== true || data.snap.loading !== true)
    throw Error('ORIGINAL_ENTRY_CONTEXT_MISMATCH');
  if (!Buffer.isBuffer(data.wasmBytes) || data.wasmBytes.length !== context.module.bytes || sha(data.wasmBytes) !== context.module.sha256)
    throw Error('ORIGINAL_MODULE_HANDOFF_MISMATCH');
  return {exePath, snapshotLoading: data.snap.loading,
    module: {file: data.WASM_PATH, bytes: data.wasmBytes.length, sha256: sha(data.wasmBytes)}, manifestFiles: manifest.files.length};
}

// Keep the full original CLI scope. The later fence exercises host setup and
// unconditional callback routing, but returns before allocating guest memory.
function entryStartupSource(computed, text, allocation = false) {
  const declarations = name => computed.nodes(text, n => n.type === 'VariableDeclaration' &&
    n.declarations.some(d => d.id.name === name));
  const handoff = declarations('exeBytes');
  if (handoff.length !== 1) throw Error('ORIGINAL_ENTRY_FENCE_SHAPE');
  if (!allocation) return text.slice(0, handoff[0].start) +
    'return __fence({APP_ID,APP_ENTRY,EXE_PATH,WASM_PATH,wasmBytes,args,snap,RegionMap});\n' + text.slice(handoff[0].start);
  const memory = declarations('memory').filter(n => n.declarations.some(d => d.id.name === 'memory' &&
    d.init?.type === 'NewExpression' && d.init.callee.type === 'MemberExpression' &&
    d.init.callee.object.name === 'WebAssembly' && d.init.callee.property.name === 'Memory'));
  const owner = declarations('waveCallbackRouting');
  if (memory.length !== 1 || owner.length !== 1 || owner[0].start <= handoff[0].start ||
      owner[0].end >= memory[0].start) throw Error('ORIGINAL_ALLOCATION_FENCE_SHAPE');
  return text.slice(0, memory[0].start) +
    'return Promise.resolve().then(() => __fence({APP_ID,APP_ENTRY,EXE_PATH,WASM_PATH,wasmBytes,args,snap,RegionMap,waveCallbackRouting,ctx,memoryPages})).finally(() => ctx.processDesktop?.close());\n' + text.slice(memory[0].start);
}

async function originalEntry({sources, pins, computed, packageConsumer, authenticated, launch, context}) {
  const cache = new Map(), imported = [], root = '/quake2-original';
  let fatal, finish, reject;
  const completed = new Promise((a, b) => {finish = a; reject = b;});
  const fail = message => {fatal ||= Error(message); throw fatal;};
  const check = () => {if (fatal) throw fatal; privateLoader(sources, pins).check(); packageConsumer.check();};
  const canonical = file => {
    if (typeof file !== 'string') return fail('ORIGINAL_READ_IDENTITY');
    const rel = file.startsWith(root + '/') ? file.slice(root.length + 1) : file;
    if (path.normalize(rel) !== rel || rel.startsWith('/') || rel.startsWith('../')) return fail('ORIGINAL_READ_IDENTITY ' + file);
    return rel;
  };
  const safeFs = {
    readFileSync(file, encoding) {
      check(); let b;
      if (file === context.module.file) {retainedArtifact(context.module, 'module'); b = fs.readFileSync(file); if (sha(b) !== context.module.sha256) fail('MODULE_READ_DRIFT');}
      else {const rel = canonical(file); b = sources.get(rel); if (!b) return fail('NO_RETAINED_READ ' + rel);}
      return encoding ? b.toString(typeof encoding === 'string' ? encoding : encoding.encoding) : Buffer.from(b);
    },
    existsSync(file) {check(); return file === context.module.file || sources.has(canonical(file));},
    realpathSync(file) {check(); if (file === context.module.file) return file; const rel = canonical(file); if (!sources.has(rel)) return fail('NO_RETAINED_REALPATH'); return root + '/' + rel;},
  };
  const environment = {...launch.environment};
  const proc = {argv: [process.execPath, root + '/test/run.js', ...context.argv], env: environment,
    version: process.version, versions: process.versions, platform: process.platform, arch: process.arch, pid: process.pid,
    cwd: () => root, stdout: process.stdout, stderr: process.stderr, hrtime: process.hrtime, memoryUsage: process.memoryUsage,
    on() {}, once() {}, exit(code) {fail('ORIGINAL_EARLY_EXIT ' + code);}};
  Object.defineProperty(proc, 'exitCode', {get: () => 0, set() {reject(fatal || Error('ORIGINAL_ENTRY_ERROR'));}});
  const fence = data => {
    try {
      check();
      const handoff = startupHandoff(data, context);
      if (data.RegionMap.LAYOUT_HASH !== launch.module.layout) fail('ORIGINAL_ENTRY_CONTEXT_MISMATCH');
      const fingerprint = load('lib/snapshot/session.js').runFingerprint(data.args);
      if (JSON.stringify(fingerprint) !== JSON.stringify(launch.snapshot.fingerprint)) fail('ORIGINAL_SNAPSHOT_FINGERPRINT_MISMATCH');
      finish({fence: 'before original exeBytes read; no PE, VFS, instance or restore', originalEntry: 'test/run.js',
        contextId: context.id, historicalEnvironment: 'UNKNOWN', layout: data.RegionMap.LAYOUT_HASH,
        manifestSha256: context.appManifestSha256, ...handoff, fingerprint, imported});
    } catch (e) {reject(e); throw e;}
  };
  const resolution = computed.createResolution({sources, pins, manifest: launch.policy,
    manifestPin: sha(Buffer.from(JSON.stringify(launch.policy))), environment: launch.environment});
  // No guest construction or compiler entry is reachable across this fence.
  const wasm = {Module() {fail('NO_GAME_MODULE');}, Instance() {fail('NO_GAME_INSTANCE');},
    Memory() {fail('NO_GAME_MEMORY');}, compile() {fail('NO_GAME_COMPILE');}, instantiate() {fail('NO_GAME_INSTANTIATE');}};
  const ctx = vm.createContext({Buffer, console, process: proc, setTimeout, clearTimeout, setInterval, clearInterval,
    setImmediate, clearImmediate, TextEncoder, TextDecoder, URL, URLSearchParams, performance, WebAssembly: wasm, __fence: fence});
  ctx.global = ctx; ctx.self = ctx;
  function load(file) {
    check(); if (!pins.has(file)) return fail('MISSING_ORIGINAL_IMPORT ' + file);
    if (cache.has(file)) return cache.get(file).exports;
    if (file === computed.PARENTS.regionOverride) return resolution.load(file);
    const mod = {exports: {}}; cache.set(file, mod); imported.push(file);
    const req = request => {
      check();
      if (request === 'fs' || request === 'node:fs') return safeFs;
      if (request === 'pngjs') return packageConsumer.load(authenticated.main);
      if (Module.isBuiltin(request)) {
        if (['child_process', 'worker_threads', 'cluster'].includes(request.replace(/^node:/, '')))
          return new Proxy({}, {get() {return () => fail('NO_GAME_CHILD');}});
        if (request.replace(/^node:/, '') === 'module') return fail('NO_LIVE_MODULE_LOADER');
        return require(request);
      }
      if (!request.startsWith('.')) return fail('NO_LIVE_PACKAGE ' + request);
      const base = path.normalize(path.join(path.dirname(file), request));
      const choices = [base, base + '.js', base + '.cjs', base + '.json', base + '/index.js'].filter(f => pins.has(f));
      if (choices.length !== 1) return fail('MISSING_ORIGINAL_IMPORT ' + request);
      return load(choices[0]);
    };
    try {
      let text = sources.get(file).toString().replace(/^#![^\n]*/, '');
      if (file.endsWith('.json')) mod.exports = JSON.parse(text);
      else {
        if (file === 'test/run.js') {
          text = entryStartupSource(computed, text);
        }
        text = computed.bindComputedImports(file, text);
        const fn = vm.runInContext('(function(exports,require,module,__filename,__dirname,__computed,__browserImport){\n' + text + '\n})', ctx, {filename: file});
        fn(mod.exports, req, mod, root + '/' + file, root + '/' + path.dirname(file), resolution.siteRequire,
          () => fail('NO_BROWSER_IMPORT'));
      }
      check(); return mod.exports;
    } catch (e) {cache.delete(file); fatal ||= e; throw e;}
  }
  load('test/run.js');
  return completed.then(value => {resolution.check(); check(); return value;});
}

// Serialized into the fresh child. Helpers themselves are authenticated bytes,
// evaluated by the private loader, never require()d from the checkout/cache.
async function consume(b) {
  function map(records) {
    if (!Array.isArray(records) || records.length > 512) throw Error('TRANSFER_RECORD_LIMIT');
    const result = new Map();
    for (const [file, value] of records) {
      if (result.has(file) || typeof value !== 'string' || value.length > LIMIT) throw Error('TRANSFER_RECORD_IDENTITY');
      const bytes = Buffer.from(value, 'base64');
      if (bytes.toString('base64') !== value) throw Error('TRANSFER_ENCODING');
      result.set(file, bytes);
    }
    return result;
  }
  const sources = map(b.sources), pins = new Map(b.pins), helpers = map(b.helpers), helperPins = new Map(b.helperPins);
  const helper = privateLoader(helpers, helperPins);
  const computed = helper.load('tools/quake2-computed-imports.cjs');
  privateLoader(sources, pins).check();
  const launch = b.operation === 'entry' ? launchPolicy({...b, sources, pins, helpers, helperPins}) : null;
  const resolution = computed.createResolution({sources, pins, manifest: b.manifest, manifestPin: b.manifestPin});
  const pkg = helper.load('tools/quake2-authenticated-package.cjs');
  const lock = sources.get('package-lock.json');
  if (!lock || sha(lock) !== b.packageIdentity.lockSha256) throw Error('PACKAGE_LOCK_IDENTITY');
  const archive = Buffer.from(b.archive, 'base64');
  if (sha(archive) !== b.packageIdentity.archiveSha256) throw Error('PACKAGE_ARCHIVE_IDENTITY');
  const authenticated = pkg.authenticate(lock, archive);
  const raster = sources.get('lib/raster-canvas.js');
  const packageConsumer = pkg.consumer({authenticated,
    sources: new Map([['lib/raster-canvas.js', raster]]),
    pins: new Map([['lib/raster-canvas.js', pins.get('lib/raster-canvas.js')]])});
  // READY is after independent authentication, before the original consumer.
  console.log(JSON.stringify({ready: true, pid: process.pid, privateMap: sources instanceof Map, launchContextPin: b.launchContextPin || null,
    sources: sources.size, manifestPin: b.manifestPin, packageIdentity: b.packageIdentity}));
  await new Promise((resolve, reject) => {
    let text = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', chunk => { text += chunk; if (text.length > 16) reject(Error('CONTROL_LIMIT')); });
    process.stdin.once('error', reject);
    process.stdin.once('end', () => text === 'consume\n' ? resolve() : reject(Error('CONSUMPTION_NOT_AUTHORIZED')));
  });
  console.log(JSON.stringify({consumerStarted: true, pid: process.pid}));
  let value;
  if (b.operation === 'entry') {
    value = await originalEntry({sources, pins, computed, packageConsumer, authenticated, launch, context: b.launchContext});
  } else if (b.operation === 'region') {
    value = await resolution.exercise(() => resolution.load(computed.PARENTS.regionOverride));
  } else if (b.operation === 'media') {
    const file = computed.PARENTS.mediaName, text = resolution.bytes(file).toString();
    const matches = computed.nodes(text, n => n.type === 'FunctionDeclaration' && n.id.name === 'mod');
    if (matches.length !== 1) throw Error('ORIGINAL_FUNCTION_IDENTITY');
    const mod = vm.runInNewContext('(' + text.slice(matches[0].start, matches[0].end) + ')',
      {require: resolution.siteRequire('mediaName')}, {filename: file + ':mod'});
    const sniff = await resolution.exercise(() => mod('./media-sniff', 'mediaSniff'));
    if (typeof sniff.sniffBytes !== 'function') throw Error('ORIGINAL_MEDIA_CONSUMER');
    value = {originalFunction: 'mod', selectedConsumer: 'mediaSniff', sniffBytes: typeof sniff.sniffBytes};
  } else if (b.operation === 'raster') {
    const canvas = packageConsumer.load('lib/raster-canvas.js');
    const c = canvas.createCanvas(2, 1);
    const pixels = c.getContext('2d').createImageData(2, 1);
    pixels.data.set([12, 34, 56, 255, 78, 90, 123, 255]);
    c.getContext('2d').putImageData(pixels, 0, 0);
    const png = c.toBufferSync(), decoded = await canvas.loadImage(png);
    const actual = [...decoded.getContext('2d').getImageData(0, 0, 2, 1).data];
    if (actual.join() !== [...pixels.data].join()) throw Error('ORIGINAL_RASTER_ROUNDTRIP');
    value = {originalConsumer: 'lib/raster-canvas.js', pixels: actual, pngBytes: png.length};
  } else throw Error('FINITE_OPERATION_REQUIRED');
  resolution.check(); packageConsumer.check(); helper.check();
  console.log(JSON.stringify({consumed: true, value, imported: resolution.imported,
    resolutions: resolution.resolutions, packageImported: packageConsumer.imported}));
}

function childProgram() {
  return `const fs=require('node:fs'),crypto=require('node:crypto'),vm=require('node:vm'),path=require('node:path').posix,Module=require('node:module');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex'),LIMIT=${LIMIT};
const privateLoader=${privateLoader.toString()}; const retainedArtifact=${retainedArtifact.toString()}; const launchPolicy=${launchPolicy.toString()}; const startupHandoff=${startupHandoff.toString()}; const entryStartupSource=${entryStartupSource.toString()}; const originalEntry=${originalEntry.toString()}; const consume=${consume.toString()};
const chunks=[];let size=0;const input=fs.createReadStream(null,{fd:3});
input.on('data',b=>{size+=b.length;if(size>LIMIT){input.destroy(Error('TRANSFER_LIMIT'))}else chunks.push(b)});
const fail=e=>{console.error(e.stack);console.log(JSON.stringify({consumerError:true,pid:process.pid,error:e.message}));process.exitCode=1;process.stdin.destroy()};input.once('error',fail);
input.once('end',async()=>{try{const bytes=Buffer.concat(chunks);if(sha(bytes)!==process.argv[1])throw Error('ENVELOPE_AUTHENTICATION');
const b=JSON.parse(bytes);if(process.version!==b.nodeVersion)throw Error('NODE_IDENTITY');await consume(b)}catch(e){fail(e)}});`;
}

function stages() {
  const state = {stage: 'created', events: [], error: null};
  return {state, mark(stage, detail = {}) {
    state.stage = stage; state.events.push({stage, at: new Date().toISOString(), ...detail});
  }, fail(error) {state.error ||= {code: error.code || error.message, message: error.message, stage: state.stage};}};
}

// Retry only failed admission, never an admitted command. Partial locks close
// after every nonblocking attempt. The native supervisor owns the whole group.
function slotBroker({command, lockFiles, weight, waitMs}) {
  const fs = require('node:fs'), cp = require('node:child_process');
  const report = (stage, detail = {}) => fs.writeSync(3, JSON.stringify({stage, ...detail}) + '\n');
  const pairs = weight === 1 ? lockFiles.map(f => [f]) : lockFiles.flatMap((f, i) => lockFiles.slice(i + 1).map(g => [f, g]));
  const end = Date.now() + waitMs;
  let index = 0;
  report('slot-wait', {weight, waitMs});
  function attempt() {
    if (Date.now() >= end) {report('slot-refused', {error: 'SLOT_ADMISSION_TIMEOUT'}); process.exitCode = 75; return;}
    const locks = pairs[index++ % pairs.length];
    // Admission evidence uses a private pipe, independent of guest output/code.
    const inner = 'printf "acquired\\n" >&3; exec 3>&-; exec "$@"';
    // Exec through every flock so the observed PID and signal belong to the
    // admitted command; waiting flock wrappers would turn SIGTERM into exit143.
    const args = locks.flatMap(f => ['flock', '-F', '-n', '-E', '75', f]);
    args.push('/bin/bash', '-c', inner, 'quake2-slot-command', ...command);
    const child = cp.spawn(args[0], args.slice(1), {stdio: ['inherit', 'inherit', 'inherit', 'pipe']});
    let admitted = false, pending = '';
    child.stdio[3].on('data', b => {
      pending += b.toString();
      if (!admitted && pending === 'acquired\n') {admitted = true; report('slot-acquired', {locks, pid: child.pid});}
    });
    child.once('error', e => {report('slot-error', {error: e.code || e.message}); process.exitCode = 1;});
    child.once('close', (code, signal) => {
      if (admitted) {report('command-closed', {code, signal,
        ...(signal ? {error: 'COMMAND_SIGNAL_' + signal} : code ? {error: 'COMMAND_EXIT_' + code} : {})}); process.exitCode = signal ? 1 : code;}
      else if (code === 75) setTimeout(attempt, 20);
      else {report('slot-error', {error: 'SLOT_WRAPPER_FAILED', code, signal}); process.exitCode = 1;}
    });
  }
  attempt();
}

async function launchWithSlots({command, runDirectory, guard, weight = 2, waitMs = 1000, totalMs = 5000,
  lockFiles = [1, 2, 3].map(n => '/tmp/wine-emu-slot-' + n + '.lock')} = {}) {
  if (typeof guard !== 'function') throw Error('EXPLICIT_BYTE_GUARD_REQUIRED');
  if (!Array.isArray(command) || !command.length || command.some(a => typeof a !== 'string') ||
      ![1, 2].includes(weight) || !Array.isArray(lockFiles) || lockFiles.length !== 3 || new Set(lockFiles).size !== 3 ||
      lockFiles.some(f => typeof f !== 'string' || !path.isAbsolute(f)) ||
      !Number.isInteger(waitMs) || waitMs < 1 || waitMs > 180000 ||
      !Number.isInteger(totalMs) || totalMs <= waitMs || totalMs > 780000) throw Error('FINITE_LAUNCH_ARGUMENTS_REQUIRED');
  guard(131072);
  const progress = stages(); let observer, receipt, failure, stageEOF = false;
  const sources = new Map(['tools/native-supervise.cjs', 'tools/native-proc.cjs', 'lib/cli-child-observation.js']
    .map(f => [f, fs.readFileSync(path.join(__dirname, '..', f))]));
  const scopedCP = {...cp, spawn(...args) {
    const child = cp.spawn(...args); observer = observe(child, totalMs + 4000);
    progress.mark('launcher-spawned', {pid: child.pid});
    let pending = '';
    child.stdio[3].once('end', () => {stageEOF = true;});
    child.stdio[3].on('error', e => {progress.fail(e); observer.fail(e);});
    child.stdio[3].on('data', b => {
      pending += b.toString();
      if (pending.length > 131072) return observer.fail(Error('STAGE_OUTPUT_LIMIT'));
      let at;
      while ((at = pending.indexOf('\n')) >= 0) {
        const line = pending.slice(0, at); pending = pending.slice(at + 1);
        try {const event = JSON.parse(line); progress.mark(event.stage, event);
          if (event.error) progress.fail(Error(event.error));
        } catch (e) {progress.fail(e); observer.fail(e);}
      }
    });
    return child;
  }};
  const native = privateLoader(sources, new Map([...sources].map(([f, b]) => [f, sha(b)])),
    {'node:child_process': scopedCP}).load('tools/native-supervise.cjs');
  const now = Date.now() / 1000;
  try {receipt = await native.supervise(runDirectory, [process.execPath, '-e', '(' + slotBroker.toString() + ')(' +
    JSON.stringify({command, lockFiles, weight, waitMs}) + ')'], {
    deadline: now + totalMs / 1000, cleanup_deadline: now + totalMs / 1000 + 3, grace: 0.1, level: 'pgid',
    stdio: ['ignore', 'pipe', 'pipe', 'pipe'], disk: {path: '/home', minFreeBytes: 1560000000, pollMs: 100}});
  } catch (e) {failure = e; receipt = e.receipt;}
  const observed = observer ? await observer.done : null;
  if (receipt?.terminationCause?.source === 'runtime-deadline') progress.fail(Error('NATIVE_RUNTIME_DEADLINE'));
  failure ||= observed?.failure || (!stageEOF ? Error('STAGE_CLOSURE_UNKNOWN') : null) ||
    (native.exitStatus(receipt || {}) !== 0 ? Error(progress.state.error?.code || 'NATIVE_LAUNCH_FAILED') : null);
  if (failure) progress.fail(failure);
  const result = {receipt, observation: observed?.state || null, stageEOF, progress: progress.state};
  if (failure) {failure.result = result; throw failure;}
  return result;
}

function observe(child, timeoutMs) {
  const state = {pid: child.pid, close: null, stdoutEOF: false, stderrEOF: false, kill0Absent: false, procAbsent: false, stdout: '', stderr: ''};
  let failure, total = 0;
  const fail = e => { failure ||= e; child.kill('SIGKILL'); };
  const timer = setTimeout(() => fail(Error('INDEPENDENT_CHILD_DEADLINE')), timeoutMs);
  const done = new Promise(resolve => {
    child.once('error', e => {failure ||= e;});
    child.once('close', (code, signal) => {
      clearTimeout(timer); state.close = {code, signal};
      try {process.kill(child.pid, 0);} catch (e) {state.kill0Absent = e.code === 'ESRCH';}
      state.procAbsent = !fs.existsSync('/proc/' + child.pid);
      if (!state.stdoutEOF || !state.stderrEOF || !state.kill0Absent || !state.procAbsent) failure ||= Error('CHILD_CLOSURE_UNKNOWN');
      resolve({state, failure});
    });
  });
  for (const name of ['stdout', 'stderr']) {
    child[name].once('end', () => {state[name + 'EOF'] = true;});
    child[name].on('error', fail);
    child[name].on('data', chunk => {
      total += chunk.length;
      if (total > 131072) fail(Error('CHILD_OUTPUT_LIMIT'));
      else state[name] += chunk.toString();
    });
  }
  return {state, done, fail};
}

function createTransfer(input) {
  if (typeof input.guard !== 'function') throw Error('EXPLICIT_BYTE_GUARD_REQUIRED');
  input.guard(32768);
  // Retain the active byte Maps, but freeze the authenticated identities at
  // admission. Changing the caller's pin Map cannot bless later byte drift.
  const o = {...input, pins: new Map(input.pins), helperPins: new Map(input.helperPins),
    packageIdentity: {...input.packageIdentity}, node: {...input.node}};
  const guard = o.guard;
  let used = false;
  function check() {
    guard(0);
    privateLoader(o.sources, o.pins).check(); privateLoader(o.helpers, o.helperPins).check();
    if (o.launchContext) launchPolicy(o);
    if (o.sources.size > 256 || o.helpers.size !== 2) throw Error('TRANSFER_SOURCE_LIMIT');
    const expectedHelpers = ['tools/quake2-authenticated-package.cjs', 'tools/quake2-computed-imports.cjs'];
    if (expectedHelpers.some(f => !o.helpers.has(f))) throw Error('TRANSFER_HELPER_IDENTITY');
    if (sha(Buffer.from(JSON.stringify(o.manifest))) !== o.manifestPin) throw Error('MANIFEST_AUTHENTICATION');
    if (!Buffer.isBuffer(o.archive) || o.archive.length > 2000000 || sha(o.archive) !== o.packageIdentity.archiveSha256 ||
        sha(o.sources.get('package-lock.json')) !== o.packageIdentity.lockSha256) throw Error('PACKAGE_IDENTITY');
  }
  check();
  return {async run({runDirectory, operation, totalMs = 3000, signal, setup, onReady} = {}) {
    if (used) throw Error('TRANSFER_SCOPE_CLOSED'); used = true;
    if (!Number.isInteger(totalMs) || totalMs < 100 || totalMs > 30000) throw Error('FINITE_DEADLINE_REQUIRED');
    if (!['raster', 'media', 'region', 'entry'].includes(operation)) throw Error('FINITE_OPERATION_REQUIRED');
    if (signal?.aborted) throw Error('CANCELLED_BEFORE_SETUP');
    check();
    if (operation === 'entry' && !o.launchContext) throw Error('EXPLICIT_LAUNCH_CONTEXT_REQUIRED');
    if (operation !== 'entry' && o.launchContext) throw Error('LAUNCH_CONTEXT_OPERATION_MISMATCH');
    // Hash the pinned engine without retaining its bytes or trusting PATH.
    guard(65536);
    const fd = fs.openSync(o.node.file, 'r'), chunk = Buffer.alloc(65536), hash = crypto.createHash('sha256');
    try {let n; while ((n = fs.readSync(fd, chunk, 0, chunk.length, null))) hash.update(chunk.subarray(0, n));} finally {fs.closeSync(fd);}
    if (hash.digest('hex') !== o.node.sha256) throw Error('NODE_IDENTITY');
    const rawBytes = [...o.sources.values(), ...o.helpers.values(), o.archive].reduce((n, b) => n + b.length, 0);
    if (rawBytes > 11000000) throw Error('TRANSFER_LIMIT');
    guard(Math.ceil(rawBytes * 4 / 3) + 524288);
    const encode = map => [...map].map(([f, b]) => [f, b.toString('base64')]);
    const payload = Buffer.from(JSON.stringify({sources: encode(o.sources), pins: [...o.pins], helpers: encode(o.helpers), helperPins: [...o.helperPins],
      manifest: o.manifest, manifestPin: o.manifestPin, archive: o.archive.toString('base64'), packageIdentity: o.packageIdentity,
      nodeVersion: o.node.version, operation, launchContext: o.launchContext, launchContextPin: o.launchContextPin}));
    if (payload.length > LIMIT) throw Error('TRANSFER_LIMIT');
    const digest = sha(payload);
    let child, observer, setupError, ready = false, consumerStarted = false, consumed = false, receipt, supervisionError;
    const progress = stages();
    const stop = e => {progress.fail(e); setupError ||= e; observer?.fail(e);};
    const scopedCP = {...cp, spawn(...args) {
      if (child) throw Error('MULTIPLE_NATIVE_CHILDREN');
      child = cp.spawn(...args); observer = observe(child, totalMs + 5000);
      progress.mark('child-spawned', {pid: child.pid});
      child.stdin.on('error', stop);
      child.stdio[3].on('error', stop);
      let pending = '';
      child.stdout.on('data', b => {
        pending += b.toString();
        if (pending.length > 131072) return stop(Error('PROTOCOL_LIMIT'));
        let at;
        while ((at = pending.indexOf('\n')) >= 0) {
          const line = pending.slice(0, at); pending = pending.slice(at + 1);
          try {
            const event = JSON.parse(line);
            if (event.ready) {
              if (ready || event.pid !== child.pid || !event.privateMap || event.manifestPin !== o.manifestPin || event.launchContextPin !== (o.launchContextPin || null)) throw Error('CHILD_READY_IDENTITY');
              ready = true; progress.mark('ready'); onReady?.(event);
              if (signal?.aborted || setupError) throw Error('CANCELLED_BEFORE_CONSUMER');
              check(); progress.mark('consume-write'); child.stdin.end('consume\n', () => {
                // A completed parent write is distinct from child consumption.
                progress.state.events.push({stage: 'consume-written', at: new Date().toISOString()});
              });
            } else if (event.consumerStarted && ready && !consumerStarted && event.pid === child.pid) {
              consumerStarted = true; progress.mark('consumer-started');
            } else if (event.consumerError && event.pid === child.pid && typeof event.error === 'string') {
              const error = Error(event.error); progress.fail(error); setupError ||= error;
            } else if (event.consumed && ready && consumerStarted && !consumed) {
              consumed = true; progress.mark('consumed');
            }
            else throw Error('CHILD_PROTOCOL');
          } catch (e) {stop(e);}
        }
      });
      try {
        setup?.(child);
        if (signal?.aborted) throw Error('CANCELLED_DURING_SETUP');
        check(); progress.mark('envelope-write'); child.stdio[3].end(payload);
      } catch (e) {stop(e); child.stdio[3].destroy(); child.stdin.destroy();}
      return child;
    }};
    // This executes the recovered original supervisor and proc helpers, with
    // only its spawn seam rebound to install observers and transfer the Map.
    const native = privateLoader(o.sources, o.pins, {'node:child_process': scopedCP, child_process: scopedCP}).load('tools/native-supervise.cjs');
    const abort = () => stop(Error('CANCELLED_NATIVE_TRANSFER'));
    signal?.addEventListener('abort', abort, {once: true});
    try {
      if (signal?.aborted) throw Error('CANCELLED_BEFORE_SPAWN');
      const now = Date.now() / 1000;
      try {
        guard(131072);
        receipt = await native.supervise(runDirectory, [o.node.file, '-e', childProgram(), digest], {
          deadline: now + totalMs / 1000, cleanup_deadline: now + totalMs / 1000 + 3, grace: 0.1,
          level: 'pgid', stdio: ['pipe', 'pipe', 'pipe', 'pipe'], env: {NODE_OPTIONS: '', NODE_PATH: '', PATH: '/usr/bin:/bin'},
          disk: {path: '/home', minFreeBytes: 1560000000, pollMs: 100}});
      } catch (e) {supervisionError = e; receipt = e.receipt;}
      const observed = observer ? await observer.done : null;
      if (receipt?.terminationCause?.source === 'runtime-deadline') progress.fail(Error('NATIVE_RUNTIME_DEADLINE'));
      const result = {receipt, observation: observed?.state || null, ready, consumerStarted, consumed, progress: progress.state};
      const error = setupError || supervisionError || observed?.failure ||
        (!receipt || native.exitStatus(receipt) !== 0 || !ready || !consumed ? Error(progress.state.error?.code || 'NATIVE_CONSUMER_FAILED') : null);
      if (error) {progress.fail(error); error.result = result; throw error;}
      try {check();} catch (e) {progress.fail(e); e.result = result; throw e;}
      return result;
    } finally {signal?.removeEventListener('abort', abort);}
  }};
}

module.exports = {createTransfer, launchWithSlots, privateLoader, retainedArtifact, launchPolicy, startupHandoff, entryStartupSource, sha};
