'use strict';
const assert = require('node:assert/strict');
const RPC = require('../lib/guest-rpc');
const sigs = {
  check_input: { params: [], results: ['i32'] },
  gdi_surface_upload: { params: ['i32','i32','i32','i32','i32'], results: ['i32'] },
};
function make(snapshotClock = true) {
  const memory = { buffer: new SharedArrayBuffer(512 * 1024 ** 2) };
  let pending = 0, cuts = 0, polls = 0;
  const broker = RPC.createMainBroker(memory, {
    check_input: () => { polls++; const n = pending; pending = 0; return n; },
    gdi_surface_upload: () => 1,
  }, sigs);
  const worker = RPC.createWorkerImports(memory, sigs, msg => {
    if (msg.t === 'rpc') broker.serveRpc(msg.slot);
    if (msg.t === 'calls') broker.serveCalls(msg);
  }, { slot: 0, snapshotClock, endSlice: () => cuts++ });
  broker.publish({tickMs:100,inputPending:0});
  return {worker,h:worker.imports.host,broker,cuts:()=>cuts,polls:()=>polls,
    enqueue:()=>{pending=0x200;broker.publish({inputPending:1});}};
}
const a=make(), b=make();
a.h.gdi_surface_upload(1,0,0,8,8);
a.enqueue();assert.equal(a.h.check_input(),0x200);
const saved=structuredClone(a.worker.snapshotState());
assert.deepEqual(saved,{inputEventOpen:true,presentOwed:true,presentCutAt:null});
b.worker.snapshotAdopt(saved);
assert.deepEqual(b.worker.snapshotState(),saved);
for(const t of [a,b]) {
  t.broker.publish({tickMs:100,inputPending:0});
  const before=t.polls();
  assert.equal(t.h.check_input(),0);
  assert.equal(t.polls(),before+1,'restored open event must close on the owning broker');
  assert.equal(t.cuts(),0);
  assert.equal(t.h.check_input(),0);
  assert.equal(t.cuts(),1,'restored owed presentation cuts the same next empty poll');
  t.h.gdi_surface_upload(1,0,0,8,8);
  t.broker.publish({tickMs:115});t.h.check_input();
  assert.equal(t.cuts(),1,'a new frame remains owed before its guest deadline');
}
const phase=a.worker.snapshotState();
assert.deepEqual(phase,{inputEventOpen:false,presentOwed:true,presentCutAt:100});
b.worker.snapshotAdopt(structuredClone(phase));
for(const t of [a,b]) {
  t.broker.publish({tickMs:116});t.h.check_input();
  assert.equal(t.cuts(),2,'restored display phase uses the same published guest deadline');
}
assert.deepEqual(a.worker.snapshotState(),b.worker.snapshotState());
assert.throws(()=>b.worker.snapshotAdopt({...phase,presentCutAt:'bad'}),/state mismatch/);
const ordinary=make(false);
assert.equal(ordinary.worker.snapshotState(),null);
assert.throws(()=>ordinary.worker.snapshotAdopt(phase),/state mismatch/);
console.log('PASS armed RPC open input, owed presentation and guest display phase survive fresh Worker adoption; default remains unarmed');
