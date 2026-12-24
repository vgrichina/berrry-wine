'use strict';
// Broker graph/physical rebind coverage. Actual Chromium Worker adoption is
// exercised separately; these adapters deliberately expose the data protocol.
const assert = require('node:assert/strict');
const { ProcessSendBroker } = require('../lib/process-send-broker');
const codec = require('../lib/snapshot/codec');
const turn = () => new Promise(resolve => setImmediate(resolve));
function physical(slot) {
  return { slot, listeners: new Set(), onRetiring(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); },
    retire() { for (const fn of [...this.listeners]) fn(); } };
}
function environment() {
  const broker = new ProcessSendBroker(), links = [physical(0), physical(1)];
  let dispatch = async () => ({ deferred: true }), resume = async () => { throw Error('unexpected resume'); };
  const endpoints = links.map((link, i) => broker.register(100 + i, {
    ownsLink: candidate => candidate === link,
    resolve: async () => link,
    snapshotLink: candidate => { assert.equal(candidate, link); return candidate.slot; },
    restoreLink: slot => slot === link.slot ? link : null,
    dispatch: (...args) => dispatch(i, ...args), resume: (...args) => resume(i, ...args),
  }));
  return { broker, links, endpoints, dispatch: fn => { dispatch = fn; }, resume: fn => { resume = fn; } };
}
function capture(broker) {
  broker.snapshotHold();
  const encoded = codec.encode(broker.snapshotState());
  // The actual codec rejects functions, Symbols, promises and unlisted classes.
  return codec.decode(encoded.json, encoded.blobs);
}
(async () => {
  const old = environment(), fresh = environment();
  const message = { hwnd: 7, msg: 1024, wparam: 0, lparam: 0 };
  const pending = old.broker.send(...old.endpoints, message, undefined, old.links[0], '0:0');
  await turn(); await turn();
  const saved = capture(old.broker);
  assert.equal(saved.requests.length, 1);
  assert.equal(saved.requests[0].deferred, true);
  fresh.broker.snapshotHold();
  const malformed = structuredClone(saved); malformed.endpoints[1].lanes[1].queue.push(999);
  assert.throws(() => fresh.broker.snapshotRestore(malformed), /lane ownership/);
  assert.equal(fresh.broker.requests.size, 0, 'admission is read-only');
  assert(fresh.links.every(l => l.listeners.size === 0));
  fresh.broker.snapshotRestore(saved);
  assert.deepEqual(capture(fresh.broker), saved, 'receiver queues and epochs retain data identity');
  let entered = 0;
  fresh.dispatch(async () => { entered++; return { done: true, result: 42 }; });
  const restored = fresh.broker.send(...fresh.endpoints, message, undefined, fresh.links[0], '0:0');
  await turn(); assert.equal(entered, 0, 'restore does not publish callbacks during admission');
  fresh.broker.snapshotResume(); fresh.broker.notifyReady(fresh.endpoints[1], fresh.links[1]);
  assert.equal(await restored, 42);
  await turn();
  assert(fresh.links.every(l => l.listeners.size === 0), 'fresh lifetime callbacks removed');
  old.dispatch(async () => ({ done: true, result: 42 }));
  old.broker.snapshotRelease(); old.broker.notifyReady(old.endpoints[1], old.links[1]);
  assert.equal(await pending, 42);

  const a = environment(), b = environment();
  let release;
  const leaf = new Promise(resolve => { release = resolve; });
  const issue = (env, from, to, m, context, key) => env.broker.send(env.endpoints[from], env.endpoints[to], m, context, env.links[from], key);
  let accepted = 0;
  a.dispatch(async (i, m, context, link) => {
    accepted++;
    context.request.delivery = { slot: link.slot, frameToken: context.request.id };
    if (m.stage === 0) return { done: true, result: (await issue(a, 1, 0, {stage: 1}, context, '1:1')) + 1 };
    if (m.stage === 1) return { done: true, result: (await issue(a, 0, 1, {stage: 2}, context, '0:2')) + 1 };
    await leaf; return { done: true, result: 90 };
  });
  const original = issue(a, 0, 1, {stage: 0}, undefined, '0:0');
  while (accepted < 3) await turn();
  const nested = capture(a.broker);
  assert.equal(nested.requests.length, 3);
  assert.deepEqual(nested.requests.map(r => r.parent), [null, 1, 2]);
  b.broker.snapshotHold(); b.broker.snapshotRestore(nested);
  assert.deepEqual(capture(b.broker), nested);
  let resumed = 0;
  b.dispatch(() => { throw Error('restored accepted callback was dispatched twice'); });
  b.resume(async (i, delivery, context, link) => {
    resumed++; assert.equal(delivery.slot, link.slot); assert.equal(delivery.frameToken, context.request.id);
    const m = context.request.message;
    if (m.stage === 0) return { done: true, result: (await issue(b, 1, 0, {stage: 1}, context, '1:1')) + 1 };
    if (m.stage === 1) return { done: true, result: (await issue(b, 0, 1, {stage: 2}, context, '0:2')) + 1 };
    return { done: true, result: 90 };
  });
  const replay = issue(b, 0, 1, {stage: 0}, undefined, '0:0');
  b.broker.snapshotResume();
  assert.equal(await replay, 92); assert.equal(resumed, 3);
  await turn(); assert.equal(b.broker.requests.size, 0);
  assert(b.links.every(l => l.listeners.size === 0));
  release(); a.broker.snapshotRelease(); assert.equal(await original, 92);

  // Rebound retirement must cancel the new request, not the predecessor's.
  const c = environment(); c.broker.snapshotHold(); c.broker.snapshotRestore(saved);
  const retired = c.broker.send(...c.endpoints, message, undefined, c.links[0], '0:0');
  const rejection = assert.rejects(retired, {code: 'receiver-gone'});
  c.links[1].retire(); await rejection;
  assert(c.links.every(l => l.listeners.size === 0));
  // A restored main root already owns its reservation; do not post a new
  // begin command or mint a new sender epoch merely to reattach the driver.
  const {GuestThreadHost}=require('../lib/guest-thread-host');
  for(const resumed of [false,true]){
    const backend=Object.create(GuestThreadHost.prototype);backend.processLocalSend=true;
    const token={frameToken:0,waitEpoch:17,yield:10};let begins=0,completes=0,acks=0;
    const sender={beginProcessSendWait:async()=>{begins++;return token;},
      completeProcessSendWait:async(t,r)=>{assert.deepEqual(t,token);assert.equal(r,73);completes++;return{completed:true};},
      acknowledgeThreadSendResume:async(frame,epoch)=>{assert.equal(frame,0);assert.equal(epoch,17);acks++;}};
    backend.processRootSendWait=async(link,t)=>{assert.equal(link,sender);assert.deepEqual(t,token);return()=>{};};
    backend._resolveProcessSend=async(link,request,context,t)=>{assert.equal(link,sender);assert.deepEqual(t,token);return 73;};
    const root={request:{targetTid:2,hwnd:10,msg:1025},child:null,...(resumed?{waitToken:{...token}}:{})};
    assert.equal(await(resumed?backend.resumeThreadSend(sender,root):backend.resolveThreadSend(sender,root.request,root)),73);
    assert.deepEqual(root.waitToken,token);assert.equal(begins,resumed?0:1);assert.equal(completes,1);assert.equal(acks,1);
  }
  console.log('PASS process-send snapshot receiver queue/chain/frame ownership, fresh endpoint rebinding, read-only admission and retirement cleanup (adapter protocol; Chromium parity separate)');
})().catch(error => { console.error(error); process.exitCode = 1; });
