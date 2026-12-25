'use strict';
// Small authored state only: actual codec, registry and ThreadManager methods.
const assert = require('node:assert/strict');
const path = require('node:path');
const root = path.join(__dirname, '..');
const codec = require(path.join(root, 'lib/snapshot/codec'));
const { createSnapshotRegistry } = require(path.join(root, 'lib/snapshot/registry'));
const { ThreadManager } = require(path.join(root, 'lib/thread-manager'));
const failures = [];
let passed = 0;
async function check(name, run) {
  try { await run(); console.log('PASS ' + name); passed++; }
  catch (error) { console.log('FAIL ' + name + ': ' + error.message.split('\n')[0]); failures.push(name); }
}
const back = (value, opts) => { const e = codec.encode(value, opts); return codec.decode(e.json, e.blobs, opts); };

(async () => {
  await check('registry root Map key, values, cycles and byte-identical save', async () => {
    const saved = { map: new Map(), set: new Set(), array: [] };
    saved.self = saved;
    const shared = { root: saved, map: saved.map, set: saved.set, array: saved.array };
    saved.map.set(saved, shared); saved.map.set(saved.map, saved.set);
    saved.set.add(saved); saved.set.add(shared); saved.array.push(saved, shared, saved.map);
    saved.alias = saved.map;
    const source = createSnapshotRegistry(); source.state('state', saved);
    const target = { map: new Map([['stale', 1]]), set: new Set(['stale']), array: ['stale'], extra: 7 };
    const keep = [target.map, target.set, target.array];
    const registry = createSnapshotRegistry(); registry.state('state', target);
    const chunks = source.save(), retained = structuredClone(chunks);
    await registry.restore(chunks);
    assert.deepEqual(chunks, retained, 'restore leaves encoded input chunks unchanged');
    assert.ok(target.map.has(target), 'Map holder key is the live root');
    assert.equal(target.self, target); assert.deepEqual([target.map, target.set, target.array], keep);
    keep.forEach((v, i) => assert.equal([target.map, target.set, target.array][i], v));
    assert.equal(target.alias, target.map); assert.equal(target.map.get(target).root, target);
    assert.equal(target.map.get(target).map, target.map); assert.equal(target.map.get(target.map), target.set);
    assert.ok(target.set.has(target)); assert.equal(target.array[0], target);
    assert.equal(target.array[1], target.map.get(target)); assert.equal(target.array[2], target.map);
    assert.ok(!('extra' in target));
    assert.deepEqual(registry.digests(), source.digests()); assert.deepEqual(registry.save(), chunks);
    target.map.get(target).root = {};
    assert.notDeepEqual(registry.digests(), source.digests(), 'wrong root stays digest-visible');
  });
  await check('top-level Map/Set/array self and mutual cycles', () => {
    for (const source of [new Map(), new Set(), []]) {
      if (source instanceof Map) source.set(source, new Set([source]));
      else if (source instanceof Set) source.add(source);
      else source.push(source, new Map([[source, source]]));
      const live = source instanceof Map ? new Map([['old', 1]]) : source instanceof Set ? new Set(['old']) : ['old'];
      assert.equal(codec.assignInPlace(live, back(source)), live);
      if (source instanceof Map) assert.ok(live.get(live).has(live));
      else if (source instanceof Set) assert.ok(live.has(live));
      else { assert.equal(live[0], live); assert.equal(live[1].get(live), live); }
      assert.equal(codec.digest(live), codec.digest(source));
      codec.assignInPlace(live, live);
      assert.equal(codec.digest(live), codec.digest(source), 'self assignment does not clear containers');
    }
  });
  await check('saved aliases win over contradictory boot aliases', () => {
    const shared = new Map([['n', 1]]);
    const source = { a: shared, b: shared, nested: { ref: shared } };
    const live = { a: new Map(), b: new Map() }, first = live.a;
    codec.assignInPlace(live, back(source));
    assert.equal(live.a, first); assert.equal(live.b, first); assert.equal(live.nested.ref, first);
    const bootShared = new Set(['old']), distinct = { a: new Set([1]), b: new Set([2]) };
    const live2 = { a: bootShared, b: bootShared };
    codec.assignInPlace(live2, back(distinct));
    assert.equal(live2.a, bootShared); assert.notEqual(live2.b, bootShared);
    assert.deepEqual([...live2.a], [1]); assert.deepEqual([...live2.b], [2]);
    assert.equal(codec.digest(live2), codec.digest(distinct));
  });
  await check('getter-held live container and saved undefined field survive', () => {
    const source = { map: new Map(), missing: undefined }; source.map.set(source, source.map);
    const captured = new Map(), live = {};
    Object.defineProperty(live, 'map', { enumerable: true, get: () => captured });
    codec.assignInPlace(live, back(source));
    assert.equal(live.map, captured); assert.equal(captured.get(live), captured);
    assert.ok(Object.prototype.hasOwnProperty.call(live, 'missing'));
    assert.equal(codec.digest(live), codec.digest(source));
  });
  await check('typed-view aliases and backing-buffer graph', () => {
    const a = new Uint8Array([3, 5, 7, 9]);
    const source = { a, alias: a, nested: { view: a }, buffer: a.buffer, sub: a.subarray(1, 3), dv: new DataView(a.buffer) };
    const live = { a: new Uint8Array(4), alias: new Uint8Array(4), nested: null,
      buffer: null, sub: new Uint8Array(2) }, first = live.a;
    codec.assignInPlace(live, back(source));
    assert.equal(live.a, first); assert.equal(live.alias, first); assert.equal(live.nested.view, first);
    assert.equal(live.buffer, first.buffer); assert.equal(live.sub.buffer, first.buffer); assert.equal(live.dv.buffer, first.buffer);
    assert.deepEqual([...first], [3, 5, 7, 9]); assert.deepEqual([...live.sub], [5, 7]);
    assert.equal(codec.digest(live), codec.digest(source));
    const top = new Uint8Array(4);
    assert.equal(codec.assignInPlace(top, back(a)), top);
    assert.deepEqual([...top], [...a]);
    const beforeSplit = codec.digest(live);
    live.sub = live.sub.slice();
    assert.notEqual(codec.digest(live), beforeSplit, 'equal bytes with the wrong buffer alias remain digest-visible');
  });
  await check('keys/skip preserve construction wiring and rollback graph', async () => {
    const wiring = () => 'live';
    const source = { m: new Map(), value: 3, wiring: () => 'saved' }; source.m.set(source, source.m);
    const opts = { skip: k => k === 'wiring' };
    const sourceReg = createSnapshotRegistry(); sourceReg.state('state', source, opts);
    const target = { m: new Map(), value: 1, wiring, bootOnly: 5 }, keep = target.m;
    const reg = createSnapshotRegistry(); reg.state('state', target, opts);
    await reg.restore(sourceReg.save());
    assert.equal(target.wiring, wiring); assert.equal(target.bootOnly, 5);
    assert.equal(target.m, keep); assert.equal(target.m.get(target), keep);
    const rollback = reg.checkpoint();
    target.value = 99; target.m.clear(); target.introduced = true;
    await rollback();
    assert.equal(target.value, 3); assert.ok(!('introduced' in target));
    assert.equal(target.m.get(target), keep); assert.equal(target.wiring, wiring);
    const picked = {}; const decoded = { chosen: new Set(), ignored: 'skip' }; decoded.chosen.add(decoded);
    codec.assignInPlace(picked, decoded, ['chosen']);
    assert.ok(picked.chosen.has(picked)); assert.ok(!('ignored' in picked));
  });
  await check('revived construction resources are opaque to graph repair', async () => {
    const token = {};
    const resource = new Proxy({}, { ownKeys() { throw Error('visited live resource wiring'); } });
    const source = { resource: token, map: new Map([[token, token]]) };
    source.self = source;
    const options = { replace: v => v === token || v === resource ? { resource: 1 } : undefined,
      revive: () => resource };
    const src = createSnapshotRegistry(); src.state('state', source, options);
    const target = { resource, map: new Map() };
    const reg = createSnapshotRegistry(); reg.state('state', target, options);
    await reg.restore(src.save());
    assert.equal(target.self, target); assert.equal(target.resource, resource);
    assert.equal(target.map.get(resource), resource);
    assert.deepEqual(reg.digests(), src.digests());
    const subtree = { resource: token, nested: new Map([[token, token]]) }; subtree.self = subtree;
    const decoded = back({ subtree }, options), liveSubtree = {};
    codec.assignInPlace(liveSubtree, decoded.subtree);
    assert.equal(liveSubtree.self, liveSubtree); assert.equal(liveSubtree.resource, resource);
    assert.equal(liveSubtree.nested.get(resource), resource);
  });
  await check('actual ThreadManager named mutex holders, owner and thread aliases', async () => {
    for (const initialOwner of [false, true]) {
      const make = () => {
        const memory = { buffer: new SharedArrayBuffer(65536) };
        const mainInstance = { exports: { get_sync_table: () => 0 } };
        const manager = new ThreadManager(null, memory, mainInstance, () => ({}), { now: () => 7 });
        manager._eventTreeNamespace = new Map();
        const registry = createSnapshotRegistry(); manager.registerSnapshot(registry);
        return { manager, registry };
      };
      const source = make(), target = make();
      const handle = source.manager._treeMutexReference('Doukutsu', true, initialOwner, 1);
      const thread = { tid: 2, win32Tid: 3, state: 'pending', owner: source.manager };
      source.manager.threads.set(17, thread); source.manager._threadHandleAliases.set(18, thread);
      source.manager._freeRunLocalSleep = source.manager._audioThreadHotUntil;
      const keep = { threads: target.manager.threads, namespace: target.manager._eventTreeNamespace,
        aliases: target.manager._threadHandleAliases, syncRefs: target.manager._syncRefs,
        memory: target.manager.memory, mainInstance: target.manager.mainInstance,
        imports: target.manager.makeImports, now: target.manager._now };
      const chunks = source.registry.save(), digest = source.registry.digests();
      await target.registry.restore(chunks);
      const restored = target.manager, mutex = restored._eventTreeNamespace.get('Doukutsu');
      assert.ok(mutex.holders.has(restored), 'Doukutsu holder key is the actual live ThreadManager');
      assert.equal(mutex.ownerManager, initialOwner ? restored : null);
      assert.equal(mutex.ownerThread, initialOwner ? restored._mainThreadState : null);
      assert.ok(mutex.holders.get(restored).has(handle));
      assert.equal(restored._treeMutexes.get(handle).object, mutex);
      assert.equal(restored.threads.get(17), restored._threadHandleAliases.get(18));
      assert.equal(restored.threads.get(17).owner, restored);
      assert.equal(restored._freeRunLocalSleep, restored._audioThreadHotUntil);
      assert.equal(restored.threads, keep.threads); assert.equal(restored._threadHandleAliases, keep.aliases);
      assert.equal(restored._eventTreeNamespace, keep.namespace); assert.equal(restored._syncRefs, keep.syncRefs);
      assert.equal(restored.memory, keep.memory); assert.equal(restored.mainInstance, keep.mainInstance);
      assert.equal(restored.makeImports, keep.imports); assert.equal(restored._now, keep.now);
      assert.deepEqual(target.registry.digests(), digest); assert.deepEqual(target.registry.save(), chunks);
      if (!initialOwner) assert.equal(restored._acquireTreeMutex(mutex, 1), 0, 'unowned mutex can be acquired');
      assert.equal(restored._acquireTreeMutex(mutex, 1), 0, 'same manager/main thread can reenter');
      assert.equal(mutex.recursion, 2);
      assert.equal(restored._acquireTreeMutex(mutex, 3), 0x102, 'another thread cannot reenter');
      assert.notDeepEqual(target.registry.digests(), digest, 'changed ownership state is not masked');
      const beforeRemoval = target.registry.digests();
      mutex.holders.delete(restored);
      assert.notDeepEqual(target.registry.digests(), beforeRemoval, 'holder state is not ignored');
      const drift = chunks.map(c => c.id === 'threads' ? { ...c, version: c.version + 1 } : c);
      await assert.rejects(target.registry.restore(drift), /version/);
      assert.equal(target.registry.schemaHash(), source.registry.schemaHash());
    }
  });
  await check('browser codec/registry preserve the same live graph', async () => {
    const fs = require('node:fs'), vm = require('node:vm');
    const realm = vm.createContext({ TextEncoder, console });
    vm.runInContext('self = globalThis;', realm);
    const codecSource = fs.readFileSync(path.join(root, 'lib/snapshot/codec.js'), 'utf8');
    vm.runInContext(codecSource, realm, { filename: 'lib/snapshot/codec.js' });
    vm.runInContext(fs.readFileSync(path.join(root, 'lib/snapshot/registry.js'), 'utf8'), realm);
    await vm.runInContext(`(async () => {
      const source = { map: new Map(), set: new Set(), list: [] };
      source.map.set(source, source.set); source.set.add(source); source.list.push(source.map);
      const from = SnapshotRegistry.createSnapshotRegistry(); from.state('state', source);
      const live = { map: new Map(), set: new Set(), list: [] }, captured = live.map;
      const to = SnapshotRegistry.createSnapshotRegistry(); to.state('state', live);
      const chunks = from.save(); await to.restore(chunks);
      if (live.map !== captured || live.map.get(live) !== live.set || !live.set.has(live) || live.list[0] !== captured)
        throw Error('browser live root/container alias mismatch');
      if (JSON.stringify(to.save()) !== JSON.stringify(chunks)) throw Error('browser graph round trip differs');
      if (to.digests().state !== from.digests().state) throw Error('browser digest differs');
    })()`, realm, { timeout: 5000 });
  });
  console.log(JSON.stringify({ passed, failures }));
  if (failures.length) process.exitCode = 1;
})().catch(error => { console.error(error); process.exitCode = 1; });
