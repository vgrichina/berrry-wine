#!/usr/bin/env node
'use strict';
// tl;dr: unit tests for lib/snapshot: the codec round-trips the shapes host
// parts hold (Map/Set/typed arrays/cycles/holes/listed classes/tokens), and
// assignInPlace keeps live container identity; the registry orders parts by
// `after`, refuses through quiesce, rejects version/schema drift, and a
// save(restore(S)) of a state part is byte-identical (the round-trip rule).

const assert = require('node:assert/strict');
const codec = require('../lib/snapshot/codec');
const { createSnapshotRegistry } = require('../lib/snapshot/registry');

class Point { constructor() { this.x = 0; this.y = 0; } norm() { return Math.hypot(this.x, this.y); } }

// --- codec ---------------------------------------------------------------
{
  const shared = { tag: 'shared' };
  const p = new Point(); p.x = 3; p.y = 4;
  const root = {
    n: 1, s: 'two', b: true, nil: null, u: undefined, big: 12345678901234567890n,
    m: new Map([[1, shared], ['k', [1, 2]]]), set: new Set(['a', shared]),
    u8: new Uint8Array([1, 2, 3]), f32: new Float32Array([1.5, -2]),
    holes: [1, , 3], p, shared,
  };
  root.self = root;
  const enc = codec.encode(root, { classes: { Point } });
  const back = codec.decode(enc.json, enc.blobs, { classes: { Point } });
  assert.equal(back.self, back, 'cycles keep identity');
  assert.equal(back.m.get(1), back.shared, 'shared references keep identity across a Map');
  assert.ok(back.set.has(back.shared), 'and across a Set');
  assert.deepEqual([...back.u8], [1, 2, 3]);
  assert.ok(back.f32 instanceof Float32Array);
  assert.equal(back.holes.length, 3);
  assert.ok(!(1 in back.holes) || back.holes[1] === undefined, 'a hole round-trips as a hole/undefined, never null');
  assert.notEqual(back.holes[1], null);
  assert.ok(back.p instanceof Point && back.p.norm() === 5, 'listed classes keep their prototype');
  assert.equal(back.big, root.big);
  assert.ok('u' in back && back.u === undefined);
  assert.equal(codec.digest(back, { classes: { Point } }), codec.digest(root, { classes: { Point } }), 'digest is stable over a round trip');
  assert.throws(() => codec.encode({ p }), /unlisted class Point/, 'an unlisted class fails the save naming its path');
  assert.throws(() => codec.encode({ f: new WeakMap() }), /WeakMap|unlisted/);

  // replace/revive tokens
  const live = { canvas: { getContext() {} } };
  const opts = { replace: v => (v === live.canvas ? { canvas: 7 } : undefined), revive: t => ({ revived: t.canvas }) };
  const e2 = codec.encode({ c: live.canvas }, opts);
  assert.deepEqual(codec.decode(e2.json, e2.blobs, opts).c, { revived: 7 });

  // assignInPlace keeps the live containers closures captured
  const target = { m: new Map([[9, 9]]), a: [5], extra: 1 };
  const keepM = target.m, keepA = target.a;
  codec.assignInPlace(target, { m: new Map([[1, 1]]), a: [1, 2] });
  assert.equal(target.m, keepM); assert.deepEqual([...keepM], [[1, 1]]);
  assert.equal(target.a, keepA); assert.deepEqual(keepA, [1, 2]);
  assert.ok(!('extra' in target), 'a pure state object is replaced exactly');
  const top = new Map([[1, 'a']]);
  codec.assignInPlace(top, new Map([[2, 'b']]));
  assert.deepEqual([...top], [[2, 'b']], 'a top-level Map is refilled in place');
}

// --- registry -------------------------------------------------------------
{
  const order = [];
  const reg = createSnapshotRegistry();
  const a = { list: [1, 2], m: new Map([['x', 1]]) };
  const b = { n: 0 };
  reg.state('b', b, { after: ['a'] });
  reg.state('a', a);
  reg.register({ id: 'c', version: 1, after: ['b'], save: () => codec.encode(order.slice()),
    restore: () => order.push('c'), digest: () => '' });
  assert.deepEqual(reg.ids(), ['a', 'b', 'c'], 'parts are ordered by `after`');
  const S = reg.save();
  const digests = reg.digests();
  a.list.push(3); a.m.set('y', 2); b.n = 5;
  const keepList = a.list;
  return (async () => {
    await reg.restore(S);
    assert.deepEqual(a.list, [1, 2]); assert.equal(a.list, keepList, 'restored in place');
    assert.deepEqual([...a.m], [['x', 1]]); assert.equal(b.n, 0);
    assert.deepEqual(reg.digests(), digests, 'restored digests match the saved ones');
    const S2 = reg.save();
    const pure = X => X.filter(c => c.id !== 'c').map(c => c.json);
    assert.deepEqual(pure(S2), pure(S), 'save(restore(S)) == S');
    assert.deepEqual(order, ['c'], 'custom restore ran once, after its dependencies');

    const reg2 = createSnapshotRegistry();
    reg2.state('a', a, { version: 2 }); reg2.state('b', b, { after: ['a'] });
    reg2.register({ id: 'c', version: 1, save: () => ({ json: null, blobs: [] }), restore: () => {} });
    await assert.rejects(reg2.restore(S), /version 1 != 2/, 'a part version change refuses the load');
    assert.notEqual(reg2.schemaHash(), reg.schemaHash(), 'the schema hash names the part set');

    const reg3 = createSnapshotRegistry();
    const { nonHermetic } = require('../lib/snapshot/refusals');
    reg3.state('a', a, { quiesce: () => nonHermetic('vlan-room', 'wire attached') });
    assert.equal(reg3.quiesce(), 'a: not hermetic (vlan-room): wire attached', 'quiesce names the refusing part');
    const reg4 = createSnapshotRegistry();
    reg4.state('a', a, { quiesce: () => 'busy' });
    assert.throws(() => reg4.quiesce(), /snapshot invariant: part a refused for a reason that is not an allowlisted/,
      'a reason outside the non-hermetic allowlist is a bug, thrown');
    assert.throws(() => nonHermetic('busy', 'x'), /not an allowlisted refusal/);
    assert.throws(() => reg3.register({ id: 'a', version: 1 }), /registered twice/);
    await schemaRefusalDiagnostics();
    console.log('PASS snapshot codec/registry');
  })().catch(error => { console.error(error); process.exitCode = 1; });
}

// Tiny authored containers: schema refusal must happen without memory binding,
// module preparation, admission or any restore callback. No WASM executes.
async function schemaRefusalDiagnostics() {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const format = require('../lib/snapshot/format');
  const { createSnapshotSession } = require('../lib/snapshot/session');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'snapshot-version-refusal-'));
  const file = path.join(dir, 'tiny.wasnap');
  const listeners = new Set(process.listeners('exit'));
  const saved = createSnapshotRegistry();
  saved.state('clock', { tick: 7 }); saved.state('vfs', { files: [] });
  const meta = { moduleSha: null, fingerprint: {}, batch: 7, instances: [],
    schema: saved.schemaHash(), parts: saved.ids() };
  const host = (id, head, body = format.encodeHost(null, [])) => ({ tag: 'HOST', id,
    data: Buffer.concat([Buffer.from(head + '\0'), body]) });
  const hosts = saved.save().map(p => host(p.id, JSON.stringify({ v: p.version }), format.encodeHost(p.json, p.blobs)));
  const events = [];
  const session = createSnapshotSession({ getArg: () => null, hasFlag: () => false, log: () => {} });
  for (const id of saved.ids()) session.registry.register({ id, version: id === 'vfs' ? 2 : 1,
    admit: () => { events.push('admission'); throw new Error('ordinary admission sentinel'); },
    restore: () => events.push('restore'), save: () => { events.push('save'); return {}; } });
  const originalAdmit = session.registry.admit;
  session.registry.admit = (...args) => { events.push('registry.admit'); return originalAdmit(...args); };
  const hooks = { beforeMemory: () => events.push('beforeMemory') };
  async function refuse(label, changedHosts, expected, changedMeta = meta) {
    events.length = 0;
    format.writeSnapshot(file, [
      { tag: 'META', data: Buffer.from(JSON.stringify(changedMeta)) },
      { tag: 'MEMM', data: Buffer.alloc(0) },
      { tag: 'GLOB', data: Buffer.from('[]') },
      ...changedHosts, { tag: 'DIGS', data: Buffer.from('{}') },
    ]);
    await assert.rejects(session.restoreFrom(file, hooks), expected, label);
    assert.deepEqual(events, [], label + ': no admission, hooks, save or restore');
    assert.equal(session.loadedMeta(), null, label + ': no load published');
  }
  const replaceVfs = replacement => hosts.map(c => c.id === 'vfs' ? replacement : c);
  try {
    assert.deepEqual(saved.ids(), session.registry.ids(), 'only versions differ');
    assert.notEqual(meta.schema, session.registry.schemaHash());
    await refuse('version-only schema mismatch', hosts,
      /host schema differs \(parts now clock:1,vfs:2; saved clock:1,vfs:1\)/);
    const unknown = /host schema differs .*saved clock:1,vfs:UNKNOWN/;
    for (const [label, bad] of [
      ['missing delimiter', { tag: 'HOST', id: 'vfs', data: Buffer.from('{"v":1}') }],
      ['malformed header', host('vfs', '{')], ['null header', host('vfs', 'null')],
      ['missing version', host('vfs', '{}')], ['string version', host('vfs', '{"v":"1"}')],
      ['fraction version', host('vfs', '{"v":1.5}')],
      ['truncated HOST body', host('vfs', '{"v":1}', Buffer.from([0]))],
      ['invalid HOST JSON', host('vfs', '{"v":1}', Buffer.from([1,0,0,0,123,0,0,0,0]))],
      ['trailing HOST bytes', host('vfs', '{"v":1}', Buffer.concat([format.encodeHost(null, []), Buffer.from([0])]))],
    ]) await refuse(label, replaceVfs(bad), unknown);
    await refuse('missing HOST', hosts.filter(c => c.id !== 'vfs'), unknown);
    await refuse('duplicate HOST', [...hosts, hosts[1]], unknown);
    await refuse('module identity still rejects first', hosts, /module sha256/, { ...meta, moduleSha: 'other' });
    await refuse('config still rejects first', hosts, /run-config fingerprint differs/, { ...meta, fingerprint: { other: true } });
    await refuse('matching schema still validates HOST version', hosts, /part vfs version 1 != 2/,
      { ...meta, schema: session.registry.schemaHash() });
    // A genuinely matching schema/version reaches ordinary admission. Stop at
    // its explicit sentinel, before any memory or restore operation can run.
    events.length = 0;
    format.writeSnapshot(file, [
      { tag: 'META', data: Buffer.from(JSON.stringify({ ...meta, schema: session.registry.schemaHash() })) },
      { tag: 'MEMM', data: Buffer.alloc(0) }, { tag: 'GLOB', data: Buffer.from('[]') },
      ...replaceVfs(host('vfs', '{"v":2}')),
      { tag: 'DIGS', data: Buffer.from('{"clock":"unused","vfs":"unused"}') },
    ]);
    await assert.rejects(session.restoreFrom(file, hooks), /ordinary admission sentinel/);
    assert.deepEqual(events, ['registry.admit', 'admission']);
    console.log('PASS snapshot schema version diagnostics: 15 early refusals and matching admission control');
  } finally {
    for (const fn of process.listeners('exit')) if (!listeners.has(fn)) { fn(); process.removeListener('exit', fn); }
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
