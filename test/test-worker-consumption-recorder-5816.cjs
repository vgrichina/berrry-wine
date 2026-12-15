'use strict';
// Authored Node-only exact preload stack. No retained runs, guest, PE or WASM.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const assert = require('node:assert/strict'), crypto = require('node:crypto');
const cp = require('node:child_process'), wt = require('node:worker_threads');
const root = path.resolve(__dirname, '..');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const helper = path.join(root, 'tools/worker-consumption-recorder.cjs');
const startup = path.join(__dirname, 'test-process-desktop-startup-5784.cjs');
const observer = path.join(__dirname, 'helpers/cli-worker-observer.cjs');

function pins(configFile) {
  const c = JSON.parse(fs.readFileSync(configFile));
  const api = require(c.helper), key = 'recorder-5816:' + c.ledgers;
  if (wt.isMainThread) wt.setEnvironmentData(key, api.createScope({directory: c.ledgers, scope: c.scope}));
  // Isolated authored copy of the archived exit-only PID/wx bug. The fixed
  // and identity-reverted cases below use the maintained recorder unchanged.
  const legacyRows = [];
  const rec = c.mode === 'legacy-pid-only' ? {
    record: row => legacyRows.push(row), fail() {},
    finish: code => fs.writeFileSync(path.join(c.ledgers, 'harness-consumed-' + process.pid + '.json'),
      JSON.stringify({pid: process.pid, threadId: wt.threadId, code, consumed: legacyRows}), {flag: 'wx'}),
  } : api.reserveRecorder({directory: c.ledgers, scope: c.scope, processToken: wt.getEnvironmentData(key)});
  let terminal = false;
  function finish(code, phase = 'exit') { if (!terminal) {terminal = true; return rec.finish(code, phase);} }
  const seen = new Map();
  function consumed(file, bytes, role) {
    const key = role + ':' + file, digest = sha(bytes);
    if (seen.has(key)) { assert.equal(seen.get(key), digest); return; }
    rec.record({path: file, bytes: bytes.length, sha256: digest, role}); seen.set(key, digest);
  }
  process.on('uncaughtExceptionMonitor', e => rec.fail(e));
  process.once('exit', code => finish(code));
  const Module = require('node:module');
  const expected = new Map(c.pins.map(f => [f.path, f.sha256]));
  for (const f of c.pins) {
    const bytes = fs.readFileSync(f.path); assert.equal(sha(bytes), f.sha256, 'preload pin');
    consumed(f.path, bytes, 'preload-pin');
  }
  for (const ext of ['.js', '.cjs']) {
    const previous = Module._extensions[ext] || Module._extensions['.js'];
    Module._extensions[ext] = (mod, file) => {
      if (!expected.has(file)) return previous(mod, file);
      const bytes = fs.readFileSync(file); assert.equal(sha(bytes), expected.get(file), 'executed harness pin');
      consumed(file, bytes, 'harness-compile'); mod._compile(bytes.toString(), file);
    };
  }
  return {c, rec, consumed, finish};
}
function view(configFile) {
  const c = JSON.parse(fs.readFileSync(configFile));
  const {consumed, finish} = require(c.executed);
  const stream = require(c.inventoryHelper).readPinnedGitBatch(c.git);
  consumed('git-inventory:' + c.git.commit, stream, 'checked-shared-inventory');
  const map = new Map(); let at = 0;
  for (const f of c.git.files) {
    const end = stream.indexOf(10, at), length = Number(stream.subarray(at, end).toString().split(' ')[2]);
    map.set(path.join(c.git.root, f.path), Buffer.from(stream.subarray(end + 1, end + 1 + length))); at = end + length + 2;
  }
  const raw = fs.readFileSync, Module = require('node:module');
  const get = file => typeof file === 'string' ? map.get(path.resolve(file)) : null;
  fs.readFileSync = function(file, opts) {
    const b = get(file);
    if (!b) return raw.apply(this, arguments);
    consumed(path.resolve(file), b, 'git-read');
    const encoding = typeof opts === 'string' ? opts : opts?.encoding;
    return encoding ? b.toString(encoding) : Buffer.from(b);
  };
  for (const ext of ['.js', '.cjs', '.json']) {
    const previous = Module._extensions[ext] || Module._extensions['.js'];
    Module._extensions[ext] = (mod, file) => {
      const b = get(file); if (!b) return previous(mod, file);
      consumed(file, b, 'git-compile');
      if (ext === '.json') mod.exports = JSON.parse(b.toString());
      else mod._compile(b.toString(), file);
      // Forced terminate does not run process exit hooks. The caller closes
      // the bounded loading evidence before service readiness/termination;
      // independent actual Worker exit/terminate joins remain mandatory.
      if (c.mode !== 'legacy-pid-only' && !wt.isMainThread && file === path.join(root, 'lib/process-desktop.js'))
        queueMicrotask(() => finish(0, 'consumption-complete'));
    };
  }
}
async function entry(configFile) {
  const c = JSON.parse(fs.readFileSync(configFile));
  await require(startup).child();
  const identity = sha(JSON.stringify({root: c.git.root, commit: c.git.commit, files: c.git.files.map(f => [f.path, f.sha256])}));
  const key = 'wine-checked-git-inventory-v1:' + identity, canonical = wt.getEnvironmentData(key);
  assert(canonical); const negatives = [];
  for (const mode of ['missing', 'mismatched-length']) {
    const sentinel = path.join(c.area, mode + '-entry');
    wt.setEnvironmentData(key, mode === 'missing' ? undefined : {identity, buffer: canonical.buffer.slice(0, -1)});
    const worker = new wt.Worker(`require('node:fs').writeFileSync(${JSON.stringify(sentinel)},'entered',{flag:'wx'})`, {eval: true});
    let error = null;
    const exit = await new Promise(resolve => {
      worker.once('error', e => { error = {message: e.message, code: e.code ?? null}; });
      worker.once('exit', resolve);
    });
    const joined = await worker.terminate(); wt.setEnvironmentData(key, canonical);
    assert(error); assert.match(error.message, mode === 'missing' ? /missing inherited Git inventory/ : /Git inventory pin mismatch/);
    assert.equal(exit, 1); assert(!fs.existsSync(sentinel));
    negatives.push({mode, error, exit, terminateJoined: true, joined: joined ?? null});
  }
  fs.writeFileSync(path.join(c.area, 'entry-terminal.json'), JSON.stringify({negatives}) + '\n', {flag: 'wx'});
  if (c.mode === 'fixed') {
    require(c.executed).finish(0, 'consumption-complete');
    const claims = fs.readdirSync(c.ledgers).filter(n => n.endsWith('.claim.json'));
    const independent = claims.map(name => {const ledger = path.join(c.ledgers, name.replace(/\.claim\.json$/, '.ledger.json'));
      return {name, claimSHA256: sha(fs.readFileSync(path.join(c.ledgers, name))), ledgerSHA256: sha(fs.readFileSync(ledger)), inode: fs.statSync(ledger).ino};});
    fs.writeFileSync(path.join(c.area, 'independent-hashes.json'), JSON.stringify(independent), {flag: 'wx'});
    const token = JSON.parse(fs.readFileSync(path.join(c.ledgers, 'scope.json'))).processToken;
    const verified = verify(c.area, c.scope, token);
    fs.writeFileSync(path.join(c.area, 'gate-verified-before-exit.json'), JSON.stringify(verified), {flag: 'wx'});
  }
}
function verify(area, expectedScope, token) {
  const directory = path.join(area, 'ledgers');
  const scope = JSON.parse(fs.readFileSync(path.join(directory, 'scope.json')));
  assert.equal(scope.scope, expectedScope, 'scope mismatch'); assert.equal(scope.processToken, token, 'token mismatch');
  const claims = fs.readdirSync(directory).filter(n => n.endsWith('.claim.json'));
  assert.equal(claims.length, 6, 'parent plus five actual Workers');
  const identities = new Set(), inodes = new Set(), hashes = [];
  const c = JSON.parse(fs.readFileSync(path.join(area, 'config.json')));
  const allowed = new Map([...c.pins, ...c.git.files.map(f => ({...f, path: path.join(root, f.path)}))].map(f => [f.path, f.sha256]));
  let inventoryPin = null;
  const expected = JSON.parse(fs.readFileSync(path.join(area, 'independent-hashes.json')));
  assert.equal(expected.length, 6);
  for (const name of claims) {
    const claimFile = path.join(directory, name), ledgerFile = claimFile.replace(/\.claim\.json$/, '.ledger.json');
    const claimBytes = fs.readFileSync(claimFile), bytes = fs.readFileSync(ledgerFile);
    assert(bytes.length > 0, 'missing terminal');
    const claim = JSON.parse(claimBytes), ledger = JSON.parse(bytes);
    assert.deepEqual(claim, ledger.identity); assert.equal(claim.scope, scope.scope);
    assert.equal(claim.pid, scope.pid); assert.equal(claim.start, scope.start); assert.equal(claim.processToken, token);
    assert(!identities.has(claim.threadId)); identities.add(claim.threadId);
    assert(ledger.terminal && Number.isInteger(ledger.terminal.code), 'missing terminal');
    const pin = expected.find(p => p.name === name); assert(pin);
    assert.equal(sha(claimBytes), pin.claimSHA256, 'modified claim');
    assert.equal(sha(bytes), pin.ledgerSHA256, 'modified ledger');
    assert.equal(fs.statSync(ledgerFile).ino, pin.inode, 'replaced ledger inode');
    assert(!inodes.has(pin.inode), 'parent/Worker ledger overlap'); inodes.add(pin.inode);
    assert(ledger.consumed.length > 0);
    for (const row of ledger.consumed) {
      if (row.role === 'checked-shared-inventory') {
        inventoryPin ??= {bytes: row.bytes, sha256: row.sha256};
        assert.deepEqual({bytes: row.bytes, sha256: row.sha256}, inventoryPin);
      } else assert.equal(row.sha256, allowed.get(row.path), 'consumed source must match independent admitted pin');
    }
    if (ledger.terminal.phase === 'consumption-complete' && claim.threadId !== 0)
      assert(ledger.consumed.some(r => r.role === 'git-compile' && r.path === path.join(root, 'lib/process-desktop.js')));
    hashes.push({name, claimSHA256: sha(claimBytes), ledgerSHA256: sha(bytes), threadId: claim.threadId,
      code: ledger.terminal.code, failure: ledger.failure});
  }
  assert(identities.has(0));
  const traces = fs.readdirSync(path.join(area, 'trace')).flatMap(n => fs.readFileSync(path.join(area, 'trace', n), 'utf8').trim().split('\n').map(JSON.parse));
  assert.deepEqual(traces.find(r => r.phase === 'bootstrap' && r.threadId === 0).execArgv,
    ['--require', startup, '--require', c.executed, '--require', path.join(area, 'git-view.cjs'), '--require', observer]);
  assert.equal(traces.filter(r => r.phase === 'git-batch-begin' && r.threadId === 0).length, 1);
  assert.equal(traces.filter(r => r.phase === 'git-batch-begin' && r.threadId !== 0).length, 0);
  assert.equal(traces.filter(r => r.phase === 'namespace-ready').length, 1);
  const closed = traces.find(r => r.phase === 'closed');
  assert.equal(closed.workers.length, 3); assert(closed.workers.every(w => w.joins.length && w.code !== null && !w.error));
  const workers = fs.readdirSync(path.join(area, 'workers')).flatMap(n => fs.readFileSync(path.join(area, 'workers', n), 'utf8').trim().split('\n').map(JSON.parse));
  const created = workers.filter(r => r.type === 'worker-created'); assert.equal(created.length, 5);
  for (const row of created) {
    assert(workers.some(r => r.type === 'worker-exit' && r.id === row.id));
    assert(workers.some(r => r.type === 'terminate-joined' && r.id === row.id));
    assert(identities.has(row.id));
  }
  const terminal = JSON.parse(fs.readFileSync(path.join(area, 'entry-terminal.json')));
  assert.equal(terminal.negatives.length, 2); assert(terminal.negatives.every(r => r.exit === 1 && r.terminateJoined));
  assert.equal(hashes.filter(r => r.failure).length, 2, 'negative Workers retain first failure');
  assert(hashes.filter(r => r.failure).every(r => r.code === 1));
  assert.equal(hashes.find(r => r.threadId === 0).code, 0);
  return {hashes, workers: created.length, parentGitBatches: 1, workerGitBatches: 0, closed, negatives: terminal.negatives};
}
async function main() {
  const keep = process.env.RECORDER_5816_EVIDENCE;
  const directory = keep ? path.resolve(keep) : fs.mkdtempSync(path.join(os.tmpdir(), 'recorder-5816-'));
  if (keep) fs.mkdirSync(directory, {recursive: true});
  const {runOwnedCommand} = require('../tools/native-owned-command.cjs');
  const commit = cp.execFileSync('git', ['rev-parse', 'HEAD'], {cwd: root, encoding: 'utf8'}).trim();
  const listing = cp.execFileSync('git', ['ls-tree', '-r', '--name-only', commit, '--', 'lib'], {cwd: root, encoding: 'utf8'}).trim().split('\n').filter(f => /\.(js|json|cjs)$/.test(f));
  const files = listing.map(file => ({path: file, sha256: sha(cp.execFileSync('git', ['show', commit + ':' + file], {cwd: root, maxBuffer: 8e6}))}));
  const git = {root, commit, files};
  const results = [];
  try {
    for (const mode of ['legacy-pid-only', 'fixed', 'identity-reversion']) {
      const area = path.join(directory, mode); fs.mkdirSync(area);
      for (const name of ['ledgers', 'trace', 'desktop', 'workers']) fs.mkdirSync(path.join(area, name));
      let recorder = helper;
      if (mode === 'identity-reversion') {
        recorder = path.join(area, 'identity-reverted.cjs');
        const source = fs.readFileSync(helper, 'utf8');
        const original = 'const stem = `${actual.pid}-${actual.start}-${processToken}-${wt.threadId}-${incarnation}`;';
        assert.equal(source.split(original).length, 2);
        // ONLY the recorder path identity hunk changes, SAME stack/fixture.
        fs.writeFileSync(recorder, source.replace(original, 'const stem = `${actual.pid}`;'), {flag: 'wx'});
      }
      const executed = path.join(area, 'executed-pins.cjs'), gitView = path.join(area, 'git-view.cjs');
      const configFile = path.join(area, 'config.json'), entryFile = path.join(area, 'entry.cjs');
      fs.writeFileSync(executed, `module.exports=require(${JSON.stringify(__filename)}).pins(${JSON.stringify(configFile)});\n`, {flag: 'wx'});
      fs.writeFileSync(gitView, `require(${JSON.stringify(__filename)}).view(${JSON.stringify(configFile)});\n`, {flag: 'wx'});
      fs.writeFileSync(entryFile, `require(${JSON.stringify(__filename)}).entry(${JSON.stringify(configFile)}).catch(e=>{console.error(e);process.exitCode=1;});\n`, {flag: 'wx'});
      // Scope creation occurs INSIDE the actual supervised process, not here.
      const config = {mode, area, ledgers: path.join(area, 'ledgers'), scope: 'authored-5816', helper: recorder, executed,
        inventoryHelper: require.resolve('../tools/worker-git-inventory.cjs'), git,
        pins: [__filename, recorder, startup, observer, executed, gitView, entryFile].map(file => {const b = fs.readFileSync(file); return {path: file, bytes: b.length, sha256: sha(b)};})};
      fs.writeFileSync(configFile, JSON.stringify(config), {flag: 'wx'});
      const stack = ['--require', startup, '--require', executed, '--require', gitView, '--require', observer];
      const env = {...process.env, STARTUP_5784_TRACE: path.join(area, 'trace'), STARTUP_5784_DESKTOP_TRACE: path.join(area, 'desktop'),
        STARTUP_5784_NEGATIVE: '0', CLI_WORKER_RECEIPTS: path.join(area, 'workers')};
      delete env.NODE_OPTIONS; delete env.WINE_PROCESS_DESKTOP;
      const now = Date.now() / 1000;
      const receipt = await runOwnedCommand({directory: area, command: [process.execPath, ...stack, entryFile],
        outputs: {stdout: 'stdout.log', stderr: 'stderr.log', sourcePins: 'pins.json', receipt: 'terminal.json'},
        sources: [__filename, helper, startup, observer, executed, gitView, entryFile, config.inventoryHelper],
        options: {cwd: root, env, deadline: now + 40, cleanup_deadline: now + 55, disk: {path: '/home', minFreeBytes: 1600000000}}});
      assert.equal(receipt.native.leaked, false); assert(receipt.join.closed && receipt.join.stdoutEOF && receipt.join.stderrEOF);
      assert(receipt.native.targetScope.rootStartToken);
      if (mode !== 'fixed') {
        assert.notEqual(receipt.native.exit, 0);
        const trace = fs.readdirSync(path.join(area, 'trace')).flatMap(n => fs.readFileSync(path.join(area, 'trace', n), 'utf8').trim().split('\n').map(JSON.parse));
        if (mode === 'legacy-pid-only') {
          assert.match(fs.readFileSync(path.join(area, 'stderr.log'), 'utf8'), /EEXIST/);
          const entryTerminal = JSON.parse(fs.readFileSync(path.join(area, 'entry-terminal.json')));
          assert.equal(entryTerminal.negatives.length, 2);
          const old = JSON.parse(fs.readFileSync(path.join(config.ledgers, 'harness-consumed-' + receipt.native.pid + '.json')));
          assert(old.threadId > 0, 'negative Worker claimed the PID-only path before parent exit');
          assert.equal(old.pid, receipt.native.pid);
        } else assert(trace.some(r => r.phase === 'worker-error' && r.code === 'EEXIST'), 'actual Worker collision must be retained');
        results.push({mode, expectedFailure: 'EEXIST', receipt}); continue;
      }
      assert.equal(receipt.native.exit, 0, fs.readFileSync(path.join(area, 'stderr.log'), 'utf8'));
      const claims = fs.readdirSync(config.ledgers).filter(n => n.endsWith('.claim.json'));
      assert(fs.existsSync(path.join(area, 'gate-verified-before-exit.json')));
      const token = JSON.parse(fs.readFileSync(path.join(config.ledgers, 'scope.json'))).processToken;
      const verified = verify(area, config.scope, token);
      assert.throws(() => verify(area, 'wrong-scope', token), /scope mismatch/);
      // Alter only authored disposable copies: retained good ledgers untouched.
      const control = path.join(directory, 'modified-control'); fs.mkdirSync(control);
      fs.cpSync(config.ledgers, path.join(control, 'ledgers'), {recursive: true});
      fs.copyFileSync(path.join(area, 'independent-hashes.json'), path.join(control, 'independent-hashes.json'));
      fs.copyFileSync(configFile, path.join(control, 'config.json'));
      const target = path.join(control, 'ledgers', claims[0].replace(/\.claim\.json$/, '.ledger.json'));
      fs.chmodSync(target, 0o600); const good = fs.readFileSync(target), obj = JSON.parse(good);
      obj.consumed[0].sha256 = '0'.repeat(64); fs.writeFileSync(target, JSON.stringify(obj));
      assert.throws(() => verify(control, config.scope, token), /modified ledger/);
      delete obj.terminal; fs.writeFileSync(target, JSON.stringify(obj));
      assert.throws(() => verify(control, config.scope, token), /missing terminal/);
      results.push({mode, receipt, verified, controls: ['wrong-scope', 'modified-ledger', 'missing-terminal']});
    }
    // Same-isolate duplicate, stale token, bad schema and FIRST failure controls
    // run in this real parent and retain original ledger bytes/inode.
    const controls = path.join(directory, 'api-controls'); fs.mkdirSync(controls);
    const api = require(helper), token = api.createScope({directory: controls, scope: 'api-5816'});
    const options = {directory: controls, scope: 'api-5816', processToken: token};
    const recorder = api.reserveRecorder(options);
    const claimBytes = fs.readFileSync(recorder.claimPath), claimInode = fs.statSync(recorder.claimPath).ino;
    assert.throws(() => api.reserveRecorder(options), {code: 'EEXIST'});
    assert.throws(() => api.reserveRecorder({...options, scope: 'wrong'}), /mismatch/);
    assert.throws(() => api.reserveRecorder({...options, processToken: crypto.randomUUID()}), /mismatch/);
    assert.throws(() => api.createScope({directory: controls, scope: 'api-5816'}), {code: 'EEXIST'});
    recorder.fail(Object.assign(Error('FIRST authored failure'), {code: 'EFIRST'}));
    assert.throws(() => recorder.record({graph: 'forbidden'}), /bounded/);
    const result = recorder.finish(1), before = fs.readFileSync(result.ledgerPath), inode = fs.statSync(result.ledgerPath).ino;
    assert.throws(() => recorder.finish(0), /terminal/);
    assert.throws(() => api.reserveRecorder(options), {code: 'EEXIST'});
    assert.deepEqual(fs.readFileSync(result.ledgerPath), before); assert.equal(fs.statSync(result.ledgerPath).ino, inode);
    assert.equal(JSON.parse(before).failure.message, 'FIRST authored failure');
    assert.deepEqual(fs.readFileSync(recorder.claimPath), claimBytes); assert.equal(fs.statSync(recorder.claimPath).ino, claimInode);
    const lifecycleControls = [];
    for (const mode of ['stale-process', 'missing-terminal']) {
      const area = path.join(directory, mode); fs.mkdirSync(area);
      const ledgers = path.join(area, 'ledgers'); fs.mkdirSync(ledgers);
      const body = mode === 'stale-process'
        ? `const a=require(${JSON.stringify(helper)});require('node:assert/strict').throws(()=>a.reserveRecorder(${JSON.stringify(options)}),/incarnation mismatch/);`
        : `const a=require(${JSON.stringify(helper)}),fs=require('node:fs');const directory=${JSON.stringify(ledgers)},scope='incomplete-5816';
const token=a.createScope({directory,scope});a.reserveRecorder({directory,scope,processToken:token}).record({path:${JSON.stringify(helper)},bytes:1,sha256:'${'a'.repeat(64)}',role:'authored-control'});`;
      const now = Date.now() / 1000;
      const receipt = await runOwnedCommand({directory: area, command: [process.execPath, '-e', body],
        outputs: {stdout: 'stdout.log', stderr: 'stderr.log', sourcePins: 'pins.json', receipt: 'terminal.json'}, sources: [__filename, helper],
        options: {cwd: root, deadline: now + 5, cleanup_deadline: now + 8, disk: {path: '/home', minFreeBytes: 1600000000}}});
      assert.equal(receipt.native.exit, 0); assert.equal(receipt.native.leaked, false);
      assert(receipt.join.closed && receipt.join.stdoutEOF && receipt.join.stderrEOF);
      if (mode === 'stale-process') {
        assert.deepEqual(fs.readFileSync(recorder.claimPath), claimBytes);
        assert.deepEqual(fs.readFileSync(result.ledgerPath), before);
      } else {
        const name = fs.readdirSync(ledgers).find(n => n.endsWith('.ledger.json')); assert(name);
        const bytes = fs.readFileSync(path.join(ledgers, name));
        assert.throws(() => {assert(bytes.length > 0, 'missing terminal'); JSON.parse(bytes);}, /missing terminal/);
      }
      lifecycleControls.push({mode, receipt});
    }
    const summary = {pass: true, node: process.version, commit, results,
      apiControls: ['duplicate-identity', 'wrong-scope', 'stale-process-token', 'spent-scope', 'bounded-schema', 'FIRST-failure', 'immutable-terminal'], lifecycleControls, originalRuntime: false};
    fs.writeFileSync(path.join(directory, 'test-summary.json'), JSON.stringify(summary, null, 2) + '\n', {flag: 'wx'});
    console.log('PASS per-isolate recorder: exact stack, 5 actual Worker exits/terminate joins, 6 independent ledgers; PID-only SAME fixture EEXIST; causal and API controls');
  } finally { if (!keep) fs.rmSync(directory, {recursive: true, force: true}); }
}
module.exports = {pins, view, entry};
if (require.main === module) main().catch(e => {console.error(e); process.exitCode = 1;});
