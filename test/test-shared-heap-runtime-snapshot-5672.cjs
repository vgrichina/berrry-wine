'use strict';
// Original 5644 authored public Win32 guest, through the real CLI/container.
// Cooperative execution; no claim about parallel guest Workers.
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawn } = require('node:child_process');
const { createHash } = require('node:crypto');
const fixture = require('./helpers/shared-heap-snapshot-5672.cjs');
const format = require('../lib/snapshot/format');
const codec = require('../lib/snapshot/codec');
const { logicalState } = require('../lib/snapshot/shared-heap-part');
const root = path.resolve(__dirname, '..');
const modulePath = path.join(root, 'build/wine-assembly.wasm');
const moduleHash = () => createHash('sha256').update(fs.readFileSync(modulePath)).digest('hex');
const modulePin = moduleHash();
let sequence = 0;

async function cli(exe, args, probe, extraEnv = {}, expectedCode = probe && probe !== 'normal' ? 1 : 0) {
  assert.equal(moduleHash(), modulePin, 'same pinned module before every CLI');
  const env = { ...process.env, ...extraEnv };
  if (probe) {
    env.HEAP5672_PROBE = probe;
    env.NODE_OPTIONS = (env.NODE_OPTIONS || '') + ' --require=' + path.join(__dirname, 'helpers/shared-heap-snapshot-probe-5672.cjs');
  }
  const child = spawn(process.execPath, ['test/run.js', '--exe=' + exe, '--no-build',
    '--wasm=' + modulePath, '--no-threads', '--quiet-api',
    '--quiet-blocks', '--no-renderer', '--no-audio', '--batch-size=1000', '--max-seconds=20',
    '--max-batches=200', '--clock=batch', '--tick-ms-per-batch=1', '--stuck-after=0',
    '--entropy-seed=5644', '--trace-api=OutputDebugStringA,HeapSize', ...args],
  { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = '', stderr = '';
  let start = null;
  try { start = fs.readFileSync('/proc/' + child.pid + '/stat', 'utf8').split(') ')[1].split(' ')[19]; } catch {}
  child.stdout.on('data', b => { stdout += b; }); child.stderr.on('data', b => { stderr += b; });
  const timer = setTimeout(() => child.kill('SIGTERM'), 40000);
  const terminal = await new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', (code, signal) => resolve({ code, signal,
      stdoutEOF: child.stdout.readableEnded, stderrEOF: child.stderr.readableEnded }));
  }).finally(() => clearTimeout(timer));
  fs.writeFileSync(path.join(path.dirname(exe), 'cli-' + (++sequence) + '-terminal.json'), JSON.stringify({
    pid: child.pid, start, args, probe, expectedCode, modulePin, terminal }, null, 2));
  assert.equal(moduleHash(), modulePin, 'same pinned module after every CLI');
  assert.equal(terminal.code, expectedCode, stdout + stderr);
  assert(terminal.stdoutEOF && terminal.stderrEOF);
  assert.doesNotMatch(stdout + stderr, /CRASH|\[max-seconds\]|snapshot restore and rollback failed/);
  return { stdout, stderr, terminal };
}
const unpack = c => {
  const end = c.data.indexOf(0);
  return { version: JSON.parse(c.data.subarray(0, end)).v, ...format.decodeHost(c.data.subarray(end + 1)) };
};
const stateOf = c => { const p = unpack(c); return codec.decode(p.json, p.blobs); };
const repack = (c, state) => {
  const p = unpack(c), encoded = codec.encode(state);
  return { ...c, data: Buffer.concat([Buffer.from(JSON.stringify({ v: p.version }) + '\0'), format.encodeHost(encoded.json, encoded.blobs)]) };
};
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shared-heap-runtime-5672-'));
  console.log('5672 artifacts ' + dir);
  try {
    for (const waiter of [false, true]) {
      const name = waiter ? 'waiter' : 'no-waiter', spec = fixture(waiter);
      const exe = path.join(dir, name + '.exe'), saved = path.join(dir, name + '.wasnap');
      fs.writeFileSync(exe, spec.bytes);
      const dump = '--dump=0x' + spec.state.toString(16) + ':64';
      const original = await cli(exe, ['--snapshot-save=5:' + saved, dump]);
      fs.writeFileSync(path.join(dir, name + '-original.log'), original.stdout + original.stderr);
      assert.match(original.stdout, /5644:PASS/); assert.match(original.stdout, /\[Exit\] code=37/);
      const chunks = format.readSnapshot(saved);
      assert(chunks.some(c => c.tag === 'HOST' && c.id === 'shared-heap'));
      const state = stateOf(chunks.find(c => c.tag === 'HOST' && c.id === 'shared-heap')).state;
      assert.equal(state.top, 120); assert.equal(state.sections[0].owner.tid, 1);
      assert.equal(state.sections[0].recursion, 2);
      assert.deepEqual(state.sections[0].waiters.map(w => w.tid), waiter ? [2] : []);
      const fresh = await cli(exe, ['--snapshot-load=' + saved, dump]);
      fs.writeFileSync(path.join(dir, name + '-fresh.log'), fresh.stdout + fresh.stderr);
      assert.match(fresh.stdout, /\[snapshot\] loaded/);
      assert.doesNotMatch(fresh.stdout, /5644:prefix/);
      assert.match(fresh.stdout, /5644:PASS/); assert.match(fresh.stdout, /\[Exit\] code=37/);
      const memory = text => text.slice(text.indexOf('Hexdump ')).trim();
      assert.equal(memory(fresh.stdout), memory(original.stdout), 'exact final public guest memory');
      const publicSuffix = text => text.split('\n').filter(line => /HeapSize\(|raw EAX; HeapSize|5644:PASS|\[Exit\]/.test(line));
      assert.deepEqual(publicSuffix(fresh.stdout), publicSuffix(original.stdout), 'exact public API suffix and return DWORD');
      console.log('PASS ' + name + ': original37/fresh37; exact public suffix and guest memory');
    }
    // Same authored guest suffix with two post-PASS sleeps, exposing a final
    // quiet boundary before ExitProcess. Compare every sparse memory page,
    // every native Global and the entire authority image, without masking.
    const spec = fixture(true, true), exe = path.join(dir, 'checkpoint.exe');
    fs.writeFileSync(exe, spec.bytes);
    const saved = path.join(dir, 'checkpoint.wasnap');
    const originalFinal = path.join(dir, 'original-final.wasnap'), freshFinal = path.join(dir, 'fresh-final.wasnap');
    const original = await cli(exe, ['--snapshot-save=5:' + saved + ',14:' + originalFinal], 'normal');
    assert.match(original.stdout, /\[Exit\] code=37/);
    const fresh = await cli(exe, ['--snapshot-load=' + saved, '--snapshot-save=14:' + freshFinal], 'normal');
    fs.writeFileSync(path.join(dir, 'checkpoint-original.log'), original.stdout + original.stderr);
    fs.writeFileSync(path.join(dir, 'checkpoint-fresh.log'), fresh.stdout + fresh.stderr);
    assert.match(fresh.stdout, /\[Exit\] code=37/); assert.doesNotMatch(fresh.stdout, /5644:prefix/);
    const a = format.readSnapshot(originalFinal), b = format.readSnapshot(freshFinal);
    for (const tag of ['MEMM', 'GLOB']) assert.equal(Buffer.compare(a.find(c => c.tag === tag).data, b.find(c => c.tag === tag).data), 0, 'entire final ' + tag);
    const image = chunks => stateOf(chunks.find(c => c.tag === 'HOST' && c.id === 'shared-heap')).state;
    assert.equal(codec.digest(logicalState(image(a))), codec.digest(logicalState(image(b))), 'entire final heap bytes and allocator/CS metadata');
    assert.equal(image(a).top, 0); assert.equal(image(a).sections.length, 0);
    const old = image(a).identities[0], rebound = image(b).identities[0];
    for (const key of ['process', 'session', 'incarnation']) assert.notEqual(old[key], rebound[key], 'fresh owned ' + key);
    assert.equal(old.threads.length, rebound.threads.length);
    old.threads.forEach((t, i) => { assert.equal(t.tid, rebound.threads[i].tid); assert.notEqual(t.incarnation, rebound.threads[i].incarnation); });
    console.log('PASS queued guest: exact all MEMM/GLOB/heap bytes+metadata, normal retirement and reuse');
    const base = format.readSnapshot(saved);
    const cases = [
      ['generation', x => { x.state.generation ^= 2; x.state.handle = (0xd5000000 | x.state.generation) >>> 0; }, /heap generation/],
      ['extent', x => { x.state.live[0].extent += 8; }, /overlap|allocation/],
      ['free-alias', x => { x.state.free[0].offset = 0; }, /overlap|extent/],
      ['foreign-address', x => { x.state.sections[0].address = 0x90000000; }, /section address/],
      ['owner', x => { x.state.sections[0].owner.process = 'unowned'; }, /foreign|stale/],
      ['tid-incarnation', x => { x.state.sections[0].owner.tidIncarnation += ':stale'; }, /foreign|stale/],
      ['duplicate-waiter', x => { x.state.sections[0].waiters.push({ ...x.state.sections[0].waiters[0] }); }, /duplicate owner\/waiter|section bytes/],
      ['stale-session', x => { x.state.sections[0].owner.session += ':stale'; }, /foreign|stale/],
      ['source-census', x => { x.sourceIdentities[0].session += ':stale'; }, /source census/],
    ];
    for (const [name, change, error] of cases) {
      const file = path.join(dir, name + '.wasnap');
      const mutated = base.map(c => {
        if (c.tag !== 'HOST' || c.id !== 'shared-heap') return c;
        const state = stateOf(c); change(state); return repack(c, state);
      });
      format.writeSnapshot(file, mutated);
      const rejected = await cli(exe, ['--snapshot-load=' + file], 'corrupt');
      fs.writeFileSync(path.join(dir, name + '-rejected.log'), rejected.stdout + rejected.stderr);
      assert.match(rejected.stdout, /5672:rollback-memory-globals-instances-host-authority:PASS/);
      assert.match(rejected.stdout + rejected.stderr, error);
      assert.doesNotMatch(rejected.stdout, /\[snapshot\] loaded|5644:PASS/);
      console.log('PASS actual session rejects ' + name + ' before partial authority mutation');
    }
    const late = await cli(exe, ['--snapshot-load=' + saved], 'late-failure');
    fs.writeFileSync(path.join(dir, 'late-rejected.log'), late.stdout + late.stderr);
    assert.match(late.stdout, /5672:rollback-memory-globals-instances-host-authority:PASS/);
    assert.match(late.stdout + late.stderr, /5672:authored-late-part-failure/);
    assert.doesNotMatch(late.stdout, /\[snapshot\] loaded|5644:PASS/);
    console.log('PASS actual session later host-part failure rolls back heap, all memory/globals/instances/host state');
    for (const probe of ['digest-failure', 'commit-failure']) {
      const rejected = await cli(exe, ['--snapshot-load=' + saved], probe);
      fs.writeFileSync(path.join(dir, probe + '-rejected.log'), rejected.stdout + rejected.stderr);
      assert.match(rejected.stdout, /5672:rollback-memory-globals-instances-host-authority:PASS/);
      assert.match(rejected.stdout + rejected.stderr, probe === 'digest-failure' ? /restored part digests differ/ : /authored-later-commit-failure/);
      console.log('PASS actual session ' + probe + ' restores authority and process state');
    }
    // A genuinely external authority and client keep their own recursive CS.
    // Normal guest execution remains shared; snapshot export cannot adopt it.
    // ESHAREDHEAP_EXTERNAL is a hard safety error, NOT a new refusal policy.
    const { NamedEventAuthority, NamedEventClient } = require('../lib/named-event-authority');
    const owner = new NamedEventAuthority(), peer = new NamedEventClient(owner.endpoint);
    const birth = fs.readFileSync('/proc/self/stat', 'utf8').split(') ')[1].split(' ')[19];
    const request = (action, a = 0, b = 0, c = 0, d = 0) => peer._call({ op: 'sharedHeap',
      action, a, b, c, d, processKey: process.pid + ':' + birth });
    try {
      const handle = request(1).value, address = request(3, handle, 8, 64).value;
      request(20, address, 1, 0, 900); request(21, address, 1, 0, 900);
      request(22, address, 1, 0, 900); request(22, address, 1, 0, 900);
      request(11, address + 32, 4, 0xa5672bcd);
      const words = () => Array.from({ length: 16 }, (_, i) => request(10, address + 4 * i, 4).value);
      const before = words(), env = { WINE_NAMED_EVENT_ENDPOINT: JSON.stringify(owner.endpoint) };
      const ordinary = await cli(exe, [], null, env);
      assert.match(ordinary.stdout, /5644:PASS/); assert.match(ordinary.stdout, /\[Exit\] code=37/);
      assert.deepEqual(words(), before, 'ordinary external sharing preserves peer bytes/recursive CS');
      const rejected = await cli(exe, ['--snapshot-save=5:' + path.join(dir, 'external.wasnap')], null, env, 1);
      fs.writeFileSync(path.join(dir, 'external-rejected.log'), rejected.stdout + rejected.stderr);
      assert.match(rejected.stdout + rejected.stderr, /ESHAREDHEAP_EXTERNAL|No owned authority/);
      assert.doesNotMatch(rejected.stdout, /\[snapshot\] saved|not hermetic \(named-event-peer\)/);
      assert(!fs.existsSync(path.join(dir, 'external.wasnap')));
      assert.deepEqual(words(), before, 'failed save leaves all peer bytes/recursive ownership unchanged');
      request(24, address, 1, 0, 900); assert.equal(words()[2], 1);
      request(24, address, 1, 0, 900); assert.equal(words()[2], 0);
      request(25, address, 1, 0, 900); assert.equal(request(4, handle, 0, address).value, 1);
      console.log('PASS external authority normal sharing and byte-identical peer through hard export error; refusal policy still open');
    } finally { await peer.shutdown(); await owner.retire(); }
  } finally {
    if (!process.env.HEAP5672_KEEP) fs.rmSync(dir, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
