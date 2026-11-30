'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {select,installPollObserver}=require('./mdk2-menu-key.cjs');
const legacy=require('./blood2-current-browser.cjs').deliver;
const ready=()=>({phase:'newgame',native:{source:'original-mdk2-menu-state',file:'startscreen',freeze:null,selected:0,scheme:'title',pending:null,showmenu:0,idle:2,loadFlag:0},review:{selection:'New Game',legal:false,transitioning:false}});
const guarded=options=>select({readiness:async()=>ready(),...options});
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
  const {atPoll,due,r}=await trial(guarded);assert.equal(atPoll,1);assert.equal(due,4103);
  assert.equal(r.peekKeyDownState(13),0);assert.equal(keyboardMessageLParam(13,{code:'Enter'},false,false),0x1c0001);
});
test('absent, stale, wrong DIK, and post-deadline reads close once and join independent UP',async()=>{
  for(const change of [{value:0},{at:99},{at:undefined},{at:NaN},{dik:156},{source:'USER-return'},{at:600}]){
    let closes=0,joins=0,scheduled=0;
    await assert.rejects(guarded({now:()=>100,monotonic:()=>100,validate:async()=>{},down:async()=>{},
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
  await assert.rejects(guarded({validate:async()=>{},arm:async()=>({fallback:Date.now()+2000,
    finish:async()=>{joined++;throw Error('release');}}),down:async()=>{throw Error('first DOWN');},
    observe:async()=>{observed++;},closeScope(){closed++;}}),/first DOWN/);
  assert.equal(observed,0);assert.equal(closed,1);assert.equal(joined,1);
});
test('a legal frozen title cannot arm or send selection even when caller validates it',async()=>{
  let armed=0,down=0;
  await assert.rejects(select({validate:async()=>{},readiness:async()=>{const s=ready();s.native.freeze=1;s.review={selection:null,legal:true,transitioning:false};return s;},
    arm:async()=>{armed++;return {fallback:Date.now()+2000,schedule(){},finish:async()=>{}};},
    down:async()=>{down++;},observe:async()=>({serial:1,at:Date.now(),dik:28,value:1,source:'native-directinput-keyboard-query'})}),/NOT_READY/);
  assert.equal(armed,0);assert.equal(down,0);
});
test('readiness is rechecked after independent release preparation; drift closes and joins without DOWN',async()=>{
  let reads=0,down=0,joined=0;
  await assert.rejects(guarded({validate:async()=>{},readiness:async()=>{const s=ready();if(++reads===2)s.native.loadFlag=1;return s;},
    arm:async()=>({fallback:Date.now()+2000,finish:async()=>{joined++;}}),down:async()=>{down++;},closeScope(){}}),/NOT_READY/);
  assert.equal(down,0);assert.equal(joined,1);
});
test('native original-layout reader is read-only, serializable, and distinguishes freeze from selected item',()=>{
  const {readMenuState,assertReady}=require('./mdk2-menu-key.cjs'),vm=require('node:vm');
  const memory={buffer:new ArrayBuffer(0x200000)},v=new DataView(memory.buffer),base=0x400000;
  const u=(a,n)=>v.setUint32(a-base,n>>>0,true),tag=(a,t,n)=>{u(a,t);if(t===-1)v.setFloat64(a-base+4,n,true);else u(a+4,n);};
  let next=0x500000;const alloc=n=>{const p=next;next+=n;return p;};
  const strings=new Map();function str(s){if(strings.has(s))return strings.get(s);const p=alloc(32+s.length);u(p+28,s.length);for(let k=0;k<s.length;k++)v.setUint8(p-base+32+k,s.charCodeAt(k));strings.set(s,p);return p;}
  function val(a,n){if(n===null)tag(a,-6,0);else if(typeof n==='number')tag(a,-1,n);else if(typeof n==='string')tag(a,-2,str(n));else tag(a,-3,n.table);}
  function table(o){const p=alloc(16),nodes=alloc(Object.keys(o).length*24);u(p+8,nodes);u(p+12,Object.keys(o).length);Object.entries(o).forEach(([k,n],i)=>{tag(nodes+i*24,-2,str(k));val(nodes+i*24+12,n);});return {table:p};}
  const level=table({file:'startscreen',freeze:1,selected:0}),menu=table({current:'lang'}),control=table({});
  const globals={Level:level,menu,gamecontrol:control,conscheme:'title',newconscheme:null,onbutton:null},buckets=alloc(61*12),state=alloc(256);u(state+0xd4,buckets);u(0x4b7ce4,state);
  for(const [k,n] of Object.entries(globals)){const p=str(k),bucket=buckets+(k.charCodeAt(0)%61)*12;u(bucket,1);const list=alloc(4);u(list,p);u(bucket+8,list);val(p+16,n);}
  v.setFloat32(0x4b657c-base,3,true);
  const ex={memory,get_image_base:()=>base,get_current_thread_id:()=>1,guest_to_wasm:a=>a-base};
  const before=Buffer.from(memory.buffer).toString('hex');const s=vm.runInNewContext('('+readMenuState+')(ex)',{ex,Date,Uint8Array,DataView,Number,String,Error});
  assert.equal(s.file,'startscreen');assert.equal(s.freeze,1);assert.equal(s.selected,0);assert.equal(s.scheme,'title');assert.equal(s.current,'lang');
  assert.equal(s.rawShowmenu,null);assert.equal(s.showmenu,0);
  assert.equal(Buffer.from(memory.buffer).toString('hex'),before);
  u(0x5ce048,1);const shown=readMenuState(ex);assert.equal(shown.rawShowmenu,null);assert.equal(shown.showmenu,1);
  assert.throws(()=>assertReady({...ready(),native:s}),/NOT_READY/);
  for(const change of [{selected:4},{scheme:'game'},{pending:'menu'},{idle:10},{idle:-1},{file:'level1'}])assert.throws(()=>assertReady({...ready(),native:{...ready().native,...change}}),/NOT_READY/);
  assert.doesNotThrow(()=>assertReady({...ready(),native:{...ready().native,showmenu:null}}));
  assert.doesNotThrow(()=>assertReady({phase:'medium',native:{...ready().native,scheme:'menu',showmenu:1,current:'diff'},review:{selection:'Medium',legal:false,transitioning:false}}));
});
