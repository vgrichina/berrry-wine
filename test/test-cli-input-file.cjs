#!/usr/bin/env node
'use strict';

// Exercise the real CLI loader and unchanged schedule parser in fresh processes,
// without importing the emulator or requiring game media.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const runner = path.join(__dirname, 'run.js');
const source = fs.readFileSync(runner, 'utf8');
const hash = text => crypto.createHash('sha256').update(text).digest('hex');
// Optional public-entry integration: authored finite PE, no game assets. The
// default loader/parser checks below remain pure Node and need no emulator slot.
async function runtime(mode, out) {
  const { MiniPe } = require('./helpers/mini-pe');
  const { spawn } = require('node:child_process');
  fs.mkdirSync(out, { recursive: true });
  const observations = path.join(out, 'observations'); fs.mkdirSync(observations);
  const pe = new MiniPe({ imports: { 'kernel32.dll': ['Sleep', 'ExitProcess'],
    'user32.dll': ['PeekMessageA', 'DispatchMessageA'] } });
  pe.data('remaining', Buffer.from([16, 0, 0, 0])); pe.data('msg', 32);
  pe.label('entry'); pe.label('loop');
  pe.push(1); pe.push(0); pe.push(0); pe.push(0); pe.pushData('msg'); pe.callImport('PeekMessageA');
  pe.testEax(); pe.jz('sleep'); pe.pushData('msg'); pe.callImport('DispatchMessageA');
  pe.label('sleep'); pe.push(1); pe.callImport('Sleep');
  pe.loadEax('remaining'); pe._b(0x48); pe.storeEax('remaining');
  pe.testEax(); pe.jnz('loop'); pe.push(0); pe.callImport('ExitProcess');
  const bytes = pe.build('entry'), exe = path.join(out, 'input.exe'); fs.writeFileSync(exe, bytes);
  // Deliberately unsorted, with two distinct events at the same batch.
  const spec = '4:0x101:65:3221225473,2:0x100:65:1,2:0x100:66:2';
  const input = path.join(out, 'input $(literal); data.txt'); fs.writeFileSync(input, spec);
  const root = path.resolve(__dirname, '..');
  const wasm = path.resolve(process.env.CLI5832_WASM || 'build/wine-assembly.wasm');
  const argv = ['test/run.js', '--exe=' + exe, '--wasm=' + wasm, '--no-build', '--no-renderer',
    '--no-audio', '--quiet-api', '--quiet-blocks', '--trace-input-dispatch', '--batch-size=100',
    '--max-batches=200', '--max-seconds=10', '--stuck-after=0', '--entropy-seed=5832',
    '--dump=0x' + pe.addr('msg').toString(16) + ':32',
    mode === 'file' ? '--input-file=' + input : '--input=' + spec];
  const pins = Object.fromEntries(['test/run.js', 'lib/process-boot.js', 'test/helpers/mini-pe.js',
    'test/helpers/cli-worker-observer.cjs', path.relative(root, __filename),
    ...(fs.existsSync(path.join(root, 'lib/cli-input-spec.cjs')) ? ['lib/cli-input-spec.cjs'] : [])]
    .map(f => [f, hash(fs.readFileSync(path.join(root, f)))]));
  fs.writeFileSync(path.join(out, 'identity.json'), JSON.stringify({ argv, node: process.version,
    module: hash(fs.readFileSync(wasm)), fixture: hash(bytes), spec: hash(spec), pins }, null, 2));
  const mem = Number(fs.readFileSync('/proc/meminfo', 'utf8').match(/^MemAvailable:\s+(\d+)/m)[1]);
  const disk = fs.statfsSync('/home');
  assert(mem >= 2500 * 1024 && disk.bavail * disk.bsize > 1560000000, 'resource floor');
  let terminal, stdout = '', stderr = ''; const attempts = [];
  for (const slot of [1, 2, 3]) {
    const now = Date.now() / 1000;
    const child = spawn('flock', ['-n', '-E', '75', `/tmp/wine-emu-slot-${slot}.lock`, process.execPath,
      'tools/native-supervise.cjs', path.join(out, 'native'), String(now + 25), String(now + 32),
      '--grace=2', '--disk-path=/home', '--disk-min-free=1560000000', '--', process.execPath, ...argv],
    { cwd: root, env: { ...process.env, WINE_RUN_EXTRA_ARGS: '', CLI5832_OBSERVE: observations,
      CLI_WORKER_RECEIPTS: observations, NODE_OPTIONS: '--require=' + path.join(root, 'test/helpers/cli-worker-observer.cjs') +
        ' --require=' + __filename }, stdio: ['ignore', 'pipe', 'pipe'] });
    let start = null;
    try { start = fs.readFileSync('/proc/' + child.pid + '/stat', 'utf8').split(') ')[1].split(' ')[19]; } catch {}
    child.stdout.on('data', b => stdout += b); child.stderr.on('data', b => stderr += b);
    terminal = await new Promise((resolve, reject) => {
      child.once('error', reject);
      child.once('close', (code, signal) => resolve({ pid: child.pid, start, code, signal,
        stdoutEOF: child.stdout.readableEnded, stderrEOF: child.stderr.readableEnded }));
    });
    attempts.push({ slot, ...terminal }); if (terminal.code !== 75) break;
  }
  fs.writeFileSync(path.join(out, 'stdout.log'), stdout); fs.writeFileSync(path.join(out, 'stderr.log'), stderr);
  fs.writeFileSync(path.join(out, 'terminal.json'), JSON.stringify({ terminal, attempts }, null, 2));
  if (terminal.code === 75) { process.exitCode = 75; return; }
  assert(terminal.stdoutEOF && terminal.stderrEOF); assert.equal(terminal.code, 0, stderr);
  assert.equal(JSON.parse(fs.readFileSync(path.join(out, 'native/receipt.json'))).leaked, false);
  const rows = fs.readdirSync(observations).flatMap(f => fs.readFileSync(path.join(observations, f), 'utf8')
    .trim().split('\n').filter(Boolean).map(JSON.parse));
  for (const row of rows.filter(r => r.type === 'source')) assert.equal(hash(fs.readFileSync(row.file)), row.sha256, row.file);
  const joins = rows.filter(r => r.type === 'parent-exit').flatMap(r => r.rows);
  assert(joins.length); for (const w of joins) { assert.notEqual(w.exit, null); assert(w.joins.length, w.label); }
  const loaded = rows.filter(r => r.type === 'checked-load'); assert.equal(loaded.length, 1);
  assert.equal(loaded[0].fixture, hash(bytes)); assert(loaded[0].entry > 0);
  const modules = rows.filter(r => r.type === 'module'); assert(modules.length);
  for (const row of modules) assert.equal(row.sha256, hash(fs.readFileSync(wasm)));
  assert.match(stdout, /\[Exit\] code=0/); assert.doesNotMatch(stdout + stderr, /CRASH|\[max-seconds\]/);
  const schedule = stdout.split('\n').filter(s => s.startsWith('[input-schedule]'));
  const semantic = stdout.split('\n').filter(s => /^\[(input-|dispatch-input|dump)/.test(s));
  fs.writeFileSync(path.join(out, 'semantic.json'), JSON.stringify(semantic, null, 2));
  assert.equal(schedule.length, 3, 'all file entries reach the public schedule');
  assert.deepEqual(schedule.map(s => Number(s.match(/scheduledBatch=(\d+)/)[1])), [2, 2, 4]);
  // The pending slot coalesces these two raw events. The last equal-batch
  // entry must be the one the guest consumes (the existing queue contract).
  assert.match(stdout, /\[input-dequeue\].*wParam=0x42 lParam=0x2 /);
  assert.match(stdout, /\[dispatch-input\].*wParam=0x42 lParam=0x2 /);
  console.log('PASS public CLI input ' + mode + ': stable equal-batch order and guest dequeue/dispatch');
}

if (process.env.CLI5832_OBSERVE) {
  const Module = require('node:module'), wt = require('node:worker_threads');
  const file = path.join(process.env.CLI5832_OBSERVE, `sources-${process.pid}-${wt.threadId}.jsonl`);
  const emit = row => fs.appendFileSync(file, JSON.stringify(row) + '\n');
  const read = fs.readFileSync;
  fs.readFileSync = function(filename, ...options) {
    const bytes = read.call(this, filename, ...options);
    if (String(filename).endsWith('.wasm')) emit({ type: 'module', file: String(filename), sha256: hash(bytes) });
    return bytes;
  };
  for (const ext of ['.js', '.cjs', '.json', '.node']) {
    if (!Module._extensions[ext]) continue;
    const compile = Module._extensions[ext];
    Module._extensions[ext] = function(module, filename) {
      emit({ type: 'source', file: filename, sha256: hash(fs.readFileSync(filename)) });
      return compile.apply(this, arguments);
    };
  }
  const boot = require('../lib/process-boot'), load = boot.stageAndLoadPeOwned;
  boot.stageAndLoadPeOwned = async function(owner, memory, bytes, log) {
    const result = await load.apply(this, arguments);
    boot.checkLoadPeEntry(result.entry);
    emit({ type: 'checked-load', fixture: hash(bytes), entry: result.entry });
    return result;
  };
} else if (process.argv[2]?.startsWith('--runtime=')) {
  const mode = process.argv[2].slice('--runtime='.length); assert(['file', 'inline'].includes(mode));
  const out = process.argv.find(a => a.startsWith('--out=')); assert(out, '--out required');
  runtime(mode, path.resolve(out.slice(6))).catch(e => { console.error(e.stack); process.exitCode = 1; });
} else if (process.argv[2] === '--child') {
  const { loadInputSpec } = require('../lib/cli-input-spec.cjs');
  const parserStart = source.indexOf('  const scheduledInput = [];');
  const parserEnd = source.indexOf('  // skipIntro presses:', parserStart);
  assert(parserStart >= 0 && parserEnd > parserStart);
  const args = process.argv.slice(3);
  const context = {
    INPUT_SPEC: loadInputSpec(args),
  };
  // Keep the existing parser checks at its function/schedule boundary. Public
  // --runtime cases above independently prove delivery through the full CLI.
  vm.runInNewContext(source.slice(parserStart, parserEnd) +
    '\nglobalThis.result = { spec: INPUT_SPEC, actions: scheduledInput };', context);
  process.stdout.write(JSON.stringify(context.result));
} else {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wine-cli-input-file-'));
  // Spaces and shell metacharacters are literal path bytes, never commands.
  const file = path.join(dir, 'input $(literal); data.txt');
  const child = options => spawnSync(process.execPath, [__filename, '--child', ...options], {
    encoding: 'utf8', timeout: 10000, maxBuffer: 8 * 1024 * 1024,
    env: { ...process.env, WINE_RUN_EXTRA_ARGS: '' },
  });
  const load = options => {
    const r = child(options);
    assert.ifError(r.error);
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout);
  };
  try {
    const { loadInputSpec, MAX_INPUT_BYTES } = require('../lib/cli-input-spec.cjs');
    assert.equal(loadInputSpec([]), null);
    assert.equal(loadInputSpec(['--input=first', '--input=extra']), 'first');
    assert.equal(loadInputSpec(['--input=']), '');
    const small = '9:dump-mem:0x401000:16,2:0x111:7:8,9:dump-mem:0x402000:32\n';
    fs.writeFileSync(file, small);
    const inline = load(['--input=' + small]);
    assert.deepEqual(load(['--input-file=' + file]), inline);
    assert.deepEqual(inline.actions, [
      { batch: 2, msg: 273, wParam: 7, lParam: 8 },
      { batch: 9, action: 'dump-mem', arg: '0x401000', arg2: '16' },
      { batch: 9, action: 'dump-mem', arg: '0x402000', arg2: '32\n' },
    ]);
    const entries = Array.from({ length: 6000 }, (_, i) => `${1131 + (i % 40)}:dump-mem:0x${(0x401000 + i * 4).toString(16)}:16`);
    const large = entries.join(',');
    assert(Buffer.byteLength('--input=' + large) + 1 > 144128);
    fs.writeFileSync(file, large);
    const actual = load(['--input-file=' + file]);
    assert.equal(hash(actual.spec), hash(large));
    assert.deepEqual(actual.spec.split(','), entries);
    const expected = entries.map((s, i) => ({ batch: 1131 + (i % 40), action: 'dump-mem',
      arg: s.split(':')[2], arg2: '16' })).sort((a, b) => a.batch - b.batch);
    assert.deepEqual(actual.actions, expected); // equal-batch order must survive too
    if (process.platform === 'linux') assert.equal(child(['--input=' + large]).error?.code, 'E2BIG');
    fs.writeFileSync(file, '');
    assert.deepEqual(load(['--input-file=' + file]), { spec: '', actions: [] });
    const invalidOptions = [
      ['--input-file'], ['--input-file='], ['--input-file=' + file, '--input-file=' + file],
      ['--input-file=' + file, '--input='], ['--input-file=' + dir],
      ['--input-file=' + path.join(dir, 'missing')],
    ];
    for (const options of invalidOptions) {
      const rejected = child(options);
      assert.ifError(rejected.error);
      assert.notEqual(rejected.status, 0, JSON.stringify(options));
    }
    if (process.platform === 'linux') {
      const fifo = path.join(dir, 'fifo');
      assert.equal(spawnSync('mkfifo', [fifo], { timeout: 1000 }).status, 0);
      const rejected = child(['--input-file=' + fifo]);
      assert.ifError(rejected.error);
      assert.match(rejected.stderr, /requires a regular file/);
      invalidOptions.push(['--input-file=' + fifo]);
    }
    fs.truncateSync(file, 8 * 1024 * 1024 + 1);
    assert.match(child(['--input-file=' + file]).stderr, /exceeds 8388608 bytes/);

    // Controlled descriptor seams cover changes after the pathname stat and
    // during the bounded read, without racing a writer or blocking on a FIFO.
    const stat = size => ({ size, isFile: () => true });
    function descriptorChecks(load) {
      let closed = 0;
      const base = { statSync: () => stat(0), openSync: () => 17,
        closeSync: fd => { assert.equal(fd, 17); closed++; }, readSync: () => 0 };
      assert.throws(() => load(['--input-file=x'], { ...base, fstatSync: () => stat(MAX_INPUT_BYTES + 1) }), /exceeds/);
      assert.equal(closed, 1);
      assert.throws(() => load(['--input-file=x'], { ...base,
        fstatSync: () => ({ size: 0, isFile: () => false }) }), /regular file/);
      let calls = 0;
      assert.throws(() => load(['--input-file=x'], { ...base,
        fstatSync: () => stat(++calls === 1 ? 0 : MAX_INPUT_BYTES + 1) }), /exceeds/);
      let readBytes = 0;
      assert.throws(() => load(['--input-file=x'], { ...base, fstatSync: () => stat(0),
        readSync: (fd, buffer, offset, length) => {
          readBytes += length; assert(readBytes <= MAX_INPUT_BYTES + 1, 'finite read cap'); return length;
        } }), /exceeds/);
      assert.equal(readBytes, MAX_INPUT_BYTES + 1);
      assert.equal(closed, 4, 'all opened descriptors close on rejection');
    }
    descriptorChecks(loadInputSpec);
    fs.writeFileSync(file, Buffer.alloc(MAX_INPUT_BYTES, 32));
    assert.equal(Buffer.byteLength(loadInputSpec(['--input-file=' + file])), MAX_INPUT_BYTES);
    const exact = '9:dump-mem:0x402000:16,2:0x111:7:8,9:dump-mem:0x401000:32 \n';
    fs.writeFileSync(file, exact);
    const loaderSource = fs.readFileSync(path.join(__dirname, '../lib/cli-input-spec.cjs'), 'utf8');
    function contracts(load) {
      assert.equal(hash(load(['--input-file=' + file])), hash(exact));
      assert.throws(() => load(['--input-file=' + file, '--input=']), /combined/);
      descriptorChecks(load);
    }
    contracts(loadInputSpec);
    const mutants = [
      ["return Buffer.concat(chunks, size).toString('utf8');", "return 'wrong source';"],
      [".toString('utf8');", ".toString('utf8').trim();"],
      [".toString('utf8');", ".toString('utf8').split(',').sort().join(',');"],
      ['if (size > MAX_INPUT_BYTES)', 'if (size > MAX_INPUT_BYTES + 1)'],
      ["if (args.some(a => a === '--input' || a.startsWith('--input=')))", 'if (false)'],
      ['check(io.fstatSync(fd));', '/* omitted descriptor check */'],
    ];
    for (const [before, after] of mutants) {
      assert(loaderSource.includes(before));
      const context = { require, Buffer, module: { exports: {} } };
      vm.runInNewContext(loaderSource.replace(before, after), context);
      assert.throws(() => contracts(context.module.exports.loadInputSpec), undefined, 'semantic mutant rejected: ' + after);
    }

    // Full entry point: sentinels prove rejection before child transport,
    // host imports, build subprocesses, or guest launch. No shell is involved.
    const sentinel = path.join(dir, 'sentinel.cjs');
    fs.writeFileSync(sentinel, `const M=require('module'),load=M._load;M._load=function(n){
      if(/host-imports|cli-memory-child|host\\.js$|child_process/.test(n))throw Error('5832:HOST_BUILD_CHILD_SENTINEL');
      return load.apply(this,arguments)};`);
    const oversized = path.join(dir, 'oversized'); fs.writeFileSync(oversized, '');
    fs.truncateSync(oversized, MAX_INPUT_BYTES + 1);
    invalidOptions.push(['--input-file=' + oversized]);
    for (const options of [...invalidOptions, ['--input-file=/dev/null']]) {
      if (process.platform !== 'linux' && options[0].endsWith('/dev/null')) continue;
      const invalid = spawnSync(process.execPath, ['--require', sentinel, runner, ...options], {
        encoding: 'utf8', timeout: 10000, env: { ...process.env, WINE_RUN_EXTRA_ARGS: '', NODE_OPTIONS: '' },
      });
      assert.ifError(invalid.error); assert.equal(invalid.status, 1);
      assert.match(invalid.stderr, /input-file|ENOENT/);
      assert.doesNotMatch(invalid.stderr, /5832:HOST_BUILD_CHILD_SENTINEL/);
    }
    const extraConflict = spawnSync(process.execPath, ['--require', sentinel, runner, '--input-file=' + file], {
      encoding: 'utf8', timeout: 10000, env: { ...process.env, WINE_RUN_EXTRA_ARGS: '--input=', NODE_OPTIONS: '' },
    });
    assert.equal(extraConflict.status, 1); assert.match(extraConflict.stderr, /cannot be combined/);
    assert.doesNotMatch(extraConflict.stderr, /5832:HOST_BUILD_CHILD_SENTINEL/);
    console.log(`PASS file-backed CLI input: ${Buffer.byteLength(large)} bytes, ${actual.actions.length} unchanged ordered actions; inline E2BIG control, validation and bounds`);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
