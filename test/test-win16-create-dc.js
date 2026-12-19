'use strict';
// Authored NE imports GDI.53 with real FAR relocations and Pascal frames.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { modalImage } = require('./helpers/ne-modal-destroy-image');
const { bootRenderHarness } = require('./render-helper');

function image(unsupported = '') {
  const { b: initial } = modalImage();
  const b = Buffer.alloc(0x4800); initial.copy(b); b.fill(0, 0x200);
  b.writeUInt16LE(0x2000,0xc2); b.writeUInt16LE(0x2000,0xc6);
  b.writeUInt16LE(0x280,0xc8); b.writeUInt16LE(0x2000,0xca);
  b[0x130] = 3; b.write('GDI', 0x131);
  b.writeUInt16LE(4, 0x112); b[0x134] = 6; b.write('KERNEL', 0x135);
  const c = [], rel = [], cases = [];
  const emit = (...v) => c.push(...v), word = v => emit(v & 255, v >>> 8 & 255);
  const push = v => { emit(0x68); word(v); };
  const store = (r, o, wide = false) => { if (wide) emit(0x66); emit(0x89, 6 | r << 3); word(o); };
  const mov = (r, v) => { emit(0x66, 0xb8 + r); word(v); word(v >>> 16); };
  const api = (ord, mod = 1) => { emit(0x9a); rel.push([c.length, ord, mod]); word(0xffff); word(0); };
  const h = o => { emit(0xff, 0x36); word(o); };
  const ptr = (seg, off) => { if (seg === 'cs') emit(0x0e); else if (seg === 'ds') emit(0x1e); else push(seg); push(off); };
  const seed = () => {
    for (const [r,v] of [[0,0xa55aa55a],[3,0x13571357],[1,0x24682468],[2,0x35793579],
      [5,0x468a468a],[6,0x579b579b],[7,0x68ac68ac]]) mov(r,v);
    emit(0x0e,0x07,0x31,0xc0,0xf9); mov(0,0xa55aa55a);
  };
  const record = (name, expected, long = false) => {
    const o = 0x100 + cases.length * 48; cases.push({name, expected, long, o});
    for (const [r,d] of [[0,0],[3,4],[1,8],[2,12],[4,16],[5,20],[6,24],[7,28]]) store(r,o+d,true);
    emit(0x9c,0x58); store(0,o+32);
    for (const [op,d] of [[0xd8,34],[0xc0,36],[0xd0,38],[0xc8,40]]) { emit(0x8c,op); store(0,o+d); }
  };
  const create = (seg, off, device = 0, output = 0, init = 0) => {
    seed(); ptr(seg,off); ptr(0,device); ptr(0,output); ptr(0,init); api(53);
  };
  push(0xcafe); store(4,0x20); emit(0x8c,0xd8); store(0,0x22); emit(0x8c,0xd0); store(0,0x24);
  if (unsupported) {
    if (unsupported === 'driver') create('cs',0x1e20);
    if (unsupported === 'device') create('cs',0x1e00,1);
    if (unsupported === 'output') create('cs',0x1e00,0,1);
    if (unsupported === 'init') create('cs',0x1e00,0,0,1);
  } else {
    create('cs',0x1e00); store(0,0x30); record('display', 'handle');
    create('ds',0xe00); store(0,0x32); record('mixed case display', 'handle');
    for (const [name,seg,off] of [['null driver',0,0],['empty driver','cs',0x1e10],
      ['invalid selector',0,0xe00],['invalid span',0xffff,0xffff]]) {
      create(seg,off); record(name,0);
    }
    // Independent DC attributes, device capabilities, real drawing, Save/Restore.
    for (const [index,value] of [[2,1],[8,640],[10,480],[88,96],[90,96]]) {
      seed(); h(0x30); push(index); api(80); record('caps '+index,value);
    }
    seed();h(0x30);push(0);push(0x1234);api(9);record('set text color',0,true);
    seed();h(0x32);api(90);record('other DC text color',0,true);
    seed();h(0x30);api(90);record('first DC text color',0x1234,true);
    seed();h(0x30);push(4);push(3);push(0);push(0x5678);api(31);record('set pixel',0x5678,true);
    seed();h(0x32);push(4);push(3);api(83);record('shared screen pixel',0x5678,true);
    seed();h(0x30);api(30);store(0,0x34);record('save DC',1);
    seed();h(0x30);push(7);push(9);api(20);record('move',0,true);
    seed();h(0x30);api(78);record('position',0x00090007,true);
    seed();h(0x30);push(11);push(12);api(19);record('line',1,true);
    seed();h(0x30);h(0x34);api(39);record('restore',1);
    seed();h(0x30);api(78);record('restored position',0,true);
    seed();h(0x32);push(2);push(2);api(51);store(0,0x3e);record('bitmap handle','handle');
    seed();h(0x3e);api(68);record('DeleteDC refuses bitmap',0);
    seed();h(0x3e);api(69);record('refused DeleteDC retains bitmap mapping',1);
    seed();h(0x30);api(68);record('delete first',1);
    seed();h(0x30);api(68);record('double delete',0);
    seed();h(0x32);api(90);record('second survives',0,true);
    seed();h(0x32);api(68);record('delete second',1);
    for (const v of [0,1,0xffff]) {seed();push(v);api(68);record('invalid DeleteDC '+v,0);}
    // Exceed the finite handle map and DC pool. Every iteration must obtain
    // a usable context, reset its state, draw through it, and really delete it.
    // A guest-side failure stops before the completion marker, retaining the
    // failing check and remaining iteration count for the host assertion.
    const check = (code) => {
      emit(0x74,8,0xc7,6,0x40,0); word(code); emit(0xeb,0xfe);
    };
    const equal = (value, code) => { emit(0x3d); word(value); check(code); };
    emit(0xc7,6,0x36,0,0x10,0x10); const loop = c.length;
    ptr('cs',0x1e00); for(let i=0;i<6;i++)push(0);api(53);store(0,0x3a);
    emit(0x3b,6,0x30,0); check(1); // The first deleted WORD slot is reusable.
    h(0x3a);push(8);api(80);equal(640,2);
    h(0x3a);api(90);equal(0,3);emit(0x83,0xfa,0);check(4);
    h(0x3a);push(0);h(0x36);api(9);equal(0,5);
    h(0x3a);api(90);emit(0x3b,6,0x36,0);check(6);
    h(0x3a);push(4);push(3);push(0);h(0x36);api(31);
    emit(0x3b,6,0x36,0);check(7);
    h(0x3a);push(4);push(3);api(83);
    emit(0x3b,6,0x36,0);check(8);emit(0x83,0xfa,0);check(9);
    h(0x3a);api(68);equal(1,10);
    h(0x3a);api(68);equal(0,11);
    emit(0xff,6,0x3c,0); // Count only fully checked cycles.
    emit(0xff,0x0e,0x36,0,0x0f,0x85);word(loop-c.length-2);
    emit(0x58);store(0,0x38);
  }
  emit(0xc7,6,0xf0,0,0x0d,0x60,0xeb,0xfe);
  assert(c.length < 0x1e00); b.set(c,0x200); b.writeUInt16LE(rel.length,0x2200);
  for (const [i,[at,ord,mod]] of rel.entries()) {
    const p=0x2202+i*8;b[p]=3;b[p+1]=1;b.writeUInt16LE(at,p+2);b.writeUInt16LE(mod,p+4);b.writeUInt16LE(ord,p+6);
  }
  assert(0x2202+rel.length*8<0x2800);
  b.write('DISPLAY\0',0x2000);b.write('\0',0x2010);b.write('EPSON\0',0x2020);
  // The same offset in DS holds a different case. CS != DS proves FAR use.
  b.write('dIsPlAy\0',0x2800+0xe00);
  return {b,cases};
}
async function main(wasm=fs.readFileSync(process.env.WINE_TEST_WASM||'build/wine-assembly.wasm')) {
  const mod=await WebAssembly.compile(wasm);
  for (const unsupported of ['', 'driver','device','output','init']) {
    // No window scene: retain canonical screen pixels rather than compositing
    // a renderer desktop over them during GetPixel's screen readback.
    const {exports:e,memory}=await bootRenderHarness({prebuiltModule:mod,fonts:'none',
      beforeInstantiate:ctx=>{ctx.renderer=null;}});
    const p=image(unsupported);new Uint8Array(memory.buffer).set(p.b,e.get_staging());assert(e.load_ne(p.b.length));
    const base=e.win16_seg_base_of(3),get=o=>e.guest_read8(base+o)|e.guest_read8(base+o+1)<<8;
    const dword=o=>(get(o)+get(o+2)*65536)>>>0;
    let trapped=false;try{for(let i=0;i<300&&get(0xf0)!==0x600d;i++){e.clear_yield();e.run(10000);}}catch(err){if(!(err instanceof WebAssembly.RuntimeError))throw err;trapped=true;if(!unsupported)console.error('NE trap',err.message,{eip:e.get_eip(),ds:e.get_sreg_ds(),cs:e.get_sreg_cs(),cases:p.cases.map(q=>[q.name,get(q.o)])});}
    if (unsupported) {assert(trapped,'unsupported '+unsupported+' must remain fail-fast');assert.notEqual(get(0xf0),0x600d);continue;}
    assert(!trapped,'GDI.53 must return to the real NE caller');
    assert.equal(get(0x40),0,'lifetime check '+get(0x40)+' failed with '+get(0x36)+' iterations remaining');
    assert.equal(get(0xf0),0x600d);assert.equal(get(0x3c),4112,'fully checked allocation/use/deletion/recycling cycles');
    assert.notEqual(get(0x30),get(0x32),'independently owned contexts');assert.equal(get(0x38),0xcafe,'caller stack sentinel');
    for (const q of p.cases) {
      const actual=q.long?get(q.o)+get(q.o+12)*65536:get(q.o);
      if(q.expected==='handle')assert(actual>0x100&&actual<0xffff,q.name);else assert.equal(actual,q.expected,q.name);
      for (const [d,v] of [[4,0x13571357],[8,0x24682468],[20,0x468a468a],[24,0x579b579b],[28,0x68ac68ac]])assert.equal(dword(q.o+d),v,q.name+' register '+d);
      if(!q.long)assert.equal(dword(q.o+12),0x35793579,q.name+' EDX');
      assert.equal(get(q.o+16),get(0x20),q.name+' Pascal SP');
      for(const [d,v] of [[34,get(0x22)],[36,e.get_sreg_cs()],[38,get(0x24)],[40,e.get_sreg_cs()]])assert.equal(get(q.o+d),v,q.name+' selector '+d);
      assert.equal(get(q.o+32)&0xcd5,0x45,q.name+' flags');
    }
  }
  console.log('PASS public NE GDI.53 display/null/errors, FAR segments and Pascal ABI, registers/flags, screen caps/drawing/state, DeleteDC lifetime/invalid handles/refused-object mapping, 4112 checked allocation/use/deletion/recycling cycles; unsupported devices/ports/DEVMODE fail-fast');
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={image,main};
