'use strict';
const assert=require('node:assert/strict');
const {ThreadManager}=require('../lib/thread-manager');
function manager(namespace){const m=new ThreadManager({}, {buffer:new SharedArrayBuffer(65536)}, {exports:{get_sync_table:()=>0}},()=>({host:{}}));m._log=()=>{};m.bindEventTree(namespace);return m;}
const namespace=new Map(),a=manager(namespace),b=manager(namespace),other=manager(new Map());
for(const manual of [0,1]){
 const ah=a.createEvent(manual,0,'literal'),bh=b.openEvent('literal');
 assert(ah&&bh);assert.equal(a.waitSingle(ah,0),258);assert.equal(other.openEvent('literal'),0);
 const extra=b.createEvent(!manual,1,'literal')&0x7fffffff;
 assert.equal(b.waitSingle(extra,0),258,'existing ignores new initial state');
 assert.equal(b.setEvent(bh),1);assert.equal(a.waitSingle(ah,0),0);
 assert.equal(b.waitSingle(extra,0),manual?0:258);
 assert.equal(a.resetEvent(ah),1);assert.equal(b.waitSingle(bh,0),258);
 assert.equal(a.waitSingle(ah,5),65535);assert.equal(b.setEvent(bh),1);assert.equal(a.waitSingle(ah,0),0);
 const dup=a.duplicateTreeEvent(ah,2,true);assert(dup>0&&dup!==ah);
 assert(a.closeSyncHandle(ah));assert.equal(a.waitSingle(ah,0),0xffffffff);
 assert.equal(a.setEvent(dup),1);assert.equal(b.waitSingle(bh,0),0);
 assert(a.closeSyncHandle(dup));assert(b.closeSyncHandle(bh));assert(b.closeSyncHandle(extra));
 assert.equal(a.openEvent('literal'),0);assert.equal(namespace.size,0);
 const fresh=b.createEvent(manual,1,'literal');assert.equal(b.waitSingle(fresh,0),0);b.closeSyncHandle(fresh);
}
for(const type of ['Mutex','Semaphore']){
 const h=type==='Mutex'?a.createMutex(0,'collision'):a.createSemaphore(1,2,'collision');
 assert.equal(b.createEvent(1,0,'collision'),0x80000000);assert.equal(b.openEvent('collision'),0x80000000);
 a.closeSyncHandle(h);const event=b.createEvent(1,0,'collision');
 assert.equal(type==='Mutex'?a.createMutex(0,'collision'):a.createSemaphore(1,2,'collision'),0x80000000);
 b.closeSyncHandle(event);
}
const e=a.createEvent(1,0,'shutdown'),f=b.openEvent('shutdown');
a.retireEventTree();assert.equal(a._treeEvents.size,0);assert.equal(b.setEvent(f),1);assert.equal(b.waitSingle(f,0),0);b.retireEventTree();assert.equal(namespace.size,0);
console.log('PASS tree isolation, event mode/state, references/duplicates, type collisions, retirement');
