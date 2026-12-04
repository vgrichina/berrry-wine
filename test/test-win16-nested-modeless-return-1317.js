'use strict';
// One authored NE route: nested modeless creation/destruction in WM_INITDIALOG.
// Retains the 1308 authored failing NE byte-for-byte; isolates return/ABI from
// the separately observed focus result. No production test exports are used.
const fs = require('node:fs'), vm = require('node:vm');
const assert = require('node:assert/strict'), crypto = require('node:crypto');
const path = require('node:path'), root = path.resolve(__dirname, '..');
const { neLifecycleImage } = require('./helpers/ne-lifecycle-image');
const hash = b => crypto.createHash('sha256').update(b).digest('hex');
function image(outerModal=false, innerModal=false) {
  const b = Buffer.alloc(0x1c00), n = 0x80;
  neLifecycleImage().copy(b, 0, 0, 0x200);
  const word = (p, v) => b.writeUInt16LE(v, p);
  for (const [o,v] of [[12,1],[18,0x100],[24,0xff00],[26,2],[30,2],
    [0x42,0x1000],[0x44,0x100],[0x46,0x1000],[0x48,0x180],[0x4a,0x400],
    [0x4e,0],[0x90,0],[0x92,5]]) word(n+o,v);
  b[n+0xb0]=4; b.write('USER',n+0xb1); b[n+0xb5]=6; b.write('KERNEL',n+0xb6);
  b.fill(0,0x200); b.fill(0xa5,0x1980,0x19c0);
  const c=[], labels={}, fix=[], relocs=[];
  const emit=(...a)=>c.push(...a), w=x=>[x&255,x>>>8&255];
  const label=x=>{labels[x]=c.length;}, push=x=>emit(0x68,...w(x));
  const load=o=>emit(0xff,0x36,...w(o)), save=o=>emit(0xa3,...w(o));
  const set=(o,v)=>emit(0xc7,0x06,...w(o),...w(v));
  const api=(ordinal,module=1)=>{emit(0x9a);relocs.push({at:c.length,module,ordinal});emit(255,255,0,0);};
  const ptr=to=>{emit(0x0e,0x68);fix.push({at:c.length,to});emit(0,0);};
  const jump=(op,to)=>{if(op!==0xeb)emit(op^1,3);emit(0xe9);fix.push({at:c.length,to,relative:true});emit(0,0);};
  const create=proc=>{const modal=proc==='outer'?outerModal:innerModal;emit(0x1e);load(0);if(!modal)push(0);push(0);ptr(proc);api(modal?218:219);};
  const prologue=()=>emit(0x55,0x8b,0xec,0x53,0x56,0x57,0x06);
  const epilogue=()=>emit(0x33,0xc0,0x33,0xd2,0x07,0x5f,0x5e,0x5b,0xc9,0xca,10,0);
  emit(0x8b,0xc4);save(0x20);emit(0x8b,0xc5);save(0x22);
  push(0);push(0);push(128);api(15,2);save(0);
  emit(0x8e,0xc0,0x33,0xff,0xb9,64,0,0x33,0xc0,0xf3,0xab);
  const template=Buffer.alloc(128);template.writeUInt32LE(0x80c80080);template[4]=1;
  template.writeUInt16LE(120,9);template.writeUInt16LE(80,11);
  for(const [o,v]of [[16,8],[18,8],[20,64],[22,14],[24,10]])template.writeUInt16LE(v,o);
  template.writeUInt32LE(0x50010000,26);template[30]=0x81;
  for(let o=0;o<128;o+=2)emit(0x26,0xc7,0x06,...w(o),...w(template.readUInt16LE(o)));
  emit(0x1e,0x07,0xbb,0x5a,0x5a,0xbe,0x6b,0x6b,0xbf,0x7c,0x7c);
  create('outer');save(2);set(0x38,1);
  load(2);api(47);save(0x3a);api(23);save(0x3c);
  load(2);api(53);save(0x40);load(2);api(47);save(0x42);
  load(0);api(17,2);save(0x44);
  emit(0x8b,0xc4);save(0x24);emit(0x8b,0xc5);save(0x26);set(0x7e,0x600d);label('done');emit(0xeb,0xfe);
  label('outer');prologue();emit(0x81,0x7e,12,0x10,1);jump(0x75,'outerExit');
  emit(0x8b,0x46,14);save(8);emit(0xff,0x76,14);push(10);api(91);save(10);
  create('inner');save(12);set(0x30,1);
  load(12);api(53);save(0x32);load(12);api(47);save(0x34);
  load(8);api(47);save(0x46);load(10);api(47);save(0x48);
  load(10);api(22);save(0x4a);api(23);save(0x36);set(0x3e,1);
  if(outerModal){load(8);push(42);api(88);}
  label('outerExit');epilogue();
  label('inner');prologue();emit(0x81,0x7e,12,0x10,1);jump(0x75,'innerExit');
  emit(0x8b,0x46,14);save(14);set(0x2e,1);
  if(innerModal){load(14);push(43);api(88);}
  label('innerExit');epilogue();
  for(const f of fix){const v=f.relative?labels[f.to]-f.at-2:labels[f.to];assert(Number.isInteger(v));c[f.at]=v&255;c[f.at+1]=v>>>8&255;}
  assert(c.length<0x1000);b.set(c,0x200);word(0x1200,relocs.length);
  relocs.forEach((r,i)=>{const a=0x1202+i*8;b[a]=3;b[a+1]=1;word(a+2,r.at);word(a+4,r.module);word(a+6,r.ordinal);});
  return {b,labels};
}
async function main(outerModal=false, innerModal=false){
  const {createHostImports}=require(root+'/lib/host-imports');
  const ctx={createHostImports,require:require('node:module').createRequire(root+'/host.js'),console:{log(){},error(){}}};
  vm.runInNewContext(fs.readFileSync(root+'/host.js','utf8')+'\n;globalThis.Host=WineAssembly;',ctx);
  const bytes=fs.readFileSync(process.env.WINE_TEST_WASM||root+'/build/wine-assembly.wasm');
  const memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
  const wine=new ctx.Host();wine.memory=memory;wine.logToUI=()=>{};
  const imports=wine.getImports({detached:true,threadId:1});imports.host.memory=memory;
  const {instance}=await WebAssembly.instantiate(bytes,imports);wine.instance=instance;const e=instance.exports;
  const f=image(outerModal,innerModal);if(!outerModal&&!innerModal&&process.env.WINE_TEST_NE_OUT)fs.writeFileSync(process.env.WINE_TEST_NE_OUT,f.b);
  new Uint8Array(memory.buffer).set(f.b,e.get_staging());assert(e.load_ne(f.b.length)>0);
  const data=e.win16_seg_base_of(3),get=o=>e.guest_read8(data+o)|(e.guest_read8(data+o+1)<<8);
  const selectors=()=>({cs:e.get_sreg_cs(),ss:e.get_sreg_ss(),ds:e.get_sreg_ds(),es:e.get_sreg_es()});
  const loadedData=Array.from({length:0x400},(_,o)=>e.guest_read8(data+o));
  const initial=selectors();let rounds=0;while(rounds<200&&get(0x7e)!==0x600d){e.run(200);rounds++;}
  const guard=Array.from({length:0x380},(_,i)=>e.guest_read8(data+0x80+i));
  const expectedGuard=Array.from(f.b.subarray(0x1880,0x1c00));
  console.log(JSON.stringify({outerModal,innerModal,moduleSha256:hash(bytes),fixtureSha256:hash(f.b),rounds,done:get(0x7e),
    innerInit:get(0x2e),innerReturned:get(0x30),innerDestroy:get(0x32),innerAlive:get(0x34),
    focusInOuter:get(0x36),outerCallbackFinished:get(0x3e),outerReturned:get(0x38),
    outerAliveInCallback:get(0x46),editAliveInCallback:get(0x48),previousFocus:get(0x4a),
    handles:{outer:get(8),edit:get(10),inner:get(12),innerInit:get(14)},
    spBefore:get(0x20),spAfter:get(0x24),bpBefore:get(0x22),bpAfter:get(0x26),
    guardsUnchanged:guard.every((v,i)=>v===expectedGuard[i]),guardBytes:guard.length,selectors:selectors(),eip:e.get_eip()}));
  assert.deepEqual(guard,expectedGuard,'entire data image outside output records preserved');
  const writtenWords = [0,2,8,10,12,14,0x20,0x22,0x24,0x26,0x2e,0x30,0x32,0x34,
    0x36,0x38,0x3a,0x3c,0x3e,0x40,0x42,0x44,0x46,0x48,0x4a,0x7e];
  const writable = new Set(writtenWords.flatMap(o=>[o,o+1]));
  for(let o=0;o<0x80;o++) if(!writable.has(o))
    assert.equal(e.guest_read8(data+o),loadedData[o], 'untouched output-record gap '+o);
  console.log('PASS all '+(1024-writable.size)+' non-output data bytes unchanged');
  assert.equal(get(0x2e),1);assert.equal(get(0x30),1);assert.equal(get(0x32),innerModal?0:1);assert.equal(get(0x34),0);
  assert.equal(get(12),innerModal?43:get(14),'inner returns its HWND or EndDialog result');
  assert.equal(get(0x46),1);assert.equal(get(0x48),1);
  assert.equal(get(0x3e),1,'outer callback reaches its ordinary far epilogue');
  assert.equal(get(0x7e),0x600d,'outer CreateDialogIndirect must return after nested modeless callback');
  // Focus after nested destruction is an independently retained observation.
  // This regression qualifies invocation return, window lifetime and far ABI.
  assert.equal(get(2),outerModal?42:get(8));assert.equal(get(0x3a),outerModal?0:1);
  if(!outerModal)assert.equal(get(0x3c),get(0x36),'return preserves observed callback focus');
  assert.equal(get(0x40),outerModal?0:1);assert.equal(get(0x42),0);assert.equal(get(0x44),0);
  assert.equal(get(0x24),get(0x20));assert.equal(get(0x26),get(0x22));
  assert.equal(e.get_ebx()&65535,0x5a5a);assert.equal(e.get_esi()&65535,0x6b6b);assert.equal(e.get_edi()&65535,0x7c7c);
  assert.deepEqual(selectors(),initial);console.log('PASS nested modeless return, full data guards, ABI and cleanup (focus observed only)');
}
(async()=>{for(const [outerModal,innerModal] of [[false,false],[false,true],[true,false]]){
  await main(outerModal,innerModal);if(global.gc)global.gc();
}})().catch(error=>{console.error(error);process.exitCode=1;});
