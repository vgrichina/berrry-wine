#!/usr/bin/env node
'use strict';

// Execute the CLI's installed shell callback and its real VFS transport without
// booting a guest. Only the OS fork boundary is substituted; snapshot export,
// command parsing, child records, merge ordering and cleanup are production code.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const { EventEmitter } = require('events');
const { VirtualFS } = require('../lib/filesystem');
const { ChildObservation } = require('../lib/cli-child-observation');
const { withCliFailureCleanup } = require('../lib/cli-failure-cleanup');
const { ProcessDesktop } = require('../lib/process-desktop');
const { parseShellLaunchCommand, resolveShellLaunchPath, createWinExecReadiness } = require('../host');
const { saveVfsToHost, mergeCompletedChildState, saveCompletedChildState } = require('../lib/vfs-export');

const sourcePath = process.env.CLI_SOURCE || path.join(__dirname, 'run.js');
const source = fs.readFileSync(sourcePath, 'utf8');
function extract(text, start, end) {
  const first = text.indexOf(start), last = text.indexOf(end, first + start.length);
  assert(first >= 0 && last > first, `missing or reversed source anchors: ${start} / ${end}`);
  assert.strictEqual(text.indexOf(start, first + start.length), -1, `ambiguous source anchor: ${start}`);
  return text.slice(first, last);
}
const body = extract(source, '  let capturedLaunch = null;', '  h.process_spawn = (cmdWa');
const processSpawn = extract(source, '  h.process_spawn = (cmdWa', '  // The fork and wiring of a pipe child:');
assert(body.includes('const spawnVfsChild ='), 'extract actual CLI shell and transport together');
assert(body.includes('const forkVfsChild =') && body.includes("child.on('close'") && body.includes('onFailure(async'),
  'extract current spawn, completion and registered failure cleanup');
const merge = extract(source, 'function mergeChildState(', '\nconst {\n  decodeMfcCString');
const kill = extract(source, '  let childKillArmed = false;', '  // Snapshot sessions:');
const imports = fs.readFileSync(path.join(__dirname, '../lib/host-imports.js'), 'utf8');
const baseShell = extract(imports, '    shell_execute: (', '    notify_icon: (');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'shell-cli-test-'));
const fixtures = [];

function fixture({ spawn = true, appSpawn = false, capture = false, fail = false, exportFail = false,
  exe = 'c:\\program files\\fixture\\child._mp' } = {}) {
  const cwd = 'c:\\work';
  const vfs = new VirtualFS();
  vfs.ensureParentDirs(exe);
  vfs.files.set(exe, { data: Buffer.from('offline fixture, never executed') });
  vfs.createDirectory(cwd); vfs.setCurrentDirectory(cwd);
  const forks = [], hooks = [], failures = [], logs = [], strings = new Map();
  const activity = { mutations: 0, exports: 0, observations: 0 };
  const wrappedFs = Object.create(fs);
  for (const name of ['mkdtempSync', 'mkdirSync', 'writeFileSync', 'rmSync']) {
    wrappedFs[name] = (...args) => { activity.mutations++; return fs[name](...args); };
  }
  const memory = new WebAssembly.Memory({ initial: 1 });
  const pipes = [];
  let next = 1, baseCalls = 0;
  const put = text => text ? (strings.set(next, text), next++) : 0;
  const storage = { exportStore: () => ({}), clearStore() {}, importStore: () => 0 };
  const h = {};
  const context = {
    nativeTree: null, exeBytes: Buffer.alloc(0),
        nativeInputIdle: require('../lib/native-inputidle.cjs'),
    h, ctx: { vfs, processId: 1, getMemory: () => memory.buffer }, logs, readStr: p => strings.get(p),
    CAPTURE_LAUNCH: capture, SPAWN_PROCESSES_FLAG: spawn,
    APP_ENTRY: appSpawn ? { spawnProcesses: true } : null,
    EXE_GUEST_PATH: 'c:\\parent.exe', ASSET_ENTRY: null, DLL_SEED: [],
    PIPE_CHILD_ARGS: [], WASM_PATH: 'unused.wasm', MAX_SECONDS: 1,
    threadSnapshotSystemIncomplete: false,
    path, fs: wrappedFs, Buffer, parseShellLaunchCommand, resolveShellLaunchPath, createWinExecReadiness,
    EXE_PATH: null, APP_ID: null, TRACE_NET: false, canonicalPath: p => p,
    forkPipeChild: (...args) => { assert(pipes.length < 1, 'one bounded redirected descriptor'); pipes.push(args); return 0x4008; },
    CHILD_TRANSPORT: 'disk', VFS_MOUNT: [], snap: { active: false },
    childObservation: new ChildObservation({ moduleBytes: Buffer.from('unused fixture module'),
      runner: __filename, executableBytes: Buffer.from('offline parent'), guestExe: 'c:\\parent.exe', port: null }),
    instance: { exports: { get_process_id: () => 1, get_current_thread_id: () => 1 } },
    onFailure: fn => failures.push(fn),
    saveVfsToHost: (...args) => {
      activity.exports++;
      const rows = saveVfsToHost(...args);
      if (exportFail) throw new Error('injected snapshot write failure');
      return rows;
    },
    mergeCompletedChildState,
    startupShowArgs: n => [`--startup-show=${n}`],
    childCodePageArgs: () => [],
    ThreadManager: { namedEventEnvironment: () => ({}) },
    processDesktop: { endpoint: { path: 'offline-desktop-fixture', token: 'offline-token' },
      environment: ProcessDesktop.prototype.environment, publish() {}, reserve: () => (0x4004 - 996) / 4 },
    appAsset: p => p, __filename: sourcePath,
    console: { log: s => logs.push(s) },
    process: { env: {}, on: (event, fn) => hooks.push([event, fn]) },
    require(name) {
      if (name === 'os') return { tmpdir: () => root };
      if (name === '../lib/storage') return storage;
      if (name === 'crypto' || name === 'node:crypto' || name === '../lib/native-process-tree.cjs' || name === '../lib/native-primary-thread.cjs') return require(name);
      if (name === '../lib/cli-child-executable') return require(name);
      if (name === '../lib/vlan-wire') return require(name);
      assert.strictEqual(name, 'child_process');
      return { fork(file, args, options) {
        if (fail) throw new Error('injected fork resource failure');
        assert(forks.length < 1 && args.length < 40, 'one bounded fake fork per fixture');
        const child = new EventEmitter();
        child.stdout = new EventEmitter(); child.stderr = new EventEmitter();
        child.kills = 0; child.kill = () => ++child.kills;
        forks.push({ child, file, args, options });
        return child;
      } };
    },
  };
  const prepare = context.childObservation.prepare.bind(context.childObservation);
  context.childObservation.prepare = (...args) => { activity.observations++; return prepare(...args); };
  vm.createContext(context);
  vm.runInContext(`this.baseShell = ({${baseShell}}).shell_execute;`, context);
  h.shell_execute = (...args) => (++baseCalls, context.baseShell(...args));
  vm.runInContext(merge + '\n' + body + '\n' + processSpawn + '\n' + kill + '\nthis.capture = () => capturedLaunch;', context);
  const f = { exe, cwd, vfs, forks, hooks, failures, context, activity, memory, pipes,
    spawn(command, { force = false, count = 0, show = 0, directory = '' } = {}) {
      return h.process_spawn(put(command), put(directory), 0x0a000002, 64, count, +force, show);
    },
    baseCalls: () => baseCalls,
    launch(file, params = '', dir = '', show = 5, op = 'WinExec') {
      const result = h.shell_execute(0, put(op), put(file), put(params), put(dir), show);
      if ((result >>> 16) !== 0x5745) return result;
      assert.strictEqual(h.process_ctl(10, 0x7404000, result), 0, 'WinExec ticket parks before GetMessage');
      forks.at(-1).child.emit('message', { t: 'process-input-ready' });
      return h.process_ctl(9, 0x7404000, 0);
    },
  };
  fixtures.push(f);
  return f;
}
const arg = (f, key) => f.args.find(a => a.startsWith(`--${key}=`)).slice(key.length + 3);
const tempDirs = () => fs.readdirSync(root);
function finish(f) {
  const fork = f.forks[0];
  const parentHandle = f.vfs.createFile(f.exe, 0x80000000, 3);
  assert(parentHandle, 'parent owns an unrelated live read handle during handback');
  assert.deepStrictEqual(JSON.parse(fork.options.env.WINE_PROCESS_DESKTOP),
    f.context.processDesktop.endpoint, 'real desktop environment travels with the OS child');
  const input = arg(fork, 'vfs-tree'), output = arg(fork, 'save-vfs');
  assert(fs.existsSync(input), 'authentic exporter created child snapshot');
  assert.strictEqual(fs.readFileSync(arg(fork, 'exe'), 'utf8'), 'offline fixture, never executed');
  assert(f.context.ctx.hasLiveChildren(), 'accepted child stays live');
  const childVfs = { files: new Map(f.vfs.files), dirs: new Set(f.vfs.dirs) };
  childVfs.files.set('c:\\new.txt', { data: Buffer.from('child output') });
  saveCompletedChildState(childVfs, { exportStore: () => ({}) }, output,
    arg(fork, 'reg-export'), arg(fork, 'child-state-completion'), arg(fork, 'child-state-token'));
  fork.child.emit('message', { t: 'child-exit', code: 17 });
  assert.strictEqual(f.context.h.process_ctl(0, 0x4004, 0), 259,
    'exit code remains STILL_ACTIVE until state is merged');
  fork.child.emit('exit', 0);
  assert.strictEqual(f.context.h.process_ctl(0, 0x4004, 0), 259,
    'native exit waits for pipe EOF and close before handback');
  assert(!f.vfs.files.has('c:\\new.txt'));
  fork.child.stdout.emit('end'); fork.child.stderr.emit('end');
  fork.child.emit('close', 0);
  assert.strictEqual(f.context.h.process_ctl(0, 0x4004, 0), 17);
  assert.strictEqual(Buffer.from(f.vfs.files.get('c:\\new.txt').data).toString(), 'child output');
  assert(!f.context.ctx.hasLiveChildren());
  assert(!fs.existsSync(path.dirname(input)), 'snapshot cleaned on child exit');
  const exitHook = f.hooks.find(([event]) => event === 'exit');
  assert(exitHook, 'parent exit owns child cleanup');
  exitHook[1]();
  assert.strictEqual(fork.child.kills, 1);
  assert(!f.vfs.handles.get(parentHandle).closed, 'handback preserves parent-owned handle');
  f.vfs.closeHandle(parentHandle);
  assert([...f.vfs.handles.values()].every(record => record.closed), 'handback closes its VFS write handles');
}

function stagingCoverage() {
  // CreateProcess accepts any executable suffix. Arguments that name another
  // executable must not become part of a temporary child's image name.
  for (const command of ['c:\\temp\\setup.tmp /SE c:\\source.exe 12 34',
    '"c:\\temp\\setup.tmp" /SE "c:\\source name.exe" 12 34']) {
    const temporaryChild = fixture({ exe: 'c:\\temp\\setup.tmp' });
    assert.strictEqual(temporaryChild.spawn(command), 0x4004);
    assert.strictEqual(arg(temporaryChild.forks[0], 'exe-guest-path'), temporaryChild.exe);
    assert.strictEqual(arg(temporaryChild.forks[0], 'args'), command.slice(command.indexOf(' /SE') + 1));
    finish(temporaryChild);
  }
  // Heroes III's extracted child uses the forced ordinary launch path. Keep
  // these Windows literals escaped: a single backslash before tiny becomes TAB.
  const f = fixture({ spawn: false, exe: 'c:\\tiny.exe' });
  const image = Buffer.from([0x4d, 0x5a, 0, 1, 0xff]);
  const data = Buffer.from([0, 9, 0xfe, 0]);
  for (const [name, bytes] of [[f.exe, image], ['c:\\data\\tiny.dat', data]]) {
    f.vfs.ensureParentDirs(name);
    const handle = f.vfs.createFile(name, 0x40000000, 2);
    assert(handle, name);
    try { assert.deepStrictEqual(f.vfs.writeFile(handle, bytes, bytes.length), { ok: true, bytesWritten: bytes.length }); }
    finally { f.vfs.closeHandle(handle); }
  }
  assert(f.vfs.files.has('c:\\tiny.exe'));
  assert(f.vfs.files.has('c:\\data\\tiny.dat'));
  assert([...f.vfs.files.keys()].every(name => !/[\x00-\x1f]/.test(name)));
  const before = [...f.vfs.files];
  const dirsBefore = [...f.vfs.dirs];
  const handlesBefore = f.vfs.handles.size;
  assert.strictEqual(f.spawn('tiny.exe /extract'), 0);
  assert.deepStrictEqual(f.activity, { mutations: 0, exports: 0, observations: 0 },
    'disabled CreateProcess does not create staging, export state or prepare observations');
  assert.deepStrictEqual(tempDirs(), []);
  assert.strictEqual(f.forks.length, 0);
  assert.deepStrictEqual([...f.vfs.files], before);
  assert.deepStrictEqual([...f.vfs.dirs], dirsBefore);
  assert.strictEqual(f.vfs.handles.size, handlesBefore);

  assert.strictEqual(f.spawn('tiny.exe /extract "two words"', { force: true, directory: 'c:\\' }), 0x4004);
  assert.strictEqual(f.activity.exports, 1);
  assert.strictEqual(f.activity.observations, 1);
  const fork = f.forks[0];
  const input = arg(fork, 'vfs-tree'), temporary = path.dirname(input);
  assert.strictEqual(arg(fork, 'exe'), path.join(input, 'tiny.exe'));
  assert.strictEqual(arg(fork, 'exe-guest-path'), f.exe);
  assert.strictEqual(arg(fork, 'args'), '/extract "two words"');
  assert.strictEqual(arg(fork, 'cwd'), 'c:\\');
  assert(fork.args.includes('--spawn-processes') && fork.args.includes('--max-seconds=1'));
  assert(fork.args.includes('--startup-show=0'));
  assert.match(arg(fork, 'child-state-token'), /^[a-f0-9]{64}$/);
  const tree = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(dir, entry.name);
    return entry.isDirectory() ? tree(file) : [[path.relative(temporary, file).split(path.sep).join('/'), fs.readFileSync(file)]];
  });
  assert.deepStrictEqual(tree(temporary).sort(([a], [b]) => a.localeCompare(b)), [
    ['in/data/tiny.dat', data], ['in/tiny.exe', image], ['reg-in.json', Buffer.from('{}')],
  ], 'forced launch exports exactly the executable, companion bytes and registry');
  assert.strictEqual(f.context.h.process_ctl(0, 0x4004, 0), 259);
  fork.child.emit('exit', 0);
  assert(fs.existsSync(temporary), 'staging survives native exit until pipe close');
  fork.child.stdout.emit('end'); fork.child.stderr.emit('end'); fork.child.emit('close', 0);
  assert(!fs.existsSync(temporary), 'production close removes staging');
  assert(!f.context.ctx.hasLiveChildren());

  // Redirected launches deliberately reopen a host sibling, even with ordinary
  // spawning disabled. Distinct host/VFS bytes make accidental export visible.
  const hostDir = fs.mkdtempSync(path.join(root, 'host-'));
  try {
    const hostImage = Buffer.from([0x4d, 0x5a, 0x72, 0, 0x80]);
    const hostExe = path.join(hostDir, 'Tiny.EXE');
    fs.writeFileSync(hostExe, hostImage);
    f.context.EXE_PATH = path.join(hostDir, 'parent.exe');
    const view = new DataView(f.memory.buffer);
    [1, 2, 3, 4].forEach((value, i) => view.setInt32(64 + i * 4, value, true));
    const activityBefore = { ...f.activity }, filesBefore = fs.readdirSync(hostDir);
    assert.strictEqual(f.spawn('tiny.exe /pipe', { count: 1 }), 0x4008);
    const [args, ip, ipText, name, resume] = f.pipes[0];
    assert(args.length < 40 && args.includes('--max-seconds=1'));
    assert(args.includes('--exe=' + hostExe));
    assert(args.includes('--args=/pipe'));
    assert(args.includes('--pipe-std=1:2:3:167772161:4'));
    assert(!args.some(a => /^--(?:vfs-tree|save-vfs|reg-import|reg-export|child-state-completion)=/.test(a)));
    assert.deepStrictEqual([ip, ipText, name, resume], [0x0a000002, '10.0.0.2', 'Tiny.EXE', null]);
    assert.deepStrictEqual(f.activity, activityBefore, 'redirected launch performs no staging');
    assert.strictEqual(f.forks.length, 1, 'redirected launch bypasses ordinary fork');
    assert.deepStrictEqual(fs.readFileSync(hostExe), hostImage);
    assert.deepStrictEqual(Buffer.from(f.vfs.files.get(f.exe).data), image);
    assert.deepStrictEqual(fs.readdirSync(hostDir), filesBefore);
    assert.deepStrictEqual(tempDirs(), [path.basename(hostDir)]);
  } finally { fs.rmSync(hostDir, { recursive: true, force: true }); }
  assert.deepStrictEqual(tempDirs(), []);
  assert([...f.vfs.handles.values()].every(record => record.closed));
  console.log('PASS production child staging: disabled has no side effects, forced exact bytes/cleanup, redirected host-byte reuse');
}
async function main() {
try {
  if (process.argv.includes('--baseline')) {
    const f = fixture({ spawn: false });
    assert.strictEqual(f.launch(`"${f.exe}"`), 33);
    assert.strictEqual(f.forks.length, 0);
    console.log('PASS baseline: actual CLI shell callback returns 33 with ZERO transport forks');
  } else {
    stagingCoverage();
    for (const op of ['WinExec', 'open']) {
      const f = fixture();
      const result = op === 'WinExec'
        ? f.launch(`"${f.exe}" /flag "two words"`, '', 'c:\\requested', 0, op)
        : f.launch(f.exe, '/flag "two words"', 'c:\\requested', 0, op);
      assert.strictEqual(result, 33, 'shell status, not transport PID');
      assert.strictEqual(f.forks.length, 1, 'shell callback must reach authentic transport exactly once');
      assert.strictEqual(f.baseCalls(), 1);
      const fork = f.forks[0];
      assert.strictEqual(arg(fork, 'exe-guest-path'), f.exe);
      assert.strictEqual(arg(fork, 'args'), '/flag "two words"');
      assert.strictEqual(arg(fork, 'cwd'), op === 'WinExec' ? f.cwd : 'c:\\requested');
      assert(fork.args.includes('--startup-show=0'));
      finish(f);
    }
    const missing = fixture();
    assert.strictEqual(missing.launch('c:\\absent.exe'), 2);
    assert.strictEqual(missing.launch('"unterminated'), 2);
    assert.strictEqual(missing.forks.length, 0);
    // Literal expectations from period MSDN's ordered ambiguous-image example.
    // None of these fixture bytes is executed: only the OS fork is mocked.
    const image = 'c:\\program files\\sub dir\\program name.exe';
    const cases = [
      { command: image, expected: image, args: '' },
      { command: image + ' /flag "two words"', expected: image, args: '/flag "two words"' },
      { command: image, prefix: 'c:\\program.exe', expected: 'c:\\program.exe', args: 'files\\sub dir\\program name.exe' },
      { command: image, prefix: 'c:\\program files\\sub.exe', expected: 'c:\\program files\\sub.exe', args: 'dir\\program name.exe' },
      { command: '"' + image + '" /flag', prefix: 'c:\\program.exe', expected: image, args: '/flag' },
      { command: '"c:\\program" files\\sub dir\\program name.exe', expected: null },
      { command: 'c:\\missing folder\\absent.exe /flag', expected: null },
      { command: image, directory: 'c:\\program.exe', expected: image, args: '' },
      { command: 'relative folder\\child.exe /s', target: 'c:\\work\\relative folder\\child.exe', expected: 'c:\\work\\relative folder\\child.exe', args: '/s' },
    ];
    for (const row of cases) {
      const f = fixture();
      f.vfs.files.set(row.target || image, { data: Buffer.from('offline fixture, never executed') });
      if (row.prefix) f.vfs.files.set(row.prefix, { data: Buffer.from('offline fixture, never executed') });
      if (row.directory) f.vfs.dirs.add(row.directory);
      assert.strictEqual(f.launch(row.command), row.expected ? 33 : 2, row.command);
      assert.strictEqual(f.forks.length, row.expected ? 1 : 0, row.command);
      if (row.expected) {
        assert.strictEqual(arg(f.forks[0], 'exe-guest-path'), row.expected);
        assert.strictEqual(arg(f.forks[0], 'args'), row.args);
        finish(f);
      }
    }
    const order = ['c:\\tools\\helper.exe', 'c:\\work\\helper.exe',
      'c:\\windows\\system\\helper.exe', 'c:\\windows\\helper.exe', 'c:\\bin\\helper.exe'];
    for (let i = 0; i < order.length; i++) {
      const f = fixture();
      for (const file of order.slice(i)) f.vfs.files.set(file, { data: Buffer.from('offline fixture, never executed') });
      assert.strictEqual(f.launch('helper /flag "two words"', 'c:\\bin', 'c:\\tools\\parent.exe'), 33);
      assert.strictEqual(arg(f.forks[0], 'exe-guest-path'), order[i]);
      assert.strictEqual(arg(f.forks[0], 'args'), '/flag "two words"');
      assert.strictEqual(arg(f.forks[0], 'cwd'), f.cwd, 'search context never changes inherited cwd');
      finish(f);
    }
    const capturedSearch = fixture({ capture: true });
    capturedSearch.vfs.files.set(order[0], { data: Buffer.from('offline fixture, never executed') });
    assert.strictEqual(capturedSearch.launch('helper /flag "two words"', 'c:\\bin', 'c:\\tools\\parent.exe'), 33);
    assert.strictEqual(capturedSearch.context.capture().guestExe, order[0]);
    assert.strictEqual(capturedSearch.context.capture().args, '/flag "two words"');
    assert.strictEqual(capturedSearch.context.capture().directory, capturedSearch.cwd);
    assert.strictEqual(capturedSearch.forks.length, 0);
    const unquoted = fixture();
    assert.strictEqual(unquoted.launch(unquoted.exe), 33, 'unquoted full image after absent earlier candidate');
    finish(unquoted);
    const failed = fixture({ fail: true });
    assert.strictEqual(failed.launch(`"${failed.exe}"`), 0, 'fork failure cannot return shell success');
    assert.deepStrictEqual(tempDirs(), [], 'synchronous fork failure cleans exported snapshot');
    const exportFailed = fixture({ exportFail: true });
    assert.strictEqual(exportFailed.launch(`"${exportFailed.exe}"`), 0);
    assert.strictEqual(exportFailed.forks.length, 0);
    assert.deepStrictEqual(tempDirs(), [], 'snapshot failure cleans partial export');
    const disabled = fixture({ spawn: false });
    assert.strictEqual(disabled.launch(`"${disabled.exe}"`), 33);
    assert.strictEqual(disabled.forks.length, 0, 'no-spawn compatibility');
    const captured = fixture({ capture: true });
    assert.strictEqual(captured.launch(`"${captured.exe}"`), 33);
    assert.strictEqual(captured.context.capture().guestExe, captured.exe);
    assert.strictEqual(captured.forks.length, 0, 'capture overrides enabled spawning');
    const app = fixture({ spawn: false, appSpawn: true });
    assert.strictEqual(app.launch(`"${app.exe}"`), 33);
    assert.strictEqual(arg(app.forks[0], 'cwd'), app.cwd);
    finish(app);
    const verb = fixture();
    assert.strictEqual(verb.launch(verb.exe, '', '', 1, 'print'), 33);
    assert.strictEqual(verb.forks.length, 0, 'other shell verbs keep base behavior');
    assert.deepStrictEqual(tempDirs(), []);
    const interrupted = fixture();
    assert.strictEqual(interrupted.launch(`"${interrupted.exe}"`), 33);
    const child = interrupted.forks[0].child;
    const sentinel = new Error('injected parent failure after launch');
    let settled = false;
    const cleanup = withCliFailureCleanup(async onFailure => {
      assert.strictEqual(interrupted.failures.length, 1);
      for (const callback of interrupted.failures) onFailure(callback);
      throw sentinel;
    });
    const rejected = assert.rejects(cleanup, error => error === sentinel).then(() => { settled = true; });
    await Promise.resolve(); await Promise.resolve();
    assert.strictEqual(child.kills, 1, 'registered production cleanup kills live child');
    assert(!settled, 'failure cleanup awaits actual close');
    assert(interrupted.context.ctx.hasLiveChildren());
    child.emit('exit', null, 'SIGTERM');
    child.stdout.emit('end'); child.stderr.emit('end'); child.emit('close', null);
    await rejected;
    assert(!interrupted.context.ctx.hasLiveChildren());
    assert.strictEqual(interrupted.context.h.process_ctl(0, 0x4004, 0), 1);
    assert.deepStrictEqual(tempDirs(), [], 'failure close retires exported snapshot');
    console.log('PASS CLI shell routing: WinExec/ShellExecute, exact transport count, args/cwd/show, missing/fork failure, capture/no-spawn, merge/lifetime/cleanup');
  }
} finally {
  for (const f of fixtures) {
    for (const { child } of f.forks) {
      // Retire the finite mock even if an assertion fails before its close.
      if (f.context.ctx.hasLiveChildren()) child.emit('close', 1);
      for (const emitter of [child, child.stdout, child.stderr]) emitter.removeAllListeners();
    }
    for (const [handle, record] of f.vfs.handles) if (!record.closed) f.vfs.closeHandle(handle);
    f.hooks.length = 0; f.failures.length = 0;
  }
  fs.rmSync(root, { recursive: true, force: true });
}
}
main().catch(error => { console.error(error); process.exitCode = 1; });
