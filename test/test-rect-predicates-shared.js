'use strict';

// Authored guest x86 calls public USER32 APIs on allocated Win98 guest RECTs.
// Shared-heap authority is exercised through guest scalars, never host views.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {bootRenderHarness} = require('./render-helper');
const {checkLoadPeEntry} = require('../lib/process-boot');
const {makeFixture, iat} = require('../tools/kernel32-native-fixture');

async function main() {
  const wasm = fs.readFileSync(process.argv[2] || require('node:path').join(__dirname, '../build/wine-assembly.wasm'));
  console.log('module sha256', crypto.createHash('sha256').update(wasm).digest('hex'));
  const {exports:e, memory} = await bootRenderHarness({fonts:'none', prebuiltModule:new WebAssembly.Module(wasm)});
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const allocations = [];
  const alloc = n => {const p=e.guest_alloc(n)>>>0;assert(p);allocations.push(p);return p;};
  const w=(p,v)=>e.guest_write32(p,v), r=p=>e.guest_read32(p)>>>0;
  const string=s=>{const b=Buffer.from(s+'\0','latin1'),p=alloc(b.length);b.forEach((v,i)=>e.guest_write8(p+i,v));return p;};
  const stack=alloc(4096)+2048;
  let calls=0;
  function call(entry,args) {
    const body=[],dword=v=>{const b=Buffer.alloc(4);b.writeUInt32LE(v>>>0);body.push(...b);};
    for(const arg of args.slice().reverse()){body.push(0x68);dword(arg);}
    body.push(0xb8);dword(entry);body.push(0xff,0xd0,0xc3);
    const code=alloc(body.length);body.forEach((v,i)=>e.guest_write8(code+i,v));
    const argBase=stack-args.length*4, low=argBase-8;
    w(low,0x1234abcd);w(stack,0);w(stack+4,0xabcd1234);
    const saved={ebx:0x12345678,esi:0x23456789,edi:0x3456789a,ebp:0x456789ab};
    for(const [reg,v] of Object.entries(saved))e[`set_${reg}`](v);
    e.set_esp(stack);e.clear_yield();e.set_eip(code);
    for(let i=0;i<64&&e.get_eip();i++){
      e.run(64);
      if(e.get_yield_reason()){
        assert.equal(e.get_yield_reason(),5,'only DLL unload yield');
        const outcome=require('../lib/dll-loader').serviceDllUnload({exports:e,memoryBuffer:memory.buffer});
        assert(outcome&&!outcome.terminal);
      }
    }
    assert.equal(e.get_eip(),0,'bounded guest return');
    assert.equal(e.get_esp()>>>0,stack+4,'stdcall');
    assert.equal(r(low),0x1234abcd);assert.equal(r(stack+4),0xabcd1234);
    assert.deepEqual(args.map((_,i)=>r(argBase+i*4)),args.map(v=>v>>>0),'arguments');
    for(const [reg,v] of Object.entries(saved))assert.equal(e[`get_${reg}`]()>>>0,v,reg);
    assert.equal(e.guest_span_cursor_bytes(),0,'spans closed');
    calls++;return e.get_eax()>>>0;
  }
  const dll=call(r(iat('LoadLibraryA')),[string('user32.dll')]);assert(dll);
  const kernel=call(r(iat('GetModuleHandleA')),[string('kernel32.dll')]);assert(kernel);
  const entries={};
  function api(name,...args){
    if(!entries[name]){entries[name]=call(r(iat('GetProcAddress')),[/^Heap/.test(name)?kernel:dll,string(name)]);assert(entries[name],name);}
    return call(entries[name],args);
  }
  let heap=0,shared=0,queries=0;
  try {
    heap=api('HeapCreate',0x04000000,4096,0);assert(heap);
    shared=api('HeapAlloc',heap,8,160);assert(shared>=0x80000000&&shared<0x81000000);
    assert.equal(api('HeapSize',heap,0,shared),160);
    const linear=alloc(160),bases=[linear,shared];
    // Literal signed LONG results, independently authored from the public contracts.
    // NULL results pin existing emulator compatibility (the API docs do not specify NULL).
    const mode=process.argv[3]||'all';
    assert(['all','IsRectEmpty','EqualRect'].includes(mode));
    const emptyCases=[
      [[1,2,31,42],0], [[-90,-80,-10,-5],0], [[0,0,0,0],1],
      [[9,2,9,20],1], [[1,7,30,7],1], [[40,2,-10,20],1],
      [[1,60,30,-20],1], [[40,60,-10,-20],1],
      [[-2147483648,-2147483648,2147483647,2147483647],0],
      [[2147483647,0,-2147483648,1],1],
      [[0,2147483647,1,-2147483648],1],
    ];
    const equalCases=[
      [[1,2,31,42],[1,2,31,42],1],
      [[1,2,31,42],[0,2,31,42],0],
      [[1,2,31,42],[1,3,31,42],0],
      [[1,2,31,42],[1,2,32,42],0],
      [[1,2,31,42],[1,2,31,43],0],
      [[0,0,0,0],[0,0,0,0],1],
      [[0,0,0,0],[9,9,9,9],0],
      [[40,60,-10,-20],[40,60,-10,-20],1],
      [[40,60,-10,-20],[-10,-20,40,60],0],
      [[-90,-80,-10,-5],[-90,-80,-10,-5],1],
      [[-2147483648,-2147483648,2147483647,2147483647],[-2147483648,-2147483648,2147483647,2147483647],1],
      [[-2147483648,0,1,2],[2147483647,0,1,2],0],
    ];
    const bytes=p=>Buffer.from(Array.from({length:160},(_,i)=>e.guest_read8(p+i)));
    function check(name,args,wanted,label){
      const before=bases.map(bytes);
      assert.equal(api(name,...args),wanted,label);
      bases.forEach((p,k)=>assert.deepEqual(bytes(p),before[k],'immutable full input and guard allocation '+label));
      queries++;
    }
    const seed=()=>bases.forEach((p,k)=>{for(let i=0;i<160;i++)e.guest_write8(p+i,(i*17+k*31+queries*3)&255);});
    if(mode!=='EqualRect'){
      check('IsRectEmpty',[0],1,'existing NULL behavior');
      for(let kind=0;kind<2;kind++)for(let alignment=0;alignment<4;alignment++)for(const [rect,bool] of emptyCases){
        seed();const p=bases[kind]+16+alignment;rect.forEach((v,i)=>w(p+i*4,v));
        check('IsRectEmpty',[p],bool,'IsRectEmpty kind='+kind+' alignment='+alignment);
      }
    }
    if(mode!=='IsRectEmpty'){
      for(const args of [[0,0],[linear+16,0],[0,shared+16],[shared+16,0],[0,linear+16]])check('EqualRect',args,0,'existing NULL behavior');
      for(let mask=0;mask<4;mask++)for(let alignment=0;alignment<4;alignment++)for(const [a,b,bool] of equalCases){
        seed();const pa=bases[mask&1]+16+alignment,pb=bases[(mask>>>1)&1]+64+alignment;
        a.forEach((v,i)=>w(pa+i*4,v));b.forEach((v,i)=>w(pb+i*4,v));
        check('EqualRect',[pa,pb],bool,'EqualRect mask='+mask+' alignment='+alignment);
        check('EqualRect',[pa,pa],1,'EqualRect same pointer mask='+mask);
      }
    }
  } finally {
    if(shared){assert.equal(api('HeapValidate',heap,0,shared),1);assert.equal(api('HeapFree',heap,0,shared),1);}
    if(heap)assert.equal(api('HeapDestroy',heap),1);
    assert.equal(call(r(iat('FreeLibrary')),[dll]),1);
    assert.equal(e.guest_span_cursor_bytes(),0);assert.equal(e.guest_span_overflow_count(),0);
    for(const p of allocations.reverse())e.guest_free(p);
    console.log(JSON.stringify({queries,calls,resourcesClosed:true}));
  }
  assert.equal(queries,process.argv[3]==='IsRectEmpty'?89:process.argv[3]==='EqualRect'?389:478);
  console.log('PASS public rectangle predicates linear/shared, signed/empty/inverted, all LONGs, immutable guards and ABI');
}
main().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
