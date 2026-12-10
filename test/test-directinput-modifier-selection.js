'use strict';
// Extend the unchanged independent oracle's pinned production fixture setup.
const fs=require('fs'),path=require('path'),crypto=require('crypto'),Module=require('module');
const oracle=path.join(__dirname,'test-directinput-independent-modifier-format.js');
const source=fs.readFileSync(oracle,'utf8');
const {prefixBefore,replaceOnce}=require('./helpers/fixture-splice');
const boundary='const challenge = String.raw`';
// Include the exact production custom immediate-state form; mouse branches remain trap-only.
const prefix=replaceOnce(prefixBefore(source,boundary,'ambiguous independent setup'),"'$heap_alloc','$heap_free'","'$heap_alloc','$heap_free','$di_custom_device_state'");
const challenge=String.raw`const property=0x23000,format=0x24000,objects=0x25000;
const results=[];
function dispatch(){while(renderer.checkInput()){};publishBoundary();}
function configure(selected,size=3){
 e.unacquire(obj);
 [20,16,0,0,size].forEach((v,i)=>wr(e.g2w(property)+i*4,v));
 e.setBufferSize(obj,property);assert.equal(rd(e.reg()),0);
 [24,16,2,16,selected.length,objects].forEach((v,i)=>wr(e.g2w(format)+i*4,v));
 selected.forEach(([dik,ofs],i)=>[0,ofs,(dik<<8)|12,0].forEach((v,j)=>wr(e.g2w(objects)+i*16+j*4,v)));
 e.setFormat(obj,format);assert.equal(rd(e.reg()),0,'production SetDataFormat accepts selection');
 const installed=rd(e.state());
 selected.forEach(([dik,ofs])=>assert.equal(rd(e.g2w(installed)+dik*4),ofs));
 e.acquire(obj);assert.equal(rd(e.reg()),0);dispatch();assert.equal(poll().count,0);
}
const pairs=r=>r.records.map(x=>x.slice(0,2));
function expect(result,want,hr=0){assert.equal(result.hr,hr);assert.equal(result.count,want.length);assert.deepEqual(pairs(result),want);}
const positive={hr:0,count:2,records:[[7,128,100,1],[7,0,101,2]]};
const oracleControls=[
 ['duplicate amplification',{...positive,count:4,records:[...positive.records,...positive.records]},0],
 ['wrong representative offset',{...positive,records:[[11,128,100,1],[11,0,101,2]]},0],
 ['reordered edges',{...positive,records:[...positive.records].reverse()},0],
 ['suppressed overflow',positive,1],
];
expect(positive,[[7,128],[7,0]]);
for(const [,result,hr] of oracleControls)assert.throws(()=>expect(result,[[7,128],[7,0]],hr),assert.AssertionError);
const aliases=[
 {name:'Shift',vk:16,left:0x2a,right:0x36,codes:['ShiftLeft','ShiftRight']},
 {name:'Ctrl',vk:17,left:0x1d,right:0x9d,codes:['ControlLeft','ControlRight']},
 {name:'Alt',vk:18,left:0x38,right:0xb8,codes:['AltLeft','AltRight']},
 {name:'Return',vk:13,left:0x1c,right:0x9c,codes:['Enter','NumpadEnter']},
];
function edge(a,side,down){renderer[down?'handleKeyDown':'handleKeyUp'](a.vk,{code:a.codes[side],location:side?2:1});}
function tap(a,side){edge(a,side,true);edge(a,side,false);dispatch();}
function space(){renderer.handleKeyDown(32);renderer.handleKeyUp(32);dispatch();}
// Physical-key contract (0be9db900 buffered, a7cc0afe6 immediate): each side of
// a shared-VK key is its own DirectInput object. A press is reported at the
// requested offset of the DIK for the side physically pressed, never at the
// other side's offset, and an omitted side reports nothing.
const sideDik=(a,side)=>side?a.right:a.left;
const sorted=list=>[...list].sort((x,y)=>x-y);
for(const a of aliases)for(const selection of ['left','right','both','omitted']){
 const selected=[[57,3]];
 // Caller order and offset order are reversed against DIK order on purpose.
 if(selection==='right'||selection==='both')selected.push([a.right,7]);
 if(selection==='left'||selection==='both')selected.push([a.left,11]);
 const ofsFor=side=>{const hit=selected.find(([dik])=>dik===sideDik(a,side));return hit?hit[1]:null;};
 const want=side=>ofsFor(side)===null?[]:[[ofsFor(side),128],[ofsFor(side),0]];
 configure(selected);
 // Observe the host registration directly: a physical stage (op 12) carrying
 // the strict VKs (op 9) and the exact requested DIKs (op 13), nothing else.
 const buffers=[...renderer._diKeyboardClients].flatMap(ref=>[...(ref.deref()?.values()||[])]);
 assert.equal(buffers.length,1);const buffer=buffers[0];assert.equal(buffer.capacity,2);
 assert.equal(buffer.physical,true,'Acquire stages a physical filter');
 assert.deepEqual(sorted(buffer.selected),sorted(selection==='omitted'?[32]:[a.vk,32]));
 assert.deepEqual(sorted(buffer.selectedDiks),sorted(selected.map(([dik])=>dik)));
 for(const side of [0,1]){
  const expected=want(side);
  tap(a,side);assert.equal(buffer.length,expected.length,a.name+' '+selection+' side '+side);
  const p=poll(1);expect(p,expected);assert.deepEqual(poll(1),p);
  if(expected.length){expect(poll(0,1),expected.slice(0,1));expect(poll(),expected.slice(1));}
  else expect(poll(),[]);
  expect(poll(),[]);
 }
 // Omitted noise (an unrequested VK and every unrequested side) is filtered
 // before capacity, so a later requested key still fits without overflow.
 renderer.handleKeyDown(65);renderer.handleKeyUp(65);
 for(const side of [0,1])if(ofsFor(side)===null)tap(a,side);
 space();expect(poll(),[[3,128],[3,0]]);
 if(selection!=='omitted'){
  const s=ofsFor(1)!==null?1:0,ofs=ofsFor(s);
  // Real bounded overflow: the first two records survive, hr is DI_BUFFEROVERFLOW,
  // and capacity is not silently increased. With both sides requested the
  // overflowing edges are the other side's, so the cut is across objects.
  const first=selection==='both'?0:s;
  tap(a,first);tap(a,s);const p=poll(1);expect(p,want(first),1);assert.deepEqual(poll(1),p);
  expect(poll(),want(first),1);expect(poll(),[]);assert.equal(buffer.capacity,2);
  // Cross-key order and consecutive sequence numbers with a larger buffer.
  configure(selected,5);edge(a,s,true);renderer.handleKeyDown(32);edge(a,s,false);renderer.handleKeyUp(32);dispatch();
  const ordered=poll();
  expect(ordered,[[ofs,128],[3,128],[ofs,0],[3,0]]);
  assert.deepEqual(ordered.records.map(x=>x[3]-ordered.records[0][3]),[0,1,2,3]);
  if(selection==='both'){
   // Per-side edges while the shared VK stays down: each side's press and
   // release is its own record although the aggregate VK changes only twice.
   edge(a,0,true);edge(a,1,true);edge(a,0,false);edge(a,1,false);dispatch();
   const sides=poll();expect(sides,[[11,128],[7,128],[11,0],[7,0]]);
   assert.deepEqual(sides.records.map(x=>x[3]-sides.records[0][3]),[0,1,2,3]);
  }
  // Immediate state is physical too: only the held side's offset reads 0x80.
  edge(a,s,true);dispatch();e.getState(obj,16,buf);assert.equal(rd(e.reg()),0);
  selected.forEach(([dik,o])=>assert.equal(dv.getUint8(e.g2w(buf)+o),dik===sideDik(a,s)?128:0,a.name+' state dik '+dik));
  edge(a,s,false);dispatch();poll();e.getState(obj,16,buf);
  selected.forEach(([,o])=>assert.equal(dv.getUint8(e.g2w(buf)+o),0));
 }
 results.push({alias:a.name,selection,registeredVKs:selection==='omitted'?[32]:[a.vk,32],
  registeredDIKs:sorted(selected.map(([dik])=>dik)),left:want(0),right:want(1),capacity:2,pass:true});
}
// Side owners: with only the right side requested, a held left side neither
// adds a record nor, when released, ends the right side's press.
for(const a of aliases.slice(0,3)){
 configure([[a.right,7]]);edge(a,0,true);edge(a,1,true);edge(a,0,false);dispatch();
 expect(poll(),[[7,128]]);edge(a,1,false);dispatch();expect(poll(),[[7,0]]);
}
// A numeric release (no side identity) resets every held side, and each held
// side gets its own up record, left before right.
for(const a of aliases){
 configure([[a.right,7],[a.left,11]],5);edge(a,0,true);edge(a,1,true);renderer.handleKeyUp(a.vk);dispatch();
 expect(poll(),[[11,128],[7,128],[11,0],[7,0]]);
 edge(a,0,true);dispatch();expect(poll(),[[11,128]]);edge(a,0,false);dispatch();expect(poll(),[[11,0]]);
}
e.unacquire(obj);
console.log(JSON.stringify({group:'acquired-format physical shared-VK selection',results,overlappingModifierOwners:3,numericReleaseAliases:aliases.length,rejectedOracleControls:oracleControls.map(x=>x[0]),
 semantics:'one FIFO record per physical side edge at that side\'s requested DIK offset; omitted sides are filtered before capacity; immediate state is per side',
 boundary:'exact pinned production WAT SetDataFormat/Acquire/GetDeviceData and renderer/host; optional in-process production sync RPC, not OS Worker'}));
`;

const footer=`
const child=new Module(fixture,module);child.filename=fixture;child.paths=Module._nodeModulePaths(__dirname);child._compile(setup+challenge,fixture);`;
const child=new Module(__filename,module);child.filename=__filename;child.paths=Module._nodeModulePaths(__dirname);
child._compile(prefix+'const challenge='+JSON.stringify(challenge)+';'+footer,__filename);
