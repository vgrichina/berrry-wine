'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const T = require('../tools/recovery-metadata.cjs');
const B = require('../tools/recovery-document-builder.cjs');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'recovery-document-test-'));
try {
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
  fs.appendFileSync(diagnostic, 'tampered');
  assert.throws(() => closure.assertUnchanged(), /origin changed after validation/);
  assert.throws(() => B.buildDocuments({closure: new T.Closure(), resume: runtime,
    suite: runtime, diagnostics: {closedFailure: evidence}}), /artifact drift/);
  console.log('PASS recovery document builder: exact diagnostics in both documents, atomic coherence, tamper and contradictory live pins rejected without filter changes');
} finally { fs.rmSync(temp, {recursive: true, force: true}); }
