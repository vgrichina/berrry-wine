'use strict';
// Whole production module, authored NE import relocation and real far Pascal call.
// WORD arguments/result and types 0..2: Windows 3.0 SDK MapVirtualKey.
// https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#mapvirtualkey
// Pascal order/cleanup: the same SDK, Windows Calling Convention.
// Reserved-type zero and unmapped extended inputs pin this emulator's supported
// layout policy; they do not claim undocumented Windows 3.x return values.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { modalImage } = require('./helpers/ne-modal-destroy-image');
const { bootRenderHarness } = require('./render-helper');
// Literal Scan 1 / explicit en-US expectations, independent of production tables.
const cases = [
  [0x5a,0,0x2c], [0x41,0,0x1e], [0x30,0,0x0b], [0x20,0,0x39],
  [0x25,0,0x4b], [0x26,0,0x48], [0x27,0,0x4d], [0x28,0,0x50],
  [0x10,0,0x2a], [0x11,0,0x1d], [0x12,0,0x38],
  [0xa0,0,0x2a], [0xa1,0,0x36], [0xa2,0,0x1d], [0xa3,0,0x1d],
  [0xa4,0,0x38], [0xa5,0,0x38], [0x70,0,0x3b], [0x7b,0,0x58],
  [0x2c,1,0x5a], [0x1e,1,0x41], [0x4b,1,0x25], [0x48,1,0x26],
  [0x4d,1,0x27], [0x50,1,0x28], [0x2a,1,0x10], [0x36,1,0x10],
  [0x1d,1,0x11], [0x38,1,0x12],
  [0x5a,2,0x5a], [0x41,2,0x41], [0x30,2,0x30], [0x20,2,0x20],
  [0xba,2,0x3b], [0xbb,2,0x3d], [0xbf,2,0x2f], [0xde,2,0x27],
  [0x10,2,0], [0x25,2,0], [0x70,2,0],
  [0,0,0], [0xff,0,0], [0x100,0,0], [0x8000,0,0], [0xffff,0,0],
  [0,1,0], [0xff,1,0], [0xe04b,1,0], [0xe01d,1,0],
  [0xffff,2,0], [0x100,2,0], [0xe04b,0,0],
  // Win16 documents only 0..2; modern extended map types must not leak in.
  [0x2a,3,0], [0x25,4,0], [0x5a,5,0], [0x5a,0x100,0], [0x5a,0xffff,0],
];
function image(ordinal = 131) {
  const { b } = modalImage(); b.fill(0,0x200);
  b.writeUInt16LE(1,0x80+0x1e); b[0x130]=8; b.write('KEYBOARD',0x131);
  const c=[], emit=(...v)=>c.push(...v), word=v=>emit(v&255,v>>>8&255);
  const snapshot = off => {
    for(let r=0;r<8;r++){emit(0x66,0x89,6|r<<3);word(off+r*4);}
    emit(0x9c,0x58,0xa3);word(off+32);
    for(const [op,d] of [[0xd8,34],[0xc0,36],[0xd0,38],[0xc8,40]]){emit(0x8c,op,0xa3);word(off+d);}
  };
  emit(0x1e,0x07,0x31,0xc0,0xf9); // ES=DS; ZF/PF/CF set, DF clear.
  for(const [r,v] of [[0,0xa55acafe],[1,0x24681357],[2,0x35792468],[3,0x13572468],
    [5,0x468a3579],[6,0x579b468a],[7,0x68ac579b]]){
    emit(0x66,0xb8+r);word(v);word(v>>>16);
  }
  snapshot(0x100); // snapshot clobbers AX only; restore it before the call.
  emit(0x66,0xb8);word(0xcafe);word(0xa55a);
  emit(0xff,0x36);word(0x80);emit(0xff,0x36);word(0x82);
  emit(0x9a);const at=c.length;word(0xffff);word(0);
  snapshot(0x140);emit(0xc7,6);word(0xf0);word(0x600d);emit(0xeb,0xfe);
  b.set(c,0x200);b.writeUInt16LE(1,0x1200);
  b.set([3,1,at&255,at>>>8,1,0,ordinal&255,ordinal>>>8],0x1202);
  return b;
}
async function main(wasm=fs.readFileSync(process.env.WINE_TEST_WASM||'build/wine-assembly.wasm')) {
  const mod=await WebAssembly.compile(wasm);
  const {exports:e,memory}=await bootRenderHarness({prebuiltModule:mod,fonts:'none'});
  const b=image();new Uint8Array(memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length));
  const code=e.win16_seg_base_of(1),data=e.win16_seg_base_of(3),sp=e.get_esp();
  const cs=e.get_sreg_cs(),ds=e.win16_sreg(3);
  const get=(o,n)=>Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8(data+o+i)));
  const put=(o,v)=>{e.guest_write8(data+o,v&255);e.guest_write8(data+o+1,v>>>8&255);};
  for(const [key,type,expected] of cases){
    put(0x80,key);put(0x82,type);put(0xf0,0);put(0x7e,0xbeef);put(0x84,0xface);
    e.win16_set_sreg(1,cs);e.win16_set_sreg(3,ds);e.set_esp(sp);e.set_eip(code);e.clear_yield();
    const label=`MapVirtualKey(${key.toString(16)},${type})`;
    try { for(let i=0;i<5&&get(0xf0,2).readUInt16LE()!==0x600d;i++)e.run(1000); }
    catch(error) { console.error(label+' failed before imported far continuation'); throw error; }
    assert.equal(get(0xf0,2).readUInt16LE(),0x600d,label+' far continuation');
    const pre=get(0x100,42),post=get(0x140,42);
    assert.equal(post.readUInt32LE(),expected,label+' WORD result');
    for(const r of [1,2,3,4,5,6,7])assert.equal(post.readUInt32LE(r*4),pre.readUInt32LE(r*4),label+' register '+r);
    assert.equal(post.readUInt16LE(32)&0xcd5,pre.readUInt16LE(32)&0xcd5,label+' flags');
    assert.deepEqual(post.subarray(34),pre.subarray(34),label+' DS/ES/SS/CS');
    assert.deepEqual(get(0x7e,8),Buffer.from([0xef,0xbe,key&255,key>>>8,type&255,type>>>8,0xce,0xfa]),label+' arguments/guards');
  }
  const unknown=image(0x7fff);new Uint8Array(memory.buffer).set(unknown,e.get_staging());assert(e.load_ne(unknown.length));
  assert.throws(()=>e.run(1000),WebAssembly.RuntimeError,'unknown keyboard ordinal remains fail-fast');
  console.log(`PASS ${cases.length} public NE KEYBOARD.131 calls: actual Z, directions, modifiers, types, unmapped, full registers/selectors/flags and Pascal stack`);
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={image,main};
