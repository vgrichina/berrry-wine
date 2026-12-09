#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { bootRenderHarness } = require('./render-helper');
const crypto = require('node:crypto');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Emulator guest text layout compatibility: public compiled-x86 TEXTMETRICA/W output.
// OEM_FIXED_FONT uses the bundled Terminal 8x12 cell (fonts/README.md).
// This literal asset contract is not a universal Windows device-font dimension.
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/ns-wingdi-textmetrica
async function main() {
  const wasm = fs.readFileSync(process.argv[2] || require('node:path').join(__dirname, '../build/wine-assembly.wasm'));
  console.log('module sha256', crypto.createHash('sha256').update(wasm).digest('hex'));
  const { exports: e, memory } = await bootRenderHarness({
    fonts: 'bitmap', prebuiltModule: new WebAssembly.Module(wasm),
  });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const allocations = [];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const w = (p, v) => e.guest_write32(p, v), r = p => e.guest_read32(p) >>> 0;
  const string = (s, wide = false) => {
    const b = Buffer.from(s + '\0', wide ? 'utf16le' : 'latin1'), p = alloc(b.length);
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
    assert.equal(e.get_eip(), 0); assert.equal(e.get_esp() >>> 0, stack + 4);
    assert.equal(r(lowGuard), 0x1234abcd); assert.equal(r(stack + 4), 0xabcd1234);
    assert.deepEqual(args.map((_, i) => r(argBase + i * 4)), args.map(v => v >>> 0));
    for (const [reg, value] of Object.entries(saved)) assert.equal(e[`get_${reg}`]() >>> 0, value);
    calls++; return e.get_eax() >>> 0;
  }
  const dll = call(r(iat('LoadLibraryA')), [string('gdi32.dll')]); assert(dll);
  const kernel = call(r(iat('GetModuleHandleA')), [string('kernel32.dll')]); assert(kernel);
  function api(name, ...args) {
    if (!entries[name]) {
      const module = /^(Heap)/.test(name) ? kernel : dll;
      entries[name] = call(r(iat('GetProcAddress')), [module, string(name)]); assert(entries[name], name);
    }
    const value = call(entries[name], args);
    assert.equal(e.guest_span_cursor_bytes(), 0, 'every public return releases spans');
    return value;
  }
  const heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
  const shared = api('HeapAlloc', heap, 8, 96); assert(shared);
  assert(shared >= 0x80000000 && shared < 0x81000000, 'allocated HEAP_SHARED authority');
  assert.equal(api('HeapSize', heap, 0, shared), 96);
  assert.equal(api('HeapValidate', heap, 0, shared), 1);
  const linear = alloc(96), dc = api('CreateCompatibleDC', 0); assert(dc);
  const font = api('GetStockObject', 10); assert(font); // OEM_FIXED_FONT
  const old = api('SelectObject', dc, font); assert(old);
  const read = (p, n) => Buffer.from(Array.from({length:n}, (_, i) => e.guest_read8(p+i)));
  const controls = {}, observations = [];
  try {
    // Win32 eleven LONGs, then four CHAR/WCHARs and five BYTEs, rounded
    // to DWORD alignment: 56/60 bytes (three trailing padding bytes).
    // Compare every byte, including padding, to the corresponding linear
    // control. Padding equality is this emulator's contract, not a Windows
    // promise about otherwise unspecified padding contents.
    for (const [kind,p] of [['linear',linear],['shared',shared]]) {
      for (const [suffix,n,style] of [['A',56,48],['W',60,52]]) {
        const initial=Buffer.from(Array.from({length:96},(_,i)=>
          (i*17+0x53+(kind==='shared'?0x31:0))&255));
        initial.forEach((v,i)=>e.guest_write8(p+i,v));
        const returned=api('GetTextMetrics'+suffix,dc,p+16);
        assert.equal(returned,1,kind+suffix+' BOOL');
        const actual=read(p,96), value=actual.subarray(16,16+n);
        assert.deepEqual(actual.subarray(0,16),initial.subarray(0,16),'leading guard');
        assert.deepEqual(actual.subarray(16+n),initial.subarray(16+n),'exact struct length / trailing guard');
        // Independent bundled ANAKRON Terminal configuration (fonts/README.md):
        // native fixed 8x12 CP437/OEM_CHARSET. No dimensions are inferred from
        // private metric helpers, host canvas or a second API under test.
        assert.equal(value.readInt32LE(0),12,'literal native cell height');
        assert.equal(value.readInt32LE(20),8,'literal fixed average width');
        assert.equal(value.readInt32LE(24),8,'literal fixed maximum width');
        assert.equal(value[style+4],255,'literal OEM_CHARSET');
        if(kind==='linear') controls[suffix]=Buffer.from(value);
        else assert.deepEqual(value,controls[suffix],suffix+' full struct shared/linear');
        // All documented fields must agree between A and W, accounting for
        // widened character fields and shifted style bytes.
        if(suffix==='W') {
          const ansi=controls.A;
          assert.deepEqual(value.subarray(0,44),ansi.subarray(0,44),'eleven LONG fields A/W');
          for(let i=0;i<4;i++) assert.equal(value.readUInt16LE(44+2*i),ansi[44+i],'character field '+i);
          assert.deepEqual(value.subarray(52,57),ansi.subarray(48,53),'five style bytes A/W');
        }
        assert.equal(api('GetCurrentObject',dc,6),font,'selected stock font preserved');
        observations.push({kind,suffix,length:n,returned,bytes:value.toString('hex')});
        console.log(JSON.stringify(observations.at(-1)));
      }
    }
  } finally {
    assert.equal(api('SelectObject',dc,old),font);
    assert.equal(api('DeleteDC',dc),1);
    assert.equal(api('HeapFree',heap,0,shared),1);
    assert.equal(api('HeapDestroy',heap),1);
    assert.equal(call(r(iat('FreeLibrary')),[dll]),1);
    assert.equal(e.guest_span_cursor_bytes(),0); assert.equal(e.guest_span_overflow_count(),0);
    for(const p of allocations.reverse()) e.guest_free(p);
  }
  console.log(JSON.stringify({passed:true,calls,observations,guards:true,
    stdcall:true,nonvolatileRegisters:true,resourcesClosed:true}));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
