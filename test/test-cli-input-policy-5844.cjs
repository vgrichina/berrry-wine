#!/usr/bin/env node
'use strict';

// Pure consumer contracts by default. --public --out=DIR exercises the full
// CLI with an authored finite PE and a temporary in-process app registration.
// No game assets; each guest process takes any free nonblocking emulator slot.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const vm = require('node:vm');
const { spawn } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..');
const hash = b => crypto.createHash('sha256').update(b).digest('hex');
const SPEC = '16:0x101:65:3221225473,2:0x100:65:1,12:0x100:66:2\n';
const APP = 'authored_cli_policy_5844';
const REG = 'HKCU\\Software\\CliInputPolicy5844';

function fixture() {
  const { MiniPe } = require('./helpers/mini-pe');
  const pe = new MiniPe({ imports: {
    'kernel32.dll': ['Sleep', 'ExitProcess', 'GetCommandLineA', 'lstrcpyA', 'GetPrivateProfileIntA'],
    'advapi32.dll': ['RegOpenKeyExA', 'RegQueryValueExA', 'RegCloseKey'],
    'user32.dll': ['PeekMessageA', 'DispatchMessageA'],
  } });
  pe.data('result', 544); pe.data('msg', 32); pe.data('remaining', Buffer.from([40, 0, 0, 0]));
  pe.data('section', 'Intro'); pe.data('key', 'Skip'); pe.data('ini', 'policy5844.ini');
  pe.data('reg', 'Software\\CliInputPolicy5844'); pe.data('value', 'Seen');
  const at = n => pe.addr('result') + n;
  pe.label('entry');
  pe.callImport('GetCommandLineA'); pe.pushEax(); pe.push(at(32)); pe.callImport('lstrcpyA');
  pe.pushData('ini'); pe.push(0); pe.pushData('key'); pe.pushData('section');
  pe.callImport('GetPrivateProfileIntA'); pe.storeEax(at(0));
  pe.push(at(8)); pe.push(0x20019); pe.push(0); pe.pushData('reg'); pe.push(0x80000001);
  pe.callImport('RegOpenKeyExA'); pe.storeEax(at(16));
  pe.movEax(4); pe.storeEax(at(12));
  pe.push(at(12)); pe.push(at(4)); pe.push(0); pe.push(0); pe.pushData('value'); pe.pushMem(at(8));
  pe.callImport('RegQueryValueExA'); pe.storeEax(at(20));
  pe.pushMem(at(8)); pe.callImport('RegCloseKey');
  pe.label('loop');
  pe.push(1); pe.push(0); pe.push(0); pe.push(0); pe.pushData('msg'); pe.callImport('PeekMessageA');
  pe.testEax(); pe.jz('sleep'); pe.incMem(at(24)); pe.loadEax(pe.addr('msg') + 8); pe.storeEax(at(28));
  pe.pushData('msg'); pe.callImport('DispatchMessageA');
  pe.label('sleep'); pe.push(1); pe.callImport('Sleep');
  pe.loadEax('remaining'); pe._b(0x48); pe.storeEax('remaining'); pe.testEax(); pe.jnz('loop');
  pe.push(0); pe.callImport('ExitProcess');
  return { bytes: pe.build('entry'), result: pe.addr('result') };
}

// This preload only registers the authored app and passively records actual
// module reads / checked PE loads. It never replaces runner policy or queues.
function preload() {
  const config = JSON.parse(fs.readFileSync(process.env.CLI5844_CONFIG, 'utf8'));
  const wt = require('node:worker_threads');
  const emit = row => fs.appendFileSync(path.join(process.env.CLI5844_OBSERVE,
    `source-${process.pid}-${wt.threadId}.jsonl`), JSON.stringify(row) + '\n');
  const Module = require('node:module');
  for (const ext of ['.js', '.cjs', '.json', '.node']) {
    const original = Module._extensions[ext];
    if (original) Module._extensions[ext] = function(module, filename) {
      emit({ type: 'source', file: filename, sha256: hash(fs.readFileSync(filename)) });
      return original.apply(this, arguments);
    };
  }
  const read = fs.readFileSync;
  fs.readFileSync = function(filename, ...options) {
    const bytes = read.call(this, filename, ...options);
    if (String(filename).endsWith('.wasm')) emit({ type: 'module', sha256: hash(bytes) });
    return bytes;
  };
  require('../lib/apps').APPS[APP] = { exe: config.exe, files: [], args: '-base5844',
    skipIntro: { method: 'args', why: 'authored flag, INI, registry and absolute scripted action',
      args: '-skip5844', startupIni: [{ fileName: 'policy5844.ini', section: 'Intro', key: 'Skip', value: '5844' }],
      startupRegistry: [{ keyPath: REG, valueName: 'Seen', type: 4, data: 5844 }],
      input: '4:dump-mem:0x' + config.result.toString(16) + ':4' } };
  const boot = require('../lib/process-boot'), original = boot.stageAndLoadPeOwned;
  boot.stageAndLoadPeOwned = async function(owner, memory, bytes, log) {
    const loaded = await original.apply(this, arguments);
    boot.checkLoadPeEntry(loaded.entry);
    emit({ type: 'checked-load', fixture: hash(bytes), entry: loaded.entry });
    return loaded;
  };
}

function consumerContracts(source) {
  const predicate = source.match(/const SKIP_INTRO = ([\s\S]*?);\n/)[1];
  const inputArg = source.match(/inputArg: (.*), scheduledInput,/)[1];
  const { resolveSkipIntro } = require('../lib/apps');
  for (const spec of [null, '', SPEC]) for (const skip of [false, true]) for (const no of [false, true]) {
    const app = { skipIntro: { method: 'args', why: 'authored pure consumer contract', args: '-skip5844' } };
    const context = { APP_ENTRY: app, INPUT_SPEC: spec, resolveSkipIntro,
      hasFlag: n => n === 'skip-intro' ? skip : n === 'no-skip-intro' ? no : false,
      // File route: inline argument is absent even for nonempty contents.
      getArg: n => n === 'input-file' ? '/literal schedule.txt' : null };
    const value = vm.runInNewContext(predicate, context);
    assert.equal(!!value, !no && (!spec || skip), 'file route must govern all intro levers');
    for (const perfProduction of [null, { inputSpec: 'production override' }])
      assert.equal(vm.runInNewContext(inputArg, { ...context, perfProduction }),
        perfProduction ? perfProduction.inputSpec : spec, 'snapshot retains literal input text, including empty/null');
  }
  assert.equal(vm.runInNewContext(predicate, { APP_ENTRY: null }), null);
}

function dump(stdout, address, length) {
  const marker = `Hexdump 0x${address.toString(16).padStart(8, '0')} (${length} bytes):`;
  const tail = stdout.slice(stdout.lastIndexOf(marker) + marker.length);
  assert(stdout.includes(marker), 'guest result hexdump present');
  const bytes = tail.split('\n').filter(s => /^  0x/.test(s)).flatMap(s =>
    s.slice(14, 14 + 47).trim().split(/\s+/).map(h => parseInt(h, 16)));
  assert.equal(bytes.length, length);
  return Buffer.from(bytes);
}

async function publicCase(out, name) {
  const f = fixture();
  const inputs = path.join(out, 'inputs'); fs.mkdirSync(inputs, { recursive: true });
  const exe = path.join(inputs, 'carrier.exe'), file = path.join(inputs, 'literal schedule.txt');
  const empty = path.join(inputs, 'empty.txt'), config = path.join(inputs, 'config.json');
  fs.writeFileSync(exe, f.bytes); fs.writeFileSync(file, SPEC); fs.writeFileSync(empty, '');
  fs.writeFileSync(config, JSON.stringify({ exe, result: f.result }));
  const dir = path.join(out, name); fs.mkdirSync(dir); const obs = path.join(dir, 'observations'); fs.mkdirSync(obs);
  const mode = name.split('-')[1] === 'inline' ? 'inline' : 'file';
  const isEmpty = name.startsWith('empty-'), absent = name === 'absent';
  const forced = name.startsWith('force-'), disabled = name.startsWith('no-') || name.startsWith('both-');
  const saving = name.startsWith('save-'), loading = name.startsWith('load-');
  const intro = !saving && !loading && !disabled && (forced || isEmpty || absent);
  const savedMode = name.includes('from-inline') ? 'inline' : 'file';
  const snapshot = path.join(out, 'save-' + (saving ? mode : savedMode), 'state.wasnap');
  const wasm = path.resolve(process.env.CLI5844_WASM || 'build/wine-assembly.wasm');
  const argv = ['test/run.js', '--app=' + APP, '--wasm=' + wasm, '--no-build', '--no-renderer', '--no-audio',
    '--quiet-api', '--quiet-blocks', '--trace-input-dispatch', '--batch-size=100', '--max-batches=200',
    '--max-seconds=15', '--stuck-after=0', '--entropy-seed=5844', '--dump=0x' + f.result.toString(16) + ':544'];
  if (!absent) argv.push(mode === 'inline' ? '--input=' + (isEmpty ? '' : SPEC) : '--input-file=' + (isEmpty ? empty : file));
  if (forced || name.startsWith('both-')) argv.push('--skip-intro');
  if (disabled) argv.push('--no-skip-intro');
  if (saving || loading) argv.push('--no-skip-intro');
  if (saving) argv.push('--snapshot-save=6:' + snapshot);
  if (loading) argv.push('--snapshot-load=' + snapshot);
  const pins = Object.fromEntries(['test/run.js', 'lib/snapshot/run-wiring.js', 'lib/snapshot/session.js',
    'lib/cli-input-spec.cjs', 'test/helpers/mini-pe.js', 'test/helpers/cli-worker-observer.cjs',
    path.relative(ROOT, __filename)].map(p => [p, hash(fs.readFileSync(path.join(ROOT, p)))]));
  const identity = { argv, node: process.version, module: hash(fs.readFileSync(wasm)), fixture: hash(f.bytes),
    spec: { sha256: hash(SPEC), length: Buffer.byteLength(SPEC) }, pins };
  fs.writeFileSync(path.join(dir, 'identity.json'), JSON.stringify(identity, null, 2));
  const available = Number(fs.readFileSync('/proc/meminfo', 'utf8').match(/^MemAvailable:\s+(\d+)/m)[1]);
  const disk = fs.statfsSync('/home');
  assert(available >= 2500 * 1024 && disk.bavail * disk.bsize > 1560000000, 'admission WAIT: resource floor');
  const attempts = []; let stdout = '', stderr = '', terminal;
  for (const slot of [1, 2, 3]) {
    const now = Date.now() / 1000;
    const child = spawn('flock', ['-n', '-E', '75', `/tmp/wine-emu-slot-${slot}.lock`, process.execPath,
      'tools/native-supervise.cjs', path.join(dir, 'native'), String(now + 35), String(now + 43),
      '--grace=2', '--disk-path=/home', '--disk-min-free=1560000000', '--', process.execPath, ...argv],
    { cwd: ROOT, env: { ...process.env, WINE_RUN_EXTRA_ARGS: '', CLI5844_CONFIG: config,
      CLI5844_OBSERVE: obs, CLI_WORKER_RECEIPTS: obs, NODE_OPTIONS:
        '--require=' + path.join(ROOT, 'test/helpers/cli-worker-observer.cjs') + ' --require=' + __filename },
    stdio: ['ignore', 'pipe', 'pipe'] });
    let start = null;
    try { start = fs.readFileSync('/proc/' + child.pid + '/stat', 'utf8').split(') ')[1].split(' ')[19]; } catch {}
    child.stdout.on('data', b => stdout += b); child.stderr.on('data', b => stderr += b);
    let exit;
    child.once('exit', (code, signal) => { exit = { code, signal }; });
    terminal = await new Promise((resolve, reject) => {
      child.once('error', reject);
      child.once('close', (code, signal) => resolve({ pid: child.pid, start, exit, code, signal,
        stdoutEOF: child.stdout.readableEnded, stderrEOF: child.stderr.readableEnded }));
    });
    attempts.push({ slot, ...terminal }); if (terminal.code !== 75) break;
  }
  fs.writeFileSync(path.join(dir, 'stdout.log'), stdout); fs.writeFileSync(path.join(dir, 'stderr.log'), stderr);
  fs.writeFileSync(path.join(dir, 'terminal.json'), JSON.stringify({ terminal, attempts }, null, 2));
  if (terminal.code === 75) { const e = Error('WAIT: all emulator slots occupied'); e.code = 75; throw e; }
  assert.equal(terminal.code, 0, stderr); assert(terminal.exit && terminal.stdoutEOF && terminal.stderrEOF);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'native/receipt.json'))).leaked, false);
  const rows = fs.readdirSync(obs).flatMap(n => fs.readFileSync(path.join(obs, n), 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse));
  for (const row of rows.filter(r => r.type === 'source')) assert.equal(hash(fs.readFileSync(row.file)), row.sha256, row.file);
  const joins = rows.filter(r => r.type === 'parent-exit').flatMap(r => r.rows);
  assert(joins.length); for (const row of joins) { assert.notEqual(row.exit, null); assert(row.joins.length, row.label); }
  const loaded = rows.filter(r => r.type === 'checked-load'); assert.equal(loaded.length, 1);
  assert.equal(loaded[0].fixture, identity.fixture); assert(loaded[0].entry > 0);
  const modules = rows.filter(r => r.type === 'module'); assert(modules.length);
  for (const row of modules) assert.equal(row.sha256, identity.module);
  assert.match(stdout, /\[Exit\] code=0/); assert.doesNotMatch(stdout + stderr, /CRASH|\[max-seconds\]/);
  const guest = dump(stdout, f.result, 544);
  const semantic = { ini: guest.readUInt32LE(0), registry: guest.readUInt32LE(4),
    regOpen: guest.readUInt32LE(16), regQuery: guest.readUInt32LE(20),
    messages: guest.readUInt32LE(24), lastKey: guest.readUInt32LE(28),
    commandLine: guest.subarray(32).toString('latin1').split('\0')[0],
    trace: stdout.split('\n').filter(s => /^\[(input-|dispatch-input)/.test(s)) };
  if (saving) {
    const { readSnapshot, decodeHost } = require('../lib/snapshot/format');
    const chunks = readSnapshot(snapshot), data = chunks.find(c => c.tag === 'HOST' && c.id === 'run-loop').data;
    // Session HOST records have a NUL-terminated version header before the
    // format-level host payload (lib/snapshot/session.js unpackPart).
    const host = decodeHost(data.subarray(data.indexOf(0) + 1));
    const loop = require('../lib/snapshot/codec').decode(host.json, host.blobs);
    const meta = JSON.parse(chunks.find(c => c.tag === 'META').data);
    semantic.snapshot = { inputArg: loop.inputArg, scheduledInput: loop.scheduledInput, batch: meta.batch,
      fingerprint: meta.fingerprint };
  }
  fs.writeFileSync(path.join(dir, 'semantic.json'), JSON.stringify(semantic, null, 2));
  assert.equal(semantic.ini, intro ? 5844 : 0, 'guest INI policy follows route contents');
  assert.equal(semantic.registry, intro ? 5844 : 0, 'guest registry policy follows route contents');
  assert.equal(semantic.commandLine.includes('-skip5844'), intro, 'guest command line follows route contents');
  assert(semantic.commandLine.includes('-base5844'));
  assert.equal(/\[input\] dump-mem at batch 4\b/.test(stdout), intro, 'intro scripted action follows same policy');
  if (!isEmpty && !absent) {
    assert.equal(semantic.messages, 3, 'all route messages consumed by guest, including restored suffix');
    assert.equal(semantic.lastKey, 65);
    const scheduled = semantic.trace.filter(s => s.startsWith('[input-schedule]') && s.includes('action=raw'));
    assert.deepEqual(scheduled.map(s => Number(s.match(/scheduledBatch=(\d+)/)[1])), loading ? [12, 16] : [2, 12, 16]);
    assert.match(stdout, /\[dispatch-input\].*wParam=0x42 lParam=0x2 /);
  } else assert.equal(semantic.messages, 0);
  if (saving) {
    assert.equal(semantic.snapshot.inputArg, SPEC, 'snapshot must retain literal file schedule, not absent inline argument');
    assert.equal(semantic.snapshot.batch, 6);
    assert.deepEqual(semantic.snapshot.scheduledInput, [
      { batch: 12, msg: 0x100, wParam: 66, lParam: 2 },
      { batch: 16, msg: 0x101, wParam: 65, lParam: 3221225473 },
    ]);
    assert.deepEqual(semantic.snapshot.fingerprint, require('../lib/snapshot/session').runFingerprint(argv.slice(1)));
  }
  if (loading) assert.doesNotMatch(stdout, /--input differs from the saved run/);
  console.log('PASS public policy ' + name);
}

async function main() {
  if (process.env.CLI5844_CONFIG) return preload();
  if (!process.argv.includes('--public')) {
    const source = fs.readFileSync(path.join(ROOT, 'test/run.js'), 'utf8');
    consumerContracts(source);
    const controls = [
      ['!INPUT_SPEC ||', "!getArg('input', null) ||"],
      ['!INPUT_SPEC ||', "!getArg('input-file', null) ||"],
      ["!hasFlag('no-skip-intro')", 'true'],
      ["hasFlag('skip-intro'))", 'false)'],
      ['perfProduction ? perfProduction.inputSpec : INPUT_SPEC, scheduledInput',
        "perfProduction ? perfProduction.inputSpec : getArg('input', null), scheduledInput"],
      ['perfProduction ? perfProduction.inputSpec : INPUT_SPEC, scheduledInput',
        "perfProduction ? perfProduction.inputSpec : getArg('input-file', null), scheduledInput"],
      ['perfProduction ? perfProduction.inputSpec : INPUT_SPEC, scheduledInput',
        'INPUT_SPEC, scheduledInput'],
    ];
    for (const [from, to] of controls) {
      const mutant = source.replace(from, to);
      assert.notEqual(mutant, source);
      assert.throws(() => consumerContracts(mutant), e => e.code === 'ERR_ASSERTION' &&
        /route must govern|snapshot retains/.test(e.message), 'wrong consumer fails a semantic contract');
    }
    console.log('PASS intro truthiness/flags and snapshot literal-spec/perf override; seven semantic controls'); return;
  }
  const outArg = process.argv.find(a => a.startsWith('--out=')); assert(outArg, '--out required');
  const out = path.resolve(outArg.slice(6)); fs.mkdirSync(out, { recursive: true });
  const selected = process.argv.find(a => a.startsWith('--case='));
  const cases = selected ? [selected.slice(7)] : ['route-inline', 'route-file', 'force-inline', 'force-file',
    'no-inline', 'no-file', 'both-inline', 'both-file', 'empty-inline', 'empty-file', 'absent',
    'save-inline', 'save-file', 'load-file-from-file', 'load-inline-from-inline',
    'load-inline-from-file', 'load-file-from-inline'];
  for (const name of cases) await publicCase(out, name);
  if (!selected) {
    const read = name => JSON.parse(fs.readFileSync(path.join(out, name, 'semantic.json'), 'utf8'));
    for (const policy of ['route', 'force', 'no', 'both', 'empty']) {
      assert.deepEqual(read(policy + '-inline'), read(policy + '-file'), policy + ': same guest state and complete input trace');
      const clean = mode => fs.readFileSync(path.join(out, policy + '-' + mode, 'stdout.log'), 'utf8')
        .split('\n').filter(s => !s.startsWith('Stats:')).join('\n');
      assert.equal(clean('inline'), clean('file'), policy + ': same stdout except wall-time Stats');
    }
    const suffix = trace => trace.filter(s => Number(s.match(/ batch=(\d+)/)[1]) >= 6)
      .map(s => s.replace(/(?:dequeueId|enqueueId)=\d+ /g, ''));
    for (const mode of ['file', 'inline']) for (const saved of ['file', 'inline']) {
      const original = read('save-' + saved), restored = read('load-' + mode + '-from-' + saved);
      const { snapshot, trace, ...guest } = original;
      const { trace: restoredTrace, ...restoredGuest } = restored;
      assert.deepEqual(restoredGuest, guest, 'fresh restore has the original final guest observations');
      assert.deepEqual(suffix(restoredTrace), suffix(trace), 'pending suffix trace matches original continuation (fresh observation IDs)');
    }
    console.log('PASS inline/file stdout equality and four original/fresh snapshot suffix comparisons');
  }
}
main().catch(e => { console.error(e.stack); process.exitCode = e.code === 75 ? 75 : 1; });
