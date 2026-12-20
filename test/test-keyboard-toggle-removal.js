'use strict';

// Discover the real public renderer/host/RPC/Worker regression in the unit tier,
// alongside the original sparse-memory, failure and per-instance assertions.
const assert = require('node:assert/strict');
(async () => {
  const report = require('./test-keyboard-thread-toggle-state.cjs').run();
  assert.equal(report.failed, 0, JSON.stringify(report.cases.filter(c => !c.pass)));
  assert.equal(report.passed, 71, 'all original behavior cases retained');
  const snapshots = require('./test-keyboard-state-snapshot-contract.cjs').run();
  assert.equal(snapshots.failed, 0, JSON.stringify(snapshots.cases.filter(c => !c.pass)));
  const bytes = process.argv.includes('--source')
    ? require('./compile-src').compileSrcWasm(undefined, { tailCalls: !process.argv.includes('--compat') })
    : undefined;
  for (const route of ['retained', 'direct', 'filtered', 'forwarded'])
    await require('./test-native-keyboard-toggle-removal.cjs').main({ bytes, route });
  console.log('PASS keyboard toggle removal and 71 original state cases');
})().catch(error => { console.error(error.stack); process.exitCode = 1; });
