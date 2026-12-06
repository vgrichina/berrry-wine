'use strict';

// Authored protocol inputs ONLY: no engine, game, replay or timing runs. These
// dummy artifacts exercise the actual retained loaders and comparison path.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const perf = require('../tools/perf-suite.js');
const compare = require('../tools/perf-compare.cjs');
const gdi = require('../lib/gdi-display-audit.js');
const hash = perf.sha256;
const clone = structuredClone;

function fixture(t, edit = () => {}) {
  const root = fs.mkdtempSync('/tmp/wine-perf-retained-window-');
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const directory = path.join(root, 'suite', 'authored-window');
  const records = path.join(root, 'records');
  fs.mkdirSync(directory, { recursive: true }); fs.mkdirSync(records);
  const save = (name, value) => {
    const bytes = typeof value === 'string' ? value : JSON.stringify(value);
    fs.mkdirSync(path.dirname(path.join(directory, name)), { recursive: true });
    fs.writeFileSync(path.join(directory, name), bytes);
    return { path: name, sha256: hash(bytes) };
  };
  const from = { ...gdi.INITIAL }, states = [from], events = [];
  for (let i = 1; i <= 2; i++) {
    const previous = states.at(-1);
    const event = { source: gdi.SOURCE, publication: i, rendererSequence: i,
      previous: previous.chain, width: 1, height: 1, pixelsHash: hash(`pixel ${i}`),
      changed: true, dx: false, gpu: false,
      sources: [{ id: 1, hwnd: 1, directDraw: false }], kind: 'gdi-change' };
    events.push({ ...event, chain: hash(JSON.stringify(event)) });
    states.push({ ...previous, publications: i, changes: i, gdiChanges: i,
      chain: events.at(-1).chain, width: 1, height: 1, pixelsHash: event.pixelsHash });
  }
  assert.equal(gdi.audit(events, from, states[2]).gdiDisplayChanges, 2);
  const work = { startBatch: 1, endBatch: 3, replayCalls: 2,
    guestMilliseconds: 10000, presentedFrames: 2,
    guestClock: 'virtual', presentSource: 'presentation-events' };
  const recipe = { schemaVersion: 1, kind: 'game-measurement', app: 'authored-window',
    commit: 'a'.repeat(40), sourcePatch: null,
    batch: { requested: 1, slide: 0, actual: 1 }, work,
    input: save('input.txt', 'AUTHORED INPUT'), snapshot: save('state.wasnap', 'AUTHORED SNAPSHOT'),
    wasm: save('module.wasm', 'AUTHORED MODULE'), replay: save('window.warp', 'AUTHORED REPLAY') };
  const capture = { schemaVersion: 1, kind: 'game-capture', synthetic: false,
    route: 'gameplay', verification: 'reviewed', snapshotRestored: true,
    replayVerified: true, hermetic: true, captureCommand: 'AUTHORED ONLY', reviewedBy: 'TEST ONLY',
    app: recipe.app, commit: recipe.commit, sourcePatchSha256: null, work: clone(work),
    ...Object.fromEntries(['input', 'snapshot', 'wasm', 'replay'].map(k => [k + 'Sha256', recipe[k].sha256])),
    replayWindow: { firstMark: 1, lastMark: 3, runCalls: 2, hash: [12, 34],
      counts: { xcalls: 2, icalls: 0, mem: 0, memBytes: 0, insts: 1 } }, replaySegments: [],
    boundaries: [from, states[2]].map((state, i) => ({ batch: i ? 3 : 1,
      guestMilliseconds: i ? 10500 : 500,
      presentation: { gdiDisplay: clone(state), rows: { main: { frameEnds: 0 } } } })),
    presentationDenominator: { source: gdi.SOURCE, gdiDisplayChanges: 2, publications: 2,
      mixed: 0, logicalFrames: null, logicalGameFrames: null, dxByThread: { main: 0 } } };
  const f = { capture, events, states };
  edit(f);
  capture.logs = [save('logs/display-ledger.json', f.events)];
  recipe.evidence = save('capture.json', capture);
  save('recipe.json', recipe);
  const recipeSha256 = hash(fs.readFileSync(path.join(directory, 'recipe.json')));
  for (const name of perf.ENGINES) {
    const record = { schemaVersion: 1, kind: 'game-measurement', synthetic: false,
      app: recipe.app, commit: recipe.commit, recipeSha256, sourcePatchSha256: null,
      ...Object.fromEntries(['input', 'snapshot', 'wasm', 'replay'].map(k => [k + 'Sha256', recipe[k].sha256])),
      runnerSha256: hash('AUTHORED RUNNER'),
      engine: { name, version: 'AUTHORED', tier: 'AUTHORED', architecture: 'AUTHORED',
        host: 'AUTHORED', executableSha256: hash(name) },
      status: 'complete', exitCode: 0, signal: null, replayVerified: true, snapshotRestored: true,
      engineTermination: { status: 'verified', source: 'wait4-child-receipt', exitCode: 0, signal: null },
      work: clone(work), cpu: { source: 'process-user-system', scope: 'whole-process', allThreads: true,
        descendants: 'none', counterApi: 'wait4(child).ru_utime+ru_stime', target: 'engine-process',
        userMicroseconds: 1, systemMicroseconds: 0 },
      presentationDenominator: { ...capture.presentationDenominator, presentations: work.presentedFrames } };
    fs.writeFileSync(path.join(records, 'authored-log.txt'), 'AUTHORED LOG');
    record.logs = [{ path: 'authored-log.txt', sha256: hash('AUTHORED LOG') }];
    fs.writeFileSync(path.join(records, `${recipe.app}.${name}.json`), JSON.stringify(record));
  }
  const loaded = perf.loadRecipe(directory);
  const suite = [loaded], receipts = perf.readRecords(records, suite);
  return { loaded, receipts, aggregate: () => perf.aggregate(suite, receipts),
    compare: () => compare.compareRetained({ baselineSuite: path.dirname(directory),
      candidateSuite: path.dirname(directory), baselineRecords: records, candidateRecords: records,
      baselineCommit: recipe.commit, candidateCommit: recipe.commit }) };
}

test('authored complete GDI window agrees across projection, retained aggregation and comparison', t => {
  const f = fixture(t);
  assert.equal(perf.projectCapture(f.loaded).presentationDenominator.presentations, 2);
  assert.equal(f.aggregate().rows.length, 2);
  assert.equal(f.compare().rows.length, 2);
});

test('live runner carries audited GDI provenance required by receipt validation', t => {
  const f = fixture(t), record = { ...f.receipts[0] };
  delete record.presentationDenominator;
  assert.throws(() => perf.validateRecord(record, f.loaded, 'd8'), /presentation provenance/);
  const fields = require('../tools/perf-warp-runner.cjs').captureFields(f.loaded);
  assert.equal(fields.presentationDenominator.presentations, 2);
  assert.equal(fields.presentationDenominator.logicalGameFrames, null);
  assert.doesNotThrow(() => perf.validateRecord({ ...record, ...fields }, f.loaded, 'd8'));
  const bad = fixture(t, x => { x.events.pop(); });
  assert.throws(() => require('../tools/perf-warp-runner.cjs').captureFields(bad.loaded));
});

const cases = [
  ['zero-event window with positive recipe work', f => {
    // This is a VALID empty ledger interval, just not the recipe's interval.
    f.capture.boundaries[1].presentation.gdiDisplay = clone(f.states[0]);
    f.events = [];
    assert.equal(gdi.audit([], f.states[0], f.states[0]).gdiDisplayChanges, 0);
  }, /GDI ledger denominator conflict/],
  ['partial ledger with valid one-publication endpoints', f => {
    f.capture.boundaries[1].presentation.gdiDisplay = clone(f.states[1]);
    f.events = f.events.slice(0, 1);
    assert.equal(gdi.audit(f.events, f.states[0], f.states[1]).gdiDisplayChanges, 1);
  }, /GDI ledger denominator conflict/],
  ['partial guest-time window', f => { f.capture.boundaries[1].guestMilliseconds = 5500; }, /GDI actual boundary conflict/],
  ['zero guest-time window', f => { f.capture.boundaries[1].guestMilliseconds = 500; }, /GDI actual boundary conflict/],
  ['wrong presentation batch', f => { f.capture.boundaries[1].batch = 2; }, /GDI actual boundary conflict/],
  ['missing final publication', f => { f.events.pop(); }, /./],
  ['stale declared display count', f => { f.capture.presentationDenominator.gdiDisplayChanges = 1; }, /presentation denominator/],
  ['wrong original replay window', f => { f.capture.replayWindow.lastMark = 2; }, /producer work mismatch/],
  ['mixed DirectX diagnostic', f => { f.capture.boundaries[1].presentation.rows.main.frameEnds = 1; }, /GDI mixed DirectX counters/],
];
for (const [name, edit, error] of cases) for (const consumer of ['aggregate', 'compare']) test(`${consumer} rejects ${name}`, t => {
  const f = fixture(t, edit);
  assert.throws(() => perf.projectCapture(f.loaded), error, 'existing projection already detects this mismatch');
  assert.throws(f[consumer], error, 'retained consumers must validate the original window too');
});

test('diagnostic-only route cannot enter retained gameplay aggregation', t => {
  assert.throws(() => fixture(t, f => { f.capture.route = 'diagnostic'; }), /reviewed gameplay/);
});
