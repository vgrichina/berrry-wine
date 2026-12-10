'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const T = require('../tools/recovery-metadata.cjs');
const B = require('../tools/recovery-document-builder.cjs');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'recovery-document-test-'));
try {
  const series = {startBatch: 1945, endBatch: 2993};
  const chain = {segments: 44, nextBatch: 2297, endBatch: 2993, complete: false};
  for (const phase of ['original', 'record']) {
    const latest = {kind: 'sealed-full-state-capture-segment', phase, startBatch: 2289, endBatch: 2297};
    const inherited = {nextSegment: {index: 32, startBatch: 2201, endBatch: 2209},
      remaining: {endBatch: 2993, batches: 792, segments: 99}};
    const input = {chain, latest, series, segmentBatches: 8};
    const current = {...inherited, ...B.currentContinuation(input)};
    assert.deepEqual(current.nextSegment, {index: 44, startBatch: 2297, endBatch: 2305});
    assert.deepEqual(current.remaining, {endBatch: 2993, batches: 696, segments: 87});
    assert.equal(current.nextBatch, 2297); assert.equal(current.segments, 44);
    assert.throws(() => B.currentContinuation({...input, chain: {...chain, segments: 32}}), /boundary/);
    assert.throws(() => B.currentContinuation({...input, latest: {...latest, endBatch: 2201}}), /boundary/);
    assert.throws(() => B.currentContinuation({...input, segmentBatches: 0}), /current sealed/);
  }
  assert.deepEqual(B.currentContinuation({series: {startBatch: 0, endBatch: 8},
    chain: {segments: 1, nextBatch: 8, endBatch: 8, complete: true}, segmentBatches: 8,
    latest: {kind: 'sealed-full-state-capture-segment', phase: 'original', startBatch: 0, endBatch: 8}}).nextSegment, null);
  const live = path.join(temp, 'live.bin'); fs.writeFileSync(live, 'live');
  const pin = T.pin(live), contradictory = {...pin, sha256: '0'.repeat(64)};
  const diagnostic = path.join(temp, 'closed.json');
  // Preserve whitespace and bytes, including contradictory historical versions.
  const bytes = Buffer.from(' { "expected": ' + JSON.stringify(pin) +
    ',\n "actual": ' + JSON.stringify(contradictory) + ' }\n\n');
  fs.writeFileSync(diagnostic, bytes);
  const evidence = T.pin(diagnostic), closure = new T.Closure();
  const runtime = {state: pin, criteria: {zeros: true, queues: [1, 2]}};
  const built = B.buildDocuments({closure, resume: runtime, suite: runtime,
    diagnostics: {closedFailure: evidence}});
  assert.deepEqual(built.resume.closedFailure, built.suite.closedFailure);
  assert(!Object.hasOwn(built.resume.closedFailure, 'path'));
  assert.deepEqual(built.resume.criteria, runtime.criteria);
  assert.deepEqual(Object.keys(runtime), ['state', 'criteria']);
  closure.scan(built.resume); closure.scan(built.suite); closure.assertUnchanged();
  assert.equal(closure.files.size, 2);
  assert.equal(closure.stats.jsonFiles, 0, 'diagnostic body is never a runtime input');
  assert.deepEqual(fs.readFileSync(diagnostic), bytes);

  // The actual publication retains both classifications and the diagnostic's
  // exact bytes in one SHA-verified, fsynced generation selected atomically.
  const selected = T.publish({directory: path.join(temp, 'suite'), generation: 'sealed',
    files: {'resume.json': T.json(built.resume), 'suite.json': T.json(built.suite),
      'closed.json': fs.readFileSync(diagnostic)},
    validate: pending => {
      const r = JSON.parse(fs.readFileSync(path.join(pending, 'resume.json')));
      const s = JSON.parse(fs.readFileSync(path.join(pending, 'suite.json')));
      assert.deepEqual(r.closedFailure, s.closedFailure);
      assert.deepEqual(fs.readFileSync(path.join(pending, 'closed.json')), bytes);
      closure.assertUnchanged();
    }});
  assert.equal(T.readGeneration(path.join(temp, 'suite')).manifest.generation, 'sealed');
  assert.deepEqual(fs.readFileSync(path.join(selected.directory, 'closed.json')), bytes);

  // Explicit retention never disables scanning at any ordinary path pin, even
  // if it is named a diagnostic, carries an evidence label, or was seen first.
  for (const doc of ['resume', 'suite']) {
    const c = new T.Closure();
    const pair = B.buildDocuments({closure: c, resume: runtime, suite: runtime,
      diagnostics: {closedFailure: evidence}});
    assert.throws(() => c.scan({...pair[doc], extra: contradictory}), /conflicting pin|artifact drift/);
    assert.throws(() => c.assertUnchanged(), /failed closure/);
  }
  for (const preRetain of [false, true]) {
    const c = new T.Closure();
    if (preRetain) B.retainDiagnostic(c, built.diagnostics[0]);
    assert.throws(() => c.scan({closedFailure: {...evidence, kind: 'immutable-diagnostic'}}),
      /conflicting pin|artifact drift/);
  }
  assert.throws(() => B.diagnosticPin({...built.diagnostics[0], path: diagnostic}), /explicit diagnostic/);
  assert.throws(() => B.buildDocuments({closure: new T.Closure(), resume: built.resume,
    suite: runtime, diagnostics: {closedFailure: evidence}}), /field collision/);
  assert.throws(() => B.buildDocuments({closure: new T.Closure(), resume: runtime,
    suite: runtime, diagnostics: {closedFailure: {...evidence, bytes: evidence.bytes + 1}}}), /artifact drift/);
  // A deleted container is admitted only by a complete installed-object proof.
  const zlib = require('node:zlib');
  const object = zlib.gzipSync(Buffer.from('live'));
  const name = pin.sha256 + '.gz';
  const container = {path: path.join(temp, 'deleted.tar'), bytes: 10240,
    sha256: 'a'.repeat(64), objects: [name]};
  const put = (name, value) => {
    const file = path.join(temp, name); fs.writeFileSync(file, T.json(value)); return T.pin(file);
  };
  const declarations = put('transport.json', [container]);
  const plan = {schemaVersion: 1, sourceCommit: 'f'.repeat(40),
    files: [{...pin, origin: live, parts: [name]}], objects: [{name, bytes: object.length,
      sha256: T.sha(object), rawBytes: pin.bytes, rawSha256: pin.sha256}],
    logicalBytes: pin.bytes, transportBytes: object.length};
  const objectManifest = put('objects.json', plan);
  const installReceipt = put('installed.json', {identity: {pass: true, source: plan.sourceCommit},
    reconstruction: {pass: true, files: 1, objects: 1,
      logicalBytes: plan.logicalBytes, transportBytes: plan.transportBytes}});
  const cleanupReceipt = put('cleanup.json', {pass: true,
    allTransferredFilesRecoveredFromPinnedGitOrOriginals: true,
    exactReconstructionProvenOfflineAndRemote: true, noUniqueArtifactRemoved: true,
    parts: 1, objects: 1});
  const transport = {kind: 'historical-disposable-transport-v1', declarations,
    objectManifest, installReceipt, cleanupReceipt, caveat: B.transportCaveat};
  const tc = new T.Closure(), proof = B.retainHistoricalTransport(tc, transport);
  tc.add(declarations); tc.assertUnchanged();
  assert.equal(proof.recoveredObjects, 1); assert.equal(proof.containerBytesVerified, false);
  assert(!tc.files.has(container.path));
  assert.deepEqual(JSON.parse(fs.readFileSync(declarations.path)), [container]);
  // An ordinary pin, regardless of its name or prior transport evidence, stays live.
  assert.throws(() => tc.scan({runtime: container}), /ENOENT/);
  assert.throws(() => tc.assertUnchanged(), /failed closure/);
  for (const change of [{kind: 'unknown-role'}, {caveat: 'verified tar'}]) {
    const c = new T.Closure();
    assert.throws(() => B.retainHistoricalTransport(c, {...transport, ...change}), /explicit transport role/);
    assert.throws(() => c.assertUnchanged(), /failed closure/);
  }
  const dc = new T.Closure(); B.retainHistoricalTransport(dc, transport);
  assert.throws(() => dc.scan({required: contradictory}), /conflicting pin/);
  for (const [label, changed, error] of [
    ['unknown-input-role', {...plan, files: [{...plan.files[0], role: 'disposable'}]}, /unknown required input role/],
    ['unknown-object', {...plan, files: [{...plan.files[0], parts: ['unknown']}]}, /unknown object/],
    ['tampered-object', {...plan, objects: [{...plan.objects[0], rawSha256: '0'.repeat(64)}]}, /required object drift/],
    ['tampered-recipe', {...plan, objects: [{...plan.objects[0], sha256: '0'.repeat(64)}]}, /object recipe drift/]
  ]) {
    const c = new T.Closure();
    const manifest = put(label + '.json', changed);
    assert.throws(() => B.retainHistoricalTransport(c, {...transport, objectManifest: manifest}), error);
    assert.throws(() => c.assertUnchanged(), /failed closure/);
  }
  const historical = {closed: true, expected: pin, actual: contradictory};
  const fieldPin = put('old-field.json', historical);
  const hc = new T.Closure();
  const fields = B.buildDocuments({closure: hc, resume: runtime,
    suite: {...runtime, inventory: historical}, diagnostics: {inventory: fieldPin},
    historicalFields: ['inventory']});
  assert.deepEqual(fields.suite.inventory, fields.resume.inventory);
  hc.scan(fields.suite); hc.assertUnchanged();
  assert.deepEqual(JSON.parse(fs.readFileSync(fieldPin.path)), historical);
  assert.throws(() => B.buildDocuments({closure: new T.Closure(), resume: runtime,
    suite: {...runtime, inventory: {...historical, closed: false}},
    diagnostics: {inventory: fieldPin}, historicalFields: ['inventory']}), /exact complete value/);
  const td = path.join(temp, 'transport-generation');
  const selectedTransport = T.publish({directory: td, generation: 'installed', files: {
    'resume.json': T.json({...fields.resume, transport}),
    'suite.json': T.json({...fields.suite, transport}), 'receipt.json': fs.readFileSync(declarations.path)},
    validate: pending => {
      const c = new T.Closure(); B.retainHistoricalTransport(c, transport);
      B.retainDiagnostic(c, fields.diagnostics[0]);
      for (const doc of ['resume', 'suite']) c.scan(JSON.parse(fs.readFileSync(path.join(pending, doc + '.json'))));
      c.assertUnchanged();
    }});
  assert.equal(T.readGeneration(td).directory, selectedTransport.directory);
  fs.unlinkSync(live);
  assert.throws(() => B.retainHistoricalTransport(new T.Closure(), transport), /ENOENT/);
  fs.writeFileSync(live, 'evil');
  assert.throws(() => B.retainHistoricalTransport(new T.Closure(), transport), /artifact drift/);
  fs.writeFileSync(live, 'live');
  fs.appendFileSync(diagnostic, 'tampered');
  assert.throws(() => closure.assertUnchanged(), /origin changed after validation/);
  assert.throws(() => B.buildDocuments({closure: new T.Closure(), resume: runtime,
    suite: runtime, diagnostics: {closedFailure: evidence}}), /artifact drift/);
  console.log('PASS recovery document builder: exact diagnostics in both documents, atomic coherence, tamper and contradictory live pins rejected without filter changes');
} finally { fs.rmSync(temp, {recursive: true, force: true}); }
