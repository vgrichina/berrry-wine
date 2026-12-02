#!/usr/bin/env node
// tl;dr: --snapshot-save=B+N:PATH slides at most N batches past B. parseSaves
// reads B, B+ and B+N; a session whose parts never go quiet keeps sliding
// through B..B+N and then stops the run with the last refusal reason, while
// plain B+ keeps sliding with no limit.
//   node test/test-snapshot-slide-limit.js
'use strict';
const assert = require('assert');
const { parseSaves, createSnapshotSession } = require('../lib/snapshot/session');

const [a, b, c] = parseSaves('5:a.wasnap,10+:b.wasnap,20+30:c.wasnap');
assert.deepStrictEqual([a.batch, a.slide, a.maxSlide], [5, false, Infinity]);
assert.deepStrictEqual([b.batch, b.slide, b.maxSlide], [10, true, Infinity]);
assert.deepStrictEqual([c.batch, c.slide, c.maxSlide, c.path], [20, true, 30, 'c.wasnap']);
assert.throws(() => parseSaves('x+3:p'), /expected B\[\+\[N\]\]:PATH/);

function busySession(spec) {
  const logs = [];
  const s = createSnapshotSession({
    getArg: n => (n === 'snapshot-save' ? spec : null), hasFlag: () => false, log: m => logs.push(m),
  });
  s.registry.register({ id: 'busy', version: 1, quiesce: () => require('../lib/snapshot/refusals').nonHermetic('control-lease', 'held'), save: () => ({ json: null, blobs: [] }), restore: () => {} });
  return { s, logs };
}

(async () => {
  {
    const { s, logs } = busySession('10+3:never.wasnap');
    for (let batch = 9; batch <= 13; batch++) assert.strictEqual(await s.atLoopTop(batch), null, `batch ${batch} slides`);
    await assert.rejects(s.atLoopTop(14), /no quiet batch in 10\.\.13 for never\.wasnap; last refusal: busy: not hermetic \(control-lease\): held/);
    assert.ok(logs.some(l => /batch 10 not quiet \(busy: not hermetic \(control-lease\): held\); sliding/.test(l)));
  }
  {
    const { s } = busySession('10+:never.wasnap');
    for (let batch = 10; batch <= 5000; batch += 499) assert.strictEqual(await s.atLoopTop(batch), null, 'B+ has no limit');
  }
  console.log('PASS test-snapshot-slide-limit');
})().catch(e => { console.error(e); process.exit(1); });
