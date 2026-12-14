'use strict';
// One authored Win98 heap/queued-CS native Worker, restored over a fresh boot.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { spawn } = require('node:child_process');
const { createHash } = require('node:crypto');
const fixture = require('./helpers/native-shared-heap-snapshot-5700.cjs');
const root = path.resolve(__dirname, '..');
const hash = b => createHash('sha256').update(b).digest('hex');
const format = require('../lib/snapshot/format'), codec = require('../lib/snapshot/codec');
const unpack = c => format.decodeHost(c.data.subarray(c.data.indexOf(0) + 1));
const stateOf = c => { const p = unpack(c); return codec.decode(p.json, p.blobs); };
const repack = (c, state) => { const p = codec.encode(state); return { ...c, data: Buffer.concat([
  c.data.subarray(0, c.data.indexOf(0) + 1), format.encodeHost(p.json, p.blobs)]) }; };
async function cli(dir, load, { red = false, parallel = false, probe = 'normal', observed = true } = {}) {
  fs.mkdirSync(dir, { recursive: true });
  const files = ['lib/snapshot/shared-heap-part.js', 'lib/snapshot/session.js', 'lib/snapshot/registry.js',
    'lib/guest-thread-host.js', 'lib/guest-worker.js', 'lib/worker-imports.js', 'lib/guest-rpc.js', 'lib/thread-manager.js',
    'lib/host-imports.js', 'test/run.js', 'src/13-exports.wat', 'test/test-native-heap-restore-5728.cjs',
    'test/helpers/native-heap-restore-5728.cjs', 'test/helpers/native-shared-heap-snapshot-5700.cjs'];
  const pins = () => Object.fromEntries(files.map(f => [f, hash(fs.readFileSync(path.join(root, f)))]));
  const consumed = pins(); fs.writeFileSync(path.join(dir, 'consumption.json'), JSON.stringify(consumed, null, 2));
  const spec = fixture(), exe = load ? path.join(path.dirname(load), 'guest.exe') : path.join(dir, 'guest.exe');
  if (!load) fs.writeFileSync(exe, spec.bytes);
  assert.deepEqual(fs.readFileSync(exe), spec.bytes);
  const saved = path.join(dir, 'native-heap.wasnap');
  const module = path.join(root, 'build/wine-assembly.wasm'), pin = hash(fs.readFileSync(module));
  const receipts = path.join(dir, 'workers'); fs.mkdirSync(receipts, { recursive: true });
  const args = ['test/run.js', '--exe=' + exe, '--wasm=' + module, '--no-build', '--threads',
    ...(parallel ? [] : ['--threads-serial']), '--quiet-api', '--quiet-blocks', '--no-renderer', '--no-audio',
    '--batch-size=1000', '--thread-batch-size=1000', '--max-seconds=20', '--max-batches=200', '--clock=batch',
    '--tick-ms-per-batch=1', '--stuck-after=0', '--entropy-seed=5700', '--trace-api=OutputDebugStringA,HeapSize',
    '--dump=0x' + spec.state.toString(16) + ':64', load ? '--snapshot-load=' + load : '--snapshot-save=8:' + saved];
  const p = spawn(process.execPath, args, { cwd: root, env: { ...process.env,
    NATIVE_HEAP5700_OBSERVE: '1', CLI_WORKER_RECEIPTS: receipts,
    HEAP5728_PROBE: probe, HEAP5728_EVIDENCE: dir,
    NODE_OPTIONS: '--require=' + path.join(__dirname, 'helpers/native-shared-heap-snapshot-5700.cjs') +
      (observed ? ' --require=' + path.join(__dirname, 'helpers/native-heap-restore-5728.cjs') : ''),
  }, stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = '', stderr = ''; p.stdout.on('data', b => stdout += b); p.stderr.on('data', b => stderr += b);
  const start = fs.readFileSync('/proc/' + p.pid + '/stat', 'utf8').split(') ')[1].split(' ')[19];
  const terminal = await new Promise((resolve, reject) => {
    p.once('error', reject); p.once('close', (code, signal) => resolve({ code, signal,
      stdoutEOF: p.stdout.readableEnded, stderrEOF: p.stderr.readableEnded }));
  });
  fs.writeFileSync(path.join(dir, 'stdout.log'), stdout); fs.writeFileSync(path.join(dir, 'stderr.log'), stderr);
  const rows = fs.readdirSync(receipts).flatMap(f => fs.readFileSync(path.join(receipts, f), 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse));
  const workers = rows.filter(r => r.type === 'worker-created').map(w => ({ ...w,
    exit: rows.find(r => r.type === 'worker-exit' && r.pid === w.pid && r.observer === w.observer && r.id === w.id),
    joins: rows.filter(r => r.type === 'terminate-joined' && r.pid === w.pid && r.observer === w.observer && r.id === w.id) }));
  fs.writeFileSync(path.join(dir, 'outcome.json'), JSON.stringify({ args, load, red, pid: p.pid, start, terminal,
    moduleSHA256: pin, exeSHA256: hash(spec.bytes), workers }, null, 2));
  assert.equal(hash(fs.readFileSync(module)), pin); assert(terminal.stdoutEOF && terminal.stderrEOF);
  assert.deepEqual(pins(), consumed, 'actual consumed source stable');
  assert.equal(terminal.signal, null); assert.doesNotMatch(stdout + stderr, /\[max-seconds\]/);
  for (const w of workers) { assert(w.exit, w.label + ' actual exit'); assert(w.joins.length, w.label + ' terminate joined'); }
  if (red) {
    assert.equal(terminal.code, 1); assert.match(stdout + stderr, /Heap restore needs cooperative single-process identity preparation/);
    assert.doesNotMatch(stdout + stderr, /\[snapshot\] loaded|5700:PASS|snapshot restore and rollback failed/);
    console.log('PASS causal RED: existing live-Worker heap snapshot restore guard; ' + dir); return;
  }
  if (probe !== 'normal') {
    assert.equal(terminal.code, 1, stdout + stderr);
    assert.match(stdout, /5728:rollback-memory-globals-registry-session-heap-workers:PASS/);
    assert.doesNotMatch(stdout + stderr, /\[snapshot\] loaded|5700:PASS|snapshot restore and rollback failed/);
    return { stdout, stderr, workers, rows };
  }
  assert.equal(terminal.code, 0, stdout + stderr); assert.match(stdout, /\[Exit\] code=37/);
  assert.match(stdout, /5700:PASS/); assert.doesNotMatch(stdout + stderr, /trapped at|5700:FAIL/);
  if (load) assert.match(stdout, /\[snapshot\] loaded/);
  console.log('PASS actual native heap ' + (load ? 'fresh restore' : 'source capture') + ' public37; ' + dir);
  return { stdout, stderr, workers, rows, saved, pid: p.pid, start };
}
// Exhaustive raw byte comparison of the sparse memory images, without any
// masked range or rewritten endpoint. Retain the original binary images too.
function memoryDiff(a, b) {
  const PAGE = require('../lib/snapshot/wasm-state').PAGE;
  const pages = data => {
    const n = data.readUInt32LE(0), bitmap = data.subarray(8, 8 + Math.ceil(n / 8)), map = new Map();
    let off = 8 + bitmap.length;
    for (let pg = 0; pg < n; pg++) if (bitmap[pg >> 3] & (1 << (pg & 7))) {
      map.set(pg, data.subarray(off, off + PAGE)); off += PAGE;
    }
    assert.equal(off, data.length, 'complete sparse image parsed');
    return map;
  };
  const x = pages(a), y = pages(b), zero = Buffer.alloc(PAGE), ranges = [];
  let bytes = 0;
  for (const pg of [...new Set([...x.keys(), ...y.keys()])].sort((a, b) => a - b)) {
    const left = x.get(pg) || zero, right = y.get(pg) || zero;
    for (let i = 0; i < PAGE;) {
      if (left[i] === right[i]) { i++; continue; }
      const start = i; while (i < PAGE && left[i] !== right[i]) { bytes++; i++; }
      ranges.push({ address: pg * PAGE + start, before: left.subarray(start, i).toString('hex'), after: right.subarray(start, i).toString('hex') });
    }
  }
  return { sourceSHA256: hash(a), freshSHA256: hash(b), bytes, ranges, masks: [] };
}
(async () => {
  const dir = path.resolve(process.env.NATIVE_HEAP5700_OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'heap-restore5728-')));
  fs.mkdirSync(dir, { recursive: true });
  const load = process.argv.find(a => a.startsWith('--load='))?.slice(7), parallel = process.argv.includes('--parallel');
  if (load) return cli(dir, path.resolve(load), { red: process.argv.includes('--red'), parallel,
    observed: process.argv.includes('--observed'), probe: process.argv.find(a => a.startsWith('--probe='))?.slice(8) || 'normal' });
  const source = await cli(dir, null, { parallel }), saved = source.saved;
  const chunks = format.readSnapshot(saved), meta = JSON.parse(chunks.find(c => c.tag === 'META').data);
  const heap = stateOf(chunks.find(c => c.tag === 'HOST' && c.id === 'shared-heap'));
  assert.equal(chunks.filter(c => c.tag === 'WRKR').length, 1); assert.equal(meta.workers.workers.length, 1);
  assert.deepEqual(heap.holders.map(h => h.tid), [1, 2]);
  assert.equal(heap.state.sections[0].owner.tid, 1); assert.equal(heap.state.sections[0].recursion, 2);
  assert.deepEqual(heap.state.sections[0].waiters.map(w => w.tid), [2]);
  const freshDir = path.join(dir, 'fresh'), fresh = await cli(freshDir, saved, { parallel });
  const memory = text => text.slice(text.indexOf('Hexdump ')).trim();
  assert.equal(memory(fresh.stdout), memory(source.stdout), 'exact public guest DWORD state');
  const suffix = text => text.split('\n').filter(l => /HeapSize\(|raw EAX; HeapSize|5700:PASS|\[Exit\]/.test(l));
  assert.deepEqual(suffix(fresh.stdout), suffix(source.stdout), 'exact public API suffix');
  const p = format.decodeHost(fs.readFileSync(path.join(freshDir, 'restored-heap.host')));
  const restored = codec.decode(p.json, p.blobs), logical = require('../lib/snapshot/shared-heap-part').logicalState;
  assert.equal(codec.digest(logical(heap.state)), codec.digest(logical(restored.state)), 'every logical heap byte, allocator field and CS actor');
  const old = heap.state.identities[0], next = restored.state.identities[0];
  for (const key of ['process', 'session', 'incarnation']) assert.notEqual(old[key], next[key]);
  old.threads.forEach((t, i) => { assert.equal(t.tid, next.threads[i].tid); assert.notEqual(t.incarnation, next.threads[i].incarnation); });
  const adopted = JSON.parse(fs.readFileSync(path.join(freshDir, 'adoption.json'))).registrations;
  assert.equal(adopted.length, 1); assert.equal(adopted[0].values.get_current_thread_id, 2);
  const original = source.rows.find(r => r.type === 'actual-native-registration'); assert(original);
  assert.notEqual(source.pid, fresh.pid, 'new actual process transport');
  const diff = memoryDiff(chunks.find(c => c.tag === 'MEMM').data, fs.readFileSync(path.join(freshDir, 'restored-memory.bin')));
  fs.writeFileSync(path.join(dir, 'raw-memory-diff.json'), JSON.stringify(diff, null, 2));
  const cases = [
    ['omitted-waiter', x => { x.state.sections[0].waiters = []; }, /section bytes|waiter/],
    ['duplicate-waiter', x => { x.state.sections[0].waiters.push({ ...x.state.sections[0].waiters[0] }); }, /duplicate owner\/waiter|section bytes/],
    ['wrong-incarnation', x => { x.state.sections[0].waiters[0].tidIncarnation += ':wrong'; }, /foreign|stale/],
    ['birth', x => { x.holders[1].incarnation += ':wrong'; }, /source incarnation/],
    ['namespace', x => { x.state.sections[0].owner.process = 'unowned'; }, /foreign|stale/],
  ];
  // This peer owns a different real authority and private heap. Failed target
  // restoration must leave its allocation bytes and recursive CS untouched.
  const peerReceipts = path.join(dir, 'peer-workers'); fs.mkdirSync(peerReceipts, { recursive: true });
  process.env.CLI_WORKER_RECEIPTS = peerReceipts; require('./helpers/cli-worker-observer.cjs');
  const { NamedEventAuthority, NamedEventClient } = require('../lib/named-event-authority');
  const owner = new NamedEventAuthority(), peer = new NamedEventClient(owner.endpoint);
  const birth = fs.readFileSync('/proc/self/stat', 'utf8').split(') ')[1].split(' ')[19];
  const request = (action, a = 0, b = 0, c = 0, d = 0) => peer._call({ op: 'sharedHeap',
    action, a, b, c, d, processKey: process.pid + ':' + birth });
  const handle = request(1).value, address = request(3, handle, 8, 64).value;
  request(20, address, 1, 0, 900); request(21, address, 1, 0, 900);
  request(22, address, 1, 0, 900); request(22, address, 1, 0, 900);
  request(11, address + 32, 4, 0xa5728bcd);
  const words = () => Array.from({ length: 16 }, (_, i) => request(10, address + 4*i, 4).value);
  const peerBefore = words();
  try {
  for (const [name, change, error] of cases) {
    const target = path.join(dir, name + '.wasnap');
    format.writeSnapshot(target, chunks.map(c => {
      if (c.tag !== 'HOST' || c.id !== 'shared-heap') return c;
      const state = stateOf(c); change(state); return repack(c, state);
    }));
    const result = await cli(path.join(dir, name), target, { parallel, probe: 'corrupt' });
    assert.match(result.stdout + result.stderr, error);
    assert.deepEqual(words(), peerBefore, 'independent peer through ' + name);
  }
  const missing = path.join(dir, 'missing-host.wasnap');
  format.writeSnapshot(missing, chunks.filter(c => !(c.tag === 'HOST' && c.id === 'shared-heap')));
  const rejected = await cli(path.join(dir, 'missing-host'), missing, { parallel, probe: 'corrupt' });
  assert.match(rejected.stderr, /missing HOST\/shared-heap/);
  assert.deepEqual(words(), peerBefore, 'independent peer through missing part');
  const failed = await cli(path.join(dir, 'commit-failure'), saved, { parallel, probe: 'commit-failure' });
  assert.match(failed.stderr, /5728:later-participant-commit-failure/);
  assert.deepEqual(words(), peerBefore, 'independent peer through later commit failure');
  fs.writeFileSync(path.join(dir, 'peer.json'), JSON.stringify({ before: peerBefore, after: words(),
    independentAuthority: true }, null, 2));
  } finally { await peer.shutdown(); await owner.retire(); }
  fs.writeFileSync(path.join(dir, 'equivalence.json'), JSON.stringify({ public: 'guest37/exact DWORD state and API suffix',
    publicMemorySHA256: hash(memory(source.stdout)), publicSuffixSHA256: hash(JSON.stringify(suffix(source.stdout))),
    logical: codec.digest(logical(heap.state)), rawMemoryEqual: diff.bytes === 0, rawDiff: 'raw-memory-diff.json',
    physical: { source: { pid: source.pid, start: source.start, endpoint: original.endpoint, worker: original.worker },
      fresh: { pid: fresh.pid, start: fresh.start, endpoint: adopted[0].endpoint, worker: adopted[0].worker },
      note: 'Endpoint numbers are process-local counters; never force equality or inequality across fresh processes.' },
    source: original, adopted, controls: cases.map(c => c[0]).concat(['missing-host', 'later-participant-commit-failure']) }, null, 2));
  console.log('PASS one native Worker source/fresh37 logical heap equivalence, raw diff retained, 7 rollback controls; ' + dir);
})().catch(e => { console.error(e); process.exitCode = 1; });
