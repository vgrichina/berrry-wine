'use strict';
// Two real native Win98 heap/CS waiters: original/fresh FIFO and transaction undo.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { spawn } = require('node:child_process');
const { randomUUID, createHash } = require('node:crypto');
const fixture = require('./helpers/native-heap-fifo-5740.cjs');
const root = path.resolve(__dirname, '..');
const hash = b => createHash('sha256').update(b).digest('hex');
const format = require('../lib/snapshot/format'), codec = require('../lib/snapshot/codec');
const writeSnapshot = (file,chunks) => format.writeSnapshot(file,chunks.map(c=>({...c,compress:!['META','DIGS'].includes(c.tag)})));
const unpack = c => format.decodeHost(c.data.subarray(c.data.indexOf(0) + 1));
const stateOf = c => { const p = unpack(c); return codec.decode(p.json, p.blobs); };
const repack = (c, state) => { const p = codec.encode(state); return { ...c, data: Buffer.concat([
  c.data.subarray(0, c.data.indexOf(0) + 1), format.encodeHost(p.json, p.blobs)]) }; };
async function cli(dir, load, { red = false, parallel = false, probe = 'normal', observed = true } = {}) {
  fs.mkdirSync(dir, { recursive: true });
  const files = ['lib/snapshot/shared-heap-part.js', 'lib/snapshot/session.js', 'lib/snapshot/registry.js',
    'lib/guest-thread-host.js', 'lib/guest-worker.js', 'lib/worker-imports.js', 'lib/guest-rpc.js', 'lib/thread-manager.js',
    'lib/host-imports.js', 'test/run.js', 'src/13-exports.wat', 'test/test-native-heap-fifo-5740.cjs',
    'test/helpers/native-heap-fifo-5740.cjs', 'test/helpers/native-shared-heap-snapshot-5700.cjs',
    'test/helpers/mini-pe.js','test/helpers/cli-worker-observer.cjs','lib/process-boot.js',
    'lib/snapshot/codec.js','lib/snapshot/format.js','lib/snapshot/wasm-state.js'];
  const pins = () => Object.fromEntries(files.map(f => [f, hash(fs.readFileSync(path.join(root, f)))]));
  assert.match(fs.readFileSync(path.join(root,'lib/process-boot.js'),'utf8'), /checkLoadPeEntry\(\(await owner\.call\('load_pe', staged\)\) >>> 0\)/);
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
    '--dump=0x' + spec.state.toString(16) + ':64', load ? '--snapshot-load=' + load : '--snapshot-save=16:' + saved];
  fs.writeFileSync(path.join(dir,'inputs-before-execution.json'),JSON.stringify({
    exeSHA256:hash(spec.bytes),moduleSHA256:pin,sources:consumed,node:process.version,
    args,weightedSlots:3,conservativeContextBudgetMiB:1536,
  },null,2));
  const p = spawn(process.execPath, args, { cwd: root, env: { ...process.env,
    NATIVE_HEAP5700_OBSERVE: '1', CLI_WORKER_RECEIPTS: receipts,
    HEAP5740_PROBE: probe, HEAP5740_EVIDENCE: dir,
    NODE_OPTIONS: '--require=' + path.join(__dirname, 'helpers/native-shared-heap-snapshot-5700.cjs') +
      (observed ? ' --require=' + path.join(__dirname, 'helpers/native-heap-fifo-5740.cjs') : ''),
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
    assert.equal(terminal.code, 1); assert.match(stdout + stderr, /Heap native restore needs exactly one owned native TID2 descriptor/);
    assert.doesNotMatch(stdout + stderr, /\[snapshot\] loaded|5740:PASS|snapshot restore and rollback failed/);
    console.log('PASS causal RED: existing live-Worker heap snapshot restore guard; ' + dir); return;
  }
  if (probe !== 'normal') {
    assert.equal(terminal.code, 1, stdout + stderr);
    assert.match(stdout, /5740:rollback-memory-globals-registry-session-heap-workers:PASS/);
    assert.doesNotMatch(stdout + stderr, /\[snapshot\] loaded|5740:PASS|snapshot restore and rollback failed/);
    return { stdout, stderr, workers, rows };
  }
  assert.equal(terminal.code, 0, stdout + stderr); assert.match(stdout, /\[Exit\] code=37/);
  assert.match(stdout, /5740:PASS/); assert.doesNotMatch(stdout + stderr, /trapped at|5740:FAIL/);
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
  const dir = path.resolve(process.env.NATIVE_HEAP5700_OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'heap-restore5740-')));
  fs.mkdirSync(dir, { recursive: true });
  const load = process.argv.find(a => a.startsWith('--load='))?.slice(7), parallel = process.argv.includes('--parallel');
  if (load) return cli(dir, path.resolve(load), { red: process.argv.includes('--red'), parallel,
    observed: process.argv.includes('--observed'), probe: process.argv.find(a => a.startsWith('--probe='))?.slice(8) || 'normal' });
  const source = await cli(dir, null, { parallel }), saved = source.saved;
  const chunks = format.readSnapshot(saved), meta = JSON.parse(chunks.find(c => c.tag === 'META').data);
  const heap = stateOf(chunks.find(c => c.tag === 'HOST' && c.id === 'shared-heap'));
  assert.equal(chunks.filter(c => c.tag === 'WRKR').length, 2); assert.equal(meta.workers.workers.length, 2);
  assert.deepEqual(heap.holders.map(h => h.tid), [1, 2, 3]);
  assert.equal(heap.state.sections[0].owner.tid, 1); assert.equal(heap.state.sections[0].recursion, 2);
  assert.deepEqual(heap.state.sections[0].waiters.map(w => w.tid), [2, 3]);
  fs.writeFileSync(path.join(dir,'capture-census.json'),JSON.stringify({holders:heap.holders,
    identities:heap.state.identities,section:heap.state.sections[0],workers:meta.workers},null,2));
  if (process.argv.includes('--capture')) return;
  if (process.argv.includes('--red')) return cli(path.join(dir, 'red'), saved, { parallel, red: true, observed: true });
  const freshDir = path.join(dir, 'fresh'), fresh = await cli(freshDir, saved, { parallel });
  const memory = text => text.slice(text.indexOf('Hexdump ')).trim();
  assert.equal(memory(fresh.stdout), memory(source.stdout), 'exact public guest DWORD state');
  const suffix = text => text.split('\n').filter(l => /HeapSize\(|raw EAX; HeapSize|5740:(PASS|recursive-no-grant|completed)|\[Exit\]/.test(l));
  assert.deepEqual(suffix(fresh.stdout), suffix(source.stdout), 'exact public API suffix');
  const p = format.decodeHost(fs.readFileSync(path.join(freshDir, 'restored-heap.host')));
  const restored = codec.decode(p.json, p.blobs), logical = require('../lib/snapshot/shared-heap-part').logicalState;
  assert.equal(codec.digest(logical(heap.state)), codec.digest(logical(restored.state)), 'every logical heap byte, allocator field and CS actor');
  const old = heap.state.identities[0], next = restored.state.identities[0];
  assert.equal(restored.state.identities.length,1);
  assert.deepEqual(restored.holders.map(h=>h.tid),[1,2,3]);
  assert.equal(new Set(next.threads.map(t=>t.incarnation)).size,3,'fresh birth bijection');
  assert.deepEqual(restored.holders.map(h=>h.incarnation),next.threads.map(t=>t.incarnation));
  for (const key of ['process', 'session', 'incarnation']) assert.notEqual(old[key], next[key]);
  old.threads.forEach((t, i) => { assert.equal(t.tid, next.threads[i].tid); assert.notEqual(t.incarnation, next.threads[i].incarnation); });
  const adopted = JSON.parse(fs.readFileSync(path.join(freshDir, 'adoption.json'))).registrations;
  assert.equal(adopted.length, 2); assert.deepEqual(adopted.map(a => a.values.get_current_thread_id), [2,3]);
  for (const k of ['worker','slot']) assert.equal(new Set(adopted.map(a=>a[k])).size,2,k+' distinct actual links');
  for (const k of ['writer_cpu_id','writer_cpu_row']) assert.equal(new Set(adopted.map(a=>a.values[k])).size,2,k+' distinct physical registrations');
  const original = source.rows.find(r => r.type === 'actual-native-registration'); assert(original);
  assert.notEqual(source.pid, fresh.pid, 'new actual process transport');
  const diff = memoryDiff(chunks.find(c => c.tag === 'MEMM').data, fs.readFileSync(path.join(freshDir, 'restored-memory.bin')));
  fs.writeFileSync(path.join(dir, 'raw-memory-diff.json'), JSON.stringify(diff, null, 2));
  const savedGlobals=JSON.parse(chunks.find(c=>c.tag==='GLOB').data);
  const freshGlobals=JSON.parse(fs.readFileSync(path.join(freshDir,'restored-globals.json')));
  const freshSnaps=JSON.parse(fs.readFileSync(path.join(freshDir,'restored-worker-snaps.json')));
  const globalsDiff=[];
  const compare=(label,a,b)=>{
    assert.deepEqual(Object.keys(a),Object.keys(b),label+' global census');
    for(const key of Object.keys(a)) if(JSON.stringify(a[key])!==JSON.stringify(b[key]))
      globalsDiff.push({instance:label,global:key,before:a[key],after:b[key]});
  };
  for(let i=0;i<savedGlobals.length;i++) compare('main'+i,savedGlobals[i],freshGlobals[i]);
  const js=[];
  for(const c of chunks.filter(c=>c.tag==='WRKR')) {
    const before=JSON.parse(c.data),after=freshSnaps.find(s=>s.slot===Number(c.id)).snap;
    compare('worker-slot'+c.id,before.globals,after.globals);
    js.push({slot:c.id,sourceSHA256:hash(JSON.stringify(before.js)),freshSHA256:hash(JSON.stringify(after.js)),
      firstDifference:require('../lib/snapshot/session').firstDiff(before.js,after.js,'$')});
  }
  fs.writeFileSync(path.join(dir,'raw-globals-diff.json'),JSON.stringify({globalsDiff,workerJS:js,masks:[]},null,2));
  const cases = [
    ['omitted-waiter', x => { x.state.sections[0].waiters.pop(); }, /section bytes|waiter/],
    ['duplicate-waiter', x => { x.state.sections[0].waiters.push({ ...x.state.sections[0].waiters[0] }); }, /duplicate owner\/waiter|section bytes/],
    ['wrong-incarnation', x => { x.state.sections[0].waiters[0].tidIncarnation += ':wrong'; }, /foreign|stale/],
    ['birth', x => { x.holders[2].incarnation += ':wrong'; }, /source incarnation/],
    ['namespace', x => { x.state.sections[0].owner.process = 'unowned'; }, /foreign|stale/],
  ];
  // This peer owns a different real authority and private heap. Failed target
  // restoration must leave its allocation bytes and recursive CS untouched.
  const peerReceipts = path.join(dir, 'peer-workers'); fs.mkdirSync(peerReceipts, { recursive: true });
  process.env.CLI_WORKER_RECEIPTS = peerReceipts; require('./helpers/cli-worker-observer.cjs');
  const { NamedEventAuthority, NamedEventClient } = require('../lib/named-event-authority');
  const owner = new NamedEventAuthority(), peer = new NamedEventClient(owner.endpoint);
  const birth = fs.readFileSync('/proc/self/stat', 'utf8').split(') ')[1].split(' ')[19];
  const session=peer._call({op:'heapSession'}), actor={tid:1,incarnation:randomUUID()};
  peer._call({op:'heapRegister',identity:{process:process.pid+':'+birth+':peer5740',session,incarnation:randomUUID(),threads:[actor]}});
  const request = (action, a = 0, b = 0, c = 0, d = 0) => peer._call({ op: 'sharedHeap',
    action, a, b, c, d, actor });
  const handle = request(1).value, address = request(3, handle, 8, 64).value;
  request(20, address, 1, 0, 900); request(21, address, 1, 0, 900);
  request(22, address, 1, 0, 900); request(22, address, 1, 0, 900);
  request(11, address + 32, 4, 0xa5740bcd);
  const words = () => Array.from({ length: 16 }, (_, i) => request(10, address + 4*i, 4).value);
  const peerBefore = words(), peerStateBefore=await owner.control({op:'export',sessions:[session]});
  const checkPeer=async name=>{assert.deepEqual(words(),peerBefore,name+' public peer bytes');
    assert.deepEqual(await owner.control({op:'export',sessions:[session]}),peerStateBefore,name+' entire independent owned peer');};
  try {
  for (const [name, change, error] of cases) {
    const target = path.join(dir, name + '.wasnap');
    writeSnapshot(target, chunks.map(c => {
      if (c.tag !== 'HOST' || c.id !== 'shared-heap') return c;
      const state = stateOf(c); change(state); return repack(c, state);
    }));
    const result = await cli(path.join(dir, name), target, { parallel, probe: 'corrupt' });
    assert.match(result.stdout + result.stderr, error);
    await checkPeer(name);
  }
  const missing = path.join(dir, 'missing-host.wasnap');
  writeSnapshot(missing, chunks.filter(c => !(c.tag === 'HOST' && c.id === 'shared-heap')));
  const rejected = await cli(path.join(dir, 'missing-host'), missing, { parallel, probe: 'corrupt' });
  assert.match(rejected.stderr, /missing HOST\/shared-heap/);
  await checkPeer('missing part');
  for (const name of ['duplicate-logical','swapped-logical']) {
    const target=path.join(dir,name+'.wasnap');
    writeSnapshot(target,chunks.map(c=>{
      if(c.tag!=='META') return c;
      const m=JSON.parse(c.data), w=m.workers.workers;
      if(name==='duplicate-logical') w[1].tid=w[0].tid;
      else [w[0].tid,w[1].tid]=[w[1].tid,w[0].tid];
      return {...c,data:Buffer.from(JSON.stringify(m))};
    }));
    const r=await cli(path.join(dir,name),target,{parallel,probe:'corrupt'});
    assert.match(r.stderr,/bijection/); await checkPeer(name);
  }
  for (const probe of ['after-first','during-second']) {
    const r=await cli(path.join(dir,probe),saved,{parallel,probe});
    assert.match(r.stderr,probe==='after-first'?/5740:after-first-native-adoption/:/no global __5740_unknown_global here/);
    await checkPeer(probe);
  }
  const failed = await cli(path.join(dir, 'commit-failure'), saved, { parallel, probe: 'commit-failure' });
  assert.match(failed.stderr, /5740:later-participant-commit-failure/);
  await checkPeer('later commit failure');
  fs.writeFileSync(path.join(dir, 'peer.json'), JSON.stringify({ before: peerBefore, after: words(),
    independentAuthority: true, exactWholeStateSHA256:codec.digest(peerStateBefore),allAllocatorFieldsAndBytesUnchanged:true }, null, 2));
  } finally { await peer.shutdown(); await owner.retire(); }
  fs.writeFileSync(path.join(dir, 'equivalence.json'), JSON.stringify({ public: 'guest37/exact DWORD state and API suffix',
    publicMemorySHA256: hash(memory(source.stdout)), publicSuffixSHA256: hash(JSON.stringify(suffix(source.stdout))),
    logical: codec.digest(logical(heap.state)), rawMemoryEqual: diff.bytes === 0, rawDiff: 'raw-memory-diff.json',
    physical: { source: { pid: source.pid, start: source.start, endpoint: original.endpoint, worker: original.worker },
      fresh: { pid: fresh.pid, start: fresh.start, endpoint: adopted[0].endpoint, worker: adopted[0].worker },
      note: 'Endpoint numbers are process-local counters; never force equality or inequality across fresh processes.' },
    source: source.rows.filter(r=>r.type==='actual-native-registration'), adopted,
    controls: cases.map(c => c[0]).concat(['missing-host','duplicate-logical','swapped-logical',
      'after-first','during-second','later-participant-commit-failure']) }, null, 2));
  console.log('PASS two native FIFO waiters source/fresh37, logical heap, raw state retained, 11 rollback controls; ' + dir);
})().catch(e => { console.error(e); process.exitCode = 1; });
