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
    console.log('PASS snapshot codec/registry');
  })().catch(error => { console.error(error); process.exitCode = 1; });
}
