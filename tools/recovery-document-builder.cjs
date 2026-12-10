'use strict';
// Diagnostic comparisons describe history, not simultaneous recovery inputs.
// Only this explicit builder API admits their own bytes without traversing the
// historical declarations inside them. Closure's runtime-pin rules stay intact.
const path = require('node:path');
const T = require('./recovery-metadata.cjs');
const check = (v, m) => { if (!v) throw Error('recovery documents: ' + m); };

function diagnosticPin(reference) {
  check(reference && reference.kind === 'immutable-diagnostic' &&
    Object.keys(reference).sort().join(',') === 'bytes,evidenceFile,kind,sha256',
  'explicit diagnostic reference');
  const {evidenceFile, bytes, sha256} = reference;
  check(typeof evidenceFile === 'string' && path.isAbsolute(evidenceFile) &&
    path.normalize(evidenceFile) === evidenceFile &&
    Number.isSafeInteger(bytes) && bytes >= 0 && /^[a-f0-9]{64}$/.test(sha256),
  'diagnostic identity');
  return {path: evidenceFile, bytes, sha256};
}

function retainDiagnostic(closure, reference) {
  // Hash/length, origin identity, bounds, fsync and later assertUnchanged all
  // apply. A subsequent ordinary reference still scans the JSON and fails on
  // contradictory live pins, even if its own bytes were retained here first.
  return closure.add(diagnosticPin(reference), false);
}

function buildDocuments({closure, resume, suite, diagnostics}) {
  check(resume && suite && diagnostics && Object.keys(diagnostics).length,
    'resume, suite and named diagnostics required');
  const references = {};
  for (const [name, pin] of Object.entries(diagnostics)) {
    check(/^[A-Za-z][A-Za-z0-9_]*$/.test(name) &&
      !Object.hasOwn(resume, name) && !Object.hasOwn(suite, name) &&
      !Object.hasOwn(Object.prototype, name), 'diagnostic field collision');
    check(pin && Object.keys(pin).sort().join(',') === 'bytes,path,sha256',
      'exact diagnostic pin required');
    const reference = {kind: 'immutable-diagnostic', evidenceFile: pin.path,
      bytes: pin.bytes, sha256: pin.sha256};
    retainDiagnostic(closure, reference);
    references[name] = reference;
  }
  // Both outputs get the same classification; no field-specific hand assembly.
  return {resume: {...resume, ...references}, suite: {...suite, ...references},
    diagnostics: Object.values(references)};
}

module.exports = {buildDocuments, diagnosticPin, retainDiagnostic};
