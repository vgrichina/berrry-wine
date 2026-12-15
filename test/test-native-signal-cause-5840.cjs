'use strict';
// One finite Node-only nested launch. The optional control is an attributed
// self-SIGTERM at 170 s, never evidence of a historical sender. No guest code.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const wt = require('node:worker_threads');
const root = path.resolve(__dirname, '..');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const save = (file, value) => fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n', {flag: 'wx'});
function identity(pid) {
  try {
    const text = fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
    const f = text.slice(text.lastIndexOf(') ') + 2).split(' ');
    return {pid, start: f[19], ppid: Number(f[1]), pgid: Number(f[2]), sid: Number(f[3]), state: f[0]};
  } catch (e) { return {pid, unavailable: e.code}; }
}
function lineage() {
  const rows = [];
  for (let pid = process.pid, n = 0; pid > 0 && n < 8; n++) {
    const row = identity(pid); rows.push(row);
    if (!row.ppid || row.ppid === pid) break;
    pid = row.ppid;
  }
  return rows;
}
function observe(directory, role, cleanup) {
  const initial = lineage(); save(path.join(directory, role + '-lineage.json'), initial);
  const file = path.join(directory, role + '-liveness.jsonl');
  const fd = fs.openSync(file, 'wx', 0o600);
  let samples = 0;
  const sample = () => {
    if (++samples > 125 || Date.now() >= cleanup * 1000) return;
    fs.writeSync(fd, JSON.stringify({at: new Date().toISOString(), rows: initial.map(r => {
      const actual = identity(r.pid);
      return {...actual, expectedStart: r.start, sameIdentity: actual.start === r.start};
    })}) + '\n');
  };
  sample(); const timer = setInterval(sample, 2000);
  return () => { clearInterval(timer); fs.fsyncSync(fd); fs.closeSync(fd); };
}
function consumption(directory, config, token) {
  const inv = require('../tools/worker-git-inventory.cjs');
  const rec = require('../tools/worker-consumption-recorder.cjs');
  token ??= rec.createScope({directory, scope: 'signal5840'});
  const ledger = rec.reserveRecorder({directory, scope: 'signal5840', processToken: token});
  const packed = inv.readPinnedGitBatch(config);
  ledger.record({path: config.commit, role: 'checked-shared-inventory', bytes: packed.length, sha256: sha(packed)});
  return {token, ledger, inventory: {pid: process.pid, threadId: wt.threadId, bytes: packed.length,
    sha256: sha(packed), gitBatchOwner: wt.isMainThread}};
}
async function worker() {
  const {directory, config, token} = wt.workerData;
  const c = consumption(directory, config, token);
  save(path.join(directory, 'worker-inventory.json'), c.inventory);
  save(path.join(directory, 'worker-ledger-terminal.json'), c.ledger.finish(0, 'consumption-complete'));
  wt.parentPort.postMessage('ready');
  setInterval(() => {}, 1000);
}
async function leaf(directory, plan) {
  const closeObserver = observe(directory, 'leaf', plan.cleanup);
  const ledgers = path.join(directory, 'ledgers'); fs.mkdirSync(ledgers);
  const c = consumption(ledgers, plan.inventory);
  save(path.join(ledgers, 'parent-inventory.json'), c.inventory);
  let readyResolve; const ready = new Promise(resolve => { readyResolve = resolve; });
  const w = new wt.Worker(__filename, {workerData: {directory: ledgers, config: plan.inventory, token: c.token}});
  let actualExit = null;
  const exited = new Promise(resolve => w.once('exit', code => { actualExit = code; resolve(code); }));
  w.on('message', value => { if (value === 'ready') readyResolve(); });
  let stopping = null;
  const onSignal = signal => {
    if (stopping) return;
    stopping = (async () => {
      save(path.join(directory, 'leaf-incoming.json'), {at: new Date().toISOString(), signal,
        receiver: identity(process.pid), siginfo: null, sender: 'UNKNOWN'});
      clearTimeout(natural);
      const joined = await w.terminate(); await exited;
      save(path.join(directory, 'worker-join.json'), {actualExit, terminateJoined: joined});
      save(path.join(ledgers, 'parent-ledger-terminal.json'), c.ledger.finish(0));
      closeObserver();
      for (const s of signals) process.removeListener(s, onSignal);
      console.log('leaf actual Worker exit and terminate join complete');
    })().catch(e => { console.error(e); process.exitCode = 1; });
  };
  const signals = ['SIGTERM', 'SIGINT', 'SIGHUP'];
  for (const s of signals) process.on(s, onSignal);
  // This fallback is subordinate to the native primary, never an extension.
  const natural = setTimeout(() => onSignal('authored-fallback'), Math.max(0, plan.deadline * 1000 - Date.now() - 1000));
  await ready;
  save(path.join(directory, 'leaf-ready.json'), {at: new Date().toISOString(), identity: identity(process.pid)});
  console.log('leaf ready');
}
async function launch(directory, plan, role) {
  const {runOwnedCommand} = require('../tools/native-owned-command.cjs');
  const closeObserver = observe(directory, role, plan.cleanup);
  const scope = path.join(directory, role); fs.mkdirSync(scope);
  const next = role === 'outer' ? 'nested' : 'leaf';
  const command = [process.execPath, __filename, directory, next];
  let control;
  if (role === 'outer') {
    const owner = identity(process.pid);
    control = setTimeout(() => {
      const actual = identity(process.pid);
      if (actual.start !== owner.start) throw Error('control identity mismatch');
      const receipt = {label: 'EXPLICIT_OWNED_PARENT_SIGTERM_CONTROL_NOT_HISTORICAL_REPRODUCTION',
        at: new Date().toISOString(), site: 'test-native-signal-cause-5840.cjs:ownedParentControl',
        caller: actual, target: owner, signal: 'SIGTERM', delivery: 'unverified'};
      save(path.join(directory, 'explicit-control-attempt.json'), receipt);
      const returned = process.kill(process.pid, 'SIGTERM');
      save(path.join(directory, 'explicit-control-result.json'), {returned, delivery: 'unverified'});
    }, Math.max(0, plan.controlAt * 1000 - Date.now()));
  }
  try {
    const receipt = await runOwnedCommand({directory: scope, command,
      outputs: {stdout: 'stdout.log', stderr: 'stderr.log', sourcePins: 'pins.json', receipt: 'terminal.json'},
      sources: plan.pins.map(r => r.path), options: {cwd: root,
        deadline: plan.deadline, cleanup_deadline: plan.cleanup,
        signalAudit: path.join(directory, 'outgoing-audit.jsonl'),
        disk: {path: '/home', minFreeBytes: 1600000000}}});
    save(path.join(directory, role + '-actual-wait.json'), receipt);
    process.exitCode = require('../tools/native-supervise.cjs').exitStatus(receipt.native);
    console.log(JSON.stringify({role, join: receipt.join, terminated: receipt.native.terminated}));
  } finally { clearTimeout(control); closeObserver(); }
}
async function main() {
  const directory = fs.realpathSync(process.argv[2]);
  const plan = JSON.parse(fs.readFileSync(path.join(directory, 'plan.json')));
  for (const pin of plan.pins) if (sha(fs.readFileSync(pin.path)) !== pin.sha256) throw Error('pin changed: ' + pin.path);
  if (process.execPath !== plan.node || plan.deadline - plan.epoch > 300 || plan.cleanup !== plan.deadline + 30 ||
      Date.now() / 1000 >= plan.deadline) throw Error('invalid finite plan');
  const stat = fs.statfsSync('/home');
  const available = Number(/MemAvailable:\s+(\d+)/.exec(fs.readFileSync('/proc/meminfo', 'utf8'))[1]) / 1024;
  if (stat.bavail * stat.bsize <= 1600000000 || available < 2500) throw Error('resource floor');
  const role = process.argv[3] || 'outer';
  if (!['outer', 'nested', 'leaf'].includes(role)) throw Error('invalid role');
  if (role === 'outer') save(path.join(directory, 'ONE-launch.claim'), {at: new Date().toISOString(), identity: identity(process.pid), node: process.version});
  if (role === 'leaf') await leaf(directory, plan); else await launch(directory, plan, role);
}
if (!wt.isMainThread) worker().catch(e => { console.error(e); process.exitCode = 1; });
else if (require.main === module) main().catch(e => { console.error(e); process.exitCode = 1; });
