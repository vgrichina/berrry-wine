'use strict';
// Authored NE, real KERNEL/GDI imports, production module only. No game bytes.
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const {modalImage}=require('./helpers/ne-modal-destroy-image');
const {bootRenderHarness}=require('./render-helper');
function image(){
 const {b}=modalImage();b.fill(0,0x200,0x1800);const n=0x80;
 b.writeUInt16LE(3,n+0x1e);b.writeUInt16LE(12,n+0x94);b[n+0xbc]=3;b.write('GDI',n+0xbd);
 const c=[],relocs=[],emit=(...v)=>c.push(...v),word=v=>emit(v&255,v>>>8&255),push=v=>{emit(0x68);word(v);};
 const api=(ordinal,module=3)=>{emit(0x9a);relocs.push({at:c.length,ordinal,module});word(0xffff);word(0);};
 const save=o=>{emit(0xa3);word(o);},load=o=>{emit(0xa1);word(o);},arg=o=>{emit(0xff,0x36);word(o);};
 const esword=(o,v)=>{emit(0x26,0xc7,0x06);word(o);word(v);};
 const alloc=(bytes=96)=>{push(0);push(bytes>>>16);push(bytes);api(15,2);};
 const wmf=[1,9,0x300,19,0,0,7,0,0,7,0,0x041f,0x1234,0,9,7,3,0,0];
 const fill=()=>{emit(0x8e,0xc0);wmf.forEach((v,i)=>esword(i*2,v));esword(94,0xfeed);};
 // Every API must leave these nonvolatile values and initial SP intact.
 emit(0xbb,0x5a,0x5a,0xbe,0x6b,0x6b,0xbf,0x7c,0x7c,0x8b,0xc4);save(0x20);
 alloc();save(0);fill();arg(0);api(160);save(2);
 // Successful transfer retires the caller's block; its arena storage is reusable.
 alloc();save(4);emit(0x8e,0xc0);esword(0,0);esword(24,0xbeef);
 push(0);api(52);save(6);arg(6);push(32);push(32);api(51);save(8);
 arg(6);arg(8);api(45);save(10);arg(6);arg(2);api(123);save(12);
 arg(6);push(7);push(9);api(83);save(14);emit(0x89,0x16,16,0);
 arg(2);api(127);save(18);arg(2);api(127);save(0x12+2);
 arg(6);arg(2);api(123);save(0x16);
 // A recording DC cannot be supplied where global memory is required.
 push(0);push(0);api(125);save(0x18);emit(0x50);api(160);save(0x1a);
 arg(0x18);api(126);emit(0x50);api(127);save(0x1c);
 // Both documented WMF versions/types, plus an empty memory WMF.
 for(const [i,type,version]of [[0,1,0x100],[1,2,0x300]]){
  alloc();fill();esword(0,type);esword(4,version);emit(0x50);api(160);save(0x40+i*4);
  emit(0x50);api(127);save(0x42+i*4);
 }
 alloc();fill();esword(6,12);esword(12,3);esword(18,3);esword(22,0);emit(0x50);api(160);save(0x48);
 emit(0x50);api(127);save(0x4a);
 // A >64KB global block: one opaque META_ESCAPE record followed by EOF in
 // the next selector. Import validates transport, without executing escapes.
 alloc(65568);save(0x60);emit(0x8e,0xc0);
 [1,9,0x300,32780,0,0,32768,0,0,32768,0,0x0626,0,65526].forEach((v,i)=>esword(i*2,v));
 emit(0x05,8,0,0x8e,0xc0);esword(18,3);esword(20,0);esword(22,0);
 arg(0x60);api(160);save(0x62);emit(0x50);api(127);save(0x64);
 alloc(196608);save(0x66);emit(0x50);api(17,2);
 // Failure keeps the exact caller allocation, including trailing padding.
 const invalid=[[[0,0]],[[2,8]],[[4,0x200]],[[6,0xffff],[8,0xffff]],[[18,0]],[[18,20]],[[32,4]],[[6,18]],[[34,1]]];
 invalid.forEach((changes,i)=>{
  const o=0x80+i*8;alloc();save(o);fill();changes.forEach(([off,v])=>esword(off,v));
  arg(o);api(160);save(o+2);alloc();save(o+4);emit(0x26,0xa1,94,0);save(o+6);
  arg(o+4);api(17,2);arg(o);api(17,2);
 });
 // Too-small, discarded zero-sized, null, foreign selector, freed and interior handles.
 alloc(1);save(0xd0);emit(0x50);api(160);save(0xd2);arg(0xd0);api(17,2);
 alloc(0);save(0xd4);emit(0x50);api(160);save(0xd6);arg(0xd4);api(17,2);
 for(const [i,v]of [0,1,0xffff].entries()){push(v);api(160);save(0xd8+i*2);}
 emit(0x0e);api(160);save(0xde);
 alloc();save(0xe0);fill();arg(0xe0);api(17,2);arg(0xe0);api(160);save(0xe2);
 arg(0xe0);push(8);emit(0x58,0x5a,0x03,0xc2,0x50);api(160);save(0xe4);
 // Retire ordinary GDI objects and check their map remains coherent.
 arg(6);arg(10);api(45);arg(8);api(69);save(0xe6);arg(6);api(68);save(0xe8);
 arg(4);api(17,2);
 emit(0x8b,0xc4);save(0x22);emit(0x89,0x1e,0x24,0,0x89,0x36,0x26,0,0x89,0x3e,0x28,0);
 // Keep small caller-owned allocations live until the real global allocator
 // switches to pooled selectors; exhaustion below then exercises that path.
 const warm=c.length;alloc(32);emit(0xff,0x06,0x7a,0,0x81,0x3e,0x7a,0);word(600);
 emit(0x74,3,0xe9);word(warm-c.length-2);
 // Exhaust real GDI/map resources through public calls. NULL must preserve
 // the failed input, rather than trapping or silently handing back hMem.
 const loop=c.length;alloc();save(0x70);fill();emit(0x50);api(160);save(0x72);
 emit(0x0b,0xc0,0x75,3,0xe9);const end=c.length;word(0);
 emit(0xff,0x06,0x76,0,0x81,0x3e,0x76,0);word(5000);emit(0x74,3,0xe9);word(loop-c.length-2);
 c[end]=(c.length-end-2)&255;c[end+1]=(c.length-end-2)>>>8&255;
 alloc();save(0x74);emit(0x26,0xa1,94,0);save(0x78);arg(0x74);api(17,2);arg(0x70);api(17,2);
 emit(0xc7,6,0xf0,0,0x0d,0x60,0xeb,0xfe);
 assert(c.length<0x1000);b.set(c,0x200);b.writeUInt16LE(relocs.length,0x1200);
 relocs.forEach((r,i)=>{const p=0x1202+i*8;b[p]=3;b[p+1]=1;b.writeUInt16LE(r.at,p+2);b.writeUInt16LE(r.module,p+4);b.writeUInt16LE(r.ordinal,p+6);});return b;
}
(async()=>{
 const bytes=fs.readFileSync(process.env.WINE_TEST_WASM||'build/wine-assembly.wasm');console.log('module SHA256='+crypto.createHash('sha256').update(bytes).digest('hex'));
 const {exports:e,memory}=await bootRenderHarness({fonts:'none',prebuiltModule:new WebAssembly.Module(bytes)});
 const b=image();new Uint8Array(memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length));e.set_api_log(0);
 const base=e.win16_seg_base_of(3),get=o=>e.guest_read8(base+o)|(e.guest_read8(base+o+1)<<8);
 for(let i=0;i<100&&get(0xf0)!==0x600d;i++){e.clear_yield();e.run(1000);}
 assert.equal(get(0xf0),0x600d,'public NE completion');assert(get(2),'GDI.160 creates a real metafile');
 assert.equal(get(0),get(4),'successful transfer retires original global block for reuse');
 assert.equal(get(12),1,'owned WMF plays after original storage is overwritten');assert.deepEqual([get(14),get(16)],[0x1234,0],'recorded SetPixel payload actually renders');
 assert.equal(get(18),1,'DeleteMetaFile retires owned data');assert.equal(get(20),0,'double delete fails');assert.equal(get(22),0,'deleted handle cannot play');
 assert.equal(get(0x1a),0,'recording DC is not global memory');assert.equal(get(0x1c),1,'rejected recording DC remains owned by caller');
 for(const o of [0x40,0x44,0x48]){assert(get(o),'documented WMF form '+o);assert.equal(get(o+2),1,'documented form deletion '+o);}
 assert(get(0x62),'huge global-block import');assert.equal(get(0x64),1,'huge object deletion');
 assert(get(0x66)<=get(0x60)&&get(0x66)+24>=get(0x60)+16,'coalesced allocation reuses both transferred huge slots');
 for(let i=0;i<9;i++){const o=0x80+i*8;assert.equal(get(o+2),0,'malformed WMF '+i);assert.notEqual(get(o),get(o+4),'failed transfer keeps allocation '+i);assert.equal(get(o+6),0xfeed,'failure preserves allocation padding '+i);}
 for(const o of [0xd2,0xd6,0xd8,0xda,0xdc,0xde,0xe2,0xe4])assert.equal(get(o),0,'invalid global block '+o.toString(16));
 assert.equal(get(0xe6),1,'caller bitmap deletion');assert.equal(get(0xe8),1,'caller DC deletion');assert.equal(get(0x20),get(0x22),'Pascal frames balanced');
 assert.deepEqual([get(0x24),get(0x26),get(0x28)],[0x5a5a,0x6b6b,0x7c7c],'nonvolatile registers');
 assert(get(0x76)>=e.gdi_object_capacity()-4&&get(0x76)<5000,'bounded real resource exhaustion: '+get(0x76));assert.equal(get(0x72),0,'allocation failure returns NULL');
 assert.equal(e.gdi_object_used(),e.gdi_object_capacity(),'real GDI object table is full');
 assert((e.win16_seg_base(get(0x70)>>>3)-e.win16_seg_base(1))&0xffff,'pooled input has a subsegment base');
 assert.notEqual(get(0x70),get(0x74),'resource failure retains caller block');assert.equal(get(0x78),0xfeed,'resource failure retains caller bytes');
 console.log('PASS public NE GDI.160 WMF pixel playback, ownership transfer/reuse, malformed/bounded records, invalid handles, deletion, ABI and canaries');
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
