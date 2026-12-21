'use strict';
// Public KERNEL imports in authored x86/NE, using the production module.
// A local heap inside a pooled GlobalAlloc block must acquire backing when
// it grows. Raising the descriptor limit alone exposes the neighboring block.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { bootRenderHarness } = require('./render-helper');
const { neLifecycleImage } = require('./helpers/ne-lifecycle-image');
function image(initEnd = 0x4c0) {
  const b = Buffer.alloc(0xa00); neLifecycleImage({dependencies:['KERNEL']}).copy(b);
  const n=0x80,w=(p,v)=>b.writeUInt16LE(v&65535,p);
  w(n+12,1);w(n+14,2);w(n+16,0);w(n+18,0x100);w(n+20,0);w(n+22,1);w(n+24,0xf000);w(n+26,2);
  w(n+0x42,0x400);w(n+0x44,0x100);w(n+0x46,0x400);w(n+0x48,0x80);w(n+0x4a,0x100);w(n+0x4e,0x10000);
  b.fill(0,0x200);const c=[],fix=[];const emit=(...v)=>c.push(...v),word=v=>emit(v&255,v>>>8&255);
  const push=v=>{emit(0x68);word(v);};
  const api=ord=>{emit(0x9a);fix.push([c.length,ord]);word(0xffff);word(0);};
  const store=(off)=>{emit(0xa3);word(off);};
  const alloc=size=>{push(0x40);push(0);push(size);api(15);};
  emit(0xb9);word(600);const loop=c.length;emit(0x51);alloc(0x20);emit(0x59,0xe2,(loop-(c.length+3))&255);
  alloc(0x4c0);store(0x40);alloc(0x300);store(0x42);
  // Fill the neighbor before growth; LocalAlloc must leave every byte alone.
  emit(0x8e,0xc0,0x31,0xff,0xb9);word(0x180);emit(0xb8);word(0xa55a);emit(0xf3,0xab);
  emit(0xff,0x36);word(0x40);push(0x80);push(initEnd);api(4);
  emit(0x8c,0xde,0x8e,0x1e);word(0x40);emit(0x1e,0x07); // SI=task DS, DS=ES=heap
  push(0x42);push(0x700);api(5);emit(0x36);store(0x44);
  // Both DS and ES caches must follow a backing move.
  emit(0x89,0xc3,0xc7,0x87);word(0x600);word(0xbeef);
  emit(0x26,0xc7,0x87);word(0x602);word(0xcafe);
  // Grow again through LocalReAlloc while the same local handle remains live.
  emit(0x50);push(0x1800);push(2);api(6);emit(0x36);store(0x46);
  emit(0x50);api(8);emit(0x36);store(0x48);
  emit(0x8e,0xde,0xc7,0x06);word(0xf0);word(0x600d);emit(0xeb,0xfe);
  b.set(c,0x200);w(0x600,fix.length);fix.forEach(([off,ord],i)=>{const p=0x602+i*8;b[p]=3;b[p+1]=1;w(p+2,off);w(p+4,1);w(p+6,ord);});return b;
}
async function check(module,initEnd){
  const {exports:e,memory}=await bootRenderHarness({prebuiltModule:module,fonts:'none'});
  const b=image(initEnd);new Uint8Array(memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length));
  const task=e.win16_seg_base(e.get_sreg_ds()>>>3);const get=(base,off)=>e.guest_read8(base+off)|(e.guest_read8(base+off+1)<<8);
  for(let i=0;i<1000&&get(task,0xf0)!==0x600d;i++){e.clear_yield();e.run(1000);}
  assert.equal(get(task,0xf0),0x600d,'all public calls returned with intact stack');
  const heap=get(task,0x40),neighbor=get(task,0x42),h=get(task,0x44),base=e.win16_seg_base(heap>>>3),next=e.win16_seg_base(neighbor>>>3);
  assert(heap&&neighbor&&h,'allocations succeed');
  for(let i=0;i<0x300;i+=2)assert.equal(get(next,i),0xa55a,'growing local heap preserves adjacent global allocation at '+i.toString(16));
  assert.equal(get(base,h+0x600),0xbeef,'DS cache writes into grown heap');assert.equal(get(base,h+0x602),0xcafe,'ES cache writes into grown heap');
  assert.equal(get(task,0x46),h,'LocalReAlloc keeps the local handle across another backing move');
  assert.equal(get(base,get(task,0x48)+0x5fe),0xbeef,'existing data survives reentry and another backing move');
  assert(base+e.win16_seg_limit(heap>>>3)<=next||next+e.win16_seg_limit(neighbor>>>3)<=base,'live backing ranges do not overlap');
  console.log('PASS public NE pooled local heap growth: neighbor preserved, selector stable, DS/ES and Pascal stack intact');
}
async function main(){const module=new WebAssembly.Module(fs.readFileSync(process.env.WINE_TEST_WASM||'build/wine-assembly.wasm'));for(const end of [0x4c0,0x800])await check(module,end);}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});module.exports={main};
