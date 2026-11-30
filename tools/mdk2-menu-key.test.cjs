'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {select,installPollObserver}=require('./mdk2-menu-key.cjs');
const legacy=require('./blood2-current-browser.cjs').deliver;
const {installInputHandlers,keyboardMessageLParam}=require('../lib/renderer-input');
const {inputEventHwnd}=require('../lib/host-window');
class Probe{constructor(){this.inputQueue=[];this.windows={};}}
installInputHandlers(Probe);
// Relative times from the retained original: DOWN submission 3923, ACK 4085,
// independent UP 4090, first guest WM drain 4103. No run-directory dependency.
async function trial(deliver){
  const r=new Probe(),devices=new Map();let clock=3923,due=null,atPoll;
  const read=()=>r.directInputKeyboardBuffer(devices,0,14,28);
  const poll=()=>{clock=4103;atPoll=read();return {serial:1,at:clock,dik:28,value:atPoll,source:'native-directinput-keyboard-query'};};
  await deliver({now:()=>clock,monotonic:()=>clock,holdMs:150,validate:async()=>{},
    arm:async()=>({fallback:8922,schedule(at){due=at;},async finish(){
      if(due<4103){clock=4090;r.handleKeyUp(13,{code:'Enter'});poll();}
      else {if(atPoll===undefined)poll();r.handleKeyUp(13,{code:'Enter'});}
      return {actualWait:true,stdoutEOF:true,stderrEOF:true};
    }}),down:async()=>{r.handleKeyDown(13,{code:'Enter'});clock=4085;},observe:async()=>poll()});
  return {atPoll,due,r};
}
test('retained delayed ACK schedule loses physical Enter while USER still drains valid messages',async()=>{
  const {atPoll,due,r}=await trial(legacy);assert.equal(due,4073);assert.equal(atPoll,0);
  assert.equal(r.inputQueue[0].lParam,0x001c0001);
  assert.equal(r.inputQueue.at(-1).lParam,0xc01c0001);
  assert.equal(inputEventHwnd(r.inputQueue[0],{get_focus_hwnd:()=>65537}),65537);
});
test('measured native positive query precedes UP despite the retained delayed ACK',async()=>{
  const {atPoll,due,r}=await trial(select);assert.equal(atPoll,1);assert.equal(due,4103);
  assert.equal(r.peekKeyDownState(13),0);assert.equal(keyboardMessageLParam(13,{code:'Enter'},false,false),0x1c0001);
});
test('absent, stale, wrong DIK, and post-deadline reads close once and join independent UP',async()=>{
  for(const change of [{value:0},{at:99},{at:undefined},{at:NaN},{dik:156},{source:'USER-return'},{at:600}]){
    let closes=0,joins=0,scheduled=0;
    await assert.rejects(select({now:()=>100,monotonic:()=>100,validate:async()=>{},down:async()=>{},
      arm:async()=>({fallback:1800,schedule(){scheduled++;},finish:async()=>{joins++;}}),
      observe:async()=>({serial:1,at:101,dik:28,value:1,source:'native-directinput-keyboard-query',...change}),
      closeScope(){closes++;}}),/UNKNOWN/);
    assert.equal(closes,1);assert.equal(joins,1);assert.equal(scheduled,0);
  }
});
test('observer preserves production physical query results and never generates its own query',()=>{
  const vm=require('node:vm'),r=new Probe(),devices=new Map();let calls=0;
  const original=r.directInputKeyboardBuffer;
  r.directInputKeyboardBuffer=function(...args){calls++;return original.apply(this,args);};
  const context={runningApps:[{name:'mdk2_demo',wine:{running:true,processId:1000,renderer:r}}],Date};
  vm.runInNewContext('('+installPollObserver+')()',context);
  assert.equal(calls,0);
  r.handleKeyDown(13,{code:'Enter'});
  assert.equal(r.directInputKeyboardBuffer(devices,0,14,28),1);
  assert.equal(r.directInputKeyboardBuffer(devices,0,14,156),0);
  r.handleKeyUp(13,{code:'Enter'});
  assert.equal(r.directInputKeyboardBuffer(devices,0,14,28),0);
  assert.equal(calls,3);assert.equal(r.__mdk2MenuPoll.serial,2);
  assert.deepEqual(Array.from(r.__mdk2MenuPoll.reads,x=>x.value),[1,0]);
});
test('first DOWN failure survives release failure and never asks for native evidence',async()=>{
  let observed=0,closed=0,joined=0;
  await assert.rejects(select({validate:async()=>{},arm:async()=>({fallback:Date.now()+2000,
    finish:async()=>{joined++;throw Error('release');}}),down:async()=>{throw Error('first DOWN');},
    observe:async()=>{observed++;},closeScope(){closed++;}}),/first DOWN/);
  assert.equal(observed,0);assert.equal(closed,1);assert.equal(joined,1);
});
