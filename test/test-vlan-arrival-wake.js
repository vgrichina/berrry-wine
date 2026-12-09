#!/usr/bin/env node
'use strict';
// Real host scheduler and wire implementations, deterministic clock. These
// regressions prove wake ordering/lifecycle, not browser RTT or CPU cost.
const assert = require('assert/strict');
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { Wire, LoopbackSegment, MAX_QUEUE_FRAMES } = require('../lib/vlan-wire');
const { RtcWire } = require('../lib/vlan-rtc');
const { StarOwnerWire, StarMemberWire, datagram, ipValue } = require('../lib/vlan-star');
const timers = new Map(), ports = [];
let now = 1000, seq = 0;
const ctx = { URLSearchParams, console,
  performance: { now: () => now },
  setTimeout(fn, ms) { const id=++seq; timers.set(id,{fn,due:now+ms}); return id; },
  clearTimeout(id) { timers.delete(id); }, setInterval: () => 1, clearInterval() {},
  MessageChannel: class {
    constructor() {
      this.port1 = { onmessage: null, close() {} };
      this.port2 = { postMessage: () => ports.push(this.port1), close() {} };
    }
  },
};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../host.js'),'utf8')+'\nglobalThis.Host=WineAssembly;',ctx);
function host(wire) {
  const h=new ctx.Host(); h.running=true; h.joinVlan(wire,'10.0.0.2');
  h.instance={exports:{get_yield_reason:()=>7,next_timer_due_ms:()=>-1}};
  return h;
}
function drain() { while(ports.length) ports.shift().onmessage?.(); }
function park(h, fn) { h._scheduleStep(fn,h._parkedSleepMs()); }
const frame=datagram(ipValue('10.0.0.1'),1000,ipValue('10.0.0.2'),1001,new Uint8Array(32));

{
  const wire=new Wire(), h=host(wire); let ran=0, trace=0;
  wire.onDeliver=()=>{trace++;};
  park(h,()=>{assert.equal(wire.peek(),frame);wire.commit();ran++;});
  assert.equal([...timers.values()][0].due,1050);
  now=1001;wire.deliver(frame);
  assert.equal(timers.size,0,'arrival cancels the 50ms timer at +1ms');
  drain();assert.equal(ran,1);assert.equal(trace,1);assert.equal(now,1001);
  h._removeVlanWake();
}
{
  const wire=new Wire(), a=host(wire), b=host(wire); let ar=0,br=0;
  park(a,()=>ar++);park(b,()=>br++);
  wire.peerGone(0x0a000001); drain();
  assert.equal(ar,1);assert.equal(br,1,'each instance gets its own wake');
  a.joinVlan(null,'10.0.0.2');assert.equal(wire._arrivalListeners.size,1);
  b._removeVlanWake();assert.equal(wire._arrivalListeners.size,0);
}
{
  const old=new Wire(), next=new Wire(), h=host(old);let ran=0;
  h.joinVlan(next,'10.0.0.3');park(h,()=>ran++);
  old.deliver(frame);assert.equal(ports.length,0,'retired wire cannot wake a rejoined host');
  assert.throws(()=>h.joinVlan(old,'bad'),/IPv4/);
  assert.equal(h.vlanWire,next,'invalid join preserves current subscription');
  next.deliver(frame);drain();assert.equal(ran,1);h._removeVlanWake();
}
{
  // Arrival while a Worker is returning its slice: no timer exists to cancel.
  const wire=new Wire(),h=host(wire);let ran=0;
  wire.deliver(frame);assert.equal(ports.length,0);
  h._workerParkMain(50,now,true);
  h._scheduleStep(()=>ran++,h._workerMsgParkUntil-now);
  assert.equal(timers.size,0,'in-flight arrival vetoes the new worker park');
  drain();assert.equal(ran,1);assert.equal(h._vlanWakePending,false);
  park(h,()=>{});assert.equal(timers.size,1,'veto is single use');
  h._cancelDelayedStep();h._removeVlanWake();
}
{
  const wire=new Wire(),h=host(wire);let ran=0;
  park(h,()=>ran++);
  wire.onDeliver=()=>{throw Error('diagnostic failure');};
  assert.throws(()=>wire.deliver(frame),/diagnostic/);drain();
  assert.equal(ran,1,'diagnostic exceptions cannot swallow arrival wakes');
  wire.onDeliver=null;h._frozen=true;park(h,()=>ran++);wire.deliver(frame);drain();
  assert.equal(ran,1,'arrival preserves frozen stepping');h._frozen=false;
  h.stop({repaint:false});assert.equal(wire._arrivalListeners.size,0,'stop removes subscription');
  wire.deliver(frame);assert.equal(h._vlanWakePending,false);
  h.joinVlan(wire,'10.0.0.2');assert.equal(wire._arrivalListeners.size,0,'terminal host cannot subscribe again');
  // Deferred release timers belong to this isolated stopped host.
  timers.clear();
}
{
  const wire=new Wire();let n=0,routed=0;
  wire.addArrivalListener(()=>n++);wire.onFrame=()=>routed++;
  wire.deliver(frame);assert.equal(routed,1);assert.equal(n,0,'routing does not wake an unread guest');
  wire.onFrame=null;for(let i=0;i<MAX_QUEUE_FRAMES+1;i++)wire.deliver(frame);
  assert.equal(n,MAX_QUEUE_FRAMES,'dropped datagrams do not wake');
  wire.peerGone(1);assert.equal(n,MAX_QUEUE_FRAMES+1,'GONE bypasses datagram queue bound');
  wire.close();assert.equal(wire._arrivalListeners.size,0);
}
{
  const segment=new LoopbackSegment(),w=segment.attach(),h=host(w);
  w.close();assert.equal(w._arrivalListeners.size,0);w.deliver(frame);
  assert.equal(h._vlanWakePending,false);h._removeVlanWake();
}
{
  const channel={readyState:'open',bufferedAmount:0,close(){this.onclose?.();}},wire=new RtcWire(channel),h=host(wire);
  let ran=0;park(h,()=>ran++);channel.onmessage({data:frame.buffer});drain();assert.equal(ran,1);
  park(h,()=>ran++);channel.onclose();drain();assert.equal(ran,2,'RTC disconnect wakes with GONE');
  wire.close();assert.equal(wire._arrivalListeners.size,0);h._removeVlanWake();
}
for(const owner of [true,false]) {
  const link=new Wire();link.close=()=>Wire.prototype.close.call(link);
  const wire=owner?new StarOwnerWire():new StarMemberWire(link,'10.0.0.2');
  if(owner)wire.addLink('10.0.0.2',link);
  const incoming=owner?datagram(ipValue('10.0.0.2'),1000,ipValue('10.0.0.1'),1001,new Uint8Array(32)):frame;
  const h=host(wire);let ran=0;park(h,()=>ran++);link.deliver(incoming);drain();
  assert.equal(ran,1,'routed arrival wakes the guest-facing star endpoint');
  wire.close();assert.equal(wire._arrivalListeners.size,0);h._removeVlanWake();
}
{
  // A main thread parked in a blocking socket call (yield 8) parks the step
  // for NET_WAIT_PARK_MS instead of rescheduling at once (a full-CPU spin
  // that ran no guest thread); a frame ends the park and the parked Worker
  // threads' retry deadline (ThreadManager.netArrived), and moves the epoch
  // a Worker-mode slice compares before parking.
  const wire=new Wire(),h=host(wire);let ran=0,arrived=0;
  h.instance={exports:{get_yield_reason:()=>0,next_timer_due_ms:()=>-1}};
  h.threadManager={netArrived(){arrived++;},hasActiveThreads:()=>false};
  h._spinParkSleepMs=ctx.Host.NET_WAIT_PARK_MS;
  const ms=h._parkedSleepMs();
  assert.equal(ms,ctx.Host.NET_WAIT_PARK_MS,'net_wait parks for the retry interval');
  h._scheduleStep(()=>ran++,ms);assert.equal(timers.size,1);
  const epoch=h._vlanArrivalEpoch|0;
  now+=1;wire.deliver(frame);
  assert.equal(timers.size,0,'a frame cancels the net_wait park');
  assert.equal(arrived,1,'and releases parked Worker threads');
  assert.equal(h._vlanArrivalEpoch|0,epoch+1);
  drain();assert.equal(ran,1);h._removeVlanWake();
}
assert.equal(timers.size,0);
console.log('PASS VLAN arrival/GONE wakes, worker in-flight race, hooks, rejoin, instances, stop, close, freeze and routing');
