'use strict';
// Authored native heap source capture. Worker-bearing restore is a separate,
// explicitly unimplemented contract; --capture validates live source state.
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawn } = require('node:child_process');
const { createHash } = require('node:crypto');
const fixture = require('./helpers/native-shared-heap-snapshot-5700.cjs');
const root = path.resolve(__dirname, '..');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

(async () => {
  const serial = !process.argv.includes('--parallel'), capture = process.argv.includes('--capture');
  const dormantSave = process.argv.includes('--dormant-save');
  const dormantLoad = process.argv.find(a => a.startsWith('--dormant-load='))?.split('=')[1];
  const dir = process.env.NATIVE_HEAP5700_OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'native-heap5700-'));
  fs.mkdirSync(dir, { recursive: true }); fs.mkdirSync(path.join(dir, 'workers'), { recursive: true });
  const spec = fixture(dormantSave || !!dormantLoad);
  const exe = dormantLoad ? path.join(path.dirname(dormantLoad), 'guest.exe') : path.join(dir, 'guest.exe');
  const saved = path.join(dir, 'native-heap.wasnap');
  if (!dormantLoad) fs.writeFileSync(exe, spec.bytes);
  else assert.deepEqual(fs.readFileSync(exe), spec.bytes, 'fresh exact authored PE');
  const wasm = path.join(root, 'build/wine-assembly.wasm'), pin = sha(fs.readFileSync(wasm));
  const args = ['test/run.js', '--exe=' + exe, '--wasm=' + wasm, '--no-build', '--threads',
    ...(serial ? ['--threads-serial'] : []), '--quiet-api', '--quiet-blocks', '--no-renderer',
    '--no-audio', '--batch-size=1000', '--thread-batch-size=1000', '--max-seconds=20',
    '--max-batches=200', '--clock=batch', '--tick-ms-per-batch=1', '--stuck-after=0',
    '--entropy-seed=5700', '--trace-api=OutputDebugStringA,HeapSize',
    '--dump=0x' + spec.state.toString(16) + ':64', ...(capture ? ['--snapshot-save=8:' + saved] : []),
    ...(dormantSave ? ['--snapshot-save=8:' + saved, '--snapshot-save-exit'] : []),
    ...(dormantLoad ? ['--snapshot-load=' + dormantLoad] : [])];
  const child = spawn(process.execPath, args, { cwd: root, env: { ...process.env,
    NATIVE_HEAP5700_OBSERVE: '1', CLI_WORKER_RECEIPTS: path.join(dir, 'workers'),
    NODE_OPTIONS: '--require=' + path.join(__dirname, 'helpers/native-shared-heap-snapshot-5700.cjs') +
      (process.env.NATIVE_HEAP5716_PROBE ? ' --require=' + path.join(__dirname, 'helpers/native-heap-actor-probe-5716.cjs') : ''),
  }, stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = '', stderr = '', start = null;
  try { start = fs.readFileSync('/proc/' + child.pid + '/stat', 'utf8').split(') ')[1].split(' ')[19]; } catch {}
  child.stdout.on('data', b => stdout += b); child.stderr.on('data', b => stderr += b);
  const timer = setTimeout(() => child.kill('SIGTERM'), 30000);
  const terminal = await new Promise((resolve, reject) => {
    child.once('error', reject); child.once('close', (code, signal) => resolve({ code, signal,
      stdoutEOF: child.stdout.readableEnded, stderrEOF: child.stderr.readableEnded }));
  }).finally(() => clearTimeout(timer));
  fs.writeFileSync(path.join(dir, 'stdout.log'), stdout); fs.writeFileSync(path.join(dir, 'stderr.log'), stderr);
  const rows = fs.readdirSync(path.join(dir, 'workers')).flatMap(f =>
    fs.readFileSync(path.join(dir, 'workers', f), 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse));
  const workers = rows.filter(r => r.type === 'worker-created').map(r => ({ ...r,
    exit: rows.find(e => e.pid === r.pid && e.observer === r.observer && e.type === 'worker-exit' && e.id === r.id),
    joins: rows.filter(e => e.pid === r.pid && e.observer === r.observer && e.type === 'terminate-joined' && e.id === r.id),
  }));
  const registration = rows.filter(r => r.type === 'actual-native-registration');
  fs.writeFileSync(path.join(dir, 'outcome.json'), JSON.stringify({
    mode: serial ? 'native-serial' : 'native-parallel', capture, dormantSave, dormantLoad, args, pid: child.pid, start,
    terminal, moduleSHA256: pin, exeSHA256: sha(spec.bytes), fields: spec.fields,
    saved: fs.existsSync(saved), workers, registration,
    authorityBarrier: rows.filter(r => r.type === 'authority-client-barrier-joined'),
  }, null, 2));
  assert.equal(sha(fs.readFileSync(wasm)), pin, 'consumed module unchanged');
  assert(terminal.stdoutEOF && terminal.stderrEOF, 'both actual stream EOFs');
  assert.equal(terminal.signal, null);
  assert.doesNotMatch(stdout + stderr, /\[max-seconds\]/);
  assert.equal(registration.length, dormantLoad ? 0 : 1, 'actual initialized native Worker census');
  if (!dormantLoad) {
    const r = registration[0];
    assert.equal(r.exports.get_current_thread_id, 2);
    assert.equal(r.row[0], r.exports.writer_cpu_id); assert.equal(r.row[1], r.endpoint);
    // Bit 4 is the export-depth marker: a snapshot-wrapped readExports may
    // observe either idle custody (2) or custody inside an export (6).
    assert([2, 6].includes(r.row[3]), 'registered CPU has transport custody');
    assert.equal(r.row[4], r.slot);
  }
  for (const w of workers) {
    assert(w.exit, w.label + ' actual exit'); assert(w.joins.length, w.label + ' actual terminate Promise join');
  }
  assert(rows.some(r => r.type === 'authority-client-barrier-joined'), 'authority/client retirement joined');
  if (dormantLoad) {
    assert.equal(terminal.code, 1, 'unimplemented native heap adoption remains a hard error');
    assert.match(stdout + stderr, /Heap restore needs cooperative single-process identity preparation/);
    assert.doesNotMatch(stdout + stderr, /\[snapshot\] loaded|5700:PASS|snapshot restore and rollback failed/);
    console.log('CONFIRMED prerequisite: actual heap-bearing native Worker restore guard, no fresh Worker created; ' + dir);
    return;
  }
  assert.equal(terminal.code, 0, stdout + stderr);
  if (dormantSave) {
    assert(fs.existsSync(saved));
    const chunks = require('../lib/snapshot/format').readSnapshot(saved);
    const meta = JSON.parse(chunks.find(c => c.tag === 'META').data);
    assert.equal(meta.workers.workers.length, 1); assert.equal(chunks.filter(c => c.tag === 'WRKR').length, 1);
    assert.doesNotMatch(stdout + stderr, /CS TID differs|5700:FAIL|trapped at/);
    console.log('PASS source-only capture: heap-bearing process + actual dormant native Worker; no waiter/restore claim; ' + dir);
    return;
  }
  assert.match(stdout, /\[Exit\] code=37/); assert.doesNotMatch(stdout, /5700:FAIL/);
  if (capture) {
    assert(fs.existsSync(saved), 'heap-bearing owned native Worker snapshot saved');
    const format = require('../lib/snapshot/format'), codec = require('../lib/snapshot/codec');
    const chunks = format.readSnapshot(saved), meta = JSON.parse(chunks.find(c => c.tag === 'META').data);
    const chunk = chunks.find(c => c.tag === 'HOST' && c.id === 'shared-heap');
    const part = format.decodeHost(chunk.data.subarray(chunk.data.indexOf(0) + 1));
    const heap = codec.decode(part.json, part.blobs);
    fs.writeFileSync(path.join(dir, 'census.json'), JSON.stringify({ meta, holders: heap.holders,
      state: { ...heap.state, bytes: { length: heap.state.bytes.length, sha256: sha(heap.state.bytes) } } }, null, 2));
    assert.equal(chunks.filter(c => c.tag === 'WRKR').length, 1, 'live actual Worker globals');
    assert.equal(meta.workers.workers.length, 1);
    assert.deepEqual(heap.holders.map(h => h.tid), [1, 2]);
    const process = heap.state.identities[0], section = heap.state.sections[0];
    assert.equal(heap.state.identities.length, 1);
    assert.deepEqual(process.threads.map(t => t.tid), [1, 2]);
    assert.equal(section.owner.tid, 1); assert.equal(section.recursion, 2);
    assert.deepEqual(section.waiters.map(t => t.tid), [2], 'native waiter at save');
    for (const actor of [section.owner, ...section.waiters]) {
      assert.equal(actor.process, process.process); assert.equal(actor.session, process.session);
      assert.equal(actor.processIncarnation, process.incarnation);
      assert.equal(actor.tidIncarnation, heap.holders.find(h => h.tid === actor.tid).incarnation);
    }
    assert.doesNotMatch(stdout + stderr, /CS TID differs|trapped at/);
  }
  console.log('PASS ordinary public heap/globalCS native ' + (serial ? 'serial' : 'parallel') +
    (capture ? ' capture' : ' baseline') + '; actual Worker registration/exit/terminate joins; ' + dir);
})().catch(error => { console.error(error); process.exitCode = 1; });
