'use strict';
// Authored guest/renderer model. No browser, original game, network or retained run.
const a = require('node:assert/strict');
const vm = require('node:vm');
const F = require('../tools/simcity-focus-target.cjs');
const S = require('../tools/simcity-input-settlement.cjs');
const {installInputHandlers} = require('../lib/renderer-input');
let checks = 0;
function fixture() {
  const process = {exited:false}, canvas = {}, body = {}, html = {};
  const rows = new Map([[65537,{parent:0,style:0x10000000}],
    [65602,{parent:65537,style:0x50000000}]]);
  const exports = {get_main_hwnd:()=>65537, get_focus_hwnd:()=>65602,
    modal_dialog_hwnd:()=>0, wnd_lookup_live:h=>+rows.has(h),
    wnd_lookup_generation:h=>BigInt(h-65536), wnd_get_style_export:h=>rows.get(h).style,
    wnd_get_parent:h=>rows.get(h).parent, wnd_get_owner:()=>0};
  const instance = {exports};
  const guest = {processId:1000,instance,_processObject:process,running:true,_stopped:false};
  const renderer = {wasm:instance, windows:{}, inputQueue:[],_physicalKeys:{},
    _mouseButtonsMask:0,_keyboardPressOwners:new Map([['Enter',null]]),
    _inputOwnerProcess:o=>o===instance?process:null};
  for (const [hwnd] of rows) renderer.windows[hwnd] = {hwnd,wasm:instance,_lookupProcess:process,processId:1000};
  renderer._foregroundWindow = renderer.windows[65537];
  const document = {body,documentElement:html,activeElement:canvas,
    getElementById:id=>id==='screen'?canvas:null,hasFocus:()=>true};
  const id = {nonce:'12345678-1234-1234-1234-123456789abc',process:new WeakRef(process),
    instance:new WeakRef(instance),document:new WeakRef(document),canvas:new WeakRef(canvas),
    body:new WeakRef(body),html:new WeakRef(html),renderer:new WeakRef(renderer)};
  const context = vm.createContext({window:{__ownedSimCity:guest,__simcityTargetIdentity:id},sharedRenderer:renderer,document});
  const inspect = () => JSON.parse(JSON.stringify(vm.runInContext('('+F.inspect.toString()+')()',context)));
  const mouse = () => ({type:'mouse',hwnd:65602,msg:514,wParam:0,lParam:786444,
    pointerProcess:process,mouseX:55,mouseY:322,mouseButtons:0,cursorWarpSerial:0});
  const key = () => ({type:'key',hwnd:0,msg:257,wParam:13,lParam:0xc01c0001,
    keyboardOwner:instance,keyboardProcess:process,keyboardProcessId:1000});
  return {process,instance,guest,renderer,document,id,rows,inspect,mouse,key};
}
function accepted(f,kind) { const t=f.inspect(); S.safe(t,kind); checks++; return t; }
function refused(mutate,kind='mouse') {
  const f=fixture(),event=kind==='mouse'?f.mouse():f.key(); f.renderer.inputQueue.push(event);
  mutate(f,event); const before=f.renderer.inputQueue.slice();
  a.throws(()=>S.safe(f.inspect(),kind)); a.deepEqual(f.renderer.inputQueue,before); checks++;
}
function modifierRelease(vk=16,side='left',sys=false) {
  const f=fixture();class Renderer{}installInputHandlers(Renderer);
  Object.setPrototypeOf(f.renderer,Renderer.prototype);
  f.renderer._wakeMessageWait=()=>{};
  const stem={16:'Shift',17:'Control',18:'Alt'}[vk];
  const info=side==='numeric'?undefined:{code:stem+(side==='left'?'Left':'Right'),location:side==='left'?1:2};
  f.renderer.pokeKeyDownState(vk,true,info);
  f.renderer._keyboardPressOwners.set(f.renderer._keyboardPressKey(vk,info),f.renderer._keyboardQueueOwner());
  if(sys)f.renderer._altTapped=true;
  f.renderer.handleKeyUp(vk,info);
  a.equal(f.renderer.inputQueue.length,1);
  return f;
}
async function modifierControls() {
  for(const vk of [16,17,18])for(const side of ['left','right','numeric']) {
    const f=modifierRelease(vk,side),event=f.renderer.inputQueue[0],before=f.renderer.inputQueue.slice();
    a.equal(event.modifierDown,false);a.deepEqual(event.modifierSides,{left:160+(vk-16)*2,leftDown:false,rightDown:false});
    accepted(f,'key');a.deepEqual(f.renderer.inputQueue,before);
  }
  {const f=modifierRelease(18,'left',true);a.equal(f.renderer.inputQueue[0].msg,261);accepted(f,'key');}
  for(const vk of [16,17,18]){const f=modifierRelease(vk);f.renderer.inputQueue=[];
    const info={code:{16:'ShiftLeft',17:'ControlLeft',18:'AltLeft'}[vk],location:1};
    f.renderer.pokeKeyDownState(vk,true,info);
    f.renderer._keyboardPressOwners.set(info.code,f.renderer._keyboardQueueOwner());
    f.renderer.inputQueue.push({type:'key',hwnd:0,...f.renderer._keyboardQueueOwner(),wParam:vk,...f.renderer._keyMessage(vk,false,1)});
    f.renderer.handleKeyUp(vk,info);a.equal(f.renderer.inputQueue.length,2);
    a.equal(f.renderer.inputQueue[0].modifierSides.leftDown,true);accepted(f,'key');}
  const mutations=[
    (f,e)=>{delete e.modifierDown;},
    ...[undefined,null,0,1,'false',NaN].map(v=>(f,e)=>{e.modifierDown=v;}),
    (f,e)=>{Object.defineProperty(e,'modifierDown',{get(){throw Error('must never execute');}});},
    (f,e)=>{delete e.modifierSides;},
    ...[null,undefined,0,[],{}].map(v=>(f,e)=>{e.modifierSides=v;}),
    ...['left','leftDown','rightDown'].flatMap(k=>[
      (f,e)=>{delete e.modifierSides[k];},
      (f,e)=>{Object.defineProperty(e.modifierSides,k,{get(){throw Error('must never execute');}});}
    ]),
    (f,e)=>{e.modifierSides.left=162;},
    ...[0,1,null,undefined,'false'].flatMap(v=>['leftDown','rightDown'].map(k=>(f,e)=>{e.modifierSides[k]=v;})),
    (f,e)=>{e.modifierSides.extra=false;},
    (f,e)=>{e.modifierSides[Symbol('opaque')]=false;},
    (f,e)=>{e.msg=256;},(f,e)=>{e.msg=258;},(f,e)=>{e.wParam=13;},
    (f,e)=>{e.keyboardProcess={exited:false,pid:1000};},
    (f,e)=>{e.keyboardOwner={exports:f.instance.exports};},
    (f,e)=>{f.process.exited=true;}
  ];
  for(const mutate of mutations){const f=modifierRelease(),event=f.renderer.inputQueue[0];mutate(f,event);const before=f.renderer.inputQueue.slice();a.throws(()=>S.safe(f.inspect(),'key'));a.deepEqual(f.renderer.inputQueue,before);checks++;}
  // The aggregate release may still hold another physical side. Observation
  // records that real packet, but settlement must continue to refuse held input.
  {const f=modifierRelease();f.renderer.inputQueue=[];
    f.renderer.pokeKeyDownState(16,true,{code:'ShiftLeft',location:1});
    f.renderer.pokeKeyDownState(16,true,{code:'ShiftRight',location:2});
    f.renderer._keyboardPressOwners.set('ShiftLeft',f.renderer._keyboardQueueOwner());
    f.renderer.handleKeyUp(16,{code:'ShiftLeft',location:1});
    a.equal(f.renderer.inputQueue[0].modifierDown,true);a.equal(f.inspect().inputFacts.valid,true);
    a.throws(()=>S.safe(f.inspect(),'key'),/physical key held/);checks++;
  }
  {const f=modifierRelease(),request=F.binding('modifier-review','a'.repeat(64),f.inspect());let now=0;
    a.deepEqual(await S.settle({request,review:request,observe:async()=>f.inspect(),now:()=>now,wait:async ms=>{now+=ms;f.renderer.inputQueue.shift();}}),{samples:2,settled:true});checks++;}
  {const f=modifierRelease(),request=F.binding('modifier-review','a'.repeat(64),f.inspect());let now=0;
    await a.rejects(S.settle({request,review:request,observe:async()=>f.inspect(),maxSamples:2,now:()=>now,wait:async ms=>{now+=ms;}}),/sample bound/);
    a.equal(f.renderer.inputQueue.length,1);checks++;}
}

async function main() {
  // Produce real maintained renderer events, rather than testing only a
  // guessed schema. These are pure queue operations against the authored guest.
  {const f=fixture();class Renderer {} installInputHandlers(Renderer);
    Object.setPrototypeOf(f.renderer,Renderer.prototype);
    f.renderer._wakeMessageWait=()=>{};f.renderer._mouseX=55;f.renderer._mouseY=322;
    const event={type:'mouse',hwnd:65602,msg:514,wParam:0,lParam:786444};
    f.renderer._dispatchMouseEvent(f.renderer.windows[65602],event);
    a.equal(event.pointerProcess,f.process);accepted(f,'mouse');
    a.equal(f.renderer.inputQueue[0],event);f.renderer.inputQueue=[];
    f.renderer.inputQueue.push({type:'key',hwnd:0,...f.renderer._keyboardQueueOwner(),
      msg:257,wParam:13,lParam:0xc01c0001});accepted(f,'key');}
  for(const kind of ['mouse','key']) {
    const f=fixture(),event=kind==='mouse'?f.mouse():f.key();f.renderer.inputQueue.push(event);
    const t=accepted(f,kind);a.equal(t.neutral,false);a.equal(t.inputFacts.queue.length,1);
    a.equal(t.inputFacts.queue.entries[0].processMatches,true);
    a.equal(f.renderer.inputQueue[0],event);a.equal(f.renderer.inputQueue.length,1);
    a.equal(JSON.stringify(t).includes('keyboardOwner":{"exports'),false);
    if(kind==='mouse') {
      a.equal(t.inputFacts.queue.entries[0].operands.pointerProcess.matches,true);
      a.equal(t.inputFacts.queue.entries[0].targetGeneration,'66');
      for(const k of Object.keys(event))a(Object.hasOwn(t.inputFacts.queue.entries[0].operands,k));
    }
  }
  for(const msg of [512,513,514]) {const f=fixture(),event=f.mouse();event.msg=msg;f.renderer.inputQueue.push(event);accepted(f,'mouse');}
  for(const msg of [256,257,258,260,261,262]) {const f=fixture(),event=f.key();event.msg=msg;f.renderer.inputQueue.push(event);accepted(f,'key');}
  {const f=fixture(),event=f.mouse();event.queuedAt=2.5;event.extraInfo=0;f.renderer.inputQueue.push(event);accepted(f,'mouse');}
  {const f=fixture(),event=f.key();event.wParam=16;event.msg=256;event.modifierSides={left:160,leftDown:false,rightDown:false};event.asyncPressPublished=true;f.renderer.inputQueue.push(event);accepted(f,'key');}
  for(const kind of ['mouse','key']) {
    const keys=Object.keys(kind==='mouse'?fixture().mouse():fixture().key());
    for(const k of keys.filter(k=>k!=='keyboardProcessId'))refused((f,e)=>{delete e[k];},kind);
    for(const k of keys)refused((f,e)=>{Object.defineProperty(e,k,{get(){throw Error('accessor must never execute');},enumerable:true});},kind);
    for(const k of ['msg','wParam','lParam','hwnd'])for(const v of [NaN,Infinity,'0',null,undefined,0.5])refused((f,e)=>{e[k]=v;},kind);
    refused((f,e)=>{e.type='unknown';},kind);
    refused((f,e)=>{e[Symbol('opaque')]=0;},kind);
    refused((f,e)=>{e.extra={};},kind);
    refused((f,e)=>{e.extra=0;},kind);
    refused((f,e)=>{e[kind==='mouse'?'pointerProcess':'keyboardProcess']={exited:false,processId:1000};},kind);
    refused((f,e)=>{f.process.exited=true;},kind);
    refused((f,e)=>{Object.defineProperty(f.process,'exited',{get(){throw Error('exit accessor');}});},kind);
    refused((f,e)=>{f.renderer._physicalKeys[13]=true;},kind);
    refused((f,e)=>{f.renderer._mouseButtonsMask=1;},kind);
    refused((f,e)=>{f.renderer._keyboardPressOwners.set('Enter',{keyboardOwner:f.instance,keyboardProcess:f.process});},kind);
    refused((f,e)=>{f.renderer._keyboardPressOwners=null;},kind);
    refused((f,e)=>{f.renderer._physicalKeys={13:1};},kind);
    refused((f,e)=>{f.renderer._mouseButtonsMask=undefined;},kind);
    refused((f,e)=>{f.renderer.inputQueue.length=4097;},kind);
    refused((f,e)=>{delete f.renderer.inputQueue[0];},kind);
  }
  for(const k of ['mouseX','mouseY','mouseButtons','cursorWarpSerial'])for(const v of [NaN,Infinity,'0',null,undefined,0.5])refused((f,e)=>{e[k]=v;});
  refused((f,e)=>{e.mouseButtons=128;});refused((f,e)=>{e.cursorWarpSerial=-1;});
  refused((f,e)=>{e.hwnd=0;});refused((f,e)=>{f.rows.delete(e.hwnd);});
  refused((f,e)=>{e.msg=515;});refused((f,e)=>{e.msg=257;});
  refused((f,e)=>{e.msg=514;},'key');refused((f,e)=>{e.keyboardOwner={exports:f.instance.exports};},'key');
  refused((f,e)=>{e.pointerProcess={exited:false};},'key');
  refused((f,e)=>{e.keyboardProcessId=1001;},'key');
  refused((f,e)=>{e.asyncPressPublished=1;},'key');
  refused((f,e)=>{e.keyboardOwner=f.instance;});
  refused((f,e)=>{e.queuedAt=Infinity;});refused((f,e)=>{e.extraInfo=-1;});
  // A correct pending mouse is still refused by the strict KEY settlement path.
  {const f=fixture();f.renderer.inputQueue.push(f.mouse());a.throws(()=>S.safe(f.inspect()));checks++;}
  // The pending input is removed by a simulated guest pump, never the observer.
  {const f=fixture();f.renderer.inputQueue.push(f.mouse());let n=0,clock=0;
    const r=await S.settleMouse({processId:1000,processIncarnation:f.id.nonce,now:()=>clock,
      observe:async()=>{n++;return f.inspect();},wait:async ms=>{clock+=ms;f.renderer.inputQueue.shift();}});
    a.deepEqual(r,{samples:2,settled:true});a.equal(n,2);checks++;}
  {const f=fixture();f.renderer.inputQueue.push(f.mouse());let clock=0,waits=0;
    await a.rejects(S.settleMouse({processId:1000,processIncarnation:f.id.nonce,maxSamples:2,
      now:()=>clock,observe:async()=>f.inspect(),wait:async ms=>{clock+=ms;waits++;}}),/sample bound/);
    a.equal(f.renderer.inputQueue.length,1);a.equal(waits,1);checks++;}
  {const f=fixture();let clock=0;await a.rejects(S.settleMouse({processId:1000,processIncarnation:f.id.nonce,
      now:()=>clock,observe:async()=>{clock=1500;return f.inspect();},wait:async()=>{}}),/deadline/);checks++;}
  {const f=fixture();await a.rejects(S.settleMouse({processId:1000,processIncarnation:f.id.nonce,
      observe:async()=>({...f.inspect(),canvasFocused:false}),wait:async()=>{}}),/canvas focus consistency/);checks++;}
  for(const fault of ['process','instance','focus','document','incarnation','window','pending-key']) {
    const f=fixture();if(fault==='process')f.guest._processObject={exited:false};
    if(fault==='instance')f.guest.instance={exports:f.instance.exports};
    if(fault==='focus')f.document.hasFocus=()=>false;
    if(fault==='document')f.document.activeElement={};
    if(fault==='incarnation')f.id.nonce='87654321-1234-1234-1234-123456789abc';
    if(fault==='window')f.rows.delete(65602);
    if(fault==='pending-key')f.renderer.inputQueue.push(f.key());
    await a.rejects(S.settleMouse({processId:1000,processIncarnation:'12345678-1234-1234-1234-123456789abc',
      observe:async()=>f.inspect(),wait:async()=>{}}));checks++;
  }
  // KEY retains reviewed identity, strict owners and recorded press fences.
  {const f=fixture(),t=f.inspect(),request=F.binding('review','a'.repeat(64),t);
    a.deepEqual(await S.settle({request,review:request,observe:async()=>t,wait:async()=>{}}),{samples:1,settled:true});
    await a.rejects(S.settle({request,review:{...request,sha256:'b'.repeat(64)},observe:async()=>t,wait:async()=>{}}));
    delete f.renderer._keyboardPressOwners;await a.rejects(S.settle({request,review:request,observe:async()=>f.inspect(),wait:async()=>{}}),/press fences/);checks+=3;}
  await modifierControls();
  console.log('PASS '+checks+' SimCity complete KEY/MOUSE identity, refusal and bounded drain controls');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
