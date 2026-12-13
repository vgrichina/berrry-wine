#!/usr/bin/env node
// wasm-replay.js -- replay a recorded run of the emulator wasm on other engines.
//
//   tl;dr
//   1. node tools/wasm-replay.js prep [--wasm=build/wine-assembly.wasm]
//        -> build/<name>.gexp.wasm           every mutable global exported
//        -> build/<name>.gexp.unshared.wasm  same, memory import not shared
//   2. node test/run.js --app=A --wasm=build/wine-assembly.gexp.wasm --branch-clock \
//        --replay-record=R.warp --replay-window=FROM:TO --replay-sync=heavy \
//        --replay-writers=imp,imp  [--replay-sync-imports=all  (calibrate)] ...
//        -> R.warp (log) + R.warp.json (crossing counts, memory writers, hash)
//   3. node tools/wasm-replay.js replay --log=R.warp --wasm=build/wine-assembly.gexp.wasm \
//        --engine=node|d8|sm|jsc|wasm2c[:DIR] [--engine-args='...'] [--reps=N]
//        [--wasm=X.gexp.unshared.wasm --log-wasm=X.gexp.wasm]   (unshared twin)
//        [--hash=full|guest] [--set=export:value,...] [--flush]
//        [--log-compression=gzip --engine=node|d8|sm --gzip-max-segment-bytes=N]
//        direct authenticated gzip segments in bounded RAM; no raw files
//        [--cross-build --log-wasm=Y.gexp.wasm]  (another build, same shape)
//        --set: each setter called on every instance right after SNAP, then
//        every decoded/compiled block flushed; needs --hash=guest, which
//        checks the log's GHASH (memory minus emulator-private regions, plus
//        guest registers, flags, FPU) instead of the full-memory HASH.
//        -> one JSON line per rep: {engine, ok, windowMs, pureMs, runImportMs,
//           procUserMs, hash, counts}
//   4. node tools/wasm-replay.js gen-c --wasm=build/X.gexp.unshared.wasm \
//        --log-wasm=build/X.gexp.wasm --out=DIR --wasm2c=PATH --wasm2c-rt=DIR \
//        --simde=DIR [--opt=-O2] [--cflags='...'] [--reuse]   wasm2c + cc -> DIR/replay
//        --cflags go to every compile and the link: memory-check modes
//        (-DWASM_RT_MEMCHECK_BOUNDS_CHECK=1, or -DWASM_RT_MEMCHECK_MASK=1 with
//        tools/wasm-replay/wabt-1.0.42-memcheck-mask.patch), -m32, ...
//   5. node tools/wasm-replay/bench.js --logs=.. --arms=name=engine[@wasm[@logwasm]],..
//        interleaved matrix -> rows.jsonl + summary.json
//   6. node tools/wasm-replay.js split --log=R.warp --wasm=M.gexp.wasm [--segment-mb=256] [--out=..]
//        a one-file (v1/v2) log -> a v3 segment chain R.warp, R.warp.s1, ...
//        (the recorder writes chains itself: --replay-segment-mb=N, default 256)
//
//   record (node, run.js)               replay (any engine)
//   host import call  ----ICALL/IRET--> args asserted, result returned
//   host export call  ----XCALL/XRET--> export called, result asserted
//   host memory write ----MEM---------> bytes written at the same point
//   batch FROM        ----SNAP--------> memory + every instance's globals
//   batch TO          ----HASH--------> all 512 MB hashed, must match
//
// The window between the first and last MARK is the timed region; snapshot
// restore, compile and tier-up before the first MARK are excluded (JIT engines
// still warm up inside the window -- say so when quoting). See
// docs/wasm-replay.md for the method, limits and results.
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync, spawnSync } = require('child_process');
const WasmSigs = require('./wasm-replay/wasm-sigs.js');
const WarpLog = require('./wasm-replay/log-format.js');
const { gexport } = require('./wasm-replay/gexport.js');

const ROOT = path.join(__dirname, '..');
const HERE = path.join(__dirname, 'wasm-replay');
const argv = process.argv.slice(2);
const cmd = argv[0];
const arg = (name, dflt) => {
  const hit = argv.find(a => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : dflt;
};
const flag = name => argv.includes(`--${name}`);

const JSVU = path.join(os.homedir(), '.jsvu', 'bin');
const JSC_SYSTEM = '/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc';
function shellPath(engine) {
  const env = process.env[`WARP_${engine.toUpperCase()}`];
  if (env) return env;
  const candidates = {
    d8: [path.join(JSVU, 'v8'), path.join(JSVU, 'd8')],
    sm: [path.join(JSVU, 'sm'), path.join(JSVU, 'spidermonkey')],
    jsc: [path.join(JSVU, 'jsc'), path.join(JSVU, 'javascriptcore'), JSC_SYSTEM],
  }[engine] || [];
  const hit = candidates.find(p => fs.existsSync(p));
  if (!hit) throw new Error(`wasm-replay: no ${engine} shell (looked in ${candidates.join(', ')}; set WARP_${engine.toUpperCase()})`);
  return hit;
}

// Flip the memory import's limits flag from shared (0x03) to unshared (0x01).
// Same byte length; every atomic op stays valid on unshared memory.
function unshare(bytes) {
  const m = WasmSigs.parse(bytes);
  const sec = m.sections.find(s => s.id === 2);
  const out = Buffer.from(bytes);
  // walk the import section again to find the memory entry's flag byte
  let p = sec.bodyStart;
  const u32 = () => { let r = 0, s = 0, b; do { b = out[p++]; r |= (b & 0x7f) << s; s += 7; } while (b & 0x80); return r >>> 0; };
  const n = u32();
  for (let i = 0; i < n; i++) {
    for (let s = 0; s < 2; s++) { const len = u32(); p += len; } // module, name
    const kind = out[p++];
    if (kind === 0) u32();
    else if (kind === 1) { p++; const f = out[p++]; u32(); if (f & 1) u32(); }
    else if (kind === 3) p += 2;
    else if (kind === 2) {
      const f = out[p];
      if (!(f & 2)) throw new Error('unshare: memory is not shared');
      out[p] = f & ~2;
      return out;
    }
  }
  throw new Error('unshare: no memory import');
}

function prep() {
  const src = path.resolve(arg('wasm', path.join(ROOT, 'build', 'wine-assembly.wasm')));
  const base = src.replace(/\.wasm$/, '');
  // Snapshot sessions add a run-depth wrapper BEFORE exporting globals. A
  // plain gexport module is not that twin and cannot identify its WARP log.
  const snapshot = flag('snapshot');
  const g = snapshot
    ? { bytes: require('../lib/snapshot/wasm-state.js').prepareModuleBytes(fs.readFileSync(src)) }
    : gexport(fs.readFileSync(src));
  const output = snapshot ? `${base}.snapshot` : `${base}.gexp`;
  new WebAssembly.Module(g.bytes);
  fs.writeFileSync(`${output}.wasm`, g.bytes);
  const u = unshare(g.bytes);
  new WebAssembly.Module(u);
  fs.writeFileSync(`${output}.unshared.wasm`, u);
  console.log(`prep: ${output}.wasm, ${output}.unshared.wasm`);
}

// ---- C generation for wasm2c -------------------------------------------------
const CTYPE = { 0x7f: 'u32', 0x7e: 'u64', 0x7d: 'f32', 0x7c: 'f64' };
const TCHAR = { 0x7f: 'i', 0x7e: 'I', 0x7d: 'f', 0x7c: 'F' };
function sigString(params, results) {
  return params.map(t => TCHAR[t]).join('') + (results.length ? ':' + results.map(t => TCHAR[t]).join('') : '');
}
function packArg(t, expr, k) {
  // returns [C statements, words used]
  if (t === 0x7f) return [`aw[${k}] = ${expr};`, 1];
  if (t === 0x7d) return [`memcpy(&aw[${k}], &${expr}, 4);`, 1];
  return [`memcpy(&aw[${k}], &${expr}, 8);`, 2];
}
function genC(wasmBytes, header, prefix, logWasmBytes) {
  const fp = logWasmBytes || wasmBytes; // the module the LOG was recorded with
  const sigs = WasmSigs.parse(wasmBytes);
  // header: map export name -> C function name; import name -> declared
  const exportFn = new Map(), importDecl = new Map();
  const re = /\/\* (export|import): '([^']*)'(?: '([^']*)')? \*\/\n([^\n]*)\n/g;
  let m;
  while ((m = re.exec(header))) {
    if (m[1] === 'export') {
      const fm = /^\S+\*? (\w+)\(/.exec(m[4]);
      if (fm) exportFn.set(m[2], fm[1]);
    } else if (m[3] !== undefined) {
      const fm = /^\S+ (\w+)\(/.exec(m[4]);
      if (fm) importDecl.set(m[3], fm[1]);
    }
  }
  const out = [];
  out.push('/* GENERATED by tools/wasm-replay.js gen-c -- do not edit */');
  out.push(`#define WARP_NIMPORTS ${sigs.funcImports.length}u`);
  out.push(`#define WARP_NEXPORTS ${sigs.exports.length}u`);
  out.push(`#define WARP_WASM_LEN ${fp.length}u`);
  out.push(`#define WARP_WASM_FNV ${WarpLog.fnvBytes(fp)}u`);
  out.push('static const char* const warp_import_names[] = {');
  sigs.funcImports.forEach(imp => out.push(`  "${imp.name}",`));
  out.push('};');
  out.push('static const char* const warp_import_types[] = {');
  sigs.funcImports.forEach(imp => out.push(`  "${sigString(imp.params, imp.results)}",`));
  out.push('};');
  sigs.funcImports.forEach((imp, id) => {
    const cname = importDecl.get(imp.name);
    if (!cname) throw new Error(`gen-c: import ${imp.name} not in header`);
    const ret = imp.results.length ? CTYPE[imp.results[0]] : 'void';
    const params = imp.params.map((t, i) => `${CTYPE[t]} p${i}`);
    out.push(`${ret} ${cname}(struct w2c_host* h${params.length ? ', ' + params.join(', ') : ''}) {`);
    out.push(`  uint32_t aw[${Math.max(1, imp.params.length * 2)}], rw[2] = {0, 0};`);
    let k = 0;
    imp.params.forEach((t, i) => { const [s, n] = packArg(t, `p${i}`, k); out.push('  ' + s); k += n; });
    out.push(`  warp_import(h, ${id}u, aw, rw);`);
    if (imp.results.length) {
      out.push(`  ${ret} r; memcpy(&r, rw, sizeof r); return r;`);
    }
    out.push('}');
  });
  // exports
  out.push('static const char* const warp_export_names[] = {');
  sigs.exports.forEach(ex => out.push(`  "${ex.name}",`));
  out.push('};');
  const callable = ex => ex.kind === 'func' && !ex.params.concat(ex.results).some(t => t === 0x7b) && ex.results.length <= 1;
  out.push('static const char* const warp_export_types[] = {');
  sigs.exports.forEach(ex => out.push(callable(ex) ? `  "${sigString(ex.params, ex.results)}",` : '  0,'));
  out.push('};');
  out.push(`static void warp_call_export(${prefix}* I, uint32_t id, const uint32_t* aw, uint32_t* rw) {`);
  out.push('  switch (id) {');
  sigs.exports.forEach((ex, id) => {
    if (!callable(ex)) return;
    const cname = exportFn.get(ex.name);
    if (!cname) throw new Error(`gen-c: export ${ex.name} not in header`);
    const decls = [], args = [];
    let k = 0;
    ex.params.forEach((t, i) => {
      if (t === 0x7f) { args.push(`aw[${k}]`); k += 1; return; }
      decls.push(`${CTYPE[t]} a${i}; memcpy(&a${i}, &aw[${k}], ${t === 0x7d ? 4 : 8});`);
      args.push(`a${i}`); k += t === 0x7d ? 1 : 2;
    });
    const call = `${cname}(I${args.length ? ', ' + args.join(', ') : ''})`;
    const body = ex.results.length
      ? `{ ${decls.join(' ')} ${CTYPE[ex.results[0]]} r = ${call}; memcpy(rw, &r, sizeof r); }`
      : `{ ${decls.join(' ')} ${call}; }`;
    out.push(`    case ${id}: ${body} break;`);
  });
  out.push('  }');
  out.push('}');
  out.push(`static void* warp_global_ptr(${prefix}* I, uint32_t gidx) {`);
  out.push('  switch (gidx) {');
  for (const g of sigs.globals) {
    if (!g.mutable) continue;
    const cname = exportFn.get('__wrg' + g.index);
    if (!cname) throw new Error(`gen-c: global export __wrg${g.index} not in header (prep the module first)`);
    out.push(`    case ${g.index}: return ${cname}(I);`);
  }
  out.push('  }');
  out.push('  return 0;');
  out.push('}');
  return out.join('\n') + '\n';
}

// wasm2c (1.0.42, c-writer.cc ReturnCall) bug: a `return_call` to a
// tail-calling function, made from a function that is NOT itself running as a
// tail callee, opens a trampoline with
//     void *instance_ptr_storage;
//     void **instance_ptr = &instance_ptr_storage;
// and never stores the instance into it -- only the import and
// return_call_indirect paths assign *instance_ptr. The callee then runs with
// whatever the stack slot held. Usually that is the instance by luck; when it
// is not, the callee faults (clang/macOS: OOB trap, gcc/Linux: UNALIGNED,
// whichever check the garbage pointer trips first), while every JS engine
// replays the same log exactly. Seed the slot with the caller's instance: it is
// the right value for a direct call, and the paths that do assign it overwrite it.
function fixTailCallInstance(file) {
  const src = fs.readFileSync(file, 'utf8');
  const decl = 'void *instance_ptr_storage;';
  const n = src.split(decl).length - 1;
  if (!n) return 0;
  fs.writeFileSync(file, src.split(decl).join('void *instance_ptr_storage = instance;'));
  return n;
}

function genCCommand() {
  const wasm = path.resolve(arg('wasm', path.join(ROOT, 'build', 'wine-assembly.gexp.wasm')));
  const out = path.resolve(arg('out', path.join(ROOT, 'build', 'wasm-replay-c')));
  const wasm2c = arg('wasm2c', process.env.WASM2C || 'wasm2c');
  const cc = arg('cc', process.env.CC || 'clang');
  const opt = arg('opt', '-O2');
  const rtDir = arg('wasm2c-rt', process.env.WASM2C_RT || path.join(path.dirname(fs.realpathSync(execFileSync('which', [wasm2c]).toString().trim())), '..', 'wasm2c'));
  fs.mkdirSync(out, { recursive: true });
  const bytes = fs.readFileSync(wasm);
  // --log-wasm=M: logs are recorded with M (e.g. the shared module this
  // unshared one was made from by prep); it must differ from --wasm only in
  // the memory's shared flag
  const logWasm = arg('log-wasm', null) ? fs.readFileSync(arg('log-wasm', null)) : null;
  if (logWasm && Buffer.compare(unshare(logWasm), bytes) !== 0) throw new Error('--log-wasm is not the shared twin of --wasm');
  const shared = !!WasmSigs.parse(bytes).imports.find(i => i.kind === 'memory') && (() => {
    // read the flag: unshared modules get -DWARP_UNSHARED
    try { unshare(bytes); return true; } catch (_) { return false; }
  })();
  const t0 = Date.now();
  // --reuse: keep wa.c / wa.o from an earlier gen-c of the same module
  const reuse = process.argv.includes('--reuse') && fs.existsSync(path.join(out, 'wa.o'));
  let tailCallFixes = null;
  if (!reuse) {
    execFileSync(wasm2c, ['--enable-threads', wasm, '-n', 'wa', '-o', path.join(out, 'wa.c')], { stdio: 'inherit' });
    tailCallFixes = fixTailCallInstance(path.join(out, 'wa.c'));
  }
  const header = fs.readFileSync(path.join(out, 'wa.h'), 'utf8');
  fs.writeFileSync(path.join(out, 'warp-gen.c'), genC(bytes, header, 'w2c_wa', logWasm));
  fs.copyFileSync(path.join(HERE, 'replay-host.c'), path.join(out, 'replay-host.c'));
  // wasm2c's own a-few-K-line atomics header assumes these are declared
  fs.writeFileSync(path.join(out, 'wa-atomics.h'),
    '#include <stdint.h>\nuint32_t wa_atomic_notify(void*, uint64_t, uint32_t);\n' +
    'uint32_t wa_atomic_wait32(void*, uint64_t, uint32_t, uint64_t);\nuint32_t wa_atomic_wait64(void*, uint64_t, uint64_t, uint64_t);\n');
  const t1 = Date.now();
  const defs = shared ? [] : ['-DWARP_UNSHARED'];
  // SIMD modules need SIMDe (https://github.com/simd-everywhere/simde): --simde=DIR
  const simde = arg('simde', process.env.SIMDE_DIR || '');
  const cflags = (arg('cflags', '') || '').split(' ').filter(Boolean);
  // gnu11, not c11: on glibc, strict c11 hides siginfo_t / sigaction /
  // siglongjmp, which wasm-rt-impl.c's guard-page signal handler needs
  const common = [opt, '-std=gnu11', '-w', `-I${out}`, `-I${rtDir}`, ...(simde ? [`-I${simde}`] : []), ...defs, ...cflags];
  const objs = [];
  const compile = (src, obj, extra = []) => {
    execFileSync(cc, [...common, ...extra, '-c', src, '-o', obj], { stdio: 'inherit' });
    objs.push(obj);
  };
  if (reuse) objs.push(path.join(out, 'wa.o'));
  else compile(path.join(out, 'wa.c'), path.join(out, 'wa.o'), ['-include', path.join(out, 'wa-atomics.h')]);
  compile(path.join(out, 'replay-host.c'), path.join(out, 'replay-host.o'));
  compile(path.join(rtDir, 'wasm-rt-impl.c'), path.join(out, 'wasm-rt-impl.o'));
  compile(path.join(rtDir, 'wasm-rt-mem-impl.c'), path.join(out, 'wasm-rt-mem-impl.o'));
  if (fs.existsSync(path.join(rtDir, 'wasm-rt-exceptions-impl.c')))
    compile(path.join(rtDir, 'wasm-rt-exceptions-impl.c'), path.join(out, 'wasm-rt-exceptions-impl.o'));
  // --cflags reach the link too, so a target flag (-m32) builds a whole 32-bit replay
  execFileSync(cc, [opt, ...cflags, ...objs, '-lm', '-o', path.join(out, 'replay')], { stdio: 'inherit' });
  const t2 = Date.now();
  const info = { wasm, wasmBytes: bytes.length, shared, cc: execFileSync(cc, ['--version']).toString().split('\n')[0],
    opt, cflags, wasm2c: execFileSync(wasm2c, ['--version']).toString().trim(), wasm2cMs: t1 - t0, ccMs: t2 - t1, tailCallFixes };
  fs.writeFileSync(path.join(out, 'build.json'), JSON.stringify(info, null, 1));
  console.log(JSON.stringify(info));
}

// ---- JS engines ---------------------------------------------------------------
function shellScript(wasmPath, logPath, engine, logWasmPath, ro, gzip = false) {
  const lib = ['wasm-sigs.js', 'log-format.js', 'replay-core.js']
    .map(f => fs.readFileSync(path.join(HERE, f), 'utf8').replace(/^if \(typeof module.*$/m, ''))
    .join('\n');
  const readFn = {
    d8: 'function (p) { return new Uint8Array(readbuffer(p)); }',
    sm: 'function (p) { return os.file.readFile(p, \'binary\'); }',
    jsc: 'function (p) { return new Uint8Array(readFile(p, \'binary\')); }',
  }[engine];
  const reader = p => `__read(${JSON.stringify(p)})`;
  const now = engine === 'jsc'
    ? `(typeof performance !== 'undefined' ? function () { return performance.now(); } : function () { return preciseTime() * 1000; })`
    : `function () { return performance.now(); }`;
  return `${lib}
var __read = ${readFn};
function __words(p) { var b = __read(p); return new Uint32Array(b.buffer, b.byteOffset, b.byteLength >>> 2); }
var __wasm = ${reader(wasmPath)};
${gzip ? require('./wasm-replay/gzip-native.cjs').shellReader : ''}
var __log = ${gzip ? 'null' : '__words(' + JSON.stringify(logPath) + ')'};
// segment n of the log: LOG.s<n> (log-format.js); one is held at a time
function __segment(n) { return ${gzip ? '__gzipSegment(n)' : '__words(WarpLog.segmentPath(' + JSON.stringify(logPath) + ', n))'}; }
var __res;
var __logWasm = ${logWasmPath ? reader(logWasmPath) : 'null'};
var __ro = ${JSON.stringify(ro || {})};
try { __res = WarpReplay.run({ wasm: __wasm, ${gzip ? 'get log() { return __gzipSegment(0); }' : 'log: __log'}, segment: __segment, now: ${now}, logWasm: __logWasm,
  set: __ro.set, flush: __ro.flush, hash: __ro.hash, crossBuild: __ro.crossBuild, trailLen: __ro.trailLen, loose: __ro.loose }); }
catch (e) { print('WARP-ERROR ' + (e && e.message) + '\\n' + (e && e.stack)); throw e; }
print('WARP-RESULT ' + JSON.stringify(__res));
${gzip ? "print('WARP-GZIP-DONE');" : ''}
`;
}

// --log-wasm=M: the log was recorded with M, and --wasm is M's unshared twin
// (or, with --cross-build, another build whose shape maps 1:1 onto M's)
function logWasmFor(bytes) {
  const p = arg('log-wasm', null);
  if (!p) return null;
  const m = fs.readFileSync(p);
  if (flag('cross-build')) { checkSameShape(m, bytes); return m; }
  if (Buffer.compare(unshare(m), Buffer.from(bytes)) !== 0) throw new Error('--log-wasm is not the shared twin of --wasm');
  return m;
}
// --cross-build: a log recorded with build A replayed on build B only when
// every crossing and every snapshot slot means the same thing in both:
// imports and exports equal name for name and type for type, in order, and
// every global the same type, mutability and init (a region base that moved
// changes an init). The memory import may differ only in its shared flag.
function checkSameShape(aBytes, bBytes) {
  const a = WasmSigs.parse(aBytes), b = WasmSigs.parse(bBytes);
  const sig = x => `${x.module || ''}.${x.name}:${x.kind}:${(x.params || []).join(',')}>${(x.results || []).join(',')}`;
  const bad = [];
  const cmp = (what, xs, ys, f) => {
    if (xs.length !== ys.length) { bad.push(`${what}: ${xs.length} vs ${ys.length}`); return; }
    for (let i = 0; i < xs.length; i++) if (f(xs[i]) !== f(ys[i])) { bad.push(`${what} ${i}: ${f(xs[i])} vs ${f(ys[i])}`); if (bad.length > 8) return; }
  };
  cmp('import', a.imports.filter(x => x.kind !== 'memory'), b.imports.filter(x => x.kind !== 'memory'), sig);
  cmp('export', a.exports, b.exports, x => `${x.name}:${x.kind}:${(x.params || []).join(',')}>${(x.results || []).join(',')}`);
  cmp('global', a.globals, b.globals, x => `${x.type}:${x.mutable}:${x.init}`);
  if (bad.length) throw new Error('--cross-build: the builds do not map 1:1 (record this build instead):\n  ' + bad.join('\n  '));
}
// --set=a:1,b:0x7fdb7 -> [{name, value}]
function settingsArg() {
  return (arg('set', '') || '').split(',').filter(Boolean).map(kv => {
    const k = kv.lastIndexOf(':');
    if (k <= 0) throw new Error(`--set: ${kv} is not export:value`);
    const v = Number(kv.slice(k + 1));
    if (!Number.isFinite(v)) throw new Error(`--set: ${kv}: value?`);
    return { name: kv.slice(0, k), value: v | 0 };
  });
}
function replayOpts() {
  const set = settingsArg(), changed = set.length > 0 || flag('flush') || flag('cross-build');
  // --loose=a,b: exports whose results may differ (counted). Default, only
  // when the replay changes a setting or build: get_eip (see replay-core.js);
  // a --cross-build replay adds svc_flush, whose block ledger is per build
  // (the guest hash still has to match).
  const loose = (arg('loose', flag('cross-build') ? 'get_eip,svc_flush' : changed ? 'get_eip' : '') || '').split(',').filter(Boolean);
  return { set, flush: flag('flush'), hash: arg('hash', 'full'), crossBuild: flag('cross-build'), trailLen: +arg('trail', '16'), loose };
}
// cpurun (tools/wat-microbench/cpurun.c): process CPU of a shell or C replay
let cpuExecutable;
function cpurunPath() {
  if (cpuExecutable) return cpuExecutable;
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'warp-cpurun-'));
  process.once('exit', () => fs.rmSync(directory, { recursive: true, force: true }));
  const exe = path.join(directory, 'cpurun');
  execFileSync('cc', ['-O2', '-o', exe, path.join(HERE, '..', 'wat-microbench', 'cpurun.c')]);
  cpuExecutable = exe;
  return cpuExecutable;
}
function cpuOf(stderr) {
  const lines = (stderr || '').split(/\r?\n/).filter(s => s.startsWith('CPURUN'));
  const m = lines.length === 1 && /^CPURUN (\d+) (\d+) (\d+)$/.exec(lines[0]);
  if (!m || ![m[1], m[2], m[3]].every(n => Number.isSafeInteger(Number(n))) || Number(m[3]) !== 0)
    throw new Error('missing, ambiguous or unsuccessful nested CPURUN receipt');
  return { procUserMs: +m[1] / 1000, procSysMs: +m[2] / 1000 };
}

function shellResult(r, engine) {
  // A shell may print a valid WARP-RESULT and then fail. Neither that line
  // nor the outer Node exit alone establishes successful engine termination.
  if (r.error || r.status !== 0 || r.signal !== null)
    throw new Error(`${engine} replay failed (exit ${r.status}, signal ${r.signal}): ${r.error?.message || ''}\nstdout:\n${r.stdout || ''}\nstderr:\n${r.stderr || ''}`);
  const cpu = cpuOf(r.stderr);
  const lines = (r.stdout || '').split(/\r?\n/).filter(l => l.startsWith('WARP-RESULT '));
  if (lines.length !== 1) throw new Error(`${engine}: expected exactly one WARP-RESULT`);
  return { ...JSON.parse(lines[0].slice('WARP-RESULT '.length)), ...cpu,
    engineTermination: { source: 'wait4-child-receipt', status: 'verified', exitCode: 0, signal: null } };
}

function runEngine(engine, wasmPath, logPath, extra) {
  if (engine === 'node') {
    const WarpReplay = require('./wasm-replay/replay-core.js');
    const wasm = fs.readFileSync(wasmPath);
    const words = p => { const b = fs.readFileSync(p); return new Uint32Array(b.buffer, b.byteOffset, b.byteLength >>> 2); };
    const gzip = arg('log-compression', 'none') === 'gzip'
      ? require('./wasm-replay/gzip-reader.cjs').createGzipReader(logPath, {
        maxSegmentBytes: arg('gzip-max-segment-bytes', undefined) === undefined
          ? undefined : Number(arg('gzip-max-segment-bytes')) }) : null;
    const log = gzip ? gzip.segment(0) : words(logPath);
    const segment = gzip ? gzip.segment : n => words(WarpLog.segmentPath(logPath, n));
    let pages = null;
    if (fs.existsSync(logPath + '.pages')) {
      const pb = fs.readFileSync(logPath + '.pages');
      pages = new Uint32Array(pb.buffer, pb.byteOffset, pb.byteLength >>> 2);
    }
    // with the recorder's .final, print the first differing words of each bad page
    const onBadPages = (bad, u8) => {
      if (!fs.existsSync(logPath + '.final')) return;
      const fin = fs.readFileSync(logPath + '.final'), byPage = new Map();
      for (let o = 0; o < fin.length; o += 4 + 4096) byPage.set(fin.readUInt32LE(o), o + 4);
      for (const hex of bad.slice(0, 8)) {
        const base = parseInt(hex, 16), at = byPage.get(base / 4096);
        const diffs = [];
        for (let k = 0; k < 4096 && diffs.length < 12; k += 4) {
          const got = Buffer.from(u8.buffer).readUInt32LE(base + k), want = at === undefined ? 0 : fin.readUInt32LE(at + k);
          if (got !== want) diffs.push(`+0x${k.toString(16)} replay=0x${got.toString(16)} recorded=0x${want.toString(16)}`);
        }
        console.error(`page ${hex}: ${diffs.join('  ')}`);
      }
    };
    const res = WarpReplay.run({ wasm, log, segment, now: () => performance.now(), WasmSigs, WarpLog, pages, onBadPages, logWasm: logWasmFor(wasm), ...replayOpts() });
    // whole-process CPU since start, like cpurun gives the shells and C (includes
    // module compile and V8's background tier-up threads)
    const cu = process.cpuUsage();
    return Object.assign(res, { procUserMs: cu.user / 1000, procSysMs: cu.system / 1000 });
  }
  if (engine.startsWith('wasm2c')) {
    const dir = engine.includes(':') ? engine.slice(engine.indexOf(':') + 1) : path.join(ROOT, 'build', 'wasm-replay-c');
    // the C host takes the same options with export names resolved to
    // indices: --set=IDX:VAL ... --flush=IDX,IDX --hash=guest
    const ro = replayOpts();
    const cargs = [path.join(dir, 'replay'), logPath];
    if (ro.hash === 'guest') cargs.push('--hash=guest');
    if (ro.set.length || ro.flush || ro.crossBuild) {
      if (ro.hash !== 'guest') throw new Error('--set / --flush / --cross-build: use --hash=guest');
      const w = WasmSigs.parse(fs.readFileSync(wasmPath));
      const idx = n => w.exports.findIndex(e => e.kind === 'func' && e.name === n);
      for (const x of ro.set) { if (idx(x.name) < 0) throw new Error(`--set: no export ${x.name}`); cargs.push(`--set=${idx(x.name)}:${x.value}`); }
      cargs.push(`--flush=${['test_arena_flush', 'uop_flush'].map(idx).filter(i => i >= 0).join(',')}`);
      if (ro.loose.length) cargs.push(`--loose=${ro.loose.map(idx).filter(i => i >= 0).join(',')}`);
      if (ro.crossBuild) { logWasmFor(fs.readFileSync(wasmPath)); cargs.push('--cross-build'); }
    }
    const r = spawnSync(cpurunPath(), cargs, { encoding: 'utf8', maxBuffer: 1 << 26 });
    if (r.error || r.status !== 0 || r.signal !== null) throw new Error(`wasm2c replay exit ${r.status}: ${r.stderr.slice(-2000)}`);
    return { ...JSON.parse(r.stdout.trim().split('\n').pop()), ...cpuOf(r.stderr) };
  }
  logWasmFor(fs.readFileSync(wasmPath)); // refuses a --log-wasm that is not the twin
  const shell = shellPath(engine);
  const gzip = arg('log-compression', 'none') === 'gzip';
  const tmp = path.join(os.tmpdir(), `warp-${engine}-${process.pid}.js`);
  fs.writeFileSync(tmp, shellScript(path.resolve(wasmPath), path.resolve(logPath), engine, arg('log-wasm', null) && path.resolve(arg('log-wasm', null)), replayOpts(), gzip));
  const args = [...extra];
  if (engine === 'jsc') args.push('--useWebAssemblyTailCalls=true');
  if (engine === 'd8') args.push('--experimental-wasm-return-call');
  let r;
  // The gzip transport owns a separate wait4 counter around the actual native
  // engine. Never wrap the Node transport in the measured scope.
  const command = gzip ? [process.execPath, path.join(HERE, 'gzip-native.cjs'),
    path.resolve(logPath), arg('gzip-max-segment-bytes', ''), shell, ...args, tmp] : [shell, ...args, tmp];
  try { r = spawnSync(gzip ? command[0] : cpurunPath(), gzip ? command.slice(1) : command, { encoding: 'utf8', maxBuffer: 1 << 26 }); }
  finally { fs.unlinkSync(tmp); }
  const receipt = arg('process-receipt', null);
  if (receipt) fs.writeFileSync(receipt, JSON.stringify({ engine, executable: shell,
    status: r.status, signal: r.signal, error: r.error?.message || null,
    stdout: r.stdout, stderr: r.stderr }, null, 2) + '\n');
  const result = shellResult(r, engine);
  if (gzip) {
    const closures = r.stderr.split('\n').filter(s => s.startsWith('WARP-GZIP-CLOSURE '));
    if (closures.length !== 1) throw Error('missing/ambiguous gzip native closure');
    const closure = JSON.parse(closures[0].slice('WARP-GZIP-CLOSURE '.length));
    if (closure.code !== 0 || closure.signal !== null || !closure.stdoutEOF || !closure.stderrEOF ||
      !closure.done || closure.requested !== closure.segments) throw Error('incomplete gzip native closure');
    const accounts = r.stderr.split('\n').filter(s => s.startsWith('WARP-ENGINE-ACCOUNTING '));
    if (accounts.length !== 1) throw Error('missing/ambiguous engine accounting');
    const account = JSON.parse(accounts[0].slice('WARP-ENGINE-ACCOUNTING '.length));
    const cpu = require('./wasm-replay/native-accounting.cjs').accept(r.stderr, closure, account.custody);
    Object.assign(result, { logCompression: 'gzip', cpuScope: 'engine-process', nativeClosure: closure, cpu, nativeCustody: account.custody,
      gzipWork: 'full-chain-preflight-and-on-demand-authenticated-decode', rawPersistedBytes: 0 });
  }
  return result;
}

// A one-file log too big for the engine's whole-file read (d8 16's
// readbuffer traps at 1 GiB, node's readFileSync stops at 2 GiB): say how to
// convert it instead of letting the shell crash.
const READ_LIMIT = { d8: 2 ** 30, node: 2 ** 31 - 1 };
function checkReadable(engine, logPath) {
  const lim = READ_LIMIT[engine];
  if (!lim) return;
  for (let k = 0, p = logPath; fs.existsSync(p); p = WarpLog.segmentPath(logPath, ++k)) {
    const sz = fs.statSync(p).size;
    if (sz >= lim) throw new Error(`${p} is ${(sz / 2 ** 30).toFixed(2)} GiB in one file; ${engine} cannot read a file over ` +
      `${(lim / 2 ** 30).toFixed(0)} GiB. Convert it once: node tools/wasm-replay.js split --log=${logPath} --wasm=<the module it was recorded with>`);
  }
}

function splitCommand() {
  const { splitLog } = require('./wasm-replay/segment.js');
  const logPath = arg('log');
  if (!logPath || !arg('wasm', null)) { console.error('split: --log=FILE --wasm=MODULE required'); process.exit(2); }
  const res = splitLog({ log: logPath, wasm: fs.readFileSync(arg('wasm')), out: arg('out', null),
    segmentBytes: arg('segment-mb', null) ? Math.round(+arg('segment-mb') * 1048576) : undefined });
  console.log(JSON.stringify(res));
}

function replayCommand() {
  const logPath = arg('log');
  const wasmPath = arg('wasm', path.join(ROOT, 'build', 'wine-assembly.gexp.wasm'));
  const engine = arg('engine', 'node');
  const extra = (arg('engine-args', '') || '').split(' ').filter(Boolean);
  const reps = +arg('reps', '1');
  if (!Number.isSafeInteger(reps) || reps < 1) throw new Error('--reps must be a positive integer');
  if (arg('process-receipt', null) && reps !== 1)
    throw new Error('--process-receipt requires --reps=1; retain each process separately');
  if (!logPath) { console.error('replay: --log=FILE required'); process.exit(2); }
  const compression = arg('log-compression', 'none');
  if (!['none', 'gzip'].includes(compression)) throw new Error('--log-compression must be none or gzip');
  if (compression === 'gzip' && !['node', 'd8', 'sm'].includes(engine))
    throw new Error('direct gzip replay requires --engine=node|d8|sm');
  if (compression !== 'gzip' && arg('gzip-max-segment-bytes', undefined) !== undefined)
    throw new Error('--gzip-max-segment-bytes requires --log-compression=gzip');
  checkReadable(engine, logPath);
  for (let i = 0; i < reps; i++) {
    const r = runEngine(engine, wasmPath, logPath, extra);
    console.log(JSON.stringify({ engine, engineArgs: extra.join(' '), rep: i, ...r }));
    if (!r.ok) process.exitCode = 4;
  }
}

function main() {
if (cmd === 'prep') prep();
else if (cmd === 'gen-c') genCCommand();
else if (cmd === 'replay') replayCommand();
else if (cmd === 'split') splitCommand();
else {
  console.error('usage: wasm-replay.js prep|gen-c|replay|split  (see the header of this file)');
  process.exit(2);
}
}
module.exports = { unshare, shellResult, cpuOf, checkSameShape, shellScript };
if (require.main === module) main();
