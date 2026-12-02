#!/usr/bin/env node
'use strict';
// Native Linux perf collector for one strict WARP window. Run only on a quiet
// benchmark host. No game host or count histogram is used. See exported helpers
// for decoding: unknown symbols and frames stay unknown, never count proxies.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const cp = require('node:child_process');
const Sigs = require('./wasm-replay/wasm-sigs.js');
const check = (v, m) => { if (!v) throw Error(m); };
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const write = (p, v) => fs.writeFileSync(p, JSON.stringify(v, null, 2) + '\n');

// Postprocessors are separate closed scopes. Retain the actual close result
// even on spawn error, signal, deadline or output overflow; never infer OOM.
async function runBounded(command, args, { output, prefix, timeoutMs = 30000, maxBytes = 32 * 1024 * 1024 } = {}) {
  check(Number.isInteger(timeoutMs) && timeoutMs > 0 && timeoutMs <= 120000, 'invalid postprocessor deadline');
  check(Number.isInteger(maxBytes) && maxBytes > 0 && maxBytes <= 64 * 1024 * 1024, 'invalid postprocessor output bound');
  check(/^[a-z-]+$/.test(prefix), 'invalid postprocessor receipt prefix');
  const startedAt = new Date().toISOString(), chunks = { stdout: [], stderr: [] };
  let bytes = 0, timedOut = false, outputLimit = false, error = null, kill = null;
  const child = cp.spawn(command, args, { cwd: output, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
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
  for (const stream of ['stdout', 'stderr']) {
    const b = Buffer.concat(chunks[stream]); fs.writeFileSync(path.join(output, prefix + '.' + stream), b);
    receipt[stream] = { file: prefix + '.' + stream, bytes: b.length, sha256: sha(b) };
  }
  receipt.ok = receipt.status === 0 && !receipt.signal && !error && !timedOut && !outputLimit;
  write(path.join(output, prefix + '.json'), receipt);
  return receipt;
}

async function postProcess({ output, enginePid, map, timeoutMs = 30000 }) {
  const injected = path.join(output, 'perf.jitted.data');
  // collect() has already made perf.data readable. Inject as the owning user
  // so its entire process group can be killed without a root helper.
  const inject = await runBounded('perf', ['inject', '--jit', '-i', path.join(output, 'perf.data'), '-o', injected], { output, prefix: 'inject', timeoutMs });
  check(inject.ok, 'perf inject failed; see inject.json');
  const script = await runBounded('perf', ['script', '-i', injected, '-F', 'comm,pid,tid,time,period,event,ip,sym,dso'], { output, prefix: 'script', timeoutMs });
  check(script.ok, 'perf script failed; see script.json');
  fs.renameSync(path.join(output, 'script.stdout'), path.join(output, 'samples.txt'));
  script.stdout.file = 'samples.txt'; write(path.join(output, 'script.json'), script);
  const summary = decodeSamples(fs.readFileSync(path.join(output, 'samples.txt'), 'utf8'), map, enginePid);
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
  return { moduleSha256: sha(bytes), functions, imports: sigs.funcImports, exports: sigs.exports, internalNames: 'unknown unless exported; stripped binary, no current source map substituted' };
}

function shellSource({ engine, wasm, log, start, end }, libraries) {
  check(['v8', 'sm'].includes(engine), 'engine must be v8 or sm');
  check(Number.isSafeInteger(start) && Number.isSafeInteger(end) && end > start, 'invalid window');
  const read = engine === 'v8' ? 'function(p){return new Uint8Array(readbuffer(p));}' : "function(p){return os.file.readFile(p,'binary');}";
  return libraries + `
var __read=${read};
function __words(p){var b=__read(p);return new Uint32Array(b.buffer,b.byteOffset,b.byteLength>>>2);}
var __state=0, __last=-1;
var __result=WarpReplay.run({wasm:__read(${JSON.stringify(wasm)}),log:__words(${JSON.stringify(log)}),
segment:function(n){return __words(WarpLog.segmentPath(${JSON.stringify(log)},n));},
now:function(){return 0;}, hash:'full',
onMark:function(kind,value,counts){
 if(__last>=0 && value!==__last+1)throw Error('noncontiguous marks');__last=value;
 if(value===${start} || value===${end}){
  if((value===${start} && __state!==0)||(value===${end} && __state!==1))throw Error('boundary order');
  print('WARP-PROFILE-MARK '+JSON.stringify({kind:kind,value:value,counts:counts}));
  if(readline()!=='continue')throw Error('profiler handshake failed');
  __state++;
 }
}});
if(__state!==2 || __last!==${end} || !__result.ok)throw Error('incomplete profile window');
print('WARP-RESULT '+JSON.stringify(__result));
`;
}

async function collect(config) {
  const { engine, executable, flags = [], environment = {}, wasm, log, start, end, output, counter, mode = 'sampled', frequency = 997 } = config;
  check(['plain', 'maps', 'sampled'].includes(mode), 'invalid mode');
  check(Number.isInteger(frequency) && frequency > 0 && frequency <= 4000, 'invalid frequency');
  fs.mkdirSync(output, { recursive: false });
  const executableSha256 = sha(fs.readFileSync(executable)), moduleSha256 = sha(fs.readFileSync(wasm)), logSha256 = sha(fs.readFileSync(log));
  if (config.moduleSha256) check(moduleSha256 === config.moduleSha256, 'module identity mismatch');
  if (config.logSha256) check(logSha256 === config.logSha256, 'WARP identity mismatch');
  const libraries = ['wasm-sigs.js', 'log-format.js', 'replay-core.js'].map(n => fs.readFileSync(path.join(__dirname, 'wasm-replay', n), 'utf8').replace(/^if \(typeof module.*$/m, '')).join('\n');
  const script = path.join(output, 'replay.js');
  fs.writeFileSync(script, shellSource(config, libraries));
  write(path.join(output, 'module-map.json'), moduleMap(fs.readFileSync(wasm)));
  const engineFlags = [...flags, ...(mode !== 'plain' && engine === 'v8' ? ['--perf-prof'] : [])];
  const env = { ...process.env, ...environment, ...(mode !== 'plain' && engine === 'sm' ? { IONPERF: 'func', PERF_SPEW_DIR: output } : {}) };
  const ctl = path.join(output, 'control'), ack = path.join(output, 'ack');
  let ctlfd, ackfd;
  if (mode === 'sampled') {
    cp.execFileSync('mkfifo', [ctl, ack]); ctlfd = fs.openSync(ctl, 'r+'); ackfd = fs.openSync(ack, fs.constants.O_RDWR | fs.constants.O_NONBLOCK);
  }
  const command = mode === 'sampled' ? 'sudo' : counter;
  const args = mode === 'sampled' ? ['-n', 'perf', 'record', '-e', 'cpu-clock:u', '-F', String(frequency), '--clockid', 'mono', '--call-graph', 'fp', '--delay=-1', '--control=fifo:' + ctl + ',' + ack, '-o', path.join(output, 'perf.data'), '--', 'setpriv', '--reuid=' + process.getuid(), '--regid=' + process.getgid(), '--init-groups', counter, executable, ...engineFlags, script] : [executable, ...engineFlags, script];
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
  async function boundary(row) {
    identify();
    check(boundaries.length < 2 && row.value === (boundaries.length ? end : start), 'wrong boundary');
    // SM's release shell removes its /tmp/perf-PID.map at exit. Retain the
    // live maps while the engine is paused, never infer them from a new run.
    const label = boundaries.length ? 'end' : 'start';
    function retainMaps() {
      fs.writeFileSync(path.join(output, label + '.proc-maps'), fs.readFileSync('/proc/' + enginePid + '/maps'));
      const perfMap = '/tmp/perf-' + enginePid + '.map';
      if (fs.existsSync(perfMap)) fs.copyFileSync(perfMap, path.join(output, label + '.perf-map'));
    }
    if (!boundaries.length) retainMaps();
    const action = boundaries.length ? 'disable' : 'enable';
    const before = process.hrtime.bigint().toString();
    if (mode === 'sampled') {
      fs.writeSync(ctlfd, action + '\n');
      // perf 6.8 sends the terminating NUL too. Consume it before the next
      // command, and handle short pipe reads without confusing the two ACKs.
      await readPerfAck((bytes, at, n) => fs.readSync(ackfd, bytes, at, n, null), { interrupted: () => !!failure });
    }
    boundaries.push({ ...row, action, beforeMonotonicNs: before, afterMonotonicNs: process.hrtime.bigint().toString() });
    if (boundaries.length === 2) retainMaps();
    child.stdin.write('continue\n');
  }
  let chain = Promise.resolve();
  child.stdout.on('data', b => {
    stdout += b; pending += b;
    if (stdout.length + stderr.length > 4 * 1024 * 1024) { failure = 'output limit'; terminate(); return; }
    for (;;) { const at = pending.indexOf('\n'); if (at < 0) break; const line = pending.slice(0, at); pending = pending.slice(at + 1);
      if (line.startsWith('WARP-PROFILE-MARK ')) chain = chain.then(() => boundary(JSON.parse(line.slice(18)))).catch(e => { failure = e.message; terminate(); });
    }
  });
  child.stderr.on('data', b => { stderr += b; });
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
  const cpu = /^CPURUN (\d+) (\d+) 0$/m.exec(stderr); check(cpu, 'missing whole-process wait4 receipt');
  if (mode === 'sampled') cp.execFileSync('sudo', ['-n', 'chmod', 'a+r', path.join(output, 'perf.data')]);
  const result = { config, executableSha256, moduleSha256, logSha256, scriptSha256: sha(fs.readFileSync(script)), collectorSha256: sha(fs.readFileSync(__filename)), flags: engineFlags, profilerEnvironment: mode !== 'plain' && engine === 'sm' ? { IONPERF: 'func', PERF_SPEW_DIR: output } : {}, enginePid, boundaries, custody, replay, cpu: { source: 'wait4 engine child all threads', userMicroseconds: +cpu[1], systemMicroseconds: +cpu[2], scope: 'whole-process including compile restore verification; not fixed-window normalization' }, samplingScope: 'cpu-clock:u all inherited engine threads; first-to-last MARK, handshake tails included; kernel CPU excluded', termination };
  write(path.join(output, 'receipt.json'), result); return result;
}

// Decode perf script's one-line records with the exact field format below.
// The raw callchains remain in samples.txt; this summary uses leaf IP only,
// weights by period, and makes no uop/guest-PC inference or inclusive sums.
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
    const leaf = /^\s*([0-9a-f]+)\s+(.*?)\s+\((.*)\)\s*$/.exec(m[6] || lines[i + 1] || '');
    check(leaf, 'sample has no parseable leaf');
    if (+m[2] !== enginePid) { foreignSamples++; continue; }
    const ip = BigInt('0x' + leaf[1]), matches = nativeMap.filter(r => r.begin <= ip && ip < r.end);
    const symbol = leaf[2] === '[unknown]' && matches.length === 1 ? matches[0].symbol : leaf[2];
    const wasm = /wasm-function\[(\d+)\]/.exec(symbol) || /wasm-function\[?(\d+)\]?/.exec(symbol);
    let f = wasm && map.functions[+wasm[1]];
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
    const category = f ? 'wasm' : symbol === '[unknown]' ? 'unattributed' : named ? 'native-or-js-residual' : /GC|Garbage|Scavenge|Sweep|MarkCompact/i.test(symbol) ? 'gc' : /Compile|Compiler|Liftoff|TurboFan|IonCompile|Optimize/i.test(symbol) ? 'jit' : /replay|onImport|pump|readVal|same|note/i.test(symbol) ? 'replay-host' : 'native-or-js-residual';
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
  else { console.error('collect CONFIG.json | decode samples.txt module-map.json ENGINE_PID'); process.exitCode = 2; }
}
module.exports = { moduleMap, shellSource, collect, readPerfAck, parsePerfMap, decodeSamples, runBounded, postProcess };
