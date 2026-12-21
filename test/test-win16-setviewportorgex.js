'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {modalImage}=require('./helpers/ne-modal-destroy-image');
const {bootRenderHarness}=require('./render-helper');
// Original, authored NE program: public ordinal imports, no private API entry.
function image(){
 const {b}=modalImage();b.fill(0,0x200,0x1800);const n=0x80;
 b.writeUInt16LE(3,n+0x1e);b.writeUInt16LE(12,n+0x94);b[n+0xbc]=3;b.write('GDI',n+0xbd);
 const c=[],rr=[],emit=(...v)=>c.push(...v),word=v=>emit(v&255,v>>>8&255),push=v=>{emit(0x68);word(v);};
 const api=o=>{emit(0x9a);rr.push([c.length,o]);word(65535);word(0);};
 const save=o=>{emit(0xa3);word(o);},arg=o=>{emit(0xff,0x36);word(o);};
 const set=(o,v)=>{emit(0xc7,6);word(o);word(v);};
 const origin=(o,x,y,dc=0)=>{set(o-2,0xcafe);set(o,0xaaaa);set(o+2,0xbbbb);set(o+4,0xbeef);dc?push(dc):arg(0);push(x);push(y);emit(0x1e);push(o);api(480);save(o+6);};
 const query=o=>{arg(0);api(95);save(o);emit(0x89,0x16);word(o+2);};
 emit(0xbb,0x5a,0x5a,0xbe,0x6b,0x6b,0xbf,0x7c,0x7c,0x8b,0xc4);save(0x20);emit(0x8c,0xd8);save(0x2c);
 push(0);api(52);save(0);origin(0x40,-123,234);query(0x90);
 arg(0);api(30);save(2);origin(0x50,321,-456);query(0x94);
 arg(0);arg(2);api(39);query(0x98);
 arg(0);push(-32768);push(32767);push(0);push(0);api(480);save(0x80);query(0x9c);
 origin(0x60,11,22,0xffff);query(0xa0);
 arg(0);api(68);origin(0x70,33,44);
 emit(0x8b,0xc4);save(0x22);emit(0x89,0x1e,0x24,0,0x89,0x36,0x26,0,0x89,0x3e,0x28,0,0x8c,0xd8);save(0x2a);
 set(0xf0,0x600d);emit(0xeb,0xfe);
 b.set(c,0x200);b.writeUInt16LE(rr.length,0x1200);rr.forEach(([at,o],i)=>{const p=0x1202+i*8;b[p]=3;b[p+1]=1;b.writeUInt16LE(at,p+2);b.writeUInt16LE(3,p+4);b.writeUInt16LE(o,p+6);});return b;
}
(async()=>{
 const {exports:e,memory}=await bootRenderHarness({fonts:'none',prebuiltModule:new WebAssembly.Module(fs.readFileSync(process.argv[2]||'build/wine-assembly.wasm'))});
 const b=image();new Uint8Array(memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length)>0);e.set_api_log(0);
 const base=e.win16_seg_base_of(3),get=o=>e.guest_read8(base+o)|(e.guest_read8(base+o+1)<<8);
 for(let i=0;i<20&&get(0xf0)!==0x600d;i++){e.clear_yield();e.run(1000);}assert.equal(get(0xf0),0x600d);
 for(const [o,x,y]of [[0x40,0,0],[0x50,-123,234]]){
  assert.deepEqual([get(o),get(o+2),get(o+6)],[x&65535,y&65535,1]);
  assert.deepEqual([get(o-2),get(o+4)],[0xcafe,0xbeef],'POINT16 writes exactly four bytes');
 }
 for(const o of [0x60,0x70])assert.deepEqual([get(o),get(o+2),get(o+6),get(o-2),get(o+4)],[0xaaaa,0xbbbb,0,0xcafe,0xbeef],'invalid/deleted DC fails without output writes');
 assert.deepEqual([get(0x90),get(0x92),get(0x94),get(0x96)],[-123&65535,234,321,-456&65535]);
 assert.deepEqual([get(0x98),get(0x9a)],[-123&65535,234],'SaveDC/RestoreDC keeps origin');
 assert.equal(get(0x80),1,'null optional POINT succeeds');
 assert.deepEqual([get(0x9c),get(0x9e),get(0xa0),get(0xa2)],[32768,32767,32768,32767],'signed limits and invalid DC isolation');
 assert.equal(get(0x20),get(0x22),'Pascal cleanup');assert.deepEqual([get(0x24),get(0x26),get(0x28)],[0x5a5a,0x6b6b,0x7c7c]);assert.equal(get(0x2a),get(0x2c));
 console.log('PASS public NE GDI.480 previous POINT16, signed mapping, optional output, saved DC, invalid/deleted DC and ABI');
})().catch(err=>{console.error(err);process.exitCode=1;});
