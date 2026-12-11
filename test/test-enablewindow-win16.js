'use strict';

// Whole canonical module, generated NE, real far USER.34/35 imports and
// Pascal frames. This covers the Win16 bridge, not Win16 notification policy.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {bootRenderHarness}=require('./render-helper');
const {modalImage}=require('./helpers/ne-modal-destroy-image');
function image() {
  const {b}=modalImage();b.fill(0,0x200,0x1800);
  const c=[],relocs=[],refs=[],labels={},cases=[];
  const emit=(...v)=>c.push(...v),word=v=>emit(v&255,v>>>8&255);
  const push=v=>{emit(0x68);word(v);};
  const save=o=>{emit(0xa3);word(o);};
  const store=(o,v)=>{emit(0xc7,0x06);word(o);word(v);};
  const mempush=o=>{emit(0xff,0x36);word(o);};
  const api=ordinal=>{emit(0x9a);relocs.push({at:c.length,ordinal});word(0xffff);word(0);};
  emit(0x89,0x3e,0,0); // entry DI is hInstance
  emit(0xb8);refs.push(c.length);word(0);save(0x82);emit(0x8c,0xc8);save(0x84);
  emit(0xa1,0,0);save(0x8a);store(0x96,0xc0);emit(0x8c,0xd8);save(0x98);
  emit(0x1e);push(0x80);api(57);save(2); // RegisterClass
  emit(0x1e);push(0xc0);push(0);push(0);push(0x8000);push(0);
  push(0);push(0);push(40);push(30);push(0);push(0);mempush(0);push(0);push(0);
  api(41);save(4); // actual CreateWindow
  function operation(name,ordinal,target,enable,want) {
    const o=0x200+cases.length*16;cases.push({name,o,want});
    emit(0x8b,0xc4);save(o+2);
    emit(0xbb,0x5a,0x5a,0xbe,0x6b,0x6b,0xbf,0x7c,0x7c,0xbd,0x4d,0x4d);
    if(target==='live')mempush(4);else push(target);
    if(enable!==null)push(enable);
    api(ordinal);save(o);emit(0x8b,0xc4);save(o+4);
    for(const [op,r]of [[0x1e,6],[0x36,8],[0x3e,10],[0x2e,12]]){emit(0x89,op);word(o+r);}
  }
  operation('NULL query',35,0,null,0);
  operation('NULL disable',34,0,0,0);
  operation('NULL enable',34,0,1,0);
  operation('unknown query',35,0x42,null,0);
  operation('unknown disable',34,0x42,0,0);
  operation('live enabled',35,'live',null,1);
  operation('live disable prior enabled',34,'live',0,0);
  operation('live disabled',35,'live',null,0);
  operation('repeat disable prior disabled',34,'live',0,1);
  operation('live enable nonzero BOOL',34,'live',0xffff,1);
  operation('live reenabled',35,'live',null,1);
  mempush(4);api(53);save(6); // DestroyWindow releases the mapped HWND
  operation('destroyed query',35,'live',null,0);
  operation('destroyed disable',34,'live',0,0);
  operation('destroyed enable',34,'live',1,0);
  store(0x7e,0x600d);labels.done=c.length;emit(0xeb,0xfe);
  labels.proc=c.length;emit(0xb8,1,0,0x33,0xd2,0xca,10,0); // valid far WNDPROC
  refs.forEach(at=>{c[at]=labels.proc&255;c[at+1]=labels.proc>>>8;});
  assert(c.length<0x1000);b.set(c,0x200);b.writeUInt16LE(relocs.length,0x1200);
  relocs.forEach((r,i)=>{const p=0x1202+i*8;b[p]=3;b[p+1]=1;
    b.writeUInt16LE(r.at,p+2);b.writeUInt16LE(1,p+4);b.writeUInt16LE(r.ordinal,p+6);});
  b.write('EnableBridge\0',0x1800+0xc0,'ascii');return {b,cases};
}
async function run() {
  const file=process.argv.find(a=>a.endsWith('.wasm'))||process.env.WINE_TEST_WASM;
  const bytes=file?fs.readFileSync(file):require('./compile-src').compileSrcWasm();
  const {exports:e,memory,renderer}=await bootRenderHarness({fonts:'none',prebuiltModule:new WebAssembly.Module(bytes)});
  const {b,cases}=image();new Uint8Array(memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length));
  const data=e.win16_seg_base_of(3),get=o=>e.guest_read8(data+o)|(e.guest_read8(data+o+1)<<8);
  for(let i=0;i<100&&get(0x7e)!==0x600d;i++){e.clear_yield();e.run(500);}
  assert.equal(get(0x7e),0x600d,'finite actual NE completion');assert(get(2));assert(get(4));assert(get(6));
  let failures=0;
  for(const t of cases)try{
    assert.equal(get(t.o),t.want,'AX BOOL');assert.equal(get(t.o+2),get(t.o+4),'far Pascal cleanup');
    assert.deepEqual([6,8,10,12].map(i=>get(t.o+i)),[0x5a5a,0x6b6b,0x7c7c,0x4d4d],'nonvolatiles');
    console.log('PASS '+t.name);
  }catch(error){failures++;console.error('FAIL '+t.name+' '+error.stack);}
  assert.equal(Object.keys(renderer.windows).length,0);assert.equal(e.get_main_hwnd(),0);
  assert.equal(e.get_sync_msg_depth(),0);
  console.log(JSON.stringify({cases:cases.length,failures,cleanup:true}));assert.equal(failures,0);
}
if(require.main===module)run().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
module.exports={run};
