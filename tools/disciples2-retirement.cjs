'use strict';
// Disciples browser callers: state admission and independent census are separate.
const assert = require('node:assert/strict');
const aliases = ['wasm', 'mainWasm', '_keyboardInputWasm'];
function noScalarCapability(o) {
  assert(o && o.dead === false && o.memoryBytes === 0 && o.nativeBytes === 0, 'input owner retains memory/process');
  for (const k of ['present', 'nativeInstancePresent', 'keyboardProcessPresent']) if (Object.hasOwn(o, k)) assert.equal(o[k], false, k);
}
function assertRetiredState(s) {
  assert(s && s.exitCode === 0 && s.process?.exited === true && s.process.exitCode === 0, 'ordinary ExitProcess(0) required');
  for (const k of ['stopped', 'memoryReleased', 'runtimeRetired']) assert.equal(s[k], true, k);
  for (const k of ['running', 'forcedRetirement']) assert.equal(s[k], false, k);
  assert.equal(s.pinned, null, 'memory pin');
  const r = s.retirement;
  assert(r && r.guestError === null && r.renderError === null, 'retirement errors/unknown');
  for (const k of ['workerPresent', 'startingWorkerPresent', 'threadManagerPresent', 'renderManagerPresent']) assert.equal(r[k], false, k);
  assert(Object.hasOwn(r, 'retainedLink'), 'retainedLink missing');
  if (r.retainedLink !== null) {
    const l = r.retainedLink;
    assert(l && l.retirementComplete === true && l.stopped === true && l.workerPresent === false && l.legacyEndpointPresent === false, 'retainedLink incomplete/live/undefined');
  }
  const i = s.input;
  assert(i && i.physicalKeys && Object.values(i.physicalKeys).every(v => v === false), 'physical keys');
  assert.equal(i.pending, 0); assert(Array.isArray(i.queue) && i.queue.length === 0);
  assert(Array.isArray(i.owners) && i.owners.length === 3);
  assert.deepEqual(i.owners.map(o => o.key).sort(), [...aliases].sort());
  assert(Array.isArray(i.held));
  i.owners.forEach(noScalarCapability); i.held.forEach(noScalarCapability);
  return true;
}
function assertEmptyCensus(c) {
  assert(c && c.pending === 0 && Array.isArray(c.events) && c.events.length === 0, 'pending census');
  assert(c.physicalKeys && Object.values(c.physicalKeys).every(v => v === false), 'census keys');
  const empty = o => { assert(o && o.present === false && o.nativeInstancePresent === false && o.memoryBytes === 0 && o.nativeBytes === 0, 'retained capability'); };
  assert(Array.isArray(c.aliases) && c.aliases.length === 3);
  assert.deepEqual(c.aliases.map(o => o.key).sort(), [...aliases].sort());
  c.aliases.forEach(empty);
  assert(Array.isArray(c.held));
  for (const o of c.held) { empty(o.keyboardOwner); assert.equal(o.keyboardProcessPresent, false, 'held process capability'); }
  return true;
}
const stateKeys = ['running', 'stopped', 'exitCode', 'process', 'memoryReleased', 'runtimeRetired', 'retirement', 'input'];
function stateResponse(q, v) {
  const bearing = o => o && typeof o === 'object' && stateKeys.some(k => Object.hasOwn(o, k));
  if (v && Object.hasOwn(v, 'after')) return {bearing:true, state:v.after};
  if (bearing(v) || ['state', 'capture', 'canvas'].includes(q.action)) return {bearing:true, state:v};
  return {bearing:false};
}
function createReadiness({save = () => {}} = {}) {
  let stateReady = false, finishReady = false;
  return {
    get stateReady() { return stateReady; }, get finishReady() { return finishReady; },
    before(q) {
      if (q.action === 'retirement-audit') assert(stateReady, 'strict retired state required before independent census; queue untouched');
      if (q.finish === true) assert(stateReady && finishReady, 'fresh independent census required before actual client.finish');
    },
    observe(q, v) {
      const n = stateResponse(q, v);
      if (n.bearing) {
        stateReady = false; finishReady = false;
        save('last-state-before-assertions', v);
        try { assertRetiredState(n.state); stateReady = true; save('retirement-before-finish', {value:n.state}); } catch { /* Invalid state revokes both phases. */ }
      }
      if (q.action === 'retirement-audit') {
        finishReady = false;
        assert(!n.bearing && stateReady && v?.retirementAudit === true && v.pass === true && v.identityPurity === true, 'independent census response');
        assertEmptyCensus(v.census); finishReady = true;
      }
    }
  };
}
module.exports = {assertRetiredState, assertEmptyCensus, createReadiness, stateResponse};
