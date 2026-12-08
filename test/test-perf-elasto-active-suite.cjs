'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const file = require.resolve('../tools/perf-suite.js');
const sha = () => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const before = sha();
const perf = require('../tools/perf-elasto-active-suite.cjs');
const artifact = { path: 'retained', sha256: 'a'.repeat(64) };
const recipe = () => ({ schemaVersion: 1, kind: 'game-measurement', app: 'elasto_mania',
  commit: 'a'.repeat(40), sourcePatch: null, batch: { requested: 1051, slide: 0, actual: 1051 },
  input: artifact, snapshot: { ...artifact, path: 'start.wasnap' }, wasm: artifact,
  replay: artifact, evidence: artifact, windowPolicy: 'active-100-presentations-v1',
  work: { startBatch: 1051, endBatch: 1171, replayCalls: 120, guestMilliseconds: 4000,
    presentedFrames: 120, guestClock: 'virtual', presentSource: 'presentation-events' } });
let checks = 0;
function accepts(r) { assert.equal(perf.validateRecipe(r), r); checks++; }
function rejects(r, pattern) { assert.throws(() => perf.validateRecipe(r), pattern); checks++; }
accepts(recipe());
const hundred = recipe(); hundred.work.presentedFrames = 100; accepts(hundred);
const shortCount = recipe(); shortCount.work.presentedFrames = 99; rejects(shortCount, /100 authentic/);
const noPolicy = recipe(); delete noPolicy.windowPolicy; rejects(noPolicy, /8\.\.12/);
for (const ms of [8000, 12000]) { const r = recipe(); delete r.windowPolicy; r.work.guestMilliseconds = ms; accepts(r); }
for (const ms of [7999, 12001]) { const r = recipe(); delete r.windowPolicy; r.work.guestMilliseconds = ms; rejects(r, /8\.\.12/); }
for (const ms of [0, -1, 4000.5]) { const r = recipe(); r.work.guestMilliseconds = ms; rejects(r, /invalid integer/); }
const unknown = recipe(); unknown.windowPolicy = 'unreviewed'; rejects(unknown, /expected active-100-presentations/);
assert.deepEqual(perf.ENGINES, ['d8', 'spidermonkey']); checks++;
assert.equal(sha(), before); checks++;
console.log('PASS ' + checks + ' Elasto ACTIVE/legacy/schema/engine checks');
