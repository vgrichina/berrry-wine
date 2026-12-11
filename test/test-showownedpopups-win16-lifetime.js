'use strict';
// Actual NE CreateWindow/DestroyWindow far Pascal bridges in the whole module.
// USER.265 has no production bridge. Only the restore-history bit is seeded
// through memory here: this proves shared registry retirement, not a Win16
// ShowOwnedPopups API implementation. The public PE suite establishes history
// through real ShowOwnedPopups calls without this seam.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {bootRenderHarness}=require('./render-helper');
const {modalImage}=require('./helpers/ne-modal-destroy-image');
const {BASE}=require('../lib/region-map.generated');
function image(){
 const {b}=modalImage();b.fill(0,0x200,0x1800);
 const c=[],relocs=[],refs=[],frames=[];
 const emit=(...v)=>c.push(...v),word=v=>emit(v&255,v>>>8&255);
 const push=v=>{emit(0x68);word(v);},save=o=>{emit(0xa3);word(o);};
 const store=(o,v)=>{emit(0xc7,0x06);word(o);word(v);};
 const mempush=o=>{emit(0xff,0x36);word(o);};
 const api=ordinal=>{emit(0x9a);relocs.push({at:c.length,ordinal});word(0xffff);word(0);};
 emit(0x89,0x3e,0,0); // DI hInstance
 emit(0xb8);refs.push(c.length);word(0);save(0x82);emit(0x8c,0xc8);save(0x84);
 emit(0xa1,0,0);save(0x8a);store(0x96,0xc0);emit(0x8c,0xd8);save(0x98);
 emit(0x1e);push(0x80);api(57);save(2);
 function create(o,style,parent){
  emit(0x1e);push(0xc0);push(0);push(0);push(style>>>16);push(style);
  push(0);push(0);push(40);push(30);if(parent)mempush(parent);else push(0);
  push(0);mempush(0);push(0);push(0);api(41);save(o);
 }
 function pause(phase){store(0x7e,phase);emit(0x83,0x3e,0x7c,0,phase,0x75,0xf9);}
 function destroy(o){
  const at=0x200+frames.length*16;frames.push(at);
  emit(0x8b,0xc4);save(at+2);
  emit(0xbb,0x5a,0x5a,0xbe,0x6b,0x6b,0xbf,0x7c,0x7c,0xbd,0x4d,0x4d);
  mempush(o);api(53);save(at);emit(0x8b,0xc4);save(at+4);
  for(const [op,r]of [[0x1e,6],[0x36,8],[0x3e,10],[0x2e,12]]){emit(0x89,op);word(at+r);}
 }
 create(4,0x10000000,0);create(6,0x90000000,4);create(8,0x50000000,4);
 create(10,0x10000000,0);create(12,0x90000000,10);pause(1);
 destroy(4);pause(2);create(14,0x10000000,0);destroy(6);
 create(16,0x80000000,14);pause(3);
 for(const o of [16,14,12,10])destroy(o);
 store(0x7e,0x600d);emit(0xeb,0xfe);
 const proc=c.length;emit(0xb8,1,0,0x33,0xd2,0xca,10,0);
 refs.forEach(at=>{c[at]=proc&255;c[at+1]=proc>>>8;});assert(c.length<0x1000);
 b.set(c,0x200);b.writeUInt16LE(relocs.length,0x1200);
 relocs.forEach((r,i)=>{const p=0x1202+i*8;b[p]=3;b[p+1]=1;
  b.writeUInt16LE(r.at,p+2);b.writeUInt16LE(1,p+4);b.writeUInt16LE(r.ordinal,p+6);});
 b.write('PopupLifetimeBridge\0',0x1800+0xc0,'ascii');return {b,frames};
}
async function run(){
 const file=process.argv.find(a=>a.endsWith('.wasm'))||process.env.WINE_TEST_WASM;
 const bytes=file?fs.readFileSync(file):require('./compile-src').compileSrcWasm();
 const {exports:e,memory,renderer}=await bootRenderHarness({fonts:'none',prebuiltModule:new WebAssembly.Module(bytes)});
 const {b,frames}=image();new Uint8Array(memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length));
 const data=e.win16_seg_base_of(3),get=o=>e.guest_read8(data+o)|(e.guest_read8(data+o+1)<<8);
 const set=(o,v)=>{e.guest_write8(data+o,v&255);e.guest_write8(data+o+1,v>>>8);};
 const until=p=>{for(let i=0;i<100&&get(0x7e)!==p;i++){e.clear_yield();e.run(500);}assert.equal(get(0x7e),p,'finite NE phase');};
 const states=new Uint8Array(memory.buffer,BASE.SHOW_STATE_TABLE,256);
 const slots=()=>Array.from({length:256},(_,i)=>e.wnd_lookup_slot(i));
 const cases=[];const check=(name,fn)=>{try{fn();cases.push({name,pass:true});console.log('PASS '+name);}
 catch(error){cases.push({name,pass:false,error:error.stack});console.error('FAIL '+name+' '+error.stack);}};
 until(1);const initial=slots(),owner=initial[0],popup=initial[1],other=initial[4];
 assert(owner&&popup&&other);assert.equal(Object.keys(renderer.windows).length,5);
 const lower=states[1]&7,otherLower=states[4]&7;
 states[1]|=8;states[4]|=8;set(0x7c,1);until(2);
 check('actual USER.53 owner retirement clears surviving popup history only',()=>{
  assert.equal(e.wnd_lookup_live(owner),0);assert.equal(e.wnd_lookup_live(popup),1);
  assert.equal(states[1]&8,0);assert.equal(states[1]&7,lower);
  assert.equal(states[4]&8,8);assert.equal(states[4]&7,otherLower);
 });
 set(0x7c,2);until(3);
 check('actual NE slot reuse clears replacement popup history',()=>{
  assert.notEqual(e.wnd_lookup_slot(0),owner);assert.notEqual(e.wnd_lookup_slot(1),popup);
  assert(e.wnd_lookup_slot(1));assert.equal(states[1]&8,0);assert.equal(states[4]&8,8);
 });
 set(0x7c,3);until(0x600d);
 check('far Pascal BOOL, cleanup and nonvolatiles',()=>{
  for(const at of frames){assert.equal(get(at),1);assert.equal(get(at+2),get(at+4));
   assert.deepEqual([6,8,10,12].map(i=>get(at+i)),[0x5a5a,0x6b6b,0x7c7c,0x4d4d]);}
 });
 assert.equal(Object.keys(renderer.windows).length,0);assert.equal(slots().filter(Boolean).length,0);
 assert.equal(e.get_main_hwnd(),0);assert.equal(e.get_sync_msg_depth(),0);
 const summary={cases,passed:cases.filter(c=>c.pass).length,failed:cases.filter(c=>!c.pass).length,cleanup:true};
 console.log(JSON.stringify(summary,null,2));assert.equal(summary.failed,0);
}
if(require.main===module)run().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
module.exports={run};
