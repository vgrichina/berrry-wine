'use strict';
// Public Win16 imported far call; authored fixture, no game assets required.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { modalImage } = require('./helpers/ne-modal-destroy-image');
const { bootRenderHarness } = require('./render-helper');
function image() {
  const { b } = modalImage(); b.fill(0, 0x200);
  b.writeUInt16LE(1, 0x80 + 0x1e);
  b[0x130] = 8; b.write('TOOLHELP', 0x131);
  const c = [], emit = (...v) => c.push(...v), word = v => emit(v & 255, v >>> 8 & 255);
  const snap = off => { for (let r = 0; r < 8; r++) { emit(0x66, 0x89, 0x06 | r << 3); word(off + r * 4); } };
  for (const [r,v] of [[0,0x11223344],[2,0x55667788],[3,0x12345678],[5,0x23456789],[6,0x3456789a],[7,0x456789ab]]) {
    emit(0x66,0xb8+r); word(v); word(v >>> 16);
  }
  snap(0x100); emit(0x1e,0x68); word(0x300);
  emit(0x9a); const relocation = c.length; word(0xffff); word(0);
  snap(0x140); emit(0xc7,0x06); word(0xf0); word(0x600d); emit(0xeb,0xfe);
  b.set(c,0x200); b.writeUInt16LE(1,0x1200);
  b.set([3,1,relocation & 255,relocation >>> 8,1,0,80,0],0x1202);
  return b;
}
async function main() {
  const bytes = fs.readFileSync(process.env.WINE_TEST_WASM || 'build/wine-assembly.wasm');
  let now = 0, calls = 0;
  const { exports:e, memory } = await bootRenderHarness({prebuiltModule:new WebAssembly.Module(bytes),
    extraHostOverrides:{get_ticks:()=>{calls++;return now|0;}}});
  const fixture=image();new Uint8Array(memory.buffer).set(fixture,e.get_staging());assert(e.load_ne(fixture.length));
  const code=e.win16_seg_base_of(1), data=e.win16_seg_base_of(3), sp=e.get_esp(), cs=e.win16_sreg(1), ds=e.win16_sreg(3);
  const put=(p,b)=>b.forEach((v,i)=>e.guest_write8(p+i,v));
  const get=(p,n)=>Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8(p+i)));
  for(const size of [12,16,0,4,11]) for(const tick of [0,0x12345678,0xffffffff]) {
    now=tick; calls=0; put(data+0x2fc,Buffer.alloc(24,0xa5));
    const sz=Buffer.alloc(4);sz.writeUInt32LE(size);put(data+0x300,sz);const before=get(data+0x2fc,24);
    put(data+0xf0,Buffer.alloc(2));e.win16_set_sreg(1,cs);e.win16_set_sreg(3,ds);e.set_eip(code);e.set_esp(sp);e.clear_yield();
    for(let i=0;i<5 && get(data+0xf0,2).readUInt16LE()!==0x600d;i++)e.run(1000);
    assert.equal(get(data+0xf0,2).readUInt16LE(),0x600d,'TimerCount returns to caller');
    const pre=get(data+0x100,32), post=get(data+0x140,32), expected=Buffer.from(before);
    if(size>=12){expected.writeUInt32LE(tick,8);expected.writeUInt32LE(tick,12);}
    assert.deepEqual(get(data+0x2fc,24),expected,'only elapsed fields change; size and guards survive');
    assert.equal(post.readUInt32LE(0),size>=12?1:0,'BOOL result');assert.equal(post.readUInt32LE(8),0,'DX cleared');
    for(const r of [1,3,4,5,6,7])assert.equal(post.readUInt32LE(r*4),pre.readUInt32LE(r*4),'preserved register '+r);
    assert.equal(calls,size>=12?1:0,'one coherent clock sample on success');
  }
  console.log('PASS 15 public TOOLHELP.80 calls: clock values/wrap, structure sizes, guards and Pascal register/stack ABI');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
