'use strict';

// Whole canonical module, generated NE, real far USER.41/42/49 calls.
// USER.49 delegates to the shared handler; do not model its answer in JS.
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
  emit(0x89,0x3e,0,0); // entry DI is hInstance
  emit(0xb8);refs.push(c.length);word(0);save(0x82);emit(0x8c,0xc8);save(0x84);
  emit(0xa1,0,0);save(0x8a);store(0x96,0xc0);emit(0x8c,0xd8);save(0x98);
  emit(0x1e);push(0x80);api(57);save(2); // RegisterClass
  function create(o,style,parent) {
    emit(0x1e);push(0xc0);push(0);push(0);push(style>>>16);push(style);
    push(0);push(0);push(40);push(30);
    if(parent)mempush(parent);else push(0);
    push(0);mempush(0);push(0);push(0);api(41);save(o);
  }
  create(4,0x10000000,0);create(6,0x50000000,4);create(8,0x50000000,6);
  function query(name,target,want) {
    const o=0x200+cases.length*16;cases.push({name,o,want});
    emit(0x8b,0xc4);save(o+2);
    emit(0xbb,0x5a,0x5a,0xbe,0x6b,0x6b,0xbf,0x7c,0x7c,0xbd,0x4d,0x4d);
    if(target)mempush(target);else push(0);
    api(49);save(o);emit(0x8b,0xc4);save(o+4);
    for(const [op,r]of [[0x1e,6],[0x36,8],[0x3e,10],[0x2e,12]]){emit(0x89,op);word(o+r);}
  }
  const show=(o,cmd)=>{mempush(o);push(cmd);api(42);};
  query('NULL',0,0);query('visible top-level',4,1);query('all visible child',8,1);
  show(6,0);query('visible child hidden parent',8,0);show(6,5);query('parent restored',8,1);
  show(4,0);query('visible child hidden grandparent',8,0);query('hidden top-level',4,0);
  show(8,0);show(4,5);query('ancestor show preserves target hide',8,0);
  show(6,0);show(8,5);query('target show preserves ancestor hide',8,0);
  show(6,5);query('independent restores',8,1);
  create(10,0x90000000,4);show(4,0);query('owned popup ignores hidden owner',10,1);
  show(4,5);mempush(10);api(53);query('destroyed popup',10,0);
  mempush(4);api(53);save(12);query('destroyed descendant',8,0);
  store(0x7e,0x600d);emit(0xeb,0xfe);
  const proc=c.length;emit(0xb8,1,0,0x33,0xd2,0xca,10,0);
  refs.forEach(at=>{c[at]=proc&255;c[at+1]=proc>>>8;});
  assert(c.length<0x1000);b.set(c,0x200);b.writeUInt16LE(relocs.length,0x1200);
  relocs.forEach((r,i)=>{const p=0x1202+i*8;b[p]=3;b[p+1]=1;
    b.writeUInt16LE(r.at,p+2);b.writeUInt16LE(1,p+4);b.writeUInt16LE(r.ordinal,p+6);});
  b.write('VisibilityBridge\0',0x1800+0xc0,'ascii');return {b,cases};
}
async function run() {
  const file=process.argv.find(a=>a.endsWith('.wasm'))||process.env.WINE_TEST_WASM;
  const bytes=file?fs.readFileSync(file):require('./compile-src').compileSrcWasm();
  const {exports:e,memory,renderer}=await bootRenderHarness({fonts:'none',prebuiltModule:new WebAssembly.Module(bytes)});
  const {b,cases}=image();new Uint8Array(memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length));
  const data=e.win16_seg_base_of(3),get=o=>e.guest_read8(data+o)|(e.guest_read8(data+o+1)<<8);
  for(let i=0;i<100&&get(0x7e)!==0x600d;i++){e.clear_yield();e.run(500);}
  assert.equal(get(0x7e),0x600d,'finite actual NE completion');
  for(const o of [2,4,6,8,10,12])assert(get(o),'real registration/creation/destruction '+o);
  let failures=0;
  for(const t of cases)try{
    assert.equal(get(t.o),t.want,'AX BOOL');assert.equal(get(t.o+2),get(t.o+4),'far Pascal cleanup');
    assert.deepEqual([6,8,10,12].map(i=>get(t.o+i)),[0x5a5a,0x6b6b,0x7c7c,0x4d4d],'nonvolatiles');
    console.log('PASS '+t.name);
  }catch(error){failures++;console.error('FAIL '+t.name+' '+error.stack);}
  assert.equal(Object.keys(renderer.windows).length,0);assert.equal(e.get_main_hwnd(),0);
  assert.equal(e.get_sync_msg_depth(),0);
  assert.equal(Array.from({length:256},(_,i)=>e.wnd_lookup_slot(i)).filter(Boolean).length,0);
  console.log(JSON.stringify({cases:cases.length,failures,cleanup:true}));assert.equal(failures,0);
}
if(require.main===module)run().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
module.exports={run};
