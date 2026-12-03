'use strict';
// Tiny authored bytes only. No Wasm instantiation, emulator, media or scratch.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { VirtualFS } = require('../lib/filesystem');
const { createSnapshotRegistry } = require('../lib/snapshot/registry');
const { registerVfsPart } = require('../lib/snapshot/vfs-part');
const { createSnapshotSession } = require('../lib/snapshot/session');
const codec = require('../lib/snapshot/codec');
const format = require('../lib/snapshot/format');
const overlay = require('../lib/vfs-overlay');
const { memoryStore } = require('../lib/overlay-store');
const P = 'c:\\windows\\system\\stdole2.tlb', Q = 'c:\\delete.dat', E = 'c:\\empty.dat';

function mount(vfs, p, bytes) {
  p = vfs._resolvePath(p);
  vfs.ensureParentDirs(p);
  vfs.files.set(p, { data: Uint8Array.from(bytes), attrs: 0x20 });
}
function boot(bytes = [1, 2, 3], options = {}) {
  const vfs = new VirtualFS();
  vfs.fileClock = () => 0;
  if (bytes !== null) mount(vfs, options.alias || P, bytes);
  mount(vfs, Q, [4]);
  if (options.createdAtBoot) mount(vfs, E, [8]);
  const reg = options.reg || createSnapshotRegistry();
  const effects = { restores: 0 };
  // Deliberately ordered before vfs: a late part check cannot pass this control.
  reg.register({ id: 'sentinel', version: 1, save: () => codec.encode({}),
    restore: () => { effects.restores++; } });
  registerVfsPart(reg, vfs);
  if (!options.deferBoot) reg.boot();
  return { vfs, reg, effects };
}
const data = (b, p = P) => [...b.vfs.files.get(p).data];
const decoded = b => codec.decode(b.reg.save().find(p => p.id === 'vfs').json,
  b.reg.save().find(p => p.id === 'vfs').blobs, { revive: () => null });

async function refuses(target, chunks, pattern) {
  const entries = [...target.vfs.files];
  const before = target.reg.digests();
  await assert.rejects(target.reg.restore(chunks), pattern);
  assert.equal(target.effects.restores, 0, 'no earlier restore callback ran');
  assert.deepEqual([...target.vfs.files], entries, 'no deletion/entry replacement');
  assert.deepEqual(target.reg.digests(), before, 'no metadata/handle/counter changes');
}

async function main() {
  const clean = boot();
  const h = clean.vfs.createFile('C:/WINDOWS/System/./STDOLE2.TLB', 0x80000000, 3);
  assert.ok(h);
  assert.equal(clean.vfs.deleteFile(Q), true);
  const chunks = clean.reg.save(), expected = clean.reg.digests();
  const rec = decoded(clean).files.find(f => f.p === P);
  assert.equal('data' in rec, false, 'clean bytes remain external');
  assert.equal(rec.clean.kind, 'eager');
  assert.match(rec.clean.sha256, /^[0-9a-f]{64}$/);
  assert.equal(rec.clean.size, 3);

  const same = boot([1, 2, 3], { alias: 'C:/WINDOWS/SYSTEM/../SYSTEM/STDOLE2.TLB' });
  await same.reg.restore(chunks);
  assert.deepEqual(same.reg.digests(), expected);
  assert.deepEqual(data(same), [1, 2, 3]);
  assert.equal(same.vfs.handles.get(h).entry, same.vfs.files.get(P));
  assert.equal(same.vfs.files.has(Q), false);
  assert.equal([...same.vfs.files.keys()].filter(p => p === P).length, 1);
  console.log('PASS unchanged clean bytes, normalized aliases, clean handles and deletion');

  await refuses(boot([9, 2, 3]), chunks, /clean file .* boot bytes differ/);
  const changedAfterBoot = boot();
  changedAfterBoot.vfs.files.get(P).data[0] = 9;
  await refuses(changedAfterBoot, chunks, /boot bytes differ/);
  await refuses(boot(null), chunks, /clean file .* missing after boot/);
  const extra = boot();
  mount(extra.vfs, 'C:/extra.dat', [0]);
  await refuses(extra, chunks, /extra boot file c:\\extra.dat/);
  const old = chunks.map(c => c.id === 'vfs' ? { ...c, version: 1 } : c);
  await refuses(boot(), old, /part vfs version 1 != 2/);
  console.log('PASS changed same-length bytes, missing, extra and old-schema early refusals');

  const dirty = boot();
  const dh = dirty.vfs.createFile('C:/WINDOWS/System/STDOLE2.TLB', 0xc0000000, 3);
  assert.equal(dirty.vfs.writeFile(dh, Uint8Array.of(7), 1).ok, true);
  assert.ok(dirty.vfs.createFile(E, 0x40000000, 1));
  assert.equal(dirty.vfs.deleteFile(Q), true);
  const dirtyChunks = dirty.reg.save(), dirtyDigest = dirty.reg.digests();
  for (const bytes of [[9, 2, 3], null]) {
    // Keep insertion order consistent with the save's existing P then E;
    // file-map ordering belongs to the existing digest contract.
    const target = boot(bytes, { createdAtBoot: bytes !== null });
    await target.reg.restore(dirtyChunks);
    assert.deepEqual(data(target), [7, 2, 3]);
    assert.deepEqual(data(target, E), []);
    assert.equal(target.vfs.files.has(Q), false);
    assert.equal(target.vfs.files.has('c:\\absent.dat'), false);
    assert.equal(target.vfs.handles.get(dh).entry, target.vfs.files.get(P));
    assert.deepEqual(target.reg.digests(), dirtyDigest);
    await target.reg.restore(dirtyChunks);
    assert.deepEqual(target.reg.digests(), dirtyDigest);
  }
  console.log('PASS dirty bytes override changed/missing baseline, empty created file, absence, handles, repeat');

  // Real hydration seam, coherent memory store; no durable flush lifecycle claim.
  async function hydrated(raw, effective) {
    const b = boot(raw, { deferBoot: true });
    const store = memoryStore();
    await store.writeBatch([{ path: P, kind: 'file', attrs: 0x20, data: Uint8Array.from(effective) }]);
    const tracker = overlay.attach(b.vfs, { store });
    const report = await tracker.hydrate();
    assert.equal(report.errors.length, 0);
    b.reg.boot();
    tracker.detach();
    return b;
  }
  const hydratedSave = await hydrated([1, 2, 3], [5, 2, 3]);
  const hydratedSame = await hydrated([9, 2, 3], [5, 2, 3]);
  await hydratedSame.reg.restore(hydratedSave.reg.save());
  assert.deepEqual(hydratedSame.reg.digests(), hydratedSave.reg.digests());
  await refuses(await hydrated([1, 2, 3], [6, 2, 3]), hydratedSave.reg.save(), /boot bytes differ/);
  console.log('PASS effective hydrated eager bytes govern admission, raw mount bytes do not');

  // A huge async provider must not be read, hashed or materialized by admission.
  function providerBoot() {
    const b = boot(null, { deferBoot: true });
    const provider = { size: 2 ** 32, readRange() { throw new Error('unexpected provider read'); }, close() {} };
    b.vfs.setProviderFile(P, { provider });
    b.reg.boot();
    return b;
  }
  const lazySave = providerBoot(), lazyTarget = providerBoot();
  lazyTarget.reg.admit(lazySave.reg.save());
  await lazyTarget.reg.restore(lazySave.reg.save());
  assert.deepEqual(lazyTarget.reg.digests(), lazySave.reg.digests());
  await refuses(providerBoot(), chunks, /clean eager file .* is provider-backed/);
  console.log('PASS provider admission stays non-materializing; eager-to-provider mismatch rejects');

  // Actual session entry with a hand-authored container and ordinary JS memory.
  // No prepareBytes/instantiate: module identity is null on both sides. A valid
  // control stops at beforeMemory, proving the refusal cases reach this gate.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'snapshot-byte-guard-'));
  try {
    const file = path.join(dir, 'tiny.wasnap');
    const meta = { moduleSha: null, fingerprint: {}, batch: 7, instances: [],
      schema: clean.reg.schemaHash(), parts: clean.reg.ids() };
    format.writeSnapshot(file, [
      { tag: 'META', data: Buffer.from(JSON.stringify(meta)) },
      { tag: 'MEMM', data: Buffer.from([0]) }, // Never passed to restoreMemory.
      { tag: 'GLOB', data: Buffer.from('[]') },
      { tag: 'DIGS', data: Buffer.from(JSON.stringify(expected)) },
      ...chunks.map(c => ({ tag: 'HOST', id: c.id, data: Buffer.concat([
        Buffer.from(JSON.stringify({ v: c.version })), Buffer.from([0]), format.encodeHost(c.json, c.blobs) ]) })),
    ]);
    for (const bytes of [[9, 2, 3], null, [1, 2, 3]]) {
      const session = createSnapshotSession({ getArg: (key, fallback) => key === 'snapshot-load' ? file : fallback,
        hasFlag: () => false, log: () => {} });
      const target = boot(bytes, { reg: session.registry, deferBoot: true });
      const memory = { buffer: new ArrayBuffer(16) };
      new Uint8Array(memory.buffer).fill(0xa5);
      session.bindMemory(memory);
      let beforeMemory = 0;
      const control = new Error('valid baseline reached beforeMemory');
      await assert.rejects(session.restoreAtStart({ beforeMemory: () => { beforeMemory++; throw control; } }),
        bytes === null ? /missing after boot/ : bytes[0] === 9 ? /boot bytes differ/ : e => e === control);
      assert.equal(beforeMemory, bytes && bytes[0] === 1 ? 1 : 0);
      assert.equal(target.effects.restores, 0);
      assert.equal(target.vfs.files.has(Q), true, 'saved gone deletion has not run');
      assert.deepEqual([...new Uint8Array(memory.buffer)], Array(16).fill(0xa5));
      if (beforeMemory === 0) assert.equal(session.loadedMeta(), null);
      session.finish();
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  console.log('PASS session refuses before beforeMemory, memory, loaded metadata and all restore callbacks');
}
main().catch(e => { console.error(e); process.exitCode = 1; });
