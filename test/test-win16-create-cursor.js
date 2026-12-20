'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {neLifecycleImage}=require('./helpers/ne-lifecycle-image');
const {createHostImports}=require('../lib/host-imports');
function image(){
 const b=Buffer.alloc(0x900),n=0x80,w=(p,v)=>b.writeUInt16LE(v&65535,p);neLifecycleImage({dependencies:['USER']}).copy(b);
 w(n+12,1);w(n+14,2);w(n+16,0);w(n+18,0x100);w(n+20,0);w(n+22,1);w(n+24,0xf000);w(n+26,2);
 w(n+0x42,0x200);w(n+0x44,0x100);w(n+0x46,0x200);w(n+0x48,0x60);w(n+0x4a,0x300);w(n+0x4e,0);
 b.fill(0,0x200);const c=[],fix=[],emit=(...x)=>c.push(...x),word=v=>emit(v&255,v>>>8&255),push=v=>{emit(0x68);word(v);};
 const api=ord=>{emit(0x9a);fix.push([c.length,ord]);word(0xffff);word(0);},save=o=>{emit(0xa3);word(o);},load=o=>{emit(0xff,0x36);word(o);};
 emit(0x89,0x26);word(0x20);api(247);save(0x32);
 emit(0x1e);for(const v of [1,1,8,2])push(v);emit(0x1e);push(0x100);emit(0x1e);push(0x110);api(406);save(0x22);
 // The caller can reuse both planes immediately after CreateCursor returns.
 emit(0xc7,0x06);word(0x100);word(0);emit(0xc7,0x06);word(0x110);word(0);
 load(0x22);api(69);save(0x24);api(247);save(0x26);
 push(0);api(69);save(0x34);load(0x22);api(458);save(0x28);api(247);save(0x2a);
 // Another creation after release exercises allocation and ABI reentry.
 emit(0x1e);for(const v of [0,0,8,2])push(v);emit(0x1e);push(0x100);emit(0x1e);push(0x110);api(406);save(0x2c);
 load(0x2c);api(458);save(0x2e);emit(0x89,0x26);word(0x30);emit(0xc7,6);word(0xf0);word(0x600d);emit(0xeb,0xfe);
 b.set(c,0x200);w(0x400,fix.length);fix.forEach(([off,ord],i)=>{const p=0x402+i*8;b[p]=3;b[p+1]=1;w(p+2,off);w(p+4,1);w(p+6,ord);});b[0x700]=0x80;b[0x710]=0x40;return b;
}
async function main(){
 const module=await WebAssembly.compile(fs.readFileSync(process.env.WINE_TEST_WASM||'build/wine-assembly.wasm')),memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
 const ctx={getMemory:()=>memory.buffer},imports=createHostImports(ctx);imports.host.memory=memory;const pixels=[];const real=imports.host.set_cursor_image;
 imports.host.set_cursor_image=(...a)=>{if(a[5])pixels.push({args:a.slice(0,5),bytes:Buffer.from(new Uint8Array(memory.buffer,a[5],a[1]*a[2]*4))});return real(...a);};
 const e=(await WebAssembly.instantiate(module,imports)).exports;ctx.exports=e;const b=image();new Uint8Array(memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length));
 const data=e.win16_seg_base(e.get_sreg_ds()>>>3),get=o=>e.guest_read8(data+o)|(e.guest_read8(data+o+1)<<8),ds=e.get_sreg_ds(),ss=e.get_sreg_ss();
 for(let i=0;i<30&&get(0xf0)!==0x600d;i++)e.run(1000);
 assert.equal(get(0xf0),0x600d);assert(get(0x22)&&get(0x2c));assert.equal(get(0x26),get(0x22));assert.equal(get(0x24),get(0x32));assert.equal(get(0x34),get(0x22));assert.equal(get(0x28),1);assert.equal(get(0x2a),0);assert.equal(get(0x2e),1);assert.equal(get(0x30),get(0x20));assert.equal(e.get_sreg_ds(),ds);assert.equal(e.get_sreg_ss(),ss);
 assert(pixels.length);assert.deepEqual(pixels[0].args.slice(1),[8,2,1,1]);assert(pixels[0].bytes.some((v,i)=>i%4===3&&v===0));assert(pixels[0].bytes.some((v,i)=>i%4===3&&v===255));assert(pixels[0].bytes.some((v,i)=>i%4!==3&&v===255),'XOR source was copied before caller overwrote it');
 console.log('PASS USER406 native far-Pascal CreateCursor: copied planes/hotspot, real publication, destroy/recreate and stack/DS/SS');
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});module.exports={main};
