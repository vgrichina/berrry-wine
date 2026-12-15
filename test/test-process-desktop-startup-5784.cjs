'use strict';
// Node-only desktop startup probe. External preloads are command-line inputs,
// never a tracked dependency on retained evidence. No guest or WASM allocation.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const assert = require('node:assert/strict'), crypto = require('node:crypto');
const wt = require('node:worker_threads'), Module = require('node:module');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const workers = [];
function emit(phase, fields = {}) {
  const row = {phase, pid: process.pid, threadId: wt.threadId,
    ns: process.hrtime.bigint().toString(), ...fields};
  if (process.env.STARTUP_5784_TRACE)
    fs.appendFileSync(path.join(process.env.STARTUP_5784_TRACE, `${process.pid}-${wt.threadId}.jsonl`), JSON.stringify(row) + '\n');
  return row;
}
function observe() {
  const data = wt.workerData;
  emit('bootstrap', {node: process.version, cwd: process.cwd(), execArgv: process.execArgv,
    start: fs.readFileSync('/proc/self/stat', 'utf8').split(') ')[1].split(' ')[19],
    role: data?.role ?? null, keys: Object.keys(data || {}),
    readyBytes: data?.buffer?.byteLength ?? null, endpointPath: data?.endpoint?.path ?? null});
  const load = Module._load;
  Module._load = function(name, parent, ...rest) {
    const watched = /git-view\.cjs$|executed-pins\.cjs$|cli-worker-observer\.cjs$|process-desktop(?:\.js)?$/.test(name);
    if (watched) emit('require-begin', {name, parent: parent?.filename ?? null});
    try {
      const result = load.call(this, name, parent, ...rest);
      if (watched) {
        const file = Module._resolveFilename(name, parent);
        const bytes = fs.readFileSync(file);
        emit('require-end', {name, file, bytes: bytes.length, sha256: sha(bytes)});
      }
      return result;
    } catch (error) {
      if (watched) emit('require-error', {name, code: error.code, stack: error.stack});
      throw error;
    }
  };
  const exec = require('node:child_process'), execFileSync = exec.execFileSync;
  exec.execFileSync = function(file, args, options) {
    const watched = file === 'git' && args?.[0] === 'cat-file';
    if (watched) emit('git-batch-begin', {inputBytes: Buffer.byteLength(options.input)});
    try {
      const result = execFileSync.apply(this, arguments);
      if (watched) emit('git-batch-end', {outputBytes: result.length});
      return result;
    } catch (error) {
      if (watched) emit('git-batch-error', {code: error.code, message: error.message});
      throw error;
    }
  };
  const Original = wt.Worker;
  wt.Worker = class extends Original {
    constructor(file, options) {
      // Controlled missing-entry negative validates actual error delivery.
      const negative = process.env.STARTUP_5784_NEGATIVE === '1' && options?.workerData?.role === 'desktop-authority';
      super(negative ? path.join(os.tmpdir(), `missing-desktop-5784-${process.pid}.cjs`) : file, options);
      const row = {worker: this, id: this.threadId, role: options?.workerData?.role,
        directory: options?.workerData?.endpoint && path.dirname(options.workerData.endpoint.path), exited: false, joins: []};
      workers.push(row);
      row.exit = new Promise(resolve => this.once('exit', code => {
        row.exited = true; row.code = code; emit('worker-exit', {id: row.id, role: row.role, code}); resolve();
      }));
      this.on('error', error => { row.error = {code: error.code, message: error.message}; emit('worker-error', {id: row.id, ...row.error}); });
      emit('worker-created', {id: row.id, role: row.role, file: String(file), negative,
        dataKeys: Object.keys(options?.workerData || {}), readyBytes: options?.workerData?.buffer?.byteLength ?? null});
    }
    terminate() {
      const row = workers.find(row => row.worker === this);
      emit('terminate-called', {id: row?.id});
      const joined = super.terminate().then(code => { row?.joins.push(code); emit('terminate-joined', {id: row?.id, code: code ?? null}); return code; });
      if (row) row.lastJoin = joined;
      return joined;
    }
  };
  process.on('uncaughtExceptionMonitor', error => emit('uncaught', {code: error.code, stack: error.stack}));
  process.on('exit', code => emit('process-exit', {code}));
}
async function child() {
  let owner, related, failure;
  const closes = [];
  const observation = process.env.STARTUP_5784_DESKTOP_TRACE;
  try {
    const {ProcessDesktop} = require('../lib/process-desktop');
    const close = ProcessDesktop.prototype.close;
    ProcessDesktop.prototype.close = function(...args) {
      const promise = close.apply(this, args); closes.push(promise); return promise;
    };
    emit('constructor-begin');
    owner = new ProcessDesktop({endpoint: null, observeDirectory: observation || null});
    emit('constructor-ready', {processId: owner.processId});
    assert.deepEqual(owner.call({op: 'snapshot'}).rows, []);
    related = new ProcessDesktop({endpoint: owner.endpoint, observeDirectory: observation || null});
    assert.notEqual(related.processId, owner.processId);
    const state = owner.call({op: 'snapshot-all'});
    assert.equal(state.sessions.length, 2);
    assert.equal(workers.filter(w => w.role === 'desktop-authority').length, 1);
    assert.equal(owner.call({op: 'foreground-query'}), 0);
    emit('namespace-ready', {sessions: state.sessions.length, authorities: 1});
  } catch (error) {
    failure = {code: error.code, stack: error.stack};
    emit('constructor-error', {...failure, deliveredErrors: workers.filter(w => w.error).length});
  } finally {
    await related?.close(); await owner?.close();
    // Constructor failure starts its own close. Join actual exits before any
    // test rescue; the finite outer native epoch is the independent backstop.
    await Promise.all(workers.map(w => w.exit));
    await Promise.all(workers.map(w => w.lastJoin));
    await Promise.all(closes);
    for (const row of workers) {
      assert(row.exited); assert(row.joins.length > 0);
      assert(!fs.existsSync(row.directory), 'production close removes owned socket directory');
    }
    emit('closed', {failure, workers: workers.map(w => ({id: w.id, role: w.role, code: w.code, error: w.error ?? null, joins: w.joins}))});
  }
  if (process.env.STARTUP_5784_NEGATIVE === '1') {
    assert.equal(failure?.code, 'ETIMEDOUT');
    assert.equal(workers[0].error?.code, 'MODULE_NOT_FOUND');
    console.log('PASS controlled missing entry; synchronous timeout and later actual cause retained');
  } else {
    if (failure) throw Object.assign(Error(failure.stack), {code: failure.code});
    console.log('PASS ordinary desktop readiness, related namespace, service, closure');
  }
}
module.exports = {child};
if (require.main !== module) observe();
else if (process.argv[2] === 'child') child().catch(error => { console.error(error); process.exitCode = 1; });
else (async () => {
  const {runOwnedCommand} = require('../tools/native-owned-command.cjs');
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'desktop-startup-5784-'));
  try {
    for (const negative of [false, true]) {
      const area = path.join(directory, negative ? 'negative' : 'ordinary'); fs.mkdirSync(area);
      const trace = path.join(area, 'trace'); fs.mkdirSync(trace);
      const now = Date.now() / 1000;
      const receipt = await runOwnedCommand({directory: area,
        command: [process.execPath, '--require', __filename, '-e',
          `require(${JSON.stringify(__filename)}).child().catch(e=>{console.error(e);process.exitCode=1;})`],
        outputs: {stdout: 'stdout.log', stderr: 'stderr.log', sourcePins: 'pins.json', receipt: 'terminal.json'},
        sources: [__filename, require.resolve('../lib/process-desktop')],
        options: {deadline: now + 20, cleanup_deadline: now + 25,
          env: {...process.env, STARTUP_5784_TRACE: trace, STARTUP_5784_NEGATIVE: negative ? '1' : '0'}}});
      assert.equal(receipt.native.exit, 0); assert.equal(receipt.native.leaked, false);
      assert(receipt.join.closed && receipt.join.stdoutEOF && receipt.join.stderrEOF);
      assert(receipt.native.targetScope.rootStartToken);
      console.log(`PASS ${negative ? 'controlled-negative' : 'ordinary'} actual PID/start, exit, both EOF, native wait`);
    }
    // Independent small inventory controls: existing Git object only, no repo
    // clone, mutable-source execution, retained run, or bulk source copy.
    const cp = require('node:child_process'), root = path.resolve(__dirname, '..');
    const commit = cp.execFileSync('git', ['rev-parse', 'HEAD'], {cwd: root, encoding: 'utf8'}).trim();
    const source = cp.execFileSync('git', ['show', commit + ':lib/process-desktop.js'], {cwd: root});
    const config = {root, commit, files: [{path: 'lib/process-desktop.js', sha256: sha(source)}]};
    const helper = require.resolve('../tools/worker-git-inventory.cjs');
    const {readPinnedGitBatch} = require(helper), packed = readPinnedGitBatch(config);
    assert.throws(() => readPinnedGitBatch({...config, files: [...config.files, ...config.files]}), /invalid Git inventory entry/);
    assert.throws(() => readPinnedGitBatch({...config, files: [{path: '../escape', sha256: sha(source)}]}), /invalid Git inventory entry/);
    async function inherited(input, expected) {
      const body = `const {workerData,parentPort}=require('node:worker_threads');
        require('node:child_process').execFileSync=()=>{throw Error('Worker must not invoke Git');};
        try { const bytes=require(workerData.helper).readPinnedGitBatch(workerData.config);
          parentPort.postMessage({bytes:bytes.length});
        } catch(e) {parentPort.postMessage({error:e.message});}`;
      const worker = new wt.Worker(body, {eval: true, workerData: {helper, config: input}});
      const exit = new Promise((resolve, reject) => {worker.once('exit', resolve); worker.once('error', reject);});
      const message = new Promise((resolve, reject) => {
        worker.once('message', resolve); worker.once('error', reject);
        worker.once('exit', () => reject(Error('inventory Worker exited before its result')));
      });
      const timer = setTimeout(() => { void worker.terminate(); }, 5000);
      try {
        const row = await message;
        if (typeof expected === 'number') assert.equal(row.bytes, expected);
        else assert.match(row.error, expected);
        assert.equal(await exit, 0); await worker.terminate();
      } finally {clearTimeout(timer); await worker.terminate();}
    }
    await inherited(config, packed.length);
    await inherited({...config, commit: '0'.repeat(40)}, /missing inherited Git inventory/);
    const offset = packed.indexOf(10) + 1, original = packed[offset]; packed[offset] ^= 1;
    try { await inherited(config, /Git inventory pin mismatch/); }
    finally {packed[offset] = original;}
    console.log('PASS checked inherited inventory; no Worker Git; absent/corrupt inventory and invalid paths fail closed');
  } finally { fs.rmSync(directory, {recursive: true, force: true}); }
})().catch(error => { console.error(error); process.exitCode = 1; });
