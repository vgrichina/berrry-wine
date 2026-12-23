'use strict';
// Small authored shared memory, actual maintained scanner Workers and observed
// exit events. No emulator/game, retained run, or process-absence join surrogate.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const wt = require('node:worker_threads');
const cp = require('node:child_process');
const crypto = require('node:crypto');
const Module = require('node:module');
const zlib = require('node:zlib');
const {compile} = require('../tools/watx.js');
const {gexport} = require('../tools/wasm-replay/gexport.js');
const Recorder = require('../tools/wasm-replay/record.js');

async function main() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'recorder-construction-'));
  const bootstrap = path.join(directory, 'scanner-bootstrap.cjs');
  // The actual scanner reads workerData after entering its module. Signal
  // that point without rewriting the maintained scanner's source or loop.
  fs.writeFileSync(bootstrap, `const wt=require('node:worker_threads');
const data=wt.workerData;
Object.defineProperty(wt,'workerData',{get(){
 const ready=new Int32Array(data.started);Atomics.store(ready,0,1);Atomics.notify(ready,0);return data;
}});
require(data.scannerEntry);
`);
  const wasmBytes = gexport(Buffer.from(compile(`
    (import "host" "memory" (memory 1 1 shared))
    (func (export "run") (effects)
      (i32.store (i32.const 0) (i32.add (i32.load (i32.const 0)) (i32.const 1))))
  `, new Map(), {mode: 'production'}).wasmBinary)).bytes;
  const NativeWorker = wt.Worker, open = fs.openSync, close = fs.closeSync;
  const audit = [], descriptors = [], diagnostics = [];
  const originalError = console.error;
  let attempts = 0, rejectWorker = 0, startupFailure, closeFailure, passed = false;
  wt.Worker = class extends NativeWorker {
    constructor(entry, options) {
      if (++attempts === rejectWorker) throw startupFailure;
      const started = new SharedArrayBuffer(4);
      super(bootstrap, {workerData: {...options.workerData, started, scannerEntry: entry}});
      const row = {threadId: this.threadId, worker: this, exited: false, code: null};
      row.join = new Promise(resolve => this.once('exit', code => {
        row.exited = true; row.code = code; resolve(code);
      }));
      audit.push(row);
      const signal = new Int32Array(started);
      Atomics.wait(signal, 0, 0, 5000);
      assert.equal(Atomics.load(signal, 0), 1, 'real maintained scanner entered its module');
    }
  };
  fs.openSync = function(file, ...args) {
    const fd = open.call(fs, file, ...args);
    if (typeof file === 'string' && file.startsWith(directory) && /\.warp(?:\.gz)?$/.test(file))
      descriptors.push({fd, file, closed: false});
    return fd;
  };
  fs.closeSync = function(fd) {
    const result = close.call(fs, fd);
    const row = descriptors.findLast(row => row.fd === fd && !row.closed);
    if (row) {
      row.closed = true;
      if (closeFailure) { const failure = closeFailure; closeFailure = null; throw failure; }
    }
    return result;
  };
  console.error = (...args) => diagnostics.push(args);
  const deadline = setTimeout(() => {
    originalError('FAIL recorder construction retirement deadline'); process.exit(1);
  }, 90000);
  const options = name => ({file: path.join(directory, name + '.warp'), wasmBytes,
    memory: new WebAssembly.Memory({initial: 1, maximum: 1, shared: true}),
    maxPages: 1, scanThreads: 2, from: 1, to: 2, joinTimeoutMs: 2000});
  async function failure(name, configure, expectedWorkers, callbackFailure = null) {
    const before = audit.length, fdBefore = descriptors.length;
    attempts = 0; rejectWorker = 0; startupFailure = null; closeFailure = null;
    const opts = options(name);
    configure(opts);
    let owner, thrown, failed = false;
    try { Recorder.create(opts, value => {
      owner = value;
      if (callbackFailure) throw callbackFailure;
    }); } catch (error) { thrown = error; failed = true; }
    assert(failed, 'constructor must throw synchronously');
    assert(owner, 'caller receives failed owner before the throw escapes');
    const first = owner.close();
    assert.equal(owner.close(), first, 'repeated close shares actual retirement');
    let rejected = false;
    try { await first; } catch (error) { rejected = true; assert.equal(error, thrown); }
    assert(rejected, 'cleanup preserves even a falsy primary exception');
    const rows = audit.slice(before), report = owner.report();
    assert.equal(rows.length, expectedWorkers);
    assert(rows.every(row => row.exited && row.code === 0), 'actual independent exit callbacks arrived');
    assert.equal(report.scannerRows.length, expectedWorkers);
    assert(report.scannerRows.every(row => row.joined && row.code === 0 && !row.terminated));
    assert(report.scannerRows.every(row => rows.some(actual => actual.threadId === row.threadId)));
    assert(descriptors.slice(fdBefore).every(row => row.closed), 'actual output descriptors closed');
    assert.equal(report.finished, false);
    assert.equal(report.constructionFailed, true);
    assert.equal(report.constructionCleanup.complete, true);
    assert(!fs.existsSync(opts.file + '.transport.json'), 'failed construction never publishes completion');
    const changed = owner.report(); changed.scannerRows.length = 0;
    assert.equal(owner.report().scannerRows.length, expectedWorkers, 'retired rows remain independent snapshots');
    return {report, thrown};
  }
  async function productionAttachFailure() {
    const root = path.join(directory, 'production-fixture'); fs.mkdirSync(root);
    const app = 'authored_constructor', destination = path.join(root, app);
    const configuration = path.join(root, 'config.json');
    fs.writeFileSync(configuration, JSON.stringify({directory: destination, startBatch: 1,
      endBatch: 2, timeoutMs: 30000, app, commit: 'a'.repeat(40),
      reviewedBy: 'authored construction failure only', originalReaderBackend: 'node-parallel-full',
      recordScanThreads: 2}));
    const file = path.resolve(__dirname, '../tools/perf-production-runner.cjs');
    const loaded = new Module(file, module); loaded.filename = file;
    loaded.paths = Module._nodeModulePaths(path.dirname(file));
    const normalRequire = loaded.require.bind(loaded);
    const primary = new Error('actual production recorder constructor failure');
    let readerCloses = 0;
    loaded.require = name => {
      if (name === './perf-full-state-blocks.cjs') return {validateBackend: value => value,
        bindNode: () => ({metadata: {actualThreads: 0}, close: async () => {
          readerCloses++; return {error: null, threads: []};
        }})};
      if (name === './perf-original-observer.cjs') return {create: () => ({})};
      if (name === '../lib/snapshot/wasm-state.js') return {prepareModuleBytes: bytes => bytes};
      if (name === 'node:child_process') return {...cp,
        execFileSync: (command, args) => args[0] === 'ls-tree' ? Buffer.alloc(0) :
          cp.execFileSync(command, args)};
      if (name === './wasm-replay/record.js') return {create: (opts, retainFailure) => {
        const small = {...opts, wasmBytes,
          memory: new WebAssembly.Memory({initial: 1, maximum: 1, shared: true})};
        Object.defineProperty(small, 'scanRanges', {get() { throw primary; }});
        return Recorder.create(small, retainFailure);
      }};
      return normalRequire(name);
    };
    loaded._compile(fs.readFileSync(file, 'utf8'), file);
    const args = ['--no-build', '--wasm=authored', '--live-present', '--clock=batch',
      '--tick-ms-per-batch=20', '--max-batches=4', '--max-seconds=30'];
    const original = loaded.exports.configure(['--perf-original=' + configuration, ...args]);
    const record = loaded.exports.configure(['--perf-record=' + configuration, ...args]);
    const exe = path.join(root, 'authored.exe'); fs.writeFileSync(exe, 'fixture');
    const sourceBytes = Buffer.from('fixture');
    fs.writeFileSync(path.join(destination, 'base.wasm'), sourceBytes);
    fs.writeFileSync(path.join(destination, 'input.json'), JSON.stringify({executionArgs: args,
      effectiveInput: null, executable: {path: exe,
        sha256: crypto.createHash('sha256').update('fixture').digest('hex')},
      originalReader: {actualThreads: 0}, input: {value: null},
      regionMap: process.env.WINE_REGION_MAP || null}));
    const before = audit.length;
    assert.throws(() => record.attach({sourceBytes,
      memory: {buffer: new SharedArrayBuffer(536870912)}, exe, executableBytes: sourceBytes,
      inputSpec: null}), error => error === primary);
    const joined = record.close(); assert.equal(record.close(), joined);
    let caught;
    try { await joined; } catch (error) { caught = error; }
    assert.equal(caught, primary, 'real attach retains its failed recorder before assignment');
    assert.equal(readerCloses, 1, 'independent reader still retires');
    const rows = audit.slice(before);
    assert.equal(rows.length, 2);
    assert(rows.every(row => row.exited && row.code === 0));
    const report = JSON.parse(fs.readFileSync(path.join(destination, 'record/recorder.json')));
    assert(report.constructionFailed && report.constructionCleanup.complete && report.outputClosed);
    assert(report.scannerRows.every(row => row.joined && row.code === 0));
    assert(!fs.existsSync(path.join(destination, 'record/window.warp.gz.transport.json')));
    await original.close();
  }
  async function ordinaryCliFailure() {
    const root = path.join(directory, 'ordinary-cli'); fs.mkdirSync(root);
    const exe = path.join(root, 'authored.exe'), log = path.join(root, 'window.warp');
    const events = path.join(root, 'events.jsonl'), preload = path.join(root, 'probe.cjs');
    const pe = require('../tools/snapshot-harness-fixtures.js').makePe(
      {'kernel32.dll': ['ExitProcess']}, Buffer.from([
        0x6a, 0, 0xff, 0x15, 0, 0x19, 0x40, 0, 0xeb, 0xfe]), []);
    fs.writeFileSync(exe, pe);
    fs.writeFileSync(preload, `const fs=require('node:fs'),wt=require('node:worker_threads');
const emit=value=>fs.appendFileSync(${JSON.stringify(events)},JSON.stringify(value)+'\\n');
const Worker=wt.Worker;wt.Worker=class extends Worker{constructor(entry,opts){
 super(entry,opts);if(String(entry).endsWith('/scan-worker.js')){
  const threadId=this.threadId;emit({event:'scanner-created',threadId});
  this.once('exit',code=>emit({event:'scanner-exit',threadId,code}));
 }
}};
const open=fs.openSync,close=fs.closeSync,write=fs.writeFileSync;let recordFD=null;
fs.openSync=function(file,...args){const fd=open.call(this,file,...args);if(file===${JSON.stringify(log)})recordFD=fd;return fd;};
fs.closeSync=function(fd){const result=close.call(this,fd);if(fd===recordFD){recordFD=null;emit({event:'record-file-close'});}return result;};
fs.writeFileSync=function(file,...args){
 if(file===${JSON.stringify(log + '.globals.jsonl')})throw Error('authored late recorder constructor failure');
 const result=write.call(this,file,...args);if(file===${JSON.stringify(log + '.json')})emit({event:'recorder-report'});return result;
};
`);
    const env = {...process.env};
    for (const key of ['WINE_PROCESS_DESKTOP', 'WINE_PROCESS_DESKTOP_CLAIM', 'WINE_PROCESS_DESKTOP_OBSERVE'])
      delete env[key];
    const result = await require('../tools/bounded-control-driver.cjs').runControlled({
      command: process.execPath, args: ['--require=' + preload, path.join(__dirname, 'run.js'),
        '--exe=' + exe, '--no-build', '--wasm=' + path.resolve(process.env.PERF_TEST_WASM ||
          path.join(__dirname, '../build/wine-assembly.wasm')),
        '--replay-record=' + log, '--replay-window=1:2', '--screen=8x8',
        '--quiet-api', '--quiet-blocks', '--max-batches=3', '--max-seconds=20'],
      directory: path.join(root, 'logs'), timeoutMs: 30000, ackTimeoutMs: 20000,
      graceMs: 2000, maxReplyBytes: 2 * 1024 * 1024, maxLogBytes: 2 * 1024 * 1024,
      naturalExit: true, spawnOptions: {cwd: path.resolve(__dirname, '..'), env}},
    ({child}) => new Promise(resolve => child.once('close', resolve)));
    assert.equal(result.close.code, 1); assert.equal(result.close.signal, null);
    assert(result.pipes.every(pipe => pipe.eof && pipe.gzipFinished && pipe.fsynced));
    const logs = fs.readdirSync(path.join(root, 'logs')).filter(file => file.endsWith('.gz'))
      .map(file => zlib.gunzipSync(fs.readFileSync(path.join(root, 'logs', file))).toString()).join('\n');
    assert.match(logs, /Error: authored late recorder constructor failure/,
      'CLI must reach the intended construction failure, rather than an earlier error:\n' + logs);
    const rows = fs.readFileSync(events, 'utf8').trim().split('\n').map(JSON.parse);
    const created = rows.filter(row => row.event === 'scanner-created');
    const exits = rows.filter(row => row.event === 'scanner-exit');
    assert.equal(created.length, 4); assert.equal(exits.length, 4);
    assert(exits.every(row => row.code === 0 && created.some(old => old.threadId === row.threadId)));
    const lastExit = rows.findLastIndex(row => row.event === 'scanner-exit');
    const fileClose = rows.findIndex(row => row.event === 'record-file-close');
    const reportWrite = rows.findIndex(row => row.event === 'recorder-report');
    assert(lastExit < fileClose && fileClose < reportWrite,
      'ordinary CLI awaits actual scanner exits and closes output before its report');
    const report = JSON.parse(fs.readFileSync(log + '.json'));
    assert.equal(report.error, 'authored late recorder constructor failure');
    assert(report.constructionFailed && report.constructionCleanup.complete && report.outputClosed);
    assert.equal(report.scannerRows.length, 4);
    assert(report.scannerRows.every(row => row.joined && row.code === 0));
  }
  try {
    await failure('before-acquisition', opts => { opts.snapshotShadow = 'invalid'; }, 0);
    const startup = new Error('second scanner startup');
    const second = await failure('second-worker', () => {
      rejectWorker = 2; startupFailure = startup;
    }, 1);
    assert.equal(second.thrown, startup);
    const late = new Error('late scan-range option');
    const raw = await failure('late-raw', opts => {
      Object.defineProperty(opts, 'scanRanges', {get() { throw late; }});
    }, 2);
    assert.equal(raw.thrown, late);
    await failure('late-gzip', opts => {
      opts.compression = 'gzip';
      opts.boundaryGlobals = path.join(directory, 'missing-parent', 'globals.jsonl');
    }, 2);
    const secondary = new Error('output close diagnostic');
    const falsy = await failure('cleanup-secondary', opts => {
      closeFailure = secondary;
      Object.defineProperty(opts, 'scanRanges', {get() { throw false; }});
    }, 2);
    assert.equal(falsy.thrown, false);
    assert(falsy.report.constructionCleanup.errors.some(row => row.error === secondary.message));
    const scannerDiagnostic = new Error('injected scanner error event');
    const scanner = await failure('scanner-secondary', opts => {
      Object.defineProperty(opts, 'scanRanges', {get() {
        audit.at(-1).worker.emit('error', scannerDiagnostic);
        throw late;
      }});
    }, 2);
    assert.equal(scanner.thrown, late);
    assert(scanner.report.outputClosed, 'scanner cleanup error must not skip the output');
    assert(scanner.report.constructionCleanup.errors.some(row => row.resource === 'scanners'));
    const callback = await failure('callback-secondary', opts => {
      Object.defineProperty(opts, 'scanRanges', {get() { throw late; }});
    }, 2, new Error('owner callback diagnostic'));
    assert.equal(callback.thrown, late);
    assert(callback.report.constructionCleanup.errors.some(row => row.resource === 'failure owner callback'));
    assert.equal(diagnostics.length, 3, 'secondary diagnostics retained separately');

    const loggerFailure = new Error('injected diagnostic sink failure');
    const captureDiagnostics = console.error;
    console.error = () => { throw loggerFailure; };
    try {
      const logged = await failure('logger-secondary', opts => {
        Object.defineProperty(opts, 'scanRanges', {get() {
          audit.at(-1).worker.emit('error', scannerDiagnostic);
          throw late;
        }});
      }, 2);
      assert.equal(logged.thrown, late);
      assert(logged.report.outputClosed, 'broken logging must not skip the remaining output');
      assert(logged.report.constructionCleanup.errors.some(row => row.resource === 'diagnostic logger'));
    } finally { console.error = captureDiagnostics; }

    // Legacy callers need not opt in to a retained owner: throwing stays
    // synchronous, and the factory itself still refs/joins its real Workers.
    const automatic = options('legacy-no-callback'), beforeAutomatic = audit.length;
    Object.defineProperty(automatic, 'scanRanges', {get() { throw late; }});
    assert.throws(() => Recorder.create(automatic), error => error === late);
    const automaticRows = audit.slice(beforeAutomatic);
    assert.equal(automaticRows.length, 2);
    await Promise.all(automaticRows.map(row => row.join));
    await new Promise(resolve => setImmediate(resolve));
    assert(automaticRows.every(row => row.exited && row.code === 0));
    assert(descriptors.filter(row => row.file === automatic.file).every(row => row.closed));

    await productionAttachFailure();
    await ordinaryCliFailure();

    const recordings = [];
    for (const threads of [0, 2]) {
      const opts = options('normal-' + threads); opts.scanThreads = threads;
      const rec = Recorder.create(opts, () => assert.fail('successful construction has no failure owner'));
      const instance = rec.instantiate(new WebAssembly.Module(wasmBytes), {host: {memory: opts.memory}});
      rec.mark(1, 1); instance.exports.run(); rec.mark(1, 2);
      await rec.close();
      assert(!rec.report().error);
      recordings.push(fs.readFileSync(opts.file));
    }
    assert.deepEqual(recordings[0], recordings[1], 'successful serial/threaded recording bytes unchanged');
    assert(audit.every(row => row.exited), 'all actual exit events precede fixture completion');
    passed = true;
    originalError('PASS actual scanner startup failure/late failure, awaited exits, file abort, primary and secondary errors, repeated cleanup and normal bytes');
  } finally {
    clearTimeout(deadline);
    fs.openSync = open; fs.closeSync = close; wt.Worker = NativeWorker; console.error = originalError;
    await Promise.allSettled(audit.filter(row => !row.exited).map(row => row.worker.terminate()));
    if (passed) fs.rmSync(directory, {recursive: true, force: true});
    else originalError('retained failed authored construction fixture:', directory);
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
