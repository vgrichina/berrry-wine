'use strict';

// Actual NE USER.33 far calls and Pascal frames. The existing Win16 adapter
// forces AX=1 even on invalid HWNDs; this test preserves that bridge behavior
// without treating its unspecified failure coordinates as a Windows oracle.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {bootRenderHarness}=require('./render-helper');
const {modalImage}=require('./helpers/ne-modal-destroy-image');
function image() {
  const {b}=modalImage();b.fill(0,0x200,0x1800);
  const c=[],relocs=[],refs=[],cases=[];
  const emit=(...v)=>c.push(...v),word=v=>emit(v&255,v>>>8&255);
  const push=v=>{emit(0x68);word(v);};
  const save=o=>{emit(0xa3);word(o);};
  const store=(o,v)=>{emit(0xc7,0x06);word(o);word(v);};
  const mempush=o=>{emit(0xff,0x36);word(o);};
  const api=ordinal=>{emit(0x9a);relocs.push({at:c.length,ordinal});word(0xffff);word(0);};
  emit(0x89,0x3e,0,0); // DI = loader hInstance
  emit(0xb8);refs.push(c.length);word(0);save(0x82);emit(0x8c,0xc8);save(0x84);
  emit(0xa1,0,0);save(0x8a);store(0x96,0xc0);emit(0x8c,0xd8);save(0x98);
  emit(0x1e);push(0x80);api(57);save(2);
  emit(0x1e);push(0xc0);push(0);push(0);push(0x8000);push(0);
  push(0);push(0);push(40);push(30);push(0);push(0);mempush(0);push(0);push(0);
  api(41);save(4);
  function query(name,target,rect) {
    const o=0x200+cases.length*32;cases.push({name,o,rect});
    for(let i=16;i<32;i+=2)store(o+i,0x5a5a);
    emit(0x8b,0xc4);save(o+2);
    emit(0xbb,0x5a,0x5a,0xbe,0x6b,0x6b,0xbf,0x7c,0x7c,0xbd,0x4d,0x4d);
    if(target==='live')mempush(4);else push(target);
    emit(0x1e);push(o+20);api(33);save(o);emit(0x8b,0xc4);save(o+4);
    for(const [op,r]of [[0x1e,6],[0x36,8],[0x3e,10],[0x2e,12]]){emit(0x89,op);word(o+r);}
  }
  query('live client dimensions','live',[0,0,40,30]);
  mempush(4);push(0);api(42);query('hidden live geometry','live',[0,0,40,30]);
  query('NULL legacy adapter ABI',0,null);query('unknown legacy adapter ABI',0x42,null);
  mempush(4);api(53);save(6);query('destroyed legacy adapter ABI','live',null);
  store(0x7e,0x600d);emit(0xeb,0xfe);
  const proc=c.length;emit(0xb8,1,0,0x33,0xd2,0xca,10,0);
  refs.forEach(at=>{c[at]=proc&255;c[at+1]=proc>>>8;});
  assert(c.length<0x1000);b.set(c,0x200);b.writeUInt16LE(relocs.length,0x1200);
  relocs.forEach((r,i)=>{const p=0x1202+i*8;b[p]=3;b[p+1]=1;
    b.writeUInt16LE(r.at,p+2);b.writeUInt16LE(1,p+4);b.writeUInt16LE(r.ordinal,p+6);});
  b.write('ClientRectBridge\0',0x1800+0xc0,'ascii');return {b,cases};
}
async function run() {
  const file=process.argv.find(a=>a.endsWith('.wasm'))||process.env.WINE_TEST_WASM;
  const bytes=file?fs.readFileSync(file):require('./compile-src').compileSrcWasm();
  const {exports:e,memory,renderer}=await bootRenderHarness({fonts:'none',prebuiltModule:new WebAssembly.Module(bytes)});
  const {b,cases}=image();new Uint8Array(memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length));
  const data=e.win16_seg_base_of(3),get=o=>e.guest_read8(data+o)|(e.guest_read8(data+o+1)<<8);
  for(let i=0;i<100&&get(0x7e)!==0x600d;i++){e.clear_yield();e.run(500);}
  assert.equal(get(0x7e),0x600d,'finite actual NE completion');assert(get(2));assert(get(4));assert(get(6));
  for(const t of cases) {
    assert.equal(get(t.o),1,'existing bridge AX=1');
    assert.equal(get(t.o+2),get(t.o+4),'far Pascal cleanup');
    assert.deepEqual([6,8,10,12].map(i=>get(t.o+i)),[0x5a5a,0x6b6b,0x7c7c,0x4d4d],'nonvolatiles');
    assert.deepEqual([16,18,28,30].map(i=>get(t.o+i)),[0x5a5a,0x5a5a,0x5a5a,0x5a5a],'RECT16 guards');
    const observed=[20,22,24,26].map(i=>get(t.o+i));
    if(t.rect)assert.deepEqual(observed,t.rect,'narrowed client geometry');
    console.log('PASS '+t.name+' '+JSON.stringify(observed));
  }
  assert.equal(Object.keys(renderer.windows).length,0);assert.equal(e.get_main_hwnd(),0);
  assert.equal(e.get_sync_msg_depth(),0);
  console.log(JSON.stringify({cases:cases.length,cleanup:true}));
}
if(require.main===module)run().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
module.exports={run};
