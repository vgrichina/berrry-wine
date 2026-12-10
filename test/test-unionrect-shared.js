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
    // Literal results from the public signed rectangle contract; no handler-derived oracle.
    const pairs=[
      [[1,2,31,42],[10,12,50,60],[1,2,50,60],1],
      [[-90,-80,-10,-5],[-60,-70,0,20],[-90,-80,0,20],1],
      [[1,2,31,42],[31,2,50,42],[1,2,50,42],1],
      [[1,2,31,42],[1,42,31,60],[1,2,31,60],1],
      [[0,0,0,0],[-10,-10,10,10],[-10,-10,10,10],1],
      [[-10,-10,10,10],[0,0,0,0],[-10,-10,10,10],1],
      [[40,60,-10,-20],[-100,-100,100,100],[-100,-100,100,100],1],
      [[-100,-100,100,100],[40,60,-10,-20],[-100,-100,100,100],1],
      [[9,2,9,20],[1,7,30,7],[0,0,0,0],0],
      [[40,60,-10,-20],[0,0,0,0],[0,0,0,0],0],
      [[-2147483648,-2147483648,2147483647,2147483647],[-7,-9,11,13],[-2147483648,-2147483648,2147483647,2147483647],1],
      [[-7,-9,11,13],[-7,-9,11,13],[-7,-9,11,13],1],
    ];
    const bytes=p=>Buffer.from(Array.from({length:160},(_,i)=>e.guest_read8(p+i)));
    for(let mask=0;mask<8;mask++)for(const alias of [-1,0,1])for(let alignment=0;alignment<4;alignment++)for(const [a,b,wanted,bool] of pairs){
      bases.forEach((p,k)=>{for(let i=0;i<160;i++)e.guest_write8(p+i,(i*17+k*31+queries*3)&255);});
      const pointers=[bases[mask&1]+16+alignment,bases[(mask>>>1)&1]+64+alignment,bases[(mask>>>2)&1]+112+alignment];
      if(alias>=0)pointers[2]=pointers[alias];
      a.forEach((v,i)=>w(pointers[0]+i*4,v));b.forEach((v,i)=>w(pointers[1]+i*4,v));
      const expected=bases.map(bytes),destination=bases.findIndex(p=>pointers[2]>=p&&pointers[2]<p+160);
      wanted.forEach((v,i)=>expected[destination].writeInt32LE(v,pointers[2]-bases[destination]+i*4));
      assert.equal(api('UnionRect',pointers[2],pointers[0],pointers[1]),bool,`BOOL mask=${mask} alias=${alias}`);
      bases.forEach((p,k)=>assert.deepEqual(bytes(p),expected[k],`all bytes mask=${mask} alias=${alias} allocation=${k}`));
      queries++;
    }
  } finally {
    if(shared){assert.equal(api('HeapValidate',heap,0,shared),1);assert.equal(api('HeapFree',heap,0,shared),1);}
    if(heap)assert.equal(api('HeapDestroy',heap),1);
    assert.equal(call(r(iat('FreeLibrary')),[dll]),1);
    assert.equal(e.guest_span_cursor_bytes(),0);assert.equal(e.guest_span_overflow_count(),0);
    for(const p of allocations.reverse())e.guest_free(p);
    console.log(JSON.stringify({queries,calls,resourcesClosed:true}));
  }
  assert.equal(queries,1152);
  console.log('PASS public UnionRect mixed linear/shared RECTs, aliases, empty/negative, guards and ABI');
}
main().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
