'use strict';
// Authored NE exercises real imported KEYBOARD calls, not internal handlers.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { modalImage } = require('./helpers/ne-modal-destroy-image');
const { bootRenderHarness } = require('./render-helper');
function image(unknown = false) {
  const { b } = modalImage(); b.fill(0, 0x200);
  b[0x130] = 8; b.write('KEYBOARD', 0x131); // module 1
  b.writeUInt16LE(9,0x112); b[0x139]=6; b.write('KERNEL',0x13a); // module 2
  const c = [], rel = [], cases = [];
  const emit = (...v) => c.push(...v), word = v => emit(v & 255, v >>> 8 & 255);
  const push = v => { emit(0x68); word(v); };
  const mov = (r,v) => { emit(0xb8+r); word(v); };
  const store = (r,o) => { emit(0x89,6 | r << 3); word(o); };
  const api = (ord,mod=1) => { emit(0x9a); rel.push([c.length,ord,mod]); word(0xffff); word(0); };
  store(4,0x20); emit(0x8c,0xd8); store(0,0x22); emit(0x8c,0xd0); store(0,0x24);
  const record = q => {
    const o = 0x500 + cases.length*32; cases.push({...q,o});
    for (const [r,d] of [[0,0],[3,2],[1,4],[2,6],[4,8],[5,10],[6,12],[7,14]]) store(r,o+d);
    emit(0x9c,0x58); store(0,o+16);
    for (const [op,d] of [[0xd8,18],[0xc0,20],[0xd0,22],[0xc8,24]]) { emit(0x8c,op); store(0,o+d); }
  };
  const seed = () => { for(const [r,v] of [[0,0xa55a],[3,0x1357],[1,0x2468],[2,0x3579],[5,0x468a],[6,0x579b],[7,0x68ac]])mov(r,v); emit(0x1e,0x07,0x31,0xc0,0xf9); mov(0,0xa55a); }; // ZF/PF/CF set
  if (unknown) { seed(); api(134); emit(0xc7,6,0xf0,0,0x0d,0x60,0xeb,0xfe); }
  else {
    for (const [ord,src,dst,count,expected] of [
      [135,0xe00,0x300,7,[0x41,0,0xc7,0xfc,0xe9,0xa3,0x3f]],
      [135,0xe10,0x320,3,[0x61,0x62,0x63]],
      [135,0xe20,0x340,1,[0xe9]],
      [5,0xe00,0x360,null,[0x41,0]],
      [6,0xe30,0x380,null,[0x82,0x81,0]],
    ]) {
      seed(); emit(0x0e); push(src); emit(0x1e); push(dst); if(count!==null)push(count); api(ord);
      record({ord,dst,expected});
    }
    // In-place high bytes and NUL, with one byte beyond the count untouched.
    for(const [i,v] of [0x82,0,0x9a,0xff,0x80].entries()){emit(0xc6,6);word(0x3a0+i);emit(v);}
    seed(); emit(0x1e);push(0x3a0);emit(0x1e);push(0x3a0);push(4);api(135);
    record({ord:135,dst:0x3a0,expected:[0xe9,0,0xdc,0xa0],after:0x80});
    // Two genuine 64KB global segments. Zero WORD means 65536, not no-op.
    for(const off of [0x30,0x32]){push(0);push(1);push(0);api(15,2);store(0,off);}
    emit(0xa1,0x30,0,0x8e,0xc0,0x31,0xff);mov(1,0xffff);mov(0,0x8282);emit(0xfc,0xf3,0xaa,0xaa);
    emit(0x26,0xc6,6,1,0,0); // embedded NUL
    emit(0xa1,0x32,0,0x8e,0xc0,0x31,0xff);mov(1,0xffff);mov(0,0xcccc);emit(0xf3,0xaa,0xaa);
    seed();emit(0xff,0x36,0x30,0);push(0);emit(0xff,0x36,0x32,0);push(0);push(0);api(135);record({ord:135,full:true});
    emit(0xc7,6,0xf0,0,0x0d,0x60,0xeb,0xfe);
  }
  assert(c.length<0xe00);b.set(c,0x200);b.writeUInt16LE(rel.length,0x1200);
  for(const [i,[at,ord,mod]] of rel.entries()){const p=0x1202+i*8;b[p]=3;b[p+1]=1;b.writeUInt16LE(at,p+2);b.writeUInt16LE(mod,p+4);b.writeUInt16LE(ord,p+6);}
  b.set([0x41,0,0x80,0x81,0x82,0x9c,0xb3,0x9a],0x1000);
  b.set([0x61,0x62,0x63,0x82],0x1010);b.set([0x82,0x80],0x1020);b.set([0x82,0x81,0,0x9c],0x1030);
  b.fill(0xcc,0x1aff,0x1c00);
  return {b,cases};
}
async function main(wasm = fs.readFileSync(process.env.WINE_TEST_WASM||'build/wine-assembly.wasm')){
 const mod=await WebAssembly.compile(wasm);
 for(const unknown of [false,true]){
  const {exports:e,memory}=await bootRenderHarness({prebuiltModule:mod,fonts:'none'});
  const p=image(unknown);new Uint8Array(memory.buffer).set(p.b,e.get_staging());assert(e.load_ne(p.b.length));
  const base=e.win16_seg_base_of(3),get=o=>e.guest_read8(base+o)|e.guest_read8(base+o+1)<<8;
  let trapped=false;try{for(let i=0;i<100&&get(0xf0)!==0x600d;i++){e.clear_yield();e.run(10000);}}catch(err){if(!(err instanceof WebAssembly.RuntimeError))throw err;trapped=true;if(!unknown)console.error('NE trap', {eip:e.get_eip(),results:p.cases.map(q=>({ord:q.ord,ax:get(q.o),sp:get(q.o+8)}))});}
  if(unknown){assert(trapped,'KEYBOARD.134 remains fail-fast');assert.notEqual(get(0xf0),0x600d);continue;}
  assert(!trapped,'KEYBOARD.135 must return to the real NE caller');assert.equal(get(0xf0),0x600d,'authored continuation');
  for(const q of p.cases){
   if(!q.full){assert.deepEqual(q.expected.map((_,i)=>e.guest_read8(base+q.dst+i)),q.expected,'ordinal '+q.ord+' bounded bytes');assert.equal(e.guest_read8(base+q.dst+q.expected.length),q.after??0xcc,'no terminator or extra write');assert.equal(e.guest_read8(base+q.dst-1),0xcc,'leading guard');}
   for(const [d,v] of [[2,0x1357],[4,0x2468],[6,0x3579],[8,get(0x20)],[10,0x468a],[12,0x579b],[14,0x68ac],[18,get(0x22)],[20,get(0x22)],[22,get(0x24)],[24,e.get_sreg_cs()]])assert.equal(get(q.o+d),v,'register/selector/Pascal SP '+d);
   assert.equal(get(q.o+16)&0xcd5,0x45,'arithmetic flags and DF preserved');
   if(q.ord!==135)assert.equal(get(q.o),q.ord===6?1:0,'existing string conversion result unchanged');
  }
  const src=e.win16_far_to_guest(get(0x30),0),dst=e.win16_far_to_guest(get(0x32),0);
  assert(src&&dst&&src!==dst,'distinct actual global segments');
  for(let i=0;i<65536;i++){assert.equal(e.guest_read8(src+i),i===1?0:0x82,'source preserved');assert.equal(e.guest_read8(dst+i),i===1?0:0xe9,'zero count translates full 64KB including tail');}
 }
 console.log('PASS public NE KEYBOARD.135 ASCII/high bytes/default mapping/NUL/exact count/in-place/64KB zero count; distinct selectors, flags, registers, Pascal SP; .5/.6 unchanged and .134 fail-fast');
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={image,main};
