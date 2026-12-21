'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {modalImage}=require('./helpers/ne-modal-destroy-image');
const {bootRenderHarness}=require('./render-helper');
function image(){
 const {b}=modalImage();b.fill(0,0x200,0x1800);const n=0x80;
 b.writeUInt16LE(3,n+0x1e);b.writeUInt16LE(12,n+0x94);b[n+0xbc]=3;b.write('GDI',n+0xbd);
 const c=[],rr=[],emit=(...v)=>c.push(...v),word=v=>emit(v&255,v>>>8&255),push=v=>{emit(0x68);word(v);};
 const api=o=>{emit(0x9a);rr.push([c.length,o]);word(65535);word(0);};
 const save=o=>{emit(0xa3);word(o);},arg=o=>{emit(0xff,0x36);word(o);};
 const set=(o,v)=>{emit(0xc7,6);word(o);word(v);};
 const query=(o,hdc=0)=>{set(o-2,0xcafe);set(o,0xaaaa);set(o+2,0xbbbb);set(o+4,0xbeef);hdc?push(hdc):arg(0);emit(0x1e);push(o);api(470);save(o+6);};
 emit(0xbb,0x5a,0x5a,0xbe,0x6b,0x6b,0xbf,0x7c,0x7c,0x8b,0xc4);save(0x20);
 push(0);api(52);save(0);query(0x40);
 arg(0);push(-123);push(234);api(20);query(0x50);
 arg(0);push(321);push(-456);push(0);push(0);api(483);query(0x60);
 query(0x70,0xffff);arg(0);push(0);push(0);api(470);save(0x80);
 arg(0);api(78);save(0x82);emit(0x89,0x16,0x84,0);
 arg(0);api(68);arg(0);emit(0x1e);push(0x90);api(470);save(0x86);
 emit(0x8b,0xc4);save(0x22);emit(0x89,0x1e,0x24,0,0x89,0x36,0x26,0,0x89,0x3e,0x28,0);set(0xf0,0x600d);emit(0xeb,0xfe);
 b.set(c,0x200);b.writeUInt16LE(rr.length,0x1200);rr.forEach(([at,o],i)=>{const p=0x1202+i*8;b[p]=3;b[p+1]=1;b.writeUInt16LE(at,p+2);b.writeUInt16LE(3,p+4);b.writeUInt16LE(o,p+6);});return b;
}
(async()=>{
 const {exports:e,memory}=await bootRenderHarness({fonts:'none',prebuiltModule:new WebAssembly.Module(fs.readFileSync(process.argv[2]||'build/wine-assembly.wasm'))});
 const b=image();new Uint8Array(memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length)>0);e.set_api_log(0);
 const base=e.win16_seg_base_of(3),get=o=>e.guest_read8(base+o)|(e.guest_read8(base+o+1)<<8);
 for(let i=0;i<20&&get(0xf0)!==0x600d;i++){e.clear_yield();e.run(1000);}assert.equal(get(0xf0),0x600d);
 for(const [o,x,y]of [[0x40,0,0],[0x50,-123,234],[0x60,321,-456]]){
  assert.equal(get(o),x&65535);assert.equal(get(o+2),y&65535);assert.equal(get(o+6),1);assert.equal(get(o-2),0xcafe);assert.equal(get(o+4),0xbeef,'POINT16 writes exactly four bytes');
 }
 assert.deepEqual([get(0x70),get(0x72),get(0x76)],[0xaaaa,0xbbbb,0],'invalid DC preserves output');
 assert.equal(get(0x80),0,'null point fails');assert.equal(get(0x86),0,'deleted DC fails');
 assert.deepEqual([get(0x82),get(0x84)],[321,(-456)&65535],'query does not move pen; packed neighbor');
 assert.equal(get(0x20),get(0x22),'Pascal cleanup');assert.deepEqual([get(0x24),get(0x26),get(0x28)],[0x5a5a,0x6b6b,0x7c7c]);
 console.log('PASS public NE GDI.470 logical POINT16, MoveTo/MoveToEx, canaries, failures, packed neighbor and ABI');
})().catch(err=>{console.error(err);process.exitCode=1;});
