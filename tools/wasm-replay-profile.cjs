#!/usr/bin/env node
'use strict';
// Native Linux perf collector for one strict WARP window. Run only on a quiet
// benchmark host. No game host or count histogram is used. See exported helpers
// for decoding: unknown symbols and frames stay unknown, never count proxies.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const cp = require('node:child_process');
const zlib = require('node:zlib');
const Sigs = require('./wasm-replay/wasm-sigs.js');
const check = (v, m) => { if (!v) throw Error(m); };
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const write = (p, v) => fs.writeFileSync(p, JSON.stringify(v, null, 2) + '\n');

// Closed evidence only: call after collect AND postProcess close. The caller
// supplies every original path/size/hash; this helper never chooses exclusions,
// deletes sources, or qualifies a replay. Fixed chunks deduplicate exact bytes
// across endpoint dumps and trials without conflating PID/address metadata.
// One bounded chunk is compressed at a time; no raw staging/extraction exists.
const retentionMagic = Buffer.from('WARPCE01');
const retentionChunk = 256 * 1024;
const retentionManifestLimit = 8 * 1024 * 1024;
function retentionRead(fd, size, offset) {
  const b = Buffer.alloc(size); let at = 0;
  while (at < size) {
    const n = fs.readSync(fd, b, at, size - at, offset + at);
    check(n > 0, 'truncated retention input'); at += n;
  }
  return b;
}
function retentionOpen(file) {
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  try { check(fs.fstatSync(fd).isFile(), 'retention input must be regular'); return fd; }
  catch (e) { fs.closeSync(fd); throw e; }
}
function verifyRetainedEvidence(file, { expectedSha256, expectedBytes, timeoutMs = 120000 } = {}) {
  check(Number.isInteger(timeoutMs) && timeoutMs > 0 && timeoutMs <= 120000, 'invalid retention deadline');
  const due = Date.now() + timeoutMs, fd = retentionOpen(file);
  const tick = () => check(Date.now() < due, 'retention deadline');
  try {
    const size = fs.fstatSync(fd).size;
    check(size <= 100000000 && (expectedBytes === undefined || size === expectedBytes), 'retention archive size mismatch');
    const hash = crypto.createHash('sha256');
    for (let at = 0; at < size; at += retentionChunk) { tick(); hash.update(retentionRead(fd, Math.min(retentionChunk, size - at), at)); }
    const archiveSha256 = hash.digest('hex');
    check(!expectedSha256 || archiveSha256 === expectedSha256, 'retention archive hash mismatch');
    const header = retentionRead(fd, 12, 0), length = header.readUInt32LE(8);
    check(header.subarray(0, 8).equals(retentionMagic) && length > 0 && length <= retentionManifestLimit, 'invalid retention header');
    const manifest = JSON.parse(retentionRead(fd, length, 12));
    check(manifest.version === 1 && manifest.chunkBytes === retentionChunk && Array.isArray(manifest.files) && manifest.files.length <= 10000 && Array.isArray(manifest.objects) && manifest.objects.length <= 100000, 'invalid retention manifest');
    const objects = new Map(); let offset = 12 + length;
    const hex = s => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);
    for (const o of manifest.objects) {
      tick();
      check(hex(o.sha256) && hex(o.gzipSha256) && !objects.has(o.sha256) && Number.isInteger(o.bytes) && o.bytes > 0 && o.bytes <= retentionChunk && Number.isInteger(o.gzipBytes) && o.gzipBytes > 0 && o.gzipBytes <= retentionChunk + 1024, 'invalid retention object');
      const packed = retentionRead(fd, o.gzipBytes, offset);
      check(sha(packed) === o.gzipSha256, 'retention compressed object mismatch');
      const raw = zlib.gunzipSync(packed, { maxOutputLength: retentionChunk });
      check(raw.length === o.bytes && sha(raw) === o.sha256, 'retention raw object mismatch');
      objects.set(o.sha256, { ...o, offset }); offset += o.gzipBytes;
    }
    check(offset === size, 'retention trailing bytes');
    const names = new Set(), used = new Set(); let rawBytes = 0;
    for (const row of manifest.files) {
      check(typeof row.path === 'string' && row.path.length > 0 && row.path.length <= 4096 && !names.has(row.path) && hex(row.sha256) && Number.isSafeInteger(row.bytes) && row.bytes >= 0 && Array.isArray(row.chunks), 'invalid retention member');
      names.add(row.path); const digest = crypto.createHash('sha256'); let bytes = 0;
      for (let i = 0; i < row.chunks.length; i++) {
        tick(); const o = objects.get(row.chunks[i]); check(o, 'missing retention object'); used.add(o.sha256);
        check(i === row.chunks.length - 1 || o.bytes === retentionChunk, 'invalid retention chunk boundary');
        digest.update(zlib.gunzipSync(retentionRead(fd, o.gzipBytes, o.offset), { maxOutputLength: retentionChunk })); bytes += o.bytes;
      }
      check(bytes === row.bytes && digest.digest('hex') === row.sha256, 'retention member mismatch'); rawBytes += bytes;
    }
    check(used.size === objects.size, 'unreferenced retention objects');
    return { complete: true, bytes: size, sha256: archiveSha256, rawBytes, uniqueBytes: manifest.objects.reduce((n, o) => n + o.bytes, 0), manifest };
  } finally { fs.closeSync(fd); }
}
function packClosedEvidence({ files, output, maxBytes, guardBytes = 1560000000, timeoutMs = 120000 }) {
  check(Array.isArray(files) && files.length > 0 && files.length <= 10000, 'explicit closed evidence files required');
  check(Number.isSafeInteger(maxBytes) && maxBytes > 0 && maxBytes <= 100000000, 'invalid retention cap');
  check(Number.isSafeInteger(guardBytes) && guardBytes >= 1500000000, 'invalid retention disk guard');
  check(Number.isInteger(timeoutMs) && timeoutMs > 0 && timeoutMs <= 120000, 'invalid retention deadline');
  const due = Date.now() + timeoutMs, parent = path.dirname(output), objects = new Map(), names = new Set();
  const tick = (reserve = 0) => {
    check(Date.now() < due, 'retention deadline');
    const disk = fs.statfsSync(parent);
    check(disk.bavail * disk.bsize - reserve >= guardBytes, 'retention disk guard');
  };
  check(!fs.existsSync(output), 'retention destination exists'); tick();
  const manifest = { version: 1, chunkBytes: retentionChunk, files: [], objects: [] }; let references = 0, packedBytes = 0;
  for (const row of files) {
    check(typeof row.path === 'string' && row.path.length > 0 && row.path.length <= 4096 && !names.has(row.path) && /^[a-f0-9]{64}$/.test(row.sha256) && Number.isSafeInteger(row.bytes) && row.bytes >= 0, 'invalid closed evidence identity');
    names.add(row.path); const fd = retentionOpen(row.file), chunks = [], digest = crypto.createHash('sha256');
    try {
      check(fs.fstatSync(fd).size === row.bytes, 'closed evidence size mismatch');
      for (let at = 0; at < row.bytes; at += retentionChunk) {
        check(++references <= 100000, 'retention reference limit');
        tick(); const raw = retentionRead(fd, Math.min(retentionChunk, row.bytes - at), at), id = sha(raw); digest.update(raw); chunks.push(id);
        if (!objects.has(id)) {
          check(objects.size < 100000, 'retention object limit');
          const gzip = zlib.gzipSync(raw, { level: 9 });
          packedBytes += gzip.length; check(packedBytes <= maxBytes, 'retention cap exceeded');
          objects.set(id, { sha256: id, bytes: raw.length, gzipBytes: gzip.length, gzipSha256: sha(gzip), file: row.file, sourceOffset: at });
        }
      }
      check(fs.fstatSync(fd).size === row.bytes && digest.digest('hex') === row.sha256, 'closed evidence hash mismatch');
      manifest.files.push({ path: row.path, bytes: row.bytes, sha256: row.sha256, chunks });
    } finally { fs.closeSync(fd); }
  }
  manifest.objects = [...objects.values()].map(({ file, sourceOffset, ...o }) => o);
  const json = Buffer.from(JSON.stringify(manifest)); check(json.length <= retentionManifestLimit, 'retention manifest limit');
  const size = 12 + json.length + manifest.objects.reduce((n, o) => n + o.gzipBytes, 0);
  check(size <= maxBytes, 'retention cap exceeded'); tick(size + 4096);
  const temporary = output + '.partial-' + crypto.randomBytes(8).toString('hex');
  const fd = fs.openSync(temporary, 'wx', 0o600); let written = 0;
  const append = b => { tick(b.length + 4096); let at = 0; while (at < b.length) at += fs.writeSync(fd, b, at, b.length - at); written += b.length; };
  try {
    const header = Buffer.alloc(12); retentionMagic.copy(header); header.writeUInt32LE(json.length, 8); append(header); append(json);
    for (const o of objects.values()) {
      const input = retentionOpen(o.file); let raw;
      try { raw = retentionRead(input, o.bytes, o.sourceOffset); } finally { fs.closeSync(input); }
      check(sha(raw) === o.sha256, 'closed evidence changed during retention');
      const gzip = zlib.gzipSync(raw, { level: 9 }); check(sha(gzip) === o.gzipSha256, 'retention compression changed'); append(gzip);
    }
    check(written === size, 'retention write mismatch'); fs.fsyncSync(fd);
    const verified = verifyRetainedEvidence(temporary, { expectedBytes: size, timeoutMs: Math.max(1, due - Date.now()) });
    tick(); fs.linkSync(temporary, output); return verified;
  } finally { fs.closeSync(fd); fs.unlinkSync(temporary); }
}

// Postprocessors are separate closed scopes. Retain the actual close result
// even on spawn error, signal, deadline or output overflow; never infer OOM.
async function runBounded(command, args, { output, prefix, timeoutMs = 30000, maxBytes = 32 * 1024 * 1024, fileSizeLimitBytes = null } = {}) {
  check(Number.isInteger(timeoutMs) && timeoutMs > 0 && timeoutMs <= 120000, 'invalid postprocessor deadline');
  check(Number.isInteger(maxBytes) && maxBytes > 0 && maxBytes <= 64 * 1024 * 1024, 'invalid postprocessor output bound');
  check(/^[a-z-]+$/.test(prefix), 'invalid postprocessor receipt prefix');
  check(fileSizeLimitBytes === null || (Number.isSafeInteger(fileSizeLimitBytes) && fileSizeLimitBytes > 0), 'invalid postprocessor file-size limit');
  const startedAt = new Date().toISOString(), chunks = { stdout: [], stderr: [] };
  let bytes = 0, timedOut = false, outputLimit = false, error = null, kill = null;
  // Pipe limits do not constrain direct artifact writes (notably perf inject's
  // -o file). Opt in to an inherited kernel limit before exec, without a
  // polling overshoot. This is per regular file, not a cumulative disk budget;
  // callers must still reserve/check space for all artifacts and receipts.
  const launchCommand = fileSizeLimitBytes === null ? command : 'prlimit';
  const launchArgs = fileSizeLimitBytes === null ? args : ['--fsize=' + fileSizeLimitBytes + ':' + fileSizeLimitBytes, '--', command, ...args];
  const child = cp.spawn(launchCommand, launchArgs, { cwd: output, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
  const stop = () => {
    if (!child.pid || kill) return;
    try { process.kill(-child.pid, 'SIGKILL'); kill = { status: 0 }; }
    catch (e) { kill = { error: e.code }; }
  };
  const timer = setTimeout(() => { timedOut = true; stop(); }, timeoutMs);
  for (const stream of ['stdout', 'stderr']) child[stream].on('data', b => {
    const remaining = Math.max(0, maxBytes - bytes); bytes += b.length;
    if (remaining) chunks[stream].push(b.subarray(0, remaining));
    if (bytes > maxBytes) { outputLimit = true; stop(); }
  });
  child.on('error', e => { error = { name: e.name, message: e.message, code: e.code || null, errno: e.errno ?? null, syscall: e.syscall || null }; });
  const termination = await new Promise(resolve => child.once('close', (status, signal) => resolve({ status, signal })));
  clearTimeout(timer);
  const receipt = { command, args, pid: child.pid || null, startedAt, closedAt: new Date().toISOString(), timeoutMs, maxBytes, ...termination, error, timedOut, outputLimit, kill, observedBytes: bytes };
  if (fileSizeLimitBytes !== null) Object.assign(receipt, { fileSizeLimitBytes, launchCommand, launchArgs });
  for (const stream of ['stdout', 'stderr']) {
    const b = Buffer.concat(chunks[stream]); fs.writeFileSync(path.join(output, prefix + '.' + stream), b);
    receipt[stream] = { file: prefix + '.' + stream, bytes: b.length, sha256: sha(b) };
  }
  receipt.ok = receipt.status === 0 && !receipt.signal && !error && !timedOut && !outputLimit;
  write(path.join(output, prefix + '.json'), receipt);
  return receipt;
}

async function postProcess({ output, enginePid, map, timeoutMs = 30000, nativeMap = null, maxInjectedBytes = null }) {
  // perf runs inside output. Resolve once so its input/output arguments do
  // not acquire a second copy of a caller-supplied relative directory.
  output = path.resolve(output);
  if (nativeMap === null) {
    const file = path.join(output, 'native-ranges.json');
    nativeMap = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')).map(r => ({ ...r, begin: BigInt(r.begin), end: BigInt(r.end) })) : [];
  }
  const injected = path.join(output, 'perf.jitted.data');
  // collect() has already made perf.data readable. Inject as the owning user
  // so its entire process group can be killed without a root helper.
  const inject = await runBounded('perf', ['inject', '--jit', '-i', path.join(output, 'perf.data'), '-o', injected], { output, prefix: 'inject', timeoutMs, fileSizeLimitBytes: maxInjectedBytes });
  check(inject.ok, 'perf inject failed; see inject.json');
  // Attribution consumes only sampled leaves. Preserve full recorded callchains
  // in perf.data, without expanding every caller into bounded text output.
  const script = await runBounded('perf', ['script', '--hide-call-graph', '-i', injected, '-F', 'comm,pid,tid,time,period,event,ip,sym,dso'], { output, prefix: 'script', timeoutMs });
  check(script.ok, 'perf script failed; see script.json');
  fs.renameSync(path.join(output, 'script.stdout'), path.join(output, 'samples.txt'));
  script.stdout.file = 'samples.txt'; write(path.join(output, 'script.json'), script);
  const summary = decodeSamples(fs.readFileSync(path.join(output, 'samples.txt'), 'utf8'), map, enginePid, nativeMap);
  write(path.join(output, 'summary.json'), summary);
  return summary;
}

async function readPerfAck(readChunk, { deadlineMs = 5000, interrupted = () => false } = {}) {
  const bytes = Buffer.alloc(5); let used = 0; const due = Date.now() + deadlineMs;
  while (used < bytes.length) {
    check(!interrupted() && Date.now() < due, 'perf acknowledgement deadline');
    try { const n = readChunk(bytes, used, bytes.length - used); check(n > 0, 'perf acknowledgement EOF'); used += n; }
    catch (e) { if (e.code !== 'EAGAIN') throw e; await new Promise(resolve => setTimeout(resolve, 2)); }
  }
  check(bytes.toString() === 'ack\n\0', 'perf acknowledgement missing');
}

// Names come ONLY from this binary. A stripped internal function has a known
// index/body range but an unknown name; current build facts are never substituted.
function moduleMap(bytes) {
  const sigs = Sigs.parse(bytes), functions = [];
  sigs.funcImports.forEach((f, index) => functions.push({ index, imported: true, names: [f.module + '.' + f.name] }));
  const section = sigs.sections.find(s => s.id === 10);
  let at = section.bodyStart;
  const leb = () => { let n = 0, shift = 0, b; do { b = bytes[at++]; n += (b & 127) * 2 ** shift; shift += 7; check(at <= section.end && shift <= 35, 'invalid code LEB'); } while (b & 128); return n; };
  const n = leb();
  for (let i = 0; i < n; i++) { const size = leb(), begin = at; at += size; check(at <= section.end, 'invalid code body'); functions.push({ index: sigs.funcImports.length + i, imported: false, names: [], begin, end: at }); }
  check(at === section.end, 'code section trailing bytes');
  for (const e of sigs.exports.filter(e => e.kind === 'func')) { check(functions[e.index], 'invalid export'); functions[e.index].names.push(e.name); }
  // Decode only the supplied binary's function-name subsection. Never consult
  // the checkout's source map: original capsules can carry different layouts.
  for (const custom of sigs.sections.filter(s => s.id === 0)) {
    let p = custom.bodyStart, limit = custom.end;
    function u32() { let n = 0, shift = 0, b; do { check(p < limit && shift < 35, 'invalid name LEB'); b = bytes[p++]; n += (b & 127) * 2 ** shift; shift += 7; } while (b & 128); return n; }
    function name() { const n = u32(); check(p + n <= limit, 'invalid name length'); const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(p,p+n)); p += n; return text; }
    if (name() !== 'name') continue;
    while (p < custom.end) {
      limit = custom.end; const id = bytes[p++], size = u32(), end = p + size;
      check(end <= custom.end, 'invalid name subsection'); limit = end;
      if (id === 1) {
        const count = u32(); let previous = -1;
        for (let i = 0; i < count; i++) {
          const index = u32(), text = name(); check(index > previous && functions[index] && !Object.hasOwn(functions[index], 'declaredName'), 'ambiguous function name'); previous = index;
          functions[index].declaredName = text;
          if (!functions[index].names.includes(text)) functions[index].names.push(text);
        }
        check(p === end, 'function names trailing bytes');
      }
      p = end;
    }
  }
  return { moduleSha256: sha(bytes), functions, imports: sigs.funcImports, exports: sigs.exports, internalNames: 'exact supplied binary name section where present; otherwise unknown unless exported' };
}

// Runs synchronously at each MARK against the actual replay allocations. No
// guest export is called; numeric values are compared as raw typed words.
function observeEndpoint(memory, instances, sigs, L, expected, counts) {
  function insist(v, m) { if (!v) throw Error('endpoint: ' + m); }
  insist(expected && expected.memory && Array.isArray(expected.globals), 'missing expectation');
  var words = new Uint32Array(memory.buffer), hash = L.hashWords(words, 0, words.length);
  insist(expected.memory.bytes === memory.buffer.byteLength, 'memory length');
  insist(JSON.stringify(hash) === JSON.stringify(expected.memory.hash), 'full memory hash');
  insist(expected.globals.length === instances.length && counts.insts === instances.length, 'all actual instances');
  var globals = sigs.globals.filter(function(g) { return g.mutable; });
  insist(!sigs.imports.some(function(i) { return i.kind === 'global'; }), 'imported globals unsupported');
  var exportNames = {}; sigs.exports.forEach(function(e) { if(e.kind === 'global') exportNames[e.index] = e.name; });
  var raw = instances.map(function(instance, ii) {
    insist(expected.globals[ii].length === globals.length, 'all mutable globals');
    return globals.map(function(g, gi) {
      var name = exportNames[g.index];
      insist(name && instance.exports[name] instanceof WebAssembly.Global, 'missing actual global');
      var row = { index: g.index, type: g.type, words: L.valueWords(g.type, instance.exports[name].value) };
      insist(JSON.stringify(row) === JSON.stringify(expected.globals[ii][gi]), 'global ' + ii + '/' + g.index);
      return row;
    });
  });
  insist(expected.counts && Object.keys(counts).every(function(k) { return counts[k] === expected.counts[k]; }) && Object.keys(expected.counts).length === Object.keys(counts).length, 'crossing counts');
  return { memory: { bytes: memory.buffer.byteLength, hash: hash }, globals: raw, counts: counts };
}

function shellSource({ engine, wasm, log, start, end, endpoints, engineVersion }, libraries) {
  check(['v8', 'sm'].includes(engine), 'engine must be v8 or sm');
  check(Number.isSafeInteger(start) && Number.isSafeInteger(end) && end > start, 'invalid window');
  const read = engine === 'v8' ? 'function(p){return new Uint8Array(readbuffer(p));}' : "function(p){return os.file.readFile(p,'binary');}";
  return `(function(__native){
var __instances=[], __memory;
var WebAssembly={Module:__native.Module,Global:__native.Global,
 Memory:function(d){__memory=new __native.Memory(d);return __memory;},
 Instance:function(m,i){var x=new __native.Instance(m,i);__instances.push(x);return x;}};
` + libraries + `
var __observe=${observeEndpoint.toString()}, __expected=${JSON.stringify(endpoints || null)};
var __version=typeof version==='function'?version():null;
if(${JSON.stringify(engine === 'v8' ? engineVersion?.replace(/^V8 version /, '') || null : null)} && __version!==${JSON.stringify(engineVersion?.replace(/^V8 version /, '') || null)})throw Error('engine version mismatch');
print('WARP-ENGINE '+JSON.stringify({version:__version}));
var __read=${read};
function __words(p){var b=__read(p);return new Uint32Array(b.buffer,b.byteOffset,b.byteLength>>>2);}
var __state=0, __last=-1, __pendingEnd=null, __sigs=WasmSigs.parse(__read(${JSON.stringify(wasm)}));
var __result=WarpReplay.run({wasm:__read(${JSON.stringify(wasm)}),log:__words(${JSON.stringify(log)}),
segment:function(n){return __words(WarpLog.segmentPath(${JSON.stringify(log)},n));},
now:function(){return 0;}, hash:'full',
onMark:function(kind,value,counts){
 if(__last>=0 && value!==__last+1)throw Error('noncontiguous marks');__last=value;
 if(value===${start} || value===${end}){
  if((value===${start} && __state!==0)||(value===${end} && __state!==1))throw Error('boundary order');
  if(__expected){
   print('WARP-PROFILE-READY '+JSON.stringify({kind:kind,value:value,counts:counts}));
   if(readline()!=='observe')throw Error('observer handshake failed');
  }
  // The recorder's final scan follows the last MARK. Disable sampling at
  // READY, then verify the immutable END expectation after that scan replays.
  if(__expected && value===${end}){__pendingEnd={kind:kind,value:value};return;}
  var observed=__expected?__observe(__memory,__instances,__sigs,WarpLog,__expected[__state],counts):null;
  print('WARP-PROFILE-MARK '+JSON.stringify({kind:kind,value:value,counts:counts,observer:observed}));
  if(readline()!=='continue')throw Error('profiler handshake failed');
  __state++;
 }
}});
if(__pendingEnd){
 var __endObserved=__observe(__memory,__instances,__sigs,WarpLog,__expected[1],__result.counts);
 print('WARP-PROFILE-MARK '+JSON.stringify({kind:__pendingEnd.kind,value:__pendingEnd.value,counts:__result.counts,observer:__endObserved}));
 if(readline()!=='continue')throw Error('profiler handshake failed');
 __state++;
}
if(__state!==2 || __last!==${end} || !__result.ok)throw Error('incomplete profile window');
print('WARP-RESULT '+JSON.stringify(__result));
})(WebAssembly);
`;
}

// sudo normally resets profiling variables. Install the explicit engine
// environment after dropping privilege, before the wait4 counter execs it.
function sampledCommand({ ctl, ack, output, counter, executable, engineFlags, frequency, engineEnvironment }) {
  const assignments = Object.entries(engineEnvironment).map(([key,value]) => {
    check(/^[A-Za-z_][A-Za-z0-9_]*$/.test(key) && typeof value === 'string' && !value.includes('\0'), 'invalid engine environment');
    return key + '=' + value;
  });
  return ['-n', 'perf', 'record', '-e', 'cpu-clock:u', '-F', String(frequency), '--clockid', 'mono', '--call-graph', 'fp', '--delay=-1', '--control=fifo:' + ctl + ',' + ack, '-o', path.join(output, 'perf.data'), '--', 'setpriv', '--reuid=' + process.getuid(), '--regid=' + process.getgid(), '--init-groups', 'env', ...assignments, counter, executable, ...engineFlags, path.join(output, 'replay.js')];
}

// Reuse the same privilege drop, engine environment and wait4 child. The
// counter blocks in wait4 throughout the measured MARK interval. Restoration,
// compilation and both full endpoint observers remain outside this interval.
function countedCommand(options) {
  const command = sampledCommand(options);
  return ['-n', 'perf', 'stat', '-x,', '-e', 'instructions:u,cycles:u,task-clock',
    '--delay=-1', '--control=fifo:' + options.ctl + ',' + options.ack,
    '-o', path.join(options.output, 'perf-stat.csv'), ...command.slice(command.indexOf('--'))];
}

function parsePerfCounters(text) {
  const wanted = new Map([['instructions:u', ''], ['cycles:u', ''], ['task-clock', 'msec']]);
  const rows = new Map();
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim() || line.trimStart().startsWith('#')) continue;
    const fields = line.split(',').map(s => s.trim());
    if (!wanted.has(fields[2])) continue;
    const event = fields[2], value = Number(fields[0]), runtime = Number(fields[3]), percent = Number(fields[4]);
    check(!rows.has(event) && fields[0] !== '' && fields[3] !== '' && fields[4] !== '' &&
      fields[1] === wanted.get(event) && Number.isFinite(value) && value > 0 &&
      Number.isSafeInteger(runtime) && runtime > 0 && percent === 100 &&
      (event === 'task-clock' || Number.isSafeInteger(value)), 'invalid, unavailable or multiplexed perf counter: ' + event);
    rows.set(event, { event, value, unit: fields[1], runtimeNanoseconds: runtime, runningPercent: percent });
  }
  check(rows.size === wanted.size, 'missing required perf counters');
  return { instructions: rows.get('instructions:u').value, cycles: rows.get('cycles:u').value,
    taskClockMilliseconds: rows.get('task-clock').value, raw: [...rows.values()],
    scope: 'perf command tree inside acknowledged first-to-last MARK window; wait4 counter blocked, engine threads inherited; full observers excluded' };
}

async function collect(config) {
  const { engine, executable, flags = [], environment = {}, wasm, log, start, end, output, counter, mode = 'sampled', frequency = 997 } = config;
  check(['plain', 'maps', 'sampled', 'counted'].includes(mode), 'invalid mode');
  const controlled = mode === 'sampled' || mode === 'counted';
  check(Number.isInteger(frequency) && frequency > 0 && frequency <= 4000, 'invalid frequency');
  check(config.endpoints?.length === 2 && config.expected && config.executableSha256 && config.engineVersion && config.moduleSha256 && config.logSha256 && Array.isArray(config.segmentSha256), 'both endpoint expectations, final counts and pinned engine required');
  fs.mkdirSync(output, { recursive: false });
  const executableSha256 = sha(fs.readFileSync(executable)), moduleSha256 = sha(fs.readFileSync(wasm)), logSha256 = sha(fs.readFileSync(log));
  check(executableSha256 === config.executableSha256, 'engine identity mismatch');
  const versionReceipt = cp.spawnSync(executable, ['--version'], { env: { ...process.env, ...environment }, encoding: 'utf8', timeout: 5000, maxBuffer: 65536 });
  write(path.join(output, 'engine-version.json'), { status: versionReceipt.status, signal: versionReceipt.signal, error: versionReceipt.error ? { code: versionReceipt.error.code, message: versionReceipt.error.message } : null, stdout: versionReceipt.stdout, stderr: versionReceipt.stderr });
  check(versionReceipt.status === 0 && !versionReceipt.signal && !versionReceipt.error && versionReceipt.stdout.trim() === config.engineVersion, 'engine version mismatch');
  if (config.moduleSha256) check(moduleSha256 === config.moduleSha256, 'module identity mismatch');
  if (config.logSha256) check(logSha256 === config.logSha256, 'WARP identity mismatch');
  const segmentIdentities = config.segmentSha256.map((expected, i) => { const file = log + '.s' + (i + 1), actual = sha(fs.readFileSync(file)); check(actual === expected, 'WARP segment identity mismatch'); return { file, sha256: actual }; });
  check(!fs.existsSync(log + '.s' + (segmentIdentities.length + 1)), 'unpinned WARP segment');
  const finalLog = fs.readFileSync(segmentIdentities.length ? segmentIdentities.at(-1).file : log);
  check(finalLog.length % 4 === 0 && finalLog.readUInt32LE(finalLog.length - 4) === 10, 'complete END required');
  const libraries = ['wasm-sigs.js', 'log-format.js', 'replay-core.js'].map(n => fs.readFileSync(path.join(__dirname, 'wasm-replay', n), 'utf8').replace(/^if \(typeof module.*$/m, '')).join('\n');
  const script = path.join(output, 'replay.js');
  fs.writeFileSync(script, shellSource(config, libraries));
  write(path.join(output, 'module-map.json'), moduleMap(fs.readFileSync(wasm)));
  const engineFlags = [...flags, ...(mode !== 'plain' && engine === 'v8' ? ['--perf-prof'] : [])];
  const env = { ...process.env, ...environment, ...(mode !== 'plain' && engine === 'sm' ? { IONPERF: 'func', PERF_SPEW_DIR: output } : {}) };
  if (mode === 'plain' && engine === 'sm') { delete env.IONPERF; delete env.PERF_SPEW_DIR; }
  const ctl = path.join(output, 'control'), ack = path.join(output, 'ack');
  let ctlfd, ackfd;
  if (controlled) {
    cp.execFileSync('mkfifo', [ctl, ack]); ctlfd = fs.openSync(ctl, 'r+'); ackfd = fs.openSync(ack, fs.constants.O_RDWR | fs.constants.O_NONBLOCK);
  }
  const command = controlled ? 'sudo' : counter;
  const engineEnvironment = { ...environment, ...(engine === 'sm' ? { IONPERF: 'func', PERF_SPEW_DIR: output } : {}) };
  const commandOptions = { ctl, ack, output, counter, executable, engineFlags, frequency, engineEnvironment };
  const args = controlled ? (mode === 'counted' ? countedCommand : sampledCommand)(commandOptions) : [executable, ...engineFlags, script];
  const child = cp.spawn(command, args, { cwd: output, env, detached: true, stdio: ['pipe', 'pipe', 'pipe'] });
  const boundaries = [], custody = []; let stdout = '', stderr = '', pending = '', failure = null, enginePid = null;
  const terminate = () => { try { cp.spawnSync('sudo', ['-n', 'kill', '-KILL', '--', '-' + child.pid], { timeout: 5000 }); } catch {} };
  const timer = setTimeout(() => { failure = 'finite replay deadline'; terminate(); }, config.timeoutMs || 120000);
  function descendants(pid) {
    let rows = []; try { for (const t of fs.readdirSync('/proc/' + pid + '/task')) rows.push(...fs.readFileSync('/proc/' + pid + '/task/' + t + '/children', 'utf8').trim().split(/\s+/).filter(Boolean).map(Number)); } catch (e) { if (!['ENOENT', 'ESRCH', 'EACCES'].includes(e.code)) throw e; }
    return [...new Set(rows)];
  }
  function identify() {
    const queue = [child.pid], seen = new Set(), found = [];
    while (queue.length) {
      const pid = queue.shift(); if (seen.has(pid)) continue; seen.add(pid);
      try { if (fs.realpathSync('/proc/' + pid + '/exe') === executable) found.push(pid); } catch {}
      queue.push(...descendants(pid));
    }
    check(found.length === 1, 'native engine identity missing/ambiguous');
    if (enginePid !== null) check(enginePid === found[0], 'engine PID changed'); enginePid = found[0];
    const stat = fs.readFileSync('/proc/' + enginePid + '/stat', 'utf8'), token = stat.slice(stat.lastIndexOf(')') + 2).split(/\s+/)[19];
    const kids = descendants(enginePid); check(kids.length === 0, 'engine descendant unsupported');
    custody.push({ pid: enginePid, startToken: token, executableSha256: sha(fs.readFileSync('/proc/' + enginePid + '/exe')), threads: fs.readdirSync('/proc/' + enginePid + '/task').map(Number), descendants: kids });
    check(custody.every(r => r.startToken === token && r.executableSha256 === executableSha256), 'engine identity changed');
  }
  let ready = null;
  async function prepareBoundary(row) {
    check(row.kind === 1 && !ready && boundaries.length < 2 && row.value === (boundaries.length ? end : start), 'wrong ready boundary');
    identify();
    // Stop sampling before the end observer scans memory and globals.
    const before = process.hrtime.bigint().toString();
    if (boundaries.length && controlled) {
      fs.writeSync(ctlfd, 'disable\n');
      await readPerfAck((b,a,n) => fs.readSync(ackfd,b,a,n,null), { interrupted: () => !!failure });
    }
    ready = { ...row, disableControl: boundaries.length ? { beforeMonotonicNs: before, afterMonotonicNs: process.hrtime.bigint().toString() } : null }; child.stdin.write('observe\n');
  }
  async function boundary(row) {
    check(ready && ready.value === row.value, 'missing ready boundary'); const prepared = ready; ready = null;
    identify();
    check(row.observer && JSON.stringify(row.observer) === JSON.stringify({ ...config.endpoints[boundaries.length], counts: row.counts }), 'endpoint observer mismatch');
    check(boundaries.length < 2 && row.value === (boundaries.length ? end : start), 'wrong boundary');
    // SM's release shell removes its /tmp/perf-PID.map at exit. Retain the
    // live maps while the engine is paused, never infer them from a new run.
    const label = boundaries.length ? 'end' : 'start';
    function retainMaps() {
      fs.writeFileSync(path.join(output, label + '.proc-maps'), fs.readFileSync('/proc/' + enginePid + '/maps'));
      const perfMap = '/tmp/perf-' + enginePid + '.map';
      if (fs.existsSync(perfMap)) fs.copyFileSync(perfMap, path.join(output, label + '.perf-map'));
      const dump = path.join(output, 'jit-' + enginePid + '.dump');
      if (fs.existsSync(dump)) fs.copyFileSync(dump, path.join(output, label + '.jitdump'));
    }
    if (!boundaries.length) retainMaps();
    const action = boundaries.length ? 'disable' : 'enable';
    const before = process.hrtime.bigint().toString();
    if (controlled && !boundaries.length) {
      fs.writeSync(ctlfd, action + '\n');
      // perf 6.8 sends the terminating NUL too. Consume it before the next
      // command, and handle short pipe reads without confusing the two ACKs.
      await readPerfAck((bytes, at, n) => fs.readSync(ackfd, bytes, at, n, null), { interrupted: () => !!failure });
    }
    boundaries.push({ ...row, action, beforeMonotonicNs: prepared.disableControl?.beforeMonotonicNs || before, afterMonotonicNs: prepared.disableControl?.afterMonotonicNs || process.hrtime.bigint().toString() });
    if (boundaries.length === 2) retainMaps();
    child.stdin.write('continue\n');
  }
  let chain = Promise.resolve();
  child.stdout.on('data', b => {
    stdout += b; pending += b;
    if (stdout.length + stderr.length > 32 * 1024 * 1024) { failure = 'output limit'; terminate(); return; }
    for (;;) { const at = pending.indexOf('\n'); if (at < 0) break; const line = pending.slice(0, at); pending = pending.slice(at + 1);
      if (line.startsWith('WARP-PROFILE-READY ')) chain = chain.then(() => prepareBoundary(JSON.parse(line.slice(19)))).catch(e => { failure = e.message; terminate(); });
      if (line.startsWith('WARP-PROFILE-MARK ')) chain = chain.then(() => boundary(JSON.parse(line.slice(18)))).catch(e => { failure = e.message; terminate(); });
    }
  });
  child.stderr.on('data', b => { stderr += b; if (stdout.length + stderr.length > 32 * 1024 * 1024) { failure = 'output limit'; terminate(); } });
  child.stdin.on('error', e => { failure ||= 'engine input: ' + e.code; terminate(); });
  child.on('error', e => { failure = e.message; });
  const termination = await new Promise(resolve => child.once('close', (status, signal) => resolve({ status, signal })));
  clearTimeout(timer); await chain;
  if (ctlfd !== undefined) fs.closeSync(ctlfd); if (ackfd !== undefined) fs.closeSync(ackfd);
  fs.writeFileSync(path.join(output, 'stdout'), stdout); fs.writeFileSync(path.join(output, 'stderr'), stderr);
  write(path.join(output, 'boundaries.json'), boundaries); write(path.join(output, 'custody.json'), custody);
  write(path.join(output, 'termination.json'), { ...termination, failure });
  check(!failure && termination.status === 0 && !termination.signal && boundaries.length === 2, 'profile scope failed: ' + (failure || termination.status));
  check(!fs.existsSync('/proc/' + enginePid), 'engine still alive after close');
  const results = stdout.split('\n').filter(l => l.startsWith('WARP-RESULT ')); check(results.length === 1, 'missing replay verdict');
  const replay = JSON.parse(results[0].slice(12)); check(replay.ok && replay.hash?.ok && replay.hashMode === 'full' && replay.firstMark === start && replay.lastMark === end && replay.counts.insts === config.instances, 'replay/window failed');
  check(replay.flushed === false && Array.isArray(replay.settings) && replay.settings.length === 0 && Object.keys(replay.looseMismatches || {}).length === 0, 'changed replay settings');
  for (const key of ['counts', 'runCalls', 'marks', 'firstMark', 'lastMark']) check(JSON.stringify(replay[key]) === JSON.stringify(config.expected[key]), 'final replay ' + key + ' mismatch');
  check(JSON.stringify(replay.hash.replayed) === JSON.stringify(config.endpoints[1].memory.hash), 'END hash differs from endpoint');
  let nativeRanges = [];
  if (mode !== 'plain') {
    check(engine === 'sm' ? flags.includes('--wasm-compiler=ion') : engine === 'v8' && flags.includes('--no-liftoff') && flags.includes('--no-wasm-lazy-compilation'), 'optimized tier must be pinned');
    const map = moduleMap(fs.readFileSync(wasm)), source = fs.readFileSync(script, 'utf8');
    const lines = source.split('\n'), sites = lines.map((line, i) => line.includes('new WebAssembly.Module(opts.wasm)') ? i + 1 : null).filter(Boolean);
    check(sites.length === 1, 'ambiguous module creation site');
    const binding = { engine, tier: 'optimized', pid: enginePid, moduleSha256, executableSha256, observedExecutableSha256: custody[0].executableSha256, creationSite: script + ' line ' + sites[0] + ' > WebAssembly.Module' };
    if (engine === 'v8') {
      // V8 labels omit the creation site. Admit index-only labels only for the
      // pinned replay shell's single module constructor, never a multi-module
      // host where the same function index could identify different binaries.
      check((source.match(/new WebAssembly\.Module\(/g) || []).length === 1 && !/WebAssembly\.(?:compile|instantiate)\s*\(/.test(source), 'V8 singleton module required');
      Object.assign(binding, { moduleCount: 1, scriptSha256: sha(Buffer.from(source)), observedScriptSha256: sha(fs.readFileSync(script)) });
    }
    const endpointRanges = ['start','end'].map(label => {
      const file = path.join(output, label + '.jitdump');
      check(fs.existsSync(file), 'missing live ' + label + ' jitdump (buffering is not absence of support)');
      const dump = parseJitdump(fs.readFileSync(file), { allowPartial: true });
      const ranges = (engine === 'sm' ? bindSmRanges : bindV8Ranges)(dump, map, binding, fs.readFileSync(path.join(output, label + '.proc-maps'), 'utf8'));
      write(path.join(output, label + '.jitdump-parse.json'), { header: dump.header, parsedBytes: dump.parsedBytes, trailingBytes: dump.trailingBytes, boundRanges: ranges.length });
      check(ranges.length > 0, 'no complete live ' + label + ' module ranges; no artificial compile padding permitted in replay');
      return ranges;
    });
    const rangeKey = r => [r.begin, r.end, r.codeIndex, r.codeSha256].join(':');
    const finalKeys = new Set(endpointRanges[1].map(rangeKey));
    nativeRanges = endpointRanges[0].filter(r => finalKeys.has(rangeKey(r)));
    check(nativeRanges.length > 0, 'no stable both-endpoint native ranges');
    write(path.join(output, 'native-binding.json'), binding);
    write(path.join(output, 'native-ranges.json'), nativeRanges.map(r => ({ ...r, begin: '0x' + r.begin.toString(16), end: '0x' + r.end.toString(16) })));
  }
  const cpu = /^CPURUN (\d+) (\d+) 0$/m.exec(stderr); check(cpu, 'missing whole-process wait4 receipt');
  if (mode === 'sampled') cp.execFileSync('sudo', ['-n', 'chmod', 'a+r', path.join(output, 'perf.data')]);
  let counters = null;
  if (mode === 'counted') {
    const file = path.join(output, 'perf-stat.csv');
    cp.execFileSync('sudo', ['-n', 'chmod', 'a+r', file]);
    counters = parsePerfCounters(fs.readFileSync(file, 'utf8'));
  }
  const result = { config, segmentIdentities, completeEnd: true, executableSha256, moduleSha256, logSha256, scriptSha256: sha(fs.readFileSync(script)), collectorSha256: sha(fs.readFileSync(__filename)), flags: engineFlags, nativeRangeCount: nativeRanges.length, engineVersion: config.engineVersion, endpointObserver: 'both full memory hashes and raw words of all mutable globals in every actual instance; outside sampled interval', profilerEnvironment: mode !== 'plain' && engine === 'sm' ? { IONPERF: 'func', PERF_SPEW_DIR: output } : {}, enginePid, boundaries, custody, replay, cpu: { source: 'wait4 engine child all threads', userMicroseconds: +cpu[1], systemMicroseconds: +cpu[2], scope: 'whole-process including compile restore verification; not fixed-window normalization' }, pureDiagnostics: 'disabled (now returns zero); runMs/importMs/pureMs are not CPU measurements', samplingScope: 'cpu-clock:u all inherited engine threads; first-to-last MARK, handshake tails included; kernel CPU excluded', termination };
  if (counters) { result.counters = counters; result.samplingScope = null; }
  write(path.join(output, 'receipt.json'), result); return result;
}

// Decode perf script's one-line records with the exact field format below.
// The raw callchains remain in samples.txt; this summary uses leaf IP only,
// weights by period, and makes no uop/guest-PC inference or inclusive sums.
// Linux x86-64 jitdump v1. A live stdio buffer may end inside a record;
// only complete records are returned, with the excluded tail length explicit.
function parseJitdump(bytes, { allowPartial = false } = {}) {
  check(bytes.length >= 40 && bytes.readUInt32LE(0) === 0x4a695444 && bytes.readUInt32LE(4) === 1 && bytes.readUInt32LE(12) === 62, 'unsupported jitdump header');
  const header = { pid: bytes.readUInt32LE(20), size: bytes.readUInt32LE(8), machine: 62 };
  check(header.size >= 40 && header.size <= bytes.length, 'invalid jitdump header size');
  const records = []; let at = header.size;
  while (at + 16 <= bytes.length) {
    const id = bytes.readUInt32LE(at), size = bytes.readUInt32LE(at + 4);
    check(size >= 16, 'invalid jitdump record size');
    if (at + size > bytes.length) { check(allowPartial, 'truncated jitdump record'); break; }
    if (id === 0) {
      check(size >= 57, 'short code load');
      const zero = bytes.indexOf(0, at + 56), begin = bytes.readBigUInt64LE(at + 32), length = bytes.readBigUInt64LE(at + 40);
      check(zero >= at + 56 && zero < at + size && BigInt(at + size - zero - 1) === length && length > 0n, 'invalid jitdump code payload');
      check(bytes.readUInt32LE(at + 16) === header.pid, 'jitdump PID mismatch');
      records.push({ begin, end: begin + length, pid: header.pid, symbol: bytes.toString('utf8', at + 56, zero), codeIndex: bytes.readBigUInt64LE(at + 48).toString(), codeSha256: sha(bytes.subarray(zero + 1, at + size)) });
    } else check(id !== 1, 'code moves require lifetime-aware decoder');
    at += size;
  }
  check(allowPartial || at === bytes.length, 'jitdump trailing bytes');
  return { header, records, parsedBytes: at, trailingBytes: bytes.length - at };
}

// Creation site and engine/module identities are required, not inferred from a
// generic WASM index. Trampolines and other modules remain residual.
function bindSmRanges(dump, map, binding, executableMaps) {
  check(binding.engine === 'sm' && binding.tier === 'optimized' && binding.moduleSha256 === map.moduleSha256 && binding.executableSha256 === binding.observedExecutableSha256 && /^[a-f0-9]{64}$/.test(binding.executableSha256), 'native engine/module identity mismatch');
  check(dump.header.pid === binding.pid && typeof binding.creationSite === 'string' && binding.creationSite.length > 0, 'native PID/site mismatch');
  const executable = executableMaps.trim().split('\n').map(line => /^([0-9a-f]+)-([0-9a-f]+)\s+([-rwxps]+)\s/.exec(line)).filter(m => m && m[3].includes('x')).map(m => [BigInt('0x' + m[1]), BigInt('0x' + m[2])]);
  return dump.records.flatMap(r => {
    const prefix = 'Wasm: ' + binding.creationSite + ': Function ';
    if (!r.symbol.startsWith(prefix)) return [];
    const label = /^(.*?) \[optimized\] \(WASM:(\d+)\)$/.exec(r.symbol.slice(prefix.length));
    if (!label) return [];
    const f = map.functions[+label[2]];
    check(f && !f.imported && executable.some(([a,b]) => a <= r.begin && r.end <= b), 'native function/range mismatch');
    if (f.declaredName) check(label[1] === f.declaredName || label[1].endsWith('.' + f.declaredName), 'native function name mismatch');
    return [{ ...r, functionIndex: f.index, moduleSha256: map.moduleSha256, executableSha256: binding.executableSha256, tier: 'optimized' }];
  });
}

// V8's stripped-module labels repeat the function index instead of a source
// name. Both indices must agree. Named labels still require the exact name
// from this binary; exports/source facts never turn a conflicting label valid.
function bindV8Ranges(dump, map, binding, executableMaps) {
  check(binding.engine === 'v8' && binding.tier === 'optimized' && binding.moduleSha256 === map.moduleSha256 && binding.executableSha256 === binding.observedExecutableSha256 && /^[a-f0-9]{64}$/.test(binding.executableSha256), 'native engine/module identity mismatch');
  check(dump.header.pid === binding.pid && typeof binding.creationSite === 'string' && binding.creationSite.length > 0, 'native PID/site mismatch');
  check(binding.moduleCount === 1 && /^[a-f0-9]{64}$/.test(binding.scriptSha256) && binding.scriptSha256 === binding.observedScriptSha256, 'V8 singleton script identity required');
  const executable = executableMaps.trim().split('\n').map(line => /^([0-9a-f]+)-([0-9a-f]+)\s+([-rwxps]+)\s/.exec(line)).filter(m => m && m[3].includes('x')).map(m => [BigInt('0x' + m[1]), BigInt('0x' + m[2])]);
  return dump.records.flatMap(r => {
    const generic = /^JS:wasm-function\[(\d+)\]-(\d+)-turbofan$/.exec(r.symbol);
    const named = /^JS:(.+)-(\d+)-turbofan$/.exec(r.symbol);
    if (!generic && !named) return [];
    const index = +(generic ? generic[2] : named[2]), f = map.functions[index];
    if (generic) check(+generic[1] === index, 'native function index mismatch');
    check(f && !f.imported && executable.some(([a,b]) => a <= r.begin && r.end <= b), 'native function/range mismatch');
    if (generic) check(!f.declaredName, 'named function has generic native label');
    else check(f.names.some(n => n.replace(/^\$/, '') === named[1]), 'native function name mismatch');
    return [{ ...r, functionIndex: index, moduleSha256: map.moduleSha256, executableSha256: binding.executableSha256, tier: 'optimized' }];
  });
}

function parsePerfMap(text) {
  return text.trim().split('\n').filter(Boolean).map(line => {
    const m = /^([0-9a-f]+)\s+([0-9a-f]+)\s+(.+)$/i.exec(line); check(m, 'invalid perf map');
    return { begin: BigInt('0x' + m[1]), end: BigInt('0x' + m[1]) + BigInt('0x' + m[2]), symbol: m[3] };
  });
}
function decodeSamples(text, map, enginePid, nativeMap = []) {
  const rows = new Map(); let samples = 0, periods = 0, foreignSamples = 0;
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const m = /^\s*(.*?)\s+(\d+)\/(\d+)\s+([\d.]+):\s+(\d+)\s+cpu-clock:u:\s*(.*)$/.exec(lines[i]);
    if (!m) { check(!lines[i].includes('cpu-clock:u:'), 'unparsed sample header'); continue; }
    const leaf = /^\s*([0-9a-f]+)\s+(.+?)\s*$/.exec(m[6] || lines[i + 1] || '');
    check(leaf && leaf[2].endsWith(')'), 'sample has no parseable leaf');
    // The final balanced parenthesized field is the DSO. Earlier pairs belong
    // to the symbol, including SM's (WASM:index) and C++ argument lists.
    // DSO paths may themselves contain balanced parentheses and spaces.
    let depth = 0, dsoAt = -1;
    for (let at = leaf[2].length - 1; at >= 0; at--) {
      if (leaf[2][at] === ')') depth++;
      else if (leaf[2][at] === '(' && --depth === 0) { dsoAt = at; break; }
    }
    check(dsoAt > 0 && /\s/.test(leaf[2][dsoAt - 1]), 'sample has no parseable DSO');
    leaf[2] = leaf[2].slice(0, dsoAt).trimEnd();
    if (+m[2] !== enginePid) { foreignSamples++; continue; }
    const ip = BigInt('0x' + leaf[1]), matches = nativeMap.filter(r => r.begin <= ip && ip < r.end);
    const symbol = leaf[2] === '[unknown]' && matches.length === 1 && (!matches[0].moduleSha256 || matches[0].moduleSha256 === map.moduleSha256) ? matches[0].symbol : leaf[2];
    const wasm = /wasm-function\[(\d+)\]/.exec(symbol) || /wasm-function\[?(\d+)\]?/.exec(symbol);
    // SM's stripped labels also contain "wasm-function[N]". That text alone
    // does not bind the creation site, module or sampled native address.
    // SM trampolines use the same embedded index, sometimes for an import.
    // Send both label forms through the exact range/symbol binding below.
    let f = !/^Wasm(?:Trampoline)?: /.test(symbol) && wasm ? map.functions[+wasm[1]] : null;
    const bound = matches.length === 1 && matches[0];
    if (!f && bound && bound.moduleSha256 === map.moduleSha256 && bound.tier === 'optimized' && bound.symbol === symbol && Number.isInteger(bound.functionIndex)) f = map.functions[bound.functionIndex];
    // V8's perf-injected named Wasm labels omit "wasm-function":
    // JS:source_name-INDEX-turbofan. Bind BOTH the index and exact name to the
    // supplied module map; never infer Wasm ownership from a JS: prefix alone.
    // A stripped/unbound map or a mismatched name remains native/JS residual.
    const named = /^JS:(.+)-(\d+)-(?:turbofan|liftoff)(?:\+0x[0-9a-f]+)?$/i.exec(symbol);
    if (!f) {
      const candidate = named && map.functions[+named[2]];
      if (candidate && !candidate.imported && candidate.names.some(name => name.replace(/^\$/, '') === named[1])) f = candidate;
    }
    const name = f ? (f.names.length ? f.names.join('|') : 'wasm-function[' + f.index + '] (name unknown)') : symbol;
    const category = f ? 'wasm' : symbol === '[unknown]' ? 'unattributed' : /\(WASM:\d+\)/.test(symbol) ? 'native-or-js-residual' : named ? 'native-or-js-residual' : /GC|Garbage|Scavenge|Sweep|MarkCompact/i.test(symbol) ? 'gc' : /Compile|Compiler|Liftoff|TurboFan|IonCompile|Optimize/i.test(symbol) ? 'jit' : /replay|onImport|pump|readVal|same|note/i.test(symbol) ? 'replay-host' : 'native-or-js-residual';
    const key = category + ':' + name, row = rows.get(key) || { name, category, symbol, samples: 0, period: 0 };
    row.samples++; row.period += +m[5]; rows.set(key, row); samples++; periods += +m[5];
  }
  check(samples > 0, 'no parseable engine samples');
  return { samples, period: periods, foreignSamples, rows: [...rows.values()].map(r => ({ ...r, periodShare: r.period / periods })).sort((a, b) => b.period - a.period), attribution: 'sampled user CPU leaf periods only; native/JS residual explicitly retained; GC/JIT names heuristic, unresolved work remains residual', guestPcShares: null, internalUopShares: null };
}
if (require.main === module) {
  const [command, file, out, pid] = process.argv.slice(2);
  if (command === 'collect') collect(JSON.parse(fs.readFileSync(file, 'utf8'))).then(async r => {
    if ((r.config.mode || 'sampled') === 'sampled') await postProcess({ output: r.config.output, enginePid: r.enginePid, map: moduleMap(fs.readFileSync(r.config.wasm)) });
    console.log(JSON.stringify({ ok: true, enginePid: r.enginePid, cpu: r.cpu }));
  }).catch(e => { console.error(e.message); process.exitCode = 1; });
  else if (command === 'decode') { const report = decodeSamples(fs.readFileSync(file, 'utf8'), JSON.parse(fs.readFileSync(out, 'utf8')), Number(pid)); console.log(JSON.stringify(report, null, 2)); }
  else if (command === 'retain' || command === 'verify-retained') {
    try {
      const config = JSON.parse(fs.readFileSync(file, 'utf8'));
      const report = command === 'retain' ? packClosedEvidence(config) : verifyRetainedEvidence(config.file, config);
      console.log(JSON.stringify(report));
    } catch (e) { console.error(e.message); process.exitCode = 1; }
  }
  else { console.error('collect CONFIG.json | decode samples.txt module-map.json ENGINE_PID | retain CONFIG.json | verify-retained CONFIG.json'); process.exitCode = 2; }
}
module.exports = { packClosedEvidence, verifyRetainedEvidence, sampledCommand, countedCommand, parsePerfCounters, observeEndpoint, parseJitdump, bindSmRanges, bindV8Ranges, moduleMap, shellSource, collect, readPerfAck, parsePerfMap, decodeSamples, runBounded, postProcess };
