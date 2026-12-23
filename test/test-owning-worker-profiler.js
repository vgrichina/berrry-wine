'use strict';
const assert = require('node:assert/strict');
const {createOwningWorkerProfiler} = require('../tools/owning-worker-profiler.cjs');

function fixture({wrongParent = false, wrongProof = false, empty = false, ambiguous = false, sameScriptSibling = false} = {}) {
  const records = [], calls = [], persisted = [];
  const url = 'http://127.0.0.1:123/owner.js?v=test';
  const target = {targetId: 'owner', type: 'worker', parentId: wrongParent ? 'other' : 'page', url};
  const raw = {targetInfos: [{targetId: 'page', type: 'page', url: 'http://127.0.0.1:123/'},
    {targetId: 'owner', type: 'worker', parentId: 'page', url: ''},
    {targetId: 'other-worker', type: 'worker', parentId: 'other', url: ''}]};
  let profiler;
  profiler = createOwningWorkerProfiler({pageTargetId: 'page', pageSessionId: 'page-session',
    pageURL: 'http://127.0.0.1:123/', workerURL: url, proofExpression: 'readOnlyIdentity()',
    verifyProof: p => p.endpoint === 17,
    retain: (label, value) => records.push({label, value}),
    persistProfile: (scope, profile) => { persisted.push({scope, profile}); return 'owner.cpuprofile'; },
    async send(method, params, sessionId) {
      calls.push({method, params, sessionId});
      if (method === 'Target.getTargets') return raw;
      if (method === 'Target.setAutoAttach') {
        assert(records.some(r => r.label === 'inventory-before-attach'));
        const event = (parent, id, info) => profiler.event({sessionId: parent,
          method: 'Target.attachedToTarget', params: {sessionId: id, targetInfo: info}});
        event('other-session', 'unrelated', {...target, targetId: 'other-worker'});
        event('page-session', 'owner-session', target);
        event('page-session', 'decoy-session', {...target, targetId: 'decoy', url: 'http://127.0.0.1:123/decoy.js'});
        if (ambiguous) event('page-session', 'duplicate', {...target, targetId: 'second-owner'});
        if (sameScriptSibling) event('page-session', 'sibling-session', {...target, targetId: 'thread-sibling'});
      }
      if (method === 'Runtime.evaluate') return {result: {value: {url, dedicated: true,
        endpoint: wrongProof || sessionId === 'sibling-session' ? 18 : 17}}};
      if (method === 'Profiler.stop') return {profile: {nodes: [{id: 1}], samples: empty ? [] : [1, 1], timeDeltas: empty ? [] : [1000, 1000], startTime: 10, endTime: 2010}};
      return {};
    }});
  return {profiler, records, calls, persisted};
}
(async () => {
  const f = fixture(); await f.profiler.prepare(); await f.profiler.start({name: 'control'});
  const result = await f.profiler.stop();
  assert.equal(result.samples, 2); assert.equal(result.target.sessionId, 'owner-session');
  assert(f.calls.filter(c => c.method.startsWith('Profiler.')).every(c => c.sessionId === 'owner-session'));
  assert.equal(f.persisted.length, 1); assert.equal(f.profiler.active, false);
  const sibling = fixture({sameScriptSibling: true}); await sibling.profiler.prepare();
  await sibling.profiler.start({name: 'same-script'}); await sibling.profiler.stop();
  assert.equal(sibling.records.filter(r => r.label === 'worker-proof').length, 2);
  assert(sibling.calls.filter(c => c.method.startsWith('Profiler.')).every(c => c.sessionId === 'owner-session'));
  for (const fault of [{wrongParent: true}, {ambiguous: true}, {wrongProof: true}]) {
    const g = fixture(fault); await g.profiler.prepare(); await assert.rejects(g.profiler.start({name: 'fault'}));
    assert(!g.calls.some(c => c.method === 'Profiler.start'));
    assert(g.records.some(r => r.label === 'inventory-before-attach'));
    await assert.rejects(g.profiler.start({name: 'no-retry'}));
  }
  const e = fixture({empty: true}); await e.profiler.prepare(); await e.profiler.start({name: 'empty'});
  await assert.rejects(e.profiler.stop(), /nonempty/); assert.equal(e.persisted.length, 1, 'retain failed profile too');
  console.log('PASS owning-Worker scope, raw empty-URL inventory, decoys, ambiguity, identity, persistence and terminal failure');
})().catch(error => { console.error(error); process.exitCode = 1; });
