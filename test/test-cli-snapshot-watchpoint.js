#!/usr/bin/env node
'use strict';
// Authored guest only. Run under an emulator slot lock. --out-dir retains evidence.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { readSnapshot } = require('../lib/snapshot/format');
const wasm = require('../lib/snapshot/wasm-state');

// Preload in fixture children: inspect the COMPLETE restored state at the
// session return boundary, before run.js intentionally reapplies diagnostics.
function installRestoreAudit(file) {
  const api = require('../lib/snapshot/session'), create = api.createSnapshotSession;
  api.createSnapshotSession = options => {
    const s = create(options);
    globalThis.snapshotWatchInstances = () => s.natives.map(n => ({
      addr: n.exports.get_watch_addr(), size: n.exports.get_watch_size(), value: n.exports.get_watch_val() }));
    let memory, globals;
    const prepare = s.prepareBytes, bind = s.bindMemory;
    s.prepareBytes = bytes => { globals = wasm.mutableGlobals(bytes); return prepare(bytes); };
    s.bindMemory = value => { memory = value; return bind(value); };
    const verify = () => {
      const meta = s.loadedMeta();
      if (!meta) return;
      const chunks = readSnapshot(s.loading ? options.getArg('snapshot-load', null) : process.env.SNAPSHOT_WATCH_FILE);
      const chunk = tag => chunks.find(c => c.tag === tag).data;
      assert.deepEqual(wasm.saveMemory(memory).data, chunk('MEMM'), 'every memory page, including zero pages');
      assert.deepEqual(wasm.saveGlobals(s.natives.map(n => n.exports), globals), JSON.parse(chunk('GLOB')),
        'every mutable global of every instance');
      assert.deepEqual(s.registry.digests({ batch: meta.batch }), JSON.parse(chunk('DIGS')), 'all host part digests');
      fs.writeFileSync(file, JSON.stringify({ memoryBytes: memory.buffer.byteLength,
        instances: s.natives.length, globalsPerInstance: globals.length,
        hostParts: Object.keys(s.registry.digests({ batch: meta.batch })).length,
        watchAddresses: s.natives.map(n => n.exports.get_watch_addr()), batch: meta.batch,
        execPath: process.execPath, zstd: typeof require('node:zlib').zstdDecompressSync }, null, 2));
    };
    for (const name of ['restoreAtStart', 'restoreFrom']) {
      const original = s[name];
      s[name] = async (...args) => { const result = await original(...args); verify(); return result; };
    }
    return s;
  };
}

async function main() {
  const { startControlSession } = require('./control-session');
  const { makeFixture } = require('../tools/kernel32-native-fixture');
  const supplied = process.argv.find(x => x.startsWith('--out-dir='));
  const dir = supplied ? path.resolve(supplied.slice(10)) : fs.mkdtempSync(path.join(os.tmpdir(), 'snapshot-watch-'));
  fs.mkdirSync(dir, { recursive: true });
  const exe = path.join(dir, 'watch.exe'), saved = path.join(dir, 'saved.wasnap');
  const b = makeFixture(), raw = r => r - 0x1000 + 0x200;
  b.fill(0, raw(0x1100), raw(0x1200));
  b.writeUInt32LE(0, 0x80 + 24 + 96); b.writeUInt32LE(0, 0x80 + 24 + 100);
  b.fill(0, raw(0x1800), raw(0x2000));
  for (const [r, n] of [[0x1800,0x1900], [0x180c,0x1880], [0x1810,0x1900], [0x1900,0x1a00],
    [0x1814,0x1940], [0x1820,0x18a0], [0x1824,0x1940], [0x1940,0x1a40]]) b.writeUInt32LE(n, raw(r));
  b.writeUInt32LE(60, 0x80 + 24 + 108);
  b.write('user32.dll\0', raw(0x1880)); b.write('GetMessageA\0', raw(0x1a02));
  b.write('kernel32.dll\0', raw(0x18a0)); b.write('CreateThread\0', raw(0x1a42));
  const createThread = [0x6a,0, 0x6a,4, 0x6a,0, 0x68,0,0x21,0x40,0, 0x6a,0, 0x6a,0,
    0xff,0x15,0x40,0x19,0x40,0];
  // Two harmless suspended cooperative instances exercise ALL-instance restore
  // and rearming. Their guest entry point is never run.
  Buffer.from([...createThread, ...createThread]).copy(b, raw(0x2000));
  Buffer.from([0xc2,4,0]).copy(b, raw(0x2100));
  // Initialize two bytes, wait for an ordinary posted message, then increment
  // both in guest x86 code. No host store is used to manufacture a watch hit.
  Buffer.from([0xc6,0x05,0,0x29,0x40,0,0x41, 0xc6,0x05,2,0x29,0x40,0,0x51,
    0x6a,0, 0x6a,0, 0x6a,0, 0x68,0,0x28,0x40,0, 0xff,0x15,0,0x19,0x40,0,
    0xfe,0x05,0,0x29,0x40,0, 0xfe,0x05,2,0x29,0x40,0, 0xeb,0xe1]).copy(b, raw(0x2000) + createThread.length * 2);
  fs.writeFileSync(exe, b);
  const common = ['test/run.js', '--exe=' + exe, '--no-build', '--quiet-blocks', '--quiet-api',
    '--control-stdin', '--frozen', '--snapshot-control', '--max-seconds=20', '--max-batches=50'];
  const sessions = [];
  async function session(name, extra, work, restoring = false) {
    const audit = path.join(dir, name + '.strict.json');
    const s = startControlSession([...(restoring ? ['--require', __filename] : []), ...common, ...extra], {
      cwd: path.resolve(__dirname, '..'), ackTimeoutMs: 15000,
      spawnOptions: { env: { ...process.env, ...(restoring ? {
        SNAPSHOT_WATCH_AUDIT: audit, SNAPSHOT_WATCH_FILE: saved } : {}) } },
    });
    const timer = setTimeout(() => s.child.kill('SIGKILL'), 25000);
    try {
      const admission = await s.send({ action: 'eval', code: '({execPath:process.execPath,zstd:typeof process.getBuiltinModule("zlib").zstdDecompressSync})' });
      assert.equal(admission.execPath, process.execPath);
      assert.equal(admission.zstd, typeof require('node:zlib').zstdDecompressSync);
      const result = await work(s);
      assert.equal(await s.quit(), 0, s.output());
      return result;
    } catch (e) {
      s.child.kill('SIGKILL'); await s.exited; throw e;
    } finally {
      clearTimeout(timer); fs.writeFileSync(path.join(dir, name + '.log'), s.output());
      sessions.push({ name, pid: s.child.pid, exitCode: s.child.exitCode, signalCode: s.child.signalCode,
        execPath: process.execPath });
      fs.writeFileSync(path.join(dir, 'sessions.json'), JSON.stringify(sessions, null, 2));
    }
  }
  const ev = (s, code) => s.send({ action: 'eval', code });
  const state = s => ev(s, '({addr:exports.get_watch_addr(),size:exports.get_watch_size(),value:exports.get_watch_val(),bytes:[new Uint8Array(memory.buffer)[g2w(0x402900)],new Uint8Array(memory.buffer)[g2w(0x402902)]]})');
  const results = [];
  try {
    await session('save', [], async s => {
      await s.step(1);
      assert.deepEqual((await state(s)).bytes, [0x41,0x51]);
      await s.send({ action: 'snapshot-save', path: saved }); await s.step(1);
    });
    const batch = JSON.parse(readSnapshot(saved).find(c => c.tag === 'META').data).batch;
    for (const control of [false, true]) {
      for (const mode of ['byte', 'word', 'dword', 'js', 'delayed', 'delayed-past']) {
        const name = (control ? 'control-' : 'startup-') + mode;
        const option = mode === 'word' ? '--watch-word' : mode === 'dword' ? '--watch' : '--watch-byte';
        const flags = [option + '=402900,402902', '--watch-log',
          ...(mode === 'js' ? ['--watch-js-only'] : []),
          ...(mode === 'delayed' ? ['--watch-start-batch=' + (batch + 2)] : []),
          ...(mode === 'delayed-past' ? ['--watch-start-batch=1'] : []),
          ...(!control ? ['--snapshot-load=' + saved] : [])];
        const result = await session(name, flags, async s => {
          if (control) await s.send({ action: 'snapshot-load', path: saved });
          const before = await state(s);
          assert.deepEqual(before.bytes, [0x41,0x51], 'diagnostic activation preserves guest data');
          assert.equal(before.addr, mode === 'js' || mode === 'delayed' ? 0 : 0x402900, 'restore-time activation policy');
          assert(!s.output().includes('*** WATCHPOINT hit'), 'restore alone is not a memory change');
          await s.step(4); // reach delayed arm without a guest store
          assert(!s.output().includes('*** WATCHPOINT hit'), 'unchanged restored memory does not report a hit');
          const armed = await state(s), instances = await ev(s, 'globalThis.snapshotWatchInstances()');
          await s.send({ action: 'input-message', msg: 0x8123, wParam: 0, lParam: 0 });
          await s.step(4);
          const after = await state(s);
          return { name, before, armed, instances, after };
        }, true);
        const out = fs.readFileSync(path.join(dir, name + '.log'), 'utf8');
        result.primaryHit = (mode === 'dword'
          ? /\[0x00402900\] changed\n  Old: 0x00510041  New: 0x00520042/
          : /\[0x00402900\] changed\n  Old: 0x00000041  New: 0x00000042/).test(out);
        result.extraHit = /\[0x00402902\] changed\n  Old: 0x00000051  New: 0x00000052/.test(out);
        result.strict = JSON.parse(fs.readFileSync(path.join(dir, name + '.strict.json')));
        assert.deepEqual(result.after.bytes, [0x42,0x52], 'actual post-restore guest stores');
        assert(result.strict.watchAddresses.every(a => a === 0), 'strict restore precedes intentional CLI activation');
        assert.equal(result.strict.instances, 3, 'main and both suspended cooperative instances restored');
        results.push(result);
      }
    }
    fs.writeFileSync(path.join(dir, 'checks.json'), JSON.stringify({ batch, results }, null, 2));
    for (const r of results) {
      assert(r.primaryHit && r.extraHit, r.name + ': both guest stores observed with restored baselines');
      assert.equal(r.armed.addr, /-js$/.test(r.name) ? 0 : 0x402900, r.name + ': activation');
      assert(r.instances.every(i => i.addr === r.armed.addr), r.name + ': every restored instance armed');
      if (!/-js$/.test(r.name)) {
        const size = /-word$/.test(r.name) ? 2 : /-dword$/.test(r.name) ? 4 : 1;
        const value = size === 4 ? 0x510041 : 0x41;
        assert(r.instances.every(i => i.size === size && i.value === value), r.name + ': every restored baseline/size');
      }
    }
    console.log('PASS snapshot CLI watchpoint: startup/control byte/word/dword/JS/delayed, strict restore and actual guest stores');
  } finally { if (!supplied) fs.rmSync(dir, { recursive: true, force: true }); }
}
if (process.env.SNAPSHOT_WATCH_AUDIT) installRestoreAudit(process.env.SNAPSHOT_WATCH_AUDIT);
else main().catch(e => { console.error(e); process.exitCode = 1; });
