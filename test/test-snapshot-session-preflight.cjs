'use strict';
// Authored session fixtures only: real Memory/Globals, fake Worker backend and
// tree respawn callback. No guest program, real Worker or child process runs.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { createSnapshotSession } = require('../lib/snapshot/session');
const format = require('../lib/snapshot/format');
const { encodeFiles } = require('../lib/snapshot/process-tree');
// (module (global (mut i32) (i32.const 0)) (func (export "run")))
const bytes = Buffer.from([0,97,115,109,1,0,0,0,1,4,1,96,0,0,3,2,1,0,6,6,1,127,1,65,0,11,7,7,1,3,114,117,110,0,0,10,4,1,2,0,11]);
const json = c => JSON.parse(c.data.toString('utf8'));
const chunk = (tag, id, value) => ({ tag, id, data: Buffer.from(JSON.stringify(value)) });
const changeMeta = (chunks, fn) => chunks.map(c => c.tag === 'META' ? chunk('META', c.id, fn(json(c))) : c);
const workerDescs = [{ slot: 1, tid: 11, link: {} }, { slot: 2, tid: 12, link: {} }];
const workerSnaps = [{ globals: [[23]], js: {} }, { globals: [[24]], js: {} }];

test('session cardinality and required identities refuse before restore mutations', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'snapshot-session-preflight-'));
  const listeners = new Set(process.listeners('exit'));
  const maxListeners = process.getMaxListeners();
  process.setMaxListeners(maxListeners + 100);
  const file = path.join(dir, 'saved.wasnap'), fixture = path.join(dir, 'case.wasnap');
  function make(save = false, load = false) {
    const events = [], state = { a: 0, b: 0 }, memory = new WebAssembly.Memory({ initial: 1 });
    const session = createSnapshotSession({ log: () => {},
      hasFlag: n => n === 'snapshot-control',
      getArg: n => load && n === 'snapshot-load' ? fixture : save && n === 'snapshot-save' ? '7:' + file : null });
    const module = new WebAssembly.Module(session.prepareBytes(bytes));
    const exports = new WebAssembly.Instance(module).exports;
    session.bindMemory(memory); session.addInstance(exports, 'main');
    for (const id of ['a', 'b']) session.registry.register({ id, version: 1,
      save: () => ({ json: state[id], blobs: [] }),
      restore: ({ json: value }) => { events.push('host:' + id); state[id] = value; } });
    return { session, events, state, memory, exports, module };
  }
  function attach(target) {
    const { session, events, memory, exports, state } = target;
    session.setWorkers({
      snapshotCreate: async saved => {
        events.push('workerCreate');
        assert.equal(new Uint8Array(memory.buffer)[0], 0);
        assert.equal(exports.__wrg0.value, 0);
        assert.deepEqual(saved.workers, workerDescs);
      },
      snapshotAdopt: async snaps => {
        events.push('workerAdopt');
        assert.equal(new Uint8Array(memory.buffer)[0], 91);
        assert.equal(exports.__wrg0.value, 23);
        assert.deepEqual(snaps, workerSnaps.map((s, i) => [i + 1, s]));
      },
    });
    session.tree.setRespawn((desc, loadFile, filesDir) => {
      events.push('tree:' + desc.tag);
      assert.deepEqual(state, { a: 37, b: 38 });
      assert.equal(format.readSnapshot(loadFile).find(c => c.tag === 'META').tag, 'META');
      if (desc.tag === '22') {
        assert.ok(filesDir);
        assert.equal(fs.readFileSync(path.join(filesDir, 'authored.txt'), 'utf8'), 'child files');
        fs.rmSync(filesDir, { recursive: true, force: true });
      } else assert.equal(filesDir, null, 'TFIL is optional for pipe children');
    });
  }
  try {
    const saved = make(true);
    new Uint8Array(saved.memory.buffer)[0] = 91; saved.exports.__wrg0.value = 23;
    saved.state.a = 37; saved.state.b = 38;
    await saved.session.atLoopTop(7);
    const base = format.readSnapshot(file);
    assert.deepEqual(base.map(c => [c.tag, c.id]), [['META', ''], ['MEMM', ''], ['GLOB', ''], ['HOST', 'a'], ['HOST', 'b'], ['DIGS', '']]);
    const workers = { nextSlot: 3, workers: workerDescs, local: null };
    const tree = [{ kind: 'pipe', tag: '21', pid: 33 }, { kind: 'vfs', tag: '22', pid: 34 }];
    const rich = [...changeMeta(base, m => ({ ...m, workers, tree })),
      ...workerSnaps.map((snap, i) => chunk('WRKR', String(i + 1), snap)),
      ...tree.map(desc => ({ tag: 'TREE', id: desc.tag, data: fs.readFileSync(file) })),
      { tag: 'TFIL', id: '22', data: encodeFiles([['authored.txt', Buffer.from('child files')]]) }];
    const cases = [];
    for (const tag of ['META', 'MEMM', 'GLOB', 'DIGS']) {
      cases.push([`missing ${tag}`, rich.filter(c => c.tag !== tag), new RegExp(`exactly one ${tag}`)]);
      const original = rich.find(c => c.tag === tag);
      // META disagrees on batch; singleton cardinality is by tag, even with a different id.
      const duplicate = tag === 'META' ? chunk(tag, 'second', { ...json(original), batch: 99 }) : { ...original, id: 'second' };
      cases.push([`duplicate ${tag}`, [...rich, duplicate], new RegExp(`exactly one ${tag}`)]);
    }
    for (const id of ['a', 'b']) {
      const original = rich.find(c => c.tag === 'HOST' && c.id === id);
      cases.push([`missing HOST/${id}`, rich.filter(c => c !== original), /missing HOST/]);
      for (const first of [true, false]) cases.push([`duplicate HOST/${id}, first=${first}`,
        first ? [original, ...rich] : [...rich, original], /duplicate HOST/]);
    }
    const host = rich.find(c => c.tag === 'HOST');
    cases.push(['unknown HOST', [...rich, { ...host, id: 'unknown' }], /unknown HOST/]);
    const wrongVersion = Buffer.concat([Buffer.from('{"v":2}\0'), host.data.subarray(host.data.indexOf(0) + 1)]);
    cases.push(['later HOST version mismatch', rich.map(c => c.tag === 'HOST' && c.id === 'b' ? { ...c, data: wrongVersion } : c), /version/]);
    cases.push(['missing part digest', rich.map(c => c.tag === 'DIGS' ? chunk('DIGS', '', { a: json(c).a }) : c), /missing digest.*b/]);
    for (const id of ['unknown', 'constructor', '__proto__'])
      cases.push([`unknown part digest ${id}`, rich.map(c => c.tag === 'DIGS'
        ? chunk('DIGS', '', { ...json(c), [id]: 'extra' }) : c), /unknown digest/]);
    for (const [tag, id] of [['WRKR', '1'], ['TREE', '21'], ['TFIL', '22']]) {
      const original = rich.find(c => c.tag === tag && c.id === id);
      cases.push([`duplicate ${tag}/${id}`, [...rich, original], new RegExp(`duplicate ${tag}`)]);
      cases.push([`unmatched ${tag}`, [...rich, { ...original, id: '99' }], new RegExp(`unexpected ${tag}`)]);
      if (tag !== 'TFIL') cases.push([`missing ${tag}/${id}`, rich.filter(c => c !== original), new RegExp(`missing ${tag}`)]);
    }
    cases.push(['duplicate Worker descriptor slot', changeMeta(rich, m => ({ ...m, workers: { ...m.workers, workers: [...m.workers.workers, m.workers.workers[0]] } })), /duplicate Worker slot/]);
    cases.push(['duplicate tree descriptor tag', changeMeta(rich, m => ({ ...m, tree: [...m.tree, m.tree[0]] })), /duplicate tree tag/]);
    cases.push(['Worker chunk without descriptors', changeMeta(rich, m => ({ ...m, workers: undefined })), /unexpected WRKR/]);
    cases.push(['tree chunk without descriptors', changeMeta(rich, m => ({ ...m, tree: undefined })), /unexpected TREE/]);
    cases.push(['Worker numeric alias', rich.map(c => c.tag === 'WRKR' && c.id === '1' ? { ...c, id: '01' } : c), /unexpected WRKR/]);
    cases.push(['non-numeric Worker slot identity', changeMeta(rich, m => ({ ...m, workers: { ...m.workers, workers: [{ ...m.workers.workers[0], slot: '01' }, m.workers.workers[1]] } }))
      .map(c => c.tag === 'WRKR' && c.id === '1' ? { ...c, id: '01' } : c), /invalid Worker slot/]);
    for (const [name, chunks, pattern] of cases) await t.test(name, async () => {
      format.writeSnapshot(fixture, chunks);
      const target = make(); attach(target);
      await assert.rejects(target.session.restoreFrom(fixture, { beforeMemory: () => target.events.push('beforeMemory') }), pattern);
      assert.deepEqual(target.events, [], 'no beforeMemory, Worker, host or tree callback');
      assert.ok(new Uint8Array(target.memory.buffer).every(x => x === 0), 'all memory unchanged');
      assert.equal(target.exports.__wrg0.value, 0, 'mutable global unchanged');
      assert.deepEqual(target.state, { a: 0, b: 0 }, 'host state unchanged');
      assert.equal(target.session.loadedMeta(), null, 'refusal did not mark session loaded');
    });
    for (const [name, chunks, expected] of [
      ['minimal production save', base, ['beforeMemory', 'host:a', 'host:b']],
      ['Workers and tree, optional TFIL', rich, ['beforeMemory', 'workerCreate', 'workerAdopt', 'host:a', 'host:b', 'tree:21', 'tree:22']],
      ['local Worker sends without Workers', changeMeta(base, m => ({ ...m, workers: { nextSlot: 1, workers: [], local: { processSends: { rows: [] } } } })), ['beforeMemory', 'localCreate', 'localAdopt', 'host:a', 'host:b']],
    ]) await t.test(name, async () => {
      format.writeSnapshot(fixture, chunks);
      const target = make(); attach(target);
      if (name.startsWith('local')) target.session.setWorkers({
        snapshotCreate: async saved => { target.events.push('localCreate'); assert.deepEqual(saved.workers, []); assert.ok(saved.local); },
        snapshotAdopt: async snaps => { target.events.push('localAdopt'); assert.deepEqual(snaps, []); },
      });
      assert.equal(await target.session.restoreFrom(fixture, { beforeMemory: () => target.events.push('beforeMemory') }), 7);
      assert.deepEqual(target.events, expected);
      assert.equal(new Uint8Array(target.memory.buffer)[0], 91);
      assert.equal(target.exports.__wrg0.value, 23);
      assert.deepEqual(target.state, { a: 37, b: 38 });
    });
    await t.test('restoreAtStart uses the same preflight', async () => {
      format.writeSnapshot(fixture, rich.filter(c => c.tag !== 'DIGS'));
      const target = make(false, true); attach(target);
      await assert.rejects(target.session.restoreAtStart({ beforeMemory: () => target.events.push('beforeMemory') }), /exactly one DIGS/);
      assert.deepEqual(target.events, []);
      assert.ok(new Uint8Array(target.memory.buffer).every(x => x === 0));
      assert.equal(target.exports.__wrg0.value, 0);
      assert.deepEqual(target.state, { a: 0, b: 0 });
      assert.equal(target.session.loadedMeta(), null);
      format.writeSnapshot(fixture, base);
      assert.equal(await target.session.restoreAtStart(), 7);
      assert.equal(target.exports.__wrg0.value, 23);
      assert.deepEqual(target.state, { a: 37, b: 38 });
    });
    await t.test('generic DATA stays generic; sessions refuse unknown chunks explicitly', async () => {
      const data = { tag: 'DATA', id: 'extension', data: Buffer.from('forward-compatible payload') };
      format.writeSnapshot(fixture, [data, data]);
      assert.deepEqual(format.readSnapshot(fixture).map(c => [c.tag, c.id, c.data]), [[data.tag, data.id, data.data], [data.tag, data.id, data.data]]);
      format.writeSnapshot(fixture, [...base, data, data]);
      const target = make();
      await assert.rejects(target.session.restoreFrom(fixture, { beforeMemory: () => target.events.push('beforeMemory') }), /unknown session chunk DATA/);
      assert.deepEqual(target.events, []);
      assert.ok(new Uint8Array(target.memory.buffer).every(x => x === 0));
      assert.equal(target.exports.__wrg0.value, 0);
      assert.deepEqual(target.state, { a: 0, b: 0 });
      assert.equal(format.readSnapshot(fixture).filter(c => c.tag === 'DATA').length, 2);
    });
    await t.test('beforeMemory can create saved cooperative instances', async () => {
      const two = changeMeta(base, m => ({ ...m, instances: [...m.instances, { kind: 'coop', tid: 2 }] }))
        .map(c => c.tag === 'GLOB' ? chunk('GLOB', '', [json(c)[0], [42]]) : c);
      format.writeSnapshot(fixture, two);
      const target = make();
      const second = new WebAssembly.Instance(target.module).exports;
      assert.equal(await target.session.restoreFrom(fixture, { beforeMemory: () => target.session.addInstance(second, 'coop', 2) }), 7);
      assert.equal(second.__wrg0.value, 42);
    });
  } finally {
    // Production has one session/process. These fixtures create many; run each
    // tree's exit cleanup and remove only listeners installed during this test.
    for (const fn of process.listeners('exit')) if (!listeners.has(fn)) { fn(); process.removeListener('exit', fn); }
    process.setMaxListeners(maxListeners);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
