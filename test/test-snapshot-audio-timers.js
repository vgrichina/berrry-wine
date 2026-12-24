'use strict';
// Physical timer custody only. No sound is generated; real graph/Chromium
// continuation remains a separate integration requirement.
const assert = require('node:assert/strict');
const {createSnapshotAudioTimers} = require('../lib/host-audio');
let wall=100, serial=0;
const pending=new Map(), cancelled=[];
const api={setTimeout(fn,ms){const id=++serial;pending.set(id,{fn,due:wall+ms});return id;},clearTimeout(id){cancelled.push(pending.get(id)?.fn);pending.delete(id);}};
const advance=ms=>{wall+=ms;for(const [id,row] of [...pending])if(row.due<=wall){pending.delete(id);row.fn();}};
const owner=createSnapshotAudioTimers(api,()=>wall), events=[];
const once=owner.setTimeout(()=>events.push('once'),40);
const interval=owner.setInterval(()=>events.push('interval'),25);
advance(10);owner.hold();assert.equal(owner.remaining(once),30);assert.equal(owner.remaining(interval),15);assert.equal(pending.size,0);
advance(500);assert.equal(owner.now(),110);assert.equal(events.length,0);
// An already-dequeued native callback retains no permission to run while held.
for(const fn of cancelled)fn?.();assert.equal(events.length,0);
const held=owner.setTimeout(()=>events.push('held'),7);
owner.release();assert.equal(pending.size,3);for(const fn of cancelled)fn?.();assert.equal(events.length,0,'cancelled native callbacks cannot regain ownership after release');advance(7);assert.deepEqual(events,['held']);
advance(8);assert.deepEqual(events,['held','interval']);advance(15);assert.deepEqual(events,['held','interval','once']);
owner.clearInterval(interval);assert.equal(owner.size,0);advance(1000);assert.equal(events.length,3);
owner.hold();owner.hold();const discarded=owner.setTimeout(()=>assert.fail('cancelled callback'),1);owner.clearTimeout(discarded);owner.release();owner.release();assert.equal(pending.size,0);
owner.setInterval(()=>events.push('cleared'),1);owner.clear();advance(50);assert.equal(owner.size,0);
console.log('PASS armed audio timer hold, remaining phases, dequeued-callback guard, interval rebind and cancellation; no sound/Chromium parity claim');
