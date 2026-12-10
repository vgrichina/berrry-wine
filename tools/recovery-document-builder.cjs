'use strict';
// Diagnostic comparisons describe history, not simultaneous recovery inputs.
// Only this explicit builder API admits their own bytes without traversing the
// historical declarations inside them. Closure's runtime-pin rules stay intact.
const path = require('node:path');
const fs = require('node:fs');
const cp = require('node:child_process');
const zlib = require('node:zlib');
const T = require('./recovery-metadata.cjs');
const check = (v, m) => { if (!v) throw Error('recovery documents: ' + m); };

// Derive every continuation boundary from the current sealed chain. Callers
// verify that chain independently before making a generation visible.
function currentContinuation({chain, latest, series, segmentBatches}) {
  check(Number.isSafeInteger(segmentBatches) && segmentBatches > 0 &&
    Number.isSafeInteger(chain?.segments) && chain.segments > 0 &&
    Number.isSafeInteger(series?.startBatch) && Number.isSafeInteger(series.endBatch) &&
    series.endBatch > series.startBatch && latest?.kind === 'sealed-full-state-capture-segment' &&
    ['original', 'record'].includes(latest.phase), 'current sealed chain');
  const next = latest.endBatch, end = series.endBatch;
  check(Number.isSafeInteger(next) && next <= end &&
    latest.startBatch === next - segmentBatches && chain.nextBatch === next &&
    chain.endBatch === end && chain.complete === (next === end) &&
    next === series.startBatch + chain.segments * segmentBatches,
  'current chain boundary');
  return {nextBatch: next, segments: chain.segments, chain,
    nextSegment: next === end ? null : {index: chain.segments, startBatch: next,
      endBatch: Math.min(end, next + segmentBatches)},
    remaining: {endBatch: end, batches: end - next,
      segments: Math.ceil((end - next) / segmentBatches)}};
}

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

function buildDocuments({closure, resume, suite, diagnostics, historicalFields = []}) {
  check(resume && suite && diagnostics && Object.keys(diagnostics).length,
    'resume, suite and named diagnostics required');
  const references = {};
  check(Array.isArray(historicalFields) && new Set(historicalFields).size === historicalFields.length &&
    historicalFields.every(name => Object.hasOwn(diagnostics, name)), 'explicit historical fields');
  for (const [name, pin] of Object.entries(diagnostics)) {
    check(/^[A-Za-z][A-Za-z0-9_]*$/.test(name) &&
      (historicalFields.includes(name) || (!Object.hasOwn(resume, name) && !Object.hasOwn(suite, name))) &&
      !Object.hasOwn(Object.prototype, name), 'diagnostic field collision');
    check(pin && Object.keys(pin).sort().join(',') === 'bytes,path,sha256',
      'exact diagnostic pin required');
    const reference = {kind: 'immutable-diagnostic', evidenceFile: pin.path,
      bytes: pin.bytes, sha256: pin.sha256};
    retainDiagnostic(closure, reference);
    if (historicalFields.includes(name)) {
      check(Object.hasOwn(resume, name) || Object.hasOwn(suite, name), 'missing historical field');
      for (const document of [resume, suite]) if (Object.hasOwn(document, name)) {
        const bytes = T.json(document[name]);
        check(bytes.length === pin.bytes && T.sha(bytes) === pin.sha256,
          'historical field must retain exact complete value');
      }
    }
    references[name] = reference;
  }
  // Both outputs get the same classification; no field-specific hand assembly.
  return {resume: {...resume, ...references}, suite: {...suite, ...references},
    diagnostics: Object.values(references)};
}

const transportCaveat = 'Container bytes are not verified; original declarations are historical. Required installed inputs and every recoverable object are verified separately.';
function exactPin(pin) {
  check(pin && Object.keys(pin).sort().join(',') === 'bytes,path,sha256', 'exact transport evidence pin');
  diagnosticPin({kind: 'immutable-diagnostic', evidenceFile: pin.path,
    bytes: pin.bytes, sha256: pin.sha256});
  return pin;
}
function verifiedBytes(closure, pin) {
  if (typeof closure.readBytes === 'function') return closure.readBytes(pin);
  const file = closure.add(pin, false), git = /^git:([a-f0-9]{40}):(.+)$/.exec(file.origin);
  const bytes = git ? cp.execFileSync('git', ['show', git[1] + ':' + git[2]],
    {cwd: closure.gitRoot, maxBuffer: closure.limits.maxBytes,
      timeout: Math.max(1, closure.deadline - Date.now())}) : fs.readFileSync(file.origin);
  check(bytes.length === file.bytes && T.sha(bytes) === file.sha256, 'transport input changed');
  closure.guard();
  return bytes;
}

const observedMediaCaveat = 'Media declarations in this immutable receipt are observations, not runtime input authority. Receipt bytes are verified; observation correctness is not asserted. Authoritative media inputs are validated separately and strictly.';
const evidenceLeafCaveat = 'This complete immutable diagnostic receipt is evidence, not a runtime dependency manifest. Its bytes are verified; declarations inside are not asserted as current inputs. Runtime dependencies require separate strict pins.';
function retainEvidenceLeaf(closure, reference) {
  try {
    check(reference && reference.kind === 'immutable-evidence-leaf-v1' &&
      Object.keys(reference).sort().join(',') === 'caveat,explanation,kind,receipt' &&
      reference.caveat === evidenceLeafCaveat && typeof reference.explanation === 'string' &&
      reference.explanation.trim().length > 0, 'explicit evidence leaf contract');
    exactPin(reference.receipt);
    closure.evidenceLeaf(reference.receipt);
    return closure.add(reference.receipt);
  } catch (error) { closure.failed = true; throw error; }
}
// Explicit complete-byte contract, registered before any root traversal. This
// never changes the receipt, promotes an observation, or exempts an ordinary
// input. Non-media dependencies inside the receipt retain normal semantics.
function retainObservedMedia(closure, reference) {
  try {
    check(reference && reference.kind === 'observed-media-receipt-v1' &&
      Object.keys(reference).sort().join(',') ===
        'authoritativeMedia,caveat,explanation,kind,receipt' &&
      reference.caveat === observedMediaCaveat &&
      typeof reference.explanation === 'string' && reference.explanation.trim().length > 0,
    'explicit observed media contract');
    exactPin(reference.receipt);
    const value = JSON.parse(verifiedBytes(closure, reference.receipt));
    check(Array.isArray(value.media) && value.media.length &&
      value.media.every(row => row &&
        Object.keys(row).sort().join(',') === 'bytes,ctime,mtime,observedAfterRun,path,sha256' &&
        row.observedAfterRun === true && typeof row.mtime === 'string' && typeof row.ctime === 'string'),
    'observed media schema');
    const authority = reference.authoritativeMedia;
    check(Array.isArray(authority) && authority.length === value.media.length,
      'complete authoritative media');
    const byPath = new Map();
    for (const pin of authority) {
      exactPin(pin); check(!byPath.has(pin.path), 'duplicate authoritative media');
      byPath.set(pin.path, pin);
    }
    const seen = new Set(), conflicts = [];
    for (const [index, row] of value.media.entries()) {
      const {path, bytes, sha256} = row; exactPin({path, bytes, sha256});
      check(!seen.has(path) && byPath.has(path), 'observed media authority coverage'); seen.add(path);
      const authoritative = byPath.get(path);
      if (bytes !== authoritative.bytes || sha256 !== authoritative.sha256)
        conflicts.push({pointer: '$.media[' + index + ']', observation: {
          kind: 'unverified-media-observation', declaredFile: path, declaredBytes: bytes,
          declaredSha256: sha256, mtime: row.mtime, ctime: row.ctime,
          observedAfterRun: row.observedAfterRun}, authoritative});
    }
    closure.observedMediaReceipt(reference.receipt, value.media);
    for (const pin of authority) closure.add(pin);
    closure.add(reference.receipt);
    return {kind: reference.kind, receipt: reference.receipt, media: seen.size,
      conflicts, observationCorrectnessAsserted: false, caveat: reference.caveat,
      explanation: reference.explanation};
  } catch (error) { closure.failed = true; throw error; }
}
// Explicit opt-in for this installed-object transport format. The original
// receipt remains byte-identical. No filename heuristic or ENOENT exception.
// Call before traversing roots, and retain the reference in the recovery map.
function retainHistoricalTransport(closure, reference) {
  try {
    check(reference && reference.kind === 'historical-disposable-transport-v1' &&
      Object.keys(reference).sort().join(',') ===
        'caveat,cleanupReceipt,declarations,installReceipt,kind,objectManifest' &&
      reference.caveat === transportCaveat, 'explicit transport role');
    for (const key of ['declarations', 'objectManifest', 'installReceipt', 'cleanupReceipt']) exactPin(reference[key]);
    const rows = JSON.parse(verifiedBytes(closure, reference.declarations));
    const plan = JSON.parse(verifiedBytes(closure, reference.objectManifest));
    const installed = JSON.parse(verifiedBytes(closure, reference.installReceipt));
    const cleaned = JSON.parse(verifiedBytes(closure, reference.cleanupReceipt));
    check(Array.isArray(rows) && rows.length && rows.every(row => row &&
      Object.keys(row).sort().join(',') === 'bytes,objects,path,sha256' &&
      Array.isArray(row.objects) && row.objects.length), 'transport declaration schema');
    for (const {objects, ...pin} of rows) exactPin(pin);
    check(plan.schemaVersion === 1 && Array.isArray(plan.files) && plan.files.length &&
      Array.isArray(plan.objects) && plan.objects.length, 'object manifest schema');
    check(installed.identity?.pass === true && installed.identity.source === plan.sourceCommit &&
      installed.reconstruction?.pass === true && installed.reconstruction.files === plan.files.length &&
      installed.reconstruction.objects === plan.objects.length &&
      installed.reconstruction.logicalBytes === plan.logicalBytes &&
      installed.reconstruction.transportBytes === plan.transportBytes &&
      cleaned.pass === true && cleaned.allTransferredFilesRecoveredFromPinnedGitOrOriginals === true &&
      cleaned.exactReconstructionProvenOfflineAndRemote === true && cleaned.noUniqueArtifactRemoved === true &&
      cleaned.parts === rows.length && cleaned.objects === plan.objects.length,
    'installation and cleanup receipts');
    const objects = new Map(plan.objects.map(o => [o.name, o]));
    check(objects.size === plan.objects.length, 'duplicate objects');
    const declared = rows.flatMap(row => row.objects);
    check(new Set(rows.map(row => row.path)).size === rows.length &&
      declared.length === objects.size && new Set(declared).size === objects.size &&
      declared.every(name => objects.has(name)), 'complete container object declarations');
    closure.historicalTransportReceipt(reference.declarations);
    const recovered = new Set(), inputs = new Set(); let logicalBytes = 0;
    for (const file of plan.files) {
      closure.guard();
      check(Object.keys(file).sort().join(',') === 'bytes,origin,parts,path,sha256',
        'unknown required input role or schema');
      const {path: name, bytes, sha256} = file, pin = exactPin({path: name, bytes, sha256});
      check(!inputs.has(name) && Array.isArray(file.parts) && file.parts.length, 'required input schema');
      inputs.add(name); logicalBytes += bytes;
      const raw = verifiedBytes(closure, pin); let offset = 0;
      for (const part of file.parts) {
        const o = objects.get(part);
        check(o && Object.keys(o).sort().join(',') === 'bytes,name,rawBytes,rawSha256,sha256' &&
          Number.isSafeInteger(o.rawBytes) && o.rawBytes > 0 && offset + o.rawBytes <= raw.length,
        'unknown object or object bounds');
        const piece = raw.subarray(offset, offset + o.rawBytes); offset += o.rawBytes;
        check(T.sha(piece) === o.rawSha256, 'required object drift');
        if (!recovered.has(part)) {
          const gzip = zlib.gzipSync(piece);
          check(gzip.length === o.bytes && T.sha(gzip) === o.sha256, 'object recipe drift');
          recovered.add(part);
        }
      }
      check(offset === raw.length, 'complete required input');
      closure.add(pin); // Its live dependencies still undergo ordinary traversal.
    }
    check(recovered.size === objects.size && logicalBytes === plan.logicalBytes &&
      plan.objects.reduce((sum, o) => sum + o.bytes, 0) === plan.transportBytes,
    'complete required object recovery');
    closure.add(reference.declarations);
    closure.add(reference.objectManifest);
    closure.add(reference.installReceipt); closure.add(reference.cleanupReceipt);
    return {kind: reference.kind, containers: rows.length, requiredInputs: inputs.size,
      recoveredObjects: recovered.size, logicalBytes, containerBytesVerified: false,
      caveat: transportCaveat};
  } catch (error) { closure.failed = true; throw error; }
}

module.exports = {buildDocuments, currentContinuation, diagnosticPin, retainDiagnostic,
  retainHistoricalTransport, transportCaveat, retainObservedMedia, observedMediaCaveat,
  retainEvidenceLeaf, evidenceLeafCaveat};
