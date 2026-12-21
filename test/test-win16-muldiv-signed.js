'use strict';

// Public NE GDI128 MulDiv signed16 arguments; exact, in-range arithmetic.
// Windows 3 SDK: MulDiv signed int inputs/result and nearest-integer contract:
// https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/
// Signed16 int: https://www.pcjs.org/documents/books/mspl13/win/w3sdkr2/
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { modalImage } = require('./helpers/ne-modal-destroy-image');
const { compileSrcWasm } = require('./compile-src');
const { checkLoadPeEntry } = require('../lib/process-boot');
const hash = b => createHash('sha256').update(b).digest('hex');

function image() {
  const b = Buffer.alloc(0x1c00), code = [], relocs = [], entries = {}, returns = {};
  modalImage().b.copy(b);
  b.fill(0, 0x200);
  // USER, KERNEL retain the common fixture's module indices; add GDI.
  b.writeUInt16LE(3, 0x80 + 0x1e);
  b.writeUInt16LE(12, 0x80 + 0x94);
  b[0x80 + 0xbc] = 3; b.write('GDI', 0x80 + 0xbd);
  const emit = (...v) => code.push(...v);
  const word = v => emit(v & 255, (v >>> 8) & 255);
  const pushMem = off => { emit(0xff, 0x36); word(off); };
  const api = (ordinal, module = 3) => {
    emit(0x9a); relocs.push({ at: code.length, ordinal, module });
    word(0xffff); word(0);
  };
  // Each entry is ordinary guest code with its own relocated public far CALL.
  // Host chooses an entry and supplies argument data, never modifies code.
  for (const [name, ordinal, args, module] of [
    ['muldiv',128,[0x300,0x302,0x304],3],
  ]) {
    entries[name] = code.length;
    args.forEach(pushMem);
    // Real guest instructions give FS/GS valid nonzero selector canaries.
    emit(0x8c, 0xd8, 0x8e, 0xe0, 0x8c, 0xc0, 0x8e, 0xe8);
    emit(0x8c, 0x26); word(0x320); emit(0x8c, 0x2e); word(0x322); // FS/GS
    api(ordinal, module); returns[name] = code.length;
    emit(0x8c, 0x26); word(0x324); emit(0x8c, 0x2e); word(0x326);
    // AX is the signed16 result. Upper EAX zeroing is existing emulator
    // behavior, not a native Win16 ABI guarantee. Consume AX in real guest
    // code with MOVSX separately from the preserved-register checks below.
    emit(0x66, 0xa3); word(0x310);
    emit(0x66, 0x89, 0x16); word(0x314); // full preserved EDX
    emit(0x66, 0x0f, 0xbf, 0xc0, 0x66, 0xa3); word(0x318);
    emit(0xc7, 0x06); word(0x31e); word(0x600d);
    emit(0xeb, 0xfe);
  }
  assert(code.length < 0x1000);
  b.set(code, 0x200); b.writeUInt16LE(relocs.length, 0x1200);
  relocs.forEach((r, i) => {
    const p = 0x1202 + i * 8;
    b[p] = 3; b[p + 1] = 1; b.writeUInt16LE(r.at, p + 2);
    b.writeUInt16LE(r.module, p + 4); b.writeUInt16LE(r.ordinal, p + 6);
  });
  return { b, entries, relocs, returns };
}

async function run(bytes, options = {}) {
  const diagnostics = [];
  const h = await bootRenderHarness({ fonts: 'none', width: 16, height: 16,
    prebuiltModule: new WebAssembly.Module(bytes),
    beforeInstantiate(ctx, host) {
      host.log_i32 = value => diagnostics.push(value >>> 0);
    } });
  try {
    const e = h.exports, f = image();
    new Uint8Array(h.memory.buffer).set(f.b, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(f.b.length)), 'public image loader recognizes NE');
    assert.equal(e.is_win16(), 1);
    const code = e.win16_seg_base_of(1), data = e.win16_seg_base_of(3);
    const read16 = p => e.guest_read8(p) | e.guest_read8(p + 1) << 8;
    const write16 = (p, v) => { e.guest_write8(p, v & 255); e.guest_write8(p + 1, v >>> 8 & 255); };
    for (const r of f.relocs) {
      const off = read16(code + r.at);
      assert.equal(read16(code + r.at + 2), e.win16_thunk_sel(), 'real imported selector');
      assert.equal(e.win16_thunk_module(off), r.module === 1 ? 2 : r.module === 2 ? 1 : 3, 'public module binding');
      assert.equal(e.win16_thunk_ordinal(off), r.ordinal, 'public ordinal binding');
    }
    const stack = e.get_esp(), segments = ['cs', 'ds', 'es', 'ss'];
    const savedSegments = segments.map(n => e['get_sreg_' + n]());
    const guards = { ebx: 0x13572468, ecx: 0x24681357, edx: 0x89abcdef,
      ebp: 0x3579468a, esi: 0x468a579b, edi: 0x579b68ac };
    let calls = 0;
    function call(name, args) {
      args.forEach((v, i) => write16(data + 0x300 + i * 2, v));
      write16(data + 0x31e, 0);
      e.set_esp(stack); e.set_eax(0xfacea55a);
      for (const [reg, value] of Object.entries(guards)) e['set_' + reg](value);
      // Calls may touch only args + far return. This leaves an
      // immediate two-byte guard on each side, plus a larger lower sentinel.
      for (let i = -48; i < 16; i++) e.guest_write8(stack + i, 0xa5);
      e.clear_yield(); e.set_eip(code + f.entries[name]);
      for (let n = 0; n < 32 && read16(data + 0x31e) !== 0x600d; n++) {
        try { e.run(32); }
        catch (error) {
          console.error(JSON.stringify({ entry: name, diagnostics,
            moduleSha256: hash(bytes), fixtureSha256: hash(f.b) }));
          throw error;
        }
        assert.equal(e.get_yield_reason(), 0, name + ' stays synchronous');
      }
      assert.equal(read16(data + 0x31e), 0x600d, name + ' returns to caller CS:IP');
      assert.equal(e.get_esp(), stack, name + ' removes exact Pascal argument/far-return bytes');
      for (const [reg, value] of Object.entries(guards)) {
        const expected = value >>> 0;
        assert.equal(e['get_' + reg]() >>> 0, expected, name + ' preserves ' + reg);
      }
      assert((e.guest_read32(data + 0x310) >>> 0) <= 65535, name + ' zero upper EAX');
      assert.deepEqual(segments.map(n => e['get_sreg_' + n]()), savedSegments, name + ' preserves selectors');
      assert.equal(read16(data + 0x320), savedSegments[1], name + ' nonzero FS canary');
      assert.equal(read16(data + 0x322), savedSegments[2], name + ' nonzero GS canary');
      assert.notEqual(read16(data + 0x320), 0);
      assert.notEqual(read16(data + 0x322), 0);
      assert.equal(read16(data + 0x324), read16(data + 0x320), name + ' FS');
      assert.equal(read16(data + 0x326), read16(data + 0x322), name + ' GS');
      const lower = [-48, -4 - 2 * args.length];
      for (let i = lower[0]; i < lower[1]; i++)
        assert.equal(e.guest_read8(stack + i), 0xa5, name + ' lower stack canary');
      for (let i = 0; i < 16; i++)
        assert.equal(e.guest_read8(stack + i), 0xa5, name + ' upper stack canary');
      assert.deepEqual(
        args.map((_, i) => read16(stack - args.length * 2 + i * 2)),
        args.slice().reverse().map(v => v & 65535), name + ' complete Pascal argument words unchanged');
      assert.equal(read16(stack-args.length*2-4),f.returns[name],name+' exact FAR return IP');
      assert.equal(read16(stack-args.length*2-2),savedSegments[0],name+' exact FAR return CS');
      calls++;
      return e.guest_read32(data + 0x310) >>> 0;
    }
    function check(label, [a,b,c,expected]) {
      const ax = call('muldiv', [a,b,c]);
      const actual = (ax << 16) >> 16;
      if(actual !== expected) console.log('PUBLIC_MULDIV_FAILURE '+JSON.stringify({label,a,b,c,expected,actual,ax,calls,moduleSha256:hash(bytes)}));
      assert.equal(actual,expected,label+' literal exact signed16 quotient');
      assert.equal(ax,expected & 65535,label+' AX representation, emulator zero upper EAX');
      assert.equal(e.guest_read32(data + 0x318) | 0, expected,
        label+' real guest MOVSX consumes signed AX');
    }
    // Literal results, no host arithmetic oracle. Different operand roles expose
    // Pascal reversal: (12*15)/3=60 whereas (3*15)/12 is not60.
    const ordinary = [
      [12,15,3,60],[-12,15,3,-60],[12,-15,3,-60],[12,15,-3,-60],
      [-12,-15,3,60],[-12,15,-3,60],[12,-15,-3,60],[-12,-15,-3,-60],
      [0,15,3,0],[12,0,-3,0],[0,0,1,0],[9,4,6,6],
      [32767,1,1,32767],[-32767,1,1,-32767],
      [32767,32767,32767,32767],[-32767,32767,32767,-32767]
    ];
    ordinary.forEach((v,i)=>check('ordinary'+i,v));
    console.log(JSON.stringify({ordinaryControls:'PASS',calls,moduleSha256:hash(bytes)}));
    const independent = {aMin:[-32768,1,2,-16384],bMin:[1,-32768,2,-16384],cMin:[-16384,2,-32768,1]};
    for(const [label,v] of Object.entries(independent)) if(!options.only || options.only===label) check(label,v);
    if(!options.only) {
      const extra = [
        [-32768,1,1,-32768],[1,-32768,1,-32768],
        [-32768,1,-2,16384],[1,-32768,-2,16384],
        [-32768,-1,2,16384],[-1,-32768,2,16384],
        [-32768,2,2,-32768],[2,-32768,2,-32768],
        [-32768,-32768,-32768,-32768]
      ];
      extra.push([16384,2,-32768,-1],[-32768,1,-32768,1],
        [1,-32768,-32768,1],[0,1,-32768,0],[-32768,0,1,0],
        [0,-32768,-1,0],[32767,-32768,-32768,32767],
        [-32768,32767,32767,-32768]);
      extra.forEach((v,i)=>check('extreme'+i,v));
    }
    const result={result:'PASS',calls,moduleSha256:hash(bytes),fixtureSha256:hash(f.b)};
    console.log(JSON.stringify(result));return result;
  } finally { h.hostCtx.stopAudio?.(); }
}

async function main() {
  const tailCalls=!process.argv.includes('--compat');
  const bytes=process.argv.includes('--source') ? compileSrcWasm(undefined,{tailCalls}) :
    fs.readFileSync(tailCalls?'build/wine-assembly.wasm':'build/wine-assembly.compat.wasm');
  await run(bytes);
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={image,run};
