'use strict';
const assert=require('node:assert/strict');
const {MiniPe}=require('./helpers/mini-pe');
const {create}=require('./helpers/populous-ready-writer-5940.cjs');
// Writer fixture derived from 5924; startup is now a real guest transition.
// The production writer watch and deferred-wait observer remain imported unchanged.
function fixture({hold=true,neverReady=false}={}){
  const p=new MiniPe({imports:{'KERNEL32.dll':['CreateThread','WaitForSingleObject','CreateSemaphoreA','CreateEventA','CloseHandle','ExitProcess','Sleep'],
    'DINPUT.dll':['DirectInputCreateA']}}),words=a=>{const b=Buffer.alloc(a.length*4);a.forEach((v,i)=>b.writeUInt32LE(v>>>0,i*4));return b;};
  const object=p.data('object',80),x=object+32,y=x+4,dx=x+8,dy=x+12;
  const state=p.data('state',80),root=state,mouse=state+4,event=state+8,sem=state+12,count=state+16,
    ready=state+20,wait=state+24,pre=state+28,done=state+36,tid=state+40,readStatus=state+44,motion=state+48,gate=state+52;
  const output=p.data('output',160),absolute=p.data('absolute',words([320,240]));
  const guid=p.data('guid',Buffer.from('602b1d6fa0d5cf11bfc7444553540000','hex'));
  const objects=p.data('objects',words(Array.from({length:7},(_,i)=>[0,i<3?i*4:i+9,i<3?0xffff03:0xffff0c,0]).flat()));
  const format=p.data('format',words([24,16,2,16,7,objects])),property=p.data('property',words([20,16,0,0,32]));
  const m=a=>({at:a}),push=a=>a?.at?p.pushMem(a.at):p.push(a);
  const call=(name,args=[])=>{[...args].reverse().forEach(push);p.callImport(name);};
  const com=(slot,args=[],at=mouse)=>{[...args].reverse().forEach(push);p.pushMem(at);p.loadEax(at);p._b(0x8b,0x10,0xff,0x52,slot*4);};
  const store=(a,n)=>{p.movEax(n);p.storeEax(a);};
  p.label('entry');p.push(tid);p.push(0);p.push(object);p.pushLabel('worker');p.push(0);p.push(0);p.callImport('CreateThread');
  p.push(-1);p.pushEax();p.callImport('WaitForSingleObject');
  if(hold){p.label('hold');call('Sleep',[100]);p.jmp('hold');}else call('ExitProcess',[37]);
  p.label('worker');store(x,0);store(y,0);store(object+56,0);store(object+60,0);store(object+64,320);store(object+68,200);call('DirectInputCreateA',[0,0x500,root,0]);com(3,[guid,mouse,0],root);com(11,[format]);com(13,[0,10]);
  call('CreateEventA',[0,0,0,0]);p.storeEax(event);com(12,[m(event)]);com(6,[1,property]);com(7);
  call('CreateSemaphoreA',[0,1,1,0]);p.storeEax(sem);
  call('CreateEventA',[0,0,0,0]);p.storeEax(gate);
  // Finite ordinary guest scheduling after successful Acquire and buffered setup.
  for(let n=0;n<8;n++)call('Sleep',[100]);
  if(neverReady){p.label('neverReady');call('Sleep',[100]);p.jmp('neverReady');}
  store(x,320);store(y,240);store(object+56,0);store(object+60,0);store(object+64,640);store(object+68,480);
  p.call('readyHook');p.label('ready');call('WaitForSingleObject',[m(gate),-1]);p.movEax(10);p.storeEax(count);com(10,[16,output,count,0]);p.label('postRead');p.storeEax(readStatus);
  p.testEax();p.jnz('finished');p.loadEax(count);p.testEax();p.jz('finished');
  store(dx,0);store(dy,0);store(motion,0);p._b(0xbe);p._d(output);p._b(0x8b,0x0d);p._d(count);
  p.label('parse');p._b(0x8b,0x06);p.cmpEax(0);p.jz('axisX');p.cmpEax(4);p.jnz('next');
  p._b(0x8b,0x46,4,0x01,0x05);p._d(dy);store(motion,dx);p.jmp('next');
  p.label('axisX');p._b(0x8b,0x46,4,0x01,0x05);p._d(dx);store(motion,dx);
  p.label('next');p._b(0x83,0xc6,16);p.decEcx();p.jnz('parse');p.loadEax(motion);p.testEax();p.jz('finished');
  // The fixture does not use timestamps. Retire these ordinary guest scratch
  // fields itself so two real-clock runs have comparable architectural data.
  store(output+8,0);store(output+24,0);
  call('WaitForSingleObject',[m(sem),5]);p.label('postWait');p.storeEax(wait);p.testEax();p.jnz('finished');
  p._b(0xb9);p._d(object);p.push(dx);p.call('commit');p.loadEax(x);p.storeEax(pre);p.loadEax(y);p.storeEax(pre+4);
  p._b(0xb9);p._d(object);p.push(absolute);p.call('setter');
  p.label('finished');store(done,1);call('CloseHandle',[m(sem)]);call('CloseHandle',[m(event)]);call('CloseHandle',[m(gate)]);com(2);com(2,[],root);p.ret(4);
  p.label('readyHook');store(ready,1);p.ret();
  // Independently authored instruction shapes: stack temporaries, signed
  // additions, bounds checks, a clamping callee, then object stores.
  p.label('commit');p._b(0x83,0xec,8,0x56,0x57,0x8b,0x51,0x24,0x8d,0x71,0x20,0x8b,0x06,0x89,0x44,0x24,8,
    0x8b,0x44,0x24,0x14,0x89,0x54,0x24,12,0x8b,0x10,0x8b,0x78,4,0x01,0x54,0x24,8,0x01,0x7c,0x24,12,
    0x8d,0x44,0x24,8,0x50);p.call('clamp');p._b(0x8b,0x44,0x24,8,0x8b,0x4c,0x24,12,0x5f,0x89,0x06,0x89,0x4e,4,0x5e,0x83,0xc4,8);p.ret(4);
  p.label('setter');p._b(0x8b,0x44,0x24,4,0x56,0x8b,0xf1,0x50);p.call('clamp');p._b(0x33,0xc0,0x89,0x46,0x28,0x89,0x46,0x2c,0x5e);p.ret(4);
  p.label('clamp');p._b(0x56,0x57,0x8b,0x7c,0x24,12,0x8b,0xf1);
  for(const [offset,min,max] of [[0,56,64],[4,60,68]]){
    p._b(0x8b,0x47,offset,0x3b,0x46,min);p._b(0x0f,0x8d);p._rel('low'+offset);p._b(0x8b,0x46,min);
    p.label('low'+offset);p._b(0x3b,0x46,max,0x0f,0x8e);p._rel('high'+offset);p._b(0x8b,0x46,max);
    p.label('high'+offset);p._b(0x89,0x47,offset);
  }
  p._b(0x8b,0x0f,0x8b,0x47,4);p.label('clampX');p._b(0x89,0x4e,0x20);p.label('clampY');p._b(0x89,0x46,0x24,0x5f,0x5e);p.ret(4);
  const bytes=p.build('entry'),base=0x400000+bytes.readUInt32LE(0x68),pc=n=>base+p.labels.get(n)-p.labels.get('entry');
  return {bytes,object,x,y,dx,dy,state,count,ready,wait,pre,done,tid,readStatus,motion,output,event,gate,pc};
}
function controls(make=create){
 let clock=0;const instance={},base={instance,tid:3,schedulerTid:2,object:0x1000,objectValid:true,live:true,setup:true,semaphore:7,bounds:[0,0,320,200],coords:[0,0]};
 const fresh=()=>make({now:()=>clock,deadline:100,maxSamples:8});
 const r=fresh();assert.equal(r.sample(base).stage,'TRANSIENT_320x200');
 assert.equal(r.sample({...base,bounds:[0,0,640,480]}).stage,'WAIT_INITIALIZED_CENTER');
 const ready={...base,bounds:[0,0,640,480],coords:[320,240]};assert.equal(r.sample(ready).stage,'READY');
 assert.equal(r.sample({...ready,instance:{}}).stage,'STOP_UNKNOWN');assert.match(r.snapshot().reason,/replaced/);
 for(const change of [{live:false},{object:0},{objectValid:false},{bounds:[0,0,639,479]},{bounds:[0,0,640,479]},{bounds:[0,0,639,480]},{bounds:[0,0,800,600]},{bounds:[0,0,0,0]},{coords:[321,0]},{tid:1}]){const x=fresh();assert.equal(x.sample({...base,...change}).stage,'STOP_UNKNOWN');}
 // Literal scalar data retained from the original 5940 transition, not a
 // reconstructed rectangle convention. A shared token models its same exports.
 const actualInstance={},actual={instance:actualInstance,tid:3,schedulerTid:2,object:0x91f754,objectValid:true,live:true,setup:true,semaphore:0xe0004};
 const transition=[{batch:9683,coords:[0,0],bounds:[0,0,320,200]},
   {batch:9689,coords:[320,240],bounds:[0,0,640,480]}];
 const retained=fresh();assert.equal(retained.sample({...actual,...transition[0]}).stage,'TRANSIENT_320x200');
 assert.equal(retained.sample({...actual,...transition[1]}).stage,'READY');
 // The guest clamp compares signed coordinates with stored maxima and uses
 // jge at 4fbed6/4fbee9; equality to 640/480 is in range. Readiness still
 // requires the initialized center, so both edge pairs wait without input.
 for(const coords of [[639,479],[640,480],[0,0]])assert.equal(fresh().sample({...ready,coords}).stage,'WAIT_INITIALIZED_CENTER');
 for(const coords of [[641,480],[640,481],[-1,240],[320,-1]])assert.equal(fresh().sample({...ready,coords}).stage,'STOP_UNKNOWN');
 const noInput=fresh();let inputs=0;for(const s of [{...ready,setup:false},base,{...ready,coords:[639,479]},ready]){if(noInput.sample(s).stage==='READY')inputs++;}
 assert.equal(inputs,1);assert.equal(noInput.snapshot().transitions.at(-1).stage,'READY');
 const stale=fresh();stale.sample(base);assert.equal(stale.sample(null).stage,'STOP_UNKNOWN');
 const missing=fresh();assert.equal(missing.sample(null).stage,'WAIT_OWNER');clock=100;assert.equal(missing.sample(null).stage,'STOP_UNKNOWN');clock=0;
 const never=make({now:()=>0,deadline:100,maxSamples:2});never.sample(base);never.sample(base);assert.equal(never.sample(ready).stage,'STOP_UNKNOWN');
 const setup=fresh();assert.equal(setup.sample({...ready,setup:false}).stage,'WAIT_SETUP');assert.equal(setup.sample(ready).stage,'READY');
 const closed=fresh();closed.sample(base);const final=closed.close();assert.deepEqual(closed.close(),final);assert.deepEqual(closed.sample(ready),final);
 console.log('PASS delayed readiness, finite never-ready, stale/replaced instance, invalid object/bounds, coherent setup/center, exact retirement');
}
module.exports={fixture,controls};if(require.main===module)controls();
