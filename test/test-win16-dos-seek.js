'use strict';
// Public DOS3Call ABI exercised by authored NE instructions and real host files.
const fs=require('fs'),assert=require('assert/strict');
const {modalImage}=require('./helpers/ne-modal-destroy-image');
const {bootRenderHarness}=require('./render-helper');
function image(){
 const {b}=modalImage();b.fill(0,0x200);const code=[],rel=[],cases=[];
 const emit=(...x)=>code.push(...x),word=x=>emit(x&255,x>>>8&255);
 const mov=(reg,x)=>{emit(0xb8+reg);word(x);};
 const store=(reg,off)=>{emit(0x89,0x06|(reg<<3));word(off);};
 const api=ord=>{emit(0x9a);rel.push([code.length,ord]);word(0xffff);word(0);};
 // Store initial stack and selectors before any public calls.
 store(4,0x30);emit(0x8c,0xd8);store(0,0x32);emit(0x8c,0xd0);store(0,0x34);
 for(const [path,slot] of [[0x100,0x20],[0x140,0x22]]){
  mov(0,0x3d00);mov(2,path);api(102);store(0,slot);
 }
 const seek=(label,handle,offset,origin,expected)=>{
  const at=0x400+cases.length*32;cases.push({label,handle,offset,origin,expected,at});
  if(typeof handle==='string'){emit(0x8b,0x1e);word(handle==='a'?0x20:0x22);}else mov(3,handle);
  mov(0,0x4200|origin);mov(1,offset>>>16);mov(2,offset);mov(5,0x5a5a);mov(6,0x6b6b);mov(7,0x7c7c);
  emit(0xf9);api(102); // Set CF first: successful calls must clear it.
  for(const [reg,delta] of [[0,0],[2,2],[3,6],[1,8],[4,10],[5,12],[6,14],[7,16]])store(reg,at+delta);
  emit(0x9c,0x58);store(0,at+4);emit(0x8c,0xd8);store(0,at+18);emit(0x8c,0xd0);store(0,at+20);
 };
 seek('absolute valid','a',17,0,17);
 seek('relative negative','a',-3,1,14);
 seek('from end','b',-2,2,94);
 seek('high word position','a',65538,0,65538);
 seek('beyond EOF','a',1000,0,1000);
 for(const h of [7,255,256,257,0x72f8,0xfffe,0xffff])seek('invalid '+h,h,0x20002,2,{error:6});
 seek('A cursor preserved','a',0,1,1000);seek('B cursor preserved','b',0,1,94);
 // Retire A by genuine close; its small handle must subsequently fail seek.
 emit(0xff,0x36,0x20,0);api(81);
 seek('stale handle','a',5,0,{error:6});
 seek('B independent after close','b',0,1,94);
 emit(0xc7,6,0xf0,0,0x0d,0x60,0xeb,0xfe);
 assert(code.length<0x1000);b.set(code,0x200);b.write('C:\\seek-a.bin\0',0x1900);b.write('C:\\seek-b.bin\0',0x1940);
 b.writeUInt16LE(rel.length,0x1200);for(const [i,[at,ord]] of rel.entries()){const p=0x1202+i*8;b[p]=3;b[p+1]=1;b.writeUInt16LE(at,p+2);b.writeUInt16LE(2,p+4);b.writeUInt16LE(ord,p+6);}
 return {b,cases};
}
(async()=>{
 const mod=await WebAssembly.compile(fs.readFileSync(process.env.WINE_TEST_WASM||__dirname+'/../build/wine-assembly.wasm'));
 const diagnostics=[];
 const {exports:e,memory,hostCtx:{vfs}}=await bootRenderHarness({prebuiltModule:mod,fonts:'none',extraHostOverrides:{log_i32:v=>diagnostics.push(v>>>0)}});
 for(const [name,n] of [['a',64],['b',96]])vfs.files.set('c:\\seek-'+name+'.bin',{data:new Uint8Array(n).fill(n),attrs:32});
 const p=image();new Uint8Array(memory.buffer).set(p.b,e.get_staging());e.load_ne(p.b.length);
 const base=e.win16_seg_base_of(3),get=off=>e.guest_read8(base+off)|(e.guest_read8(base+off+1)<<8);
 for(let i=0;i<100&&get(0xf0)!==0x600d;i++){e.clear_yield();try{e.run(1000);}catch(error){console.error('Public seek trap',JSON.stringify({diagnostics,cases:p.cases.map(q=>({label:q.label,AX:get(q.at),CF:get(q.at+4)&1,SP:get(q.at+10)}))}));throw error;}}
 assert.equal(get(0xf0),0x600d,'authored continuation reached');
 assert.equal(get(0x20),5);assert.equal(get(0x22),6);
 for(const q of p.cases){const at=q.at,err=q.expected.error;
  assert.equal(get(at+4)&1,err?1:0,q.label+' CF');
  assert.equal(get(at),err||q.expected&65535,q.label+' AX');
  assert.equal(get(at+2),err?q.offset&65535:q.expected>>>16,q.label+' DX preserved on failure / high position');
  assert.equal(get(at+6),typeof q.handle==='string'?get(q.handle==='a'?0x20:0x22):q.handle,q.label+' BX');
  assert.equal(get(at+8),q.offset>>>16&65535,q.label+' CX');
  assert.equal(get(at+10),get(0x30),q.label+' SP');
  for(const [delta,want] of [[12,0x5a5a],[14,0x6b6b],[16,0x7c7c],[18,get(0x32)],[20,get(0x34)]])assert.equal(get(at+delta),want,q.label+' nonvolatile/selector '+delta);
 }
 assert.deepEqual([...vfs.handles.values()].map(h=>({pos:h.pos,closed:!!h.closed})),[{pos:1000,closed:true},{pos:94,closed:false}]);
 assert.equal(vfs.files.get('c:\\seek-a.bin').data.length,64);assert.equal(vfs.files.get('c:\\seek-b.bin').data.length,96);
 console.log('PASS public NE KERNEL.102 DOS seek',p.cases.length,'valid/invalid/stale/boundary handles; CF/AX/DX, cursor preservation, independent handles, Pascal SP and nonvolatile registers/DS/SS');
})().catch(err=>{console.error(err);process.exitCode=1;});
