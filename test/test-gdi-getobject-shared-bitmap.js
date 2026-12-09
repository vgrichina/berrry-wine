#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Emulator guest bitmap compatibility: public compiled-x86 BITMAP output.
// One 3x2 BI_RGB 24-bit DIB, never selected into any DC. Win32 BITMAP:
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/ns-wingdi-bitmap
// Four LONGs, two WORDs and one guest pointer = 24 bytes; 16-byte guards.
// Request BITMAP size deliberately, rather than the larger DIBSECTION.
async function main() {
  const wasm = fs.readFileSync(process.argv[2] || require('node:path').join(__dirname, '../build/wine-assembly.wasm'));
  console.log('module sha256', crypto.createHash('sha256').update(wasm).digest('hex'));
  const { exports: e, memory } = await bootRenderHarness({
    fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm),
  });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const allocations = [];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const w = (p, v) => e.guest_write32(p, v), r = p => e.guest_read32(p) >>> 0;
  const string = s => {
    const b = Buffer.from(s + '\0', 'latin1'), p = alloc(b.length);
    b.forEach((v, i) => e.guest_write8(p + i, v)); return p;
  };
  const stack = alloc(4096) + 2048, entries = {};
  let calls = 0;
  function call(entry, args) {
    const body = [], dword = v => {
      const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b);
    };
    for (const arg of args.slice().reverse()) { body.push(0x68); dword(arg); }
    body.push(0xb8); dword(entry); body.push(0xff, 0xd0, 0xc3);
    const code = alloc(body.length);
    body.forEach((v, i) => e.guest_write8(code + i, v));
    const argBase = stack - args.length * 4, lowGuard = argBase - 8;
    w(lowGuard, 0x1234abcd); w(stack, 0); w(stack + 4, 0xabcd1234);
    const saved = { ebx: 0x12345678, esi: 0x23456789, edi: 0x3456789a, ebp: 0x456789ab };
    for (const [reg, value] of Object.entries(saved)) e[`set_${reg}`](value);
    e.set_esp(stack); e.clear_yield(); e.set_eip(code);
    for (let i = 0; i < 64 && e.get_eip(); i++) {
      e.run(64);
      if (e.get_yield_reason()) {
        assert.equal(e.get_yield_reason(), 5, 'only expected DLL unload yield');
        const outcome = require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer });
        assert(outcome && !outcome.terminal, 'public DLL unload completed');
      }
    }
    assert.equal(e.get_eip(), 0, 'bounded guest return');
    assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall stack cleanup');
    assert.equal(r(lowGuard), 0x1234abcd); assert.equal(r(stack + 4), 0xabcd1234);
    assert.deepEqual(args.map((_, i) => r(argBase + i * 4)), args.map(v => v >>> 0));
    for (const [reg, value] of Object.entries(saved)) assert.equal(e[`get_${reg}`]() >>> 0, value, reg);
    assert.equal(e.guest_span_cursor_bytes(), 0, 'every public return releases spans');
    calls++; return e.get_eax() >>> 0;
  }
  let dll=0, kernel=0, heap=0, shared=0, bitmap=0;
  function api(name, ...args) {
    if (!entries[name]) {
      const module = /^Heap/.test(name) ? kernel : dll;
      entries[name] = call(r(iat('GetProcAddress')), [module, string(name)]); assert(entries[name], name);
    }
    return call(entries[name], args);
  }
  try {
    dll = call(r(iat('LoadLibraryA')), [string('gdi32.dll')]); assert(dll);
    kernel = call(r(iat('GetModuleHandleA')), [string('kernel32.dll')]); assert(kernel);
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    shared = api('HeapAlloc', heap, 8, 56); assert(shared);
    assert(shared >= 0x80000000 && shared < 0x81000000, 'allocated HEAP_SHARED authority address');
    assert.equal(api('HeapSize', heap, 0, shared), 56);
    assert.equal(api('HeapValidate', heap, 0, shared), 1);
    const linear = alloc(56);
    assert(linear < 0x80000000, 'independent process-linear control');
    const bmi = alloc(40), bitsOut = alloc(36);
    for (let i=0;i<40;i++) e.guest_write8(bmi+i,0);
    w(bmi,40); w(bmi+4,3); w(bmi+8,2); w(bmi+12,1 | (24<<16));
    for (let i=0;i<36;i++) e.guest_write8(bitsOut+i,0xa7);
    bitmap = api('CreateDIBSection',0,bmi,0,bitsOut+16,0,0); assert(bitmap);
    assert.equal(api('GetObjectType',bitmap),7,'OBJ_BITMAP');
    const bytes = (p,n=56) => Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8(p+i)));
    const bits = r(bitsOut+16);
    assert(bits && bits !== 0xffffffff && bits % 4 === 0,'sane aligned opaque guest pixel pointer');
    const pointerGuard=Buffer.alloc(36,0xa7); pointerGuard.writeUInt32LE(bits,16);
    assert.deepEqual(bytes(bitsOut,36),pointerGuard,'CreateDIBSection pointer-cell guards');
    const pixels=Buffer.from('332211665544998877a1a2a3ccbbaa13579b2468acb1b2b3','hex');
    pixels.forEach((v,i)=>e.guest_write8(bits+i,v));
    const bmiBefore=bytes(bmi,40);
    // Literal bmType=0, width=3, height=2, DWORD-aligned stride=12,
    // planes=1 and depth=24. Only bmBits is runtime opaque, agreed with ppvBits.
    const literal=Buffer.from('0000000003000000020000000c0000000100180000000000','hex');
    literal.writeUInt32LE(bits,20);
    const outputs=[];
    for(const name of ['GetObjectA','GetObjectW']) {
      for(const [label,p,other] of [['linear control',linear,shared],['allocated shared destination',shared,linear]]) {
        for(let i=0;i<56;i++) e.guest_write8(p+i,(i*17+0x53)&255);
        const expected=bytes(p), otherBefore=bytes(other); literal.copy(expected,16);
        assert.equal(api(name,bitmap,24,p+16),24,name+' '+label+' exact INT byte return');
        assert.deepEqual(bytes(p),expected,name+' '+label+' full BITMAP and all 32 guard bytes');
        assert.deepEqual(bytes(other),otherBefore,'other allocation unchanged');
        assert.deepEqual(bytes(bmi,40),bmiBefore,'BITMAPINFO input unchanged');
        assert.deepEqual(bytes(bitsOut,36),pointerGuard,'original pointer cell unchanged');
        assert.deepEqual(bytes(bits,24),pixels,'opaque pointer still addresses authored pixels');
        outputs.push(bytes(p+16,24)); console.log(name,label,'PASS');
      }
    }
    for(const output of outputs) assert.deepEqual(output,outputs[0],'all A/W linear/shared bytes agree');
    assert.equal(api('DeleteObject',bitmap),1,'unselected DIB deleted');
    assert.equal(api('GetObjectType',bitmap),0,'bitmap retired'); bitmap=0;
    assert.equal(api('HeapFree', heap, 0, shared), 1); const sharedAddress=shared; shared=0;
    assert.equal(api('HeapDestroy', heap), 1); heap=0;
    assert.equal(call(r(iat('FreeLibrary')), [dll]), 1); dll=0;
    for (const p of allocations.reverse()) e.guest_free(p); allocations.length=0;
    console.log(JSON.stringify({passed:true,calls,readbacks:4,shared:sharedAddress,linear,
      literalHex:literal.toString('hex'),width:3,height:2,stride:12,planes:1,depth:24,pixelPointer:bits,guards:true,stdcall:true,
      nonvolatileRegisters:true,resourcesClosed:true}));
  } finally {
    // Best-effort closure also on assertion failures; a failed closure fails the test.
    const failures=[];
    const close=fn=>{try {fn();} catch(error) {failures.push(error);}};
    if(bitmap) close(()=>assert.equal(api('DeleteObject',bitmap),1));
    if(shared) close(()=>assert.equal(api('HeapFree',heap,0,shared),1));
    if(heap) close(()=>assert.equal(api('HeapDestroy',heap),1));
    if(dll) close(()=>assert.equal(call(r(iat('FreeLibrary')),[dll]),1));
    for(const p of allocations.reverse()) close(()=>e.guest_free(p));
    assert.equal(e.guest_span_cursor_bytes(),0,'final guest span closure');
    if(failures.length) throw new AggregateError(failures,'resource cleanup failed');
  }
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
