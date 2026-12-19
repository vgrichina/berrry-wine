#!/usr/bin/env node
'use strict';

// Opening the perf HUD must not change the emulator it measures. An app's
// perf.logicalFrame.verifier is counted by a --count hit counter, which turns
// on $dbg_any: no block chaining and no micro-op tier for the whole session.
// The HUD used to arm it by itself, so Disciples II's map read 16-20 presents/s
// instead of 43-51. Only ?perf-verify (host.perfVerify) may arm it now.

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const PERF = { logicalFrame: { label: 'FRAME', address: 0x647da0, verifier: 0x647df2 } };

async function configure({ hudEnabled, verify, worker }) {
  const calls = [];
  const samples = [];
  const hud = {
    enabled: hudEnabled,
    setLogicalFrameMetric(m) { this.metric = m && { ...m }; },
    logicalFrameCount(count, verifier) { samples.push([count, verifier]); },
  };
  const context = { console, setTimeout, setInterval: () => 1, clearInterval() {},
    URLSearchParams, Uint8Array, window: { WinePerf: hud } };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'host.js'), 'utf8')
    + '\n;globalThis.WineAssembly = WineAssembly;', context);
  const host = Object.create(context.WineAssembly.prototype);
  const exports = {
    set_logical_frame: (...a) => { calls.push(['set_logical_frame', ...a]); },
    get_logical_frame_count: () => 7,
    set_count: (...a) => { calls.push(['set_count', ...a]); },
    get_count: () => 5,
  };
  host.instance = { exports };
  if (worker) host.guestWorker = { callExport: async (name, ...a) => exports[name](...a) };
  if (verify !== undefined) host.perfVerify = verify;
  assert.strictEqual(await host.configurePerf(PERF), true);
  await new Promise(resolve => setTimeout(resolve, 10));   // the first poll
  return { hud, samples, armed: calls.filter(c => c[0] === 'set_count'),
    marked: calls.some(c => c[0] === 'set_logical_frame' && c[1] === 0x647da0) };
}

(async () => {
  for (const worker of [false, true]) {
    const open = await configure({ hudEnabled: true, worker });
    assert.ok(open.marked, 'the game step is still marked');
    assert.deepStrictEqual(open.armed, [], 'an open HUD must not arm a hit counter');
    assert.strictEqual(open.hud.metric.verifier, 0);
    assert.deepStrictEqual(open.samples, [[7, null]], 'the game step is still reported');

    const closed = await configure({ hudEnabled: false, verify: true, worker });
    assert.deepStrictEqual(closed.armed, [], 'no HUD, nothing to verify for');

    const asked = await configure({ hudEnabled: true, verify: true, worker });
    assert.deepStrictEqual(asked.armed, [['set_count', 1, 0x647df2]]);
    assert.deepStrictEqual(asked.samples, [[7, 5]]);
  }
  // The page turns the query into the flag.
  assert.match(fs.readFileSync(path.join(ROOT, 'lib', 'browser-shell.js'), 'utf8'),
    /wine\.perfVerify = new URLSearchParams\(location\.search\)\.has\('perf-verify'\);/);
  console.log('PASS  the perf HUD arms the verifier hit counter only with ?perf-verify');
})().catch(e => { console.error(e); process.exit(1); });
