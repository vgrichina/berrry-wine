#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Emulator GDI compatibility: restored logical palette feeds indexed DIB drawing.
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-savedc
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-restoredc
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-setdibitstodevice
async function main() {
  const wasm = fs.readFileSync(process.argv[2] || require('node:path').join(__dirname, '../build/wine-assembly.wasm'));
  console.log('module sha256', crypto.createHash('sha256').update(wasm).digest('hex'));
  const { exports: e, memory } = await bootRenderHarness({
    fonts: 'none', width: 4, height: 4, prebuiltModule: new WebAssembly.Module(wasm),
  });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const allocations = [], immutable = [];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const read = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const w = (p, v) => e.guest_write32(p, v), r = p => e.guest_read32(p) >>> 0;
  const string = s => { const b = Buffer.from(s + '\0'); const p = alloc(b.length); put(p, b); immutable.push([p,b]); return p; };
  const stackBase = alloc(4096), stack = stackBase + 2048, entries = {};
  let calls = 0, dll = 0, dc = 0, oldBitmap = 0, selected = 0, saved = 0, oldPalette = 0, selectedPalette = 0;
  const palettes = [];
  const dibs = [], observations = [];
  function call(entry, args) {
    const body = [], dword = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b); };
    for (const arg of args.slice().reverse()) { body.push(0x68); dword(arg); }
    body.push(0xb8); dword(entry); body.push(0xff, 0xd0, 0xc3);
    const code = alloc(body.length); put(code, body); immutable.push([code,Buffer.from(body)]);
    put(stackBase, Buffer.alloc(4096, 0xa7)); w(stack, 0);
    const before = read(stackBase,4096);
    const regs = { ebx: 0x12345678, esi: 0x23456789, edi: 0x3456789a, ebp: 0x456789ab };
    for (const [reg,v] of Object.entries(regs)) e[`set_${reg}`](v);
    e.set_esp(stack); e.clear_yield(); e.set_eip(code);
    for (let i = 0; i < 64 && e.get_eip(); i++) {
      e.run(64);
      if (e.get_yield_reason()) {
        assert.equal(e.get_yield_reason(),5,'only DLL unload yield');
        const out = require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer });
        assert(out && !out.terminal);
      }
    }
    assert.equal(e.get_eip(),0,'finite guest return');
    assert.equal(e.get_esp() >>> 0,stack + 4,'stdcall ESP');
    const low = 2048 - args.length * 4 - 4;
    assert.deepEqual(read(stackBase,low),before.subarray(0,low),'all stack bytes below CALL frame');
    assert.equal(r(stackBase + low),code + body.length - 1,'CALL return address word');
    assert.deepEqual(read(stack,2048),before.subarray(2048),'all stack bytes at/above return sentinel');
    assert.deepEqual(args.map((_,i) => r(stack - args.length * 4 + i * 4)),args.map(v => v >>> 0),'argument words');
    for (const [reg,v] of Object.entries(regs)) assert.equal(e[`get_${reg}`]() >>> 0,v,reg);
    for (const [p,b] of immutable) assert.deepEqual(read(p,b.length),b,'code/string input unchanged');
    assert.equal(e.guest_span_cursor_bytes(),0,'spans released');
    calls++; return e.get_eax() >>> 0;
  }
  function api(name,...args) {
    if (!entries[name]) { entries[name] = call(r(iat('GetProcAddress')),[dll,string(name)]); assert(entries[name],name); }
    return call(entries[name],args);
  }
  function create(hex) {
    const bmiBase = alloc(56), outBase = alloc(20);
    put(bmiBase,Buffer.alloc(56,0x93)); put(outBase,Buffer.alloc(20,0x6d));
    const bmi = bmiBase + 8, out = outBase + 8;
    put(bmi,Buffer.alloc(40)); w(bmi,40); w(bmi+4,3); w(bmi+8,-2); w(bmi+12,1 | (32 << 16));
    const bmiBefore = read(bmiBase,56), outExpected = read(outBase,20);
    const handle = api('CreateDIBSection',dc,bmi,0,out,0,0); assert(handle);
    const d = { handle, bits: r(out), bmiBase, bmiBefore, outBase, outExpected };
    dibs.push(d); assert(d.bits); outExpected.writeUInt32LE(d.bits,8);
    // Emulator allocates a page for this tiny DIB. Guard its entire unused tail.
    d.expected = Buffer.alloc(4096,0xb9); Buffer.from(hex,'hex').copy(d.expected);
    put(d.bits,d.expected); return d;
  }
  function check(label) {
    assert.equal(api('GdiFlush'),1);
    for (const d of dibs) {
      assert.deepEqual(read(d.bmiBase,56),d.bmiBefore,'complete BITMAPINFO input and guards');
      assert.deepEqual(read(d.outBase,20),d.outExpected,'exact pointer output and surrounding guards');
      assert.deepEqual(read(d.bits,4096),d.expected,label + ': six pixels and every unused allocation byte');
    }
    observations.push({ label, buffers: dibs.map(d => read(d.bits,24).toString('hex')) });
  }
  function palette(hex) {
    // PALETTEENTRY bytes R,G,B,flags; guards include the complete input.
    const base = alloc(32); put(base,Buffer.alloc(32,0xc7));
    const lp = base + 8;
    put(lp,Buffer.from('00030300' + hex,'hex'));
    immutable.push([base,read(base,32)]);
    const handle = api('CreatePalette',lp); assert(handle); palettes.push(handle);
    return handle;
  }
  try {
    dll = call(r(iat('LoadLibraryA')),[string('gdi32.dll')]); assert(dll);
    dc = api('CreateCompatibleDC',0); assert(dc);
    const target = create('112233004455660077889900aabbcc00ddeeff0013579b00');
    oldBitmap = api('SelectObject',dc,target.handle); assert(oldBitmap); selected = target.handle;
    const a = palette('112233004455660077889900');
    const b = palette('aabbcc001020300040506000');
    assert.notEqual(a,b);
    oldPalette = api('SelectPalette',dc,a,0); assert(oldPalette); selectedPalette = a;
    assert.equal(api('GetCurrentObject',dc,5),a);

    const srcBase = alloc(20), bmiBase = alloc(64);
    put(srcBase,Buffer.alloc(20,0xd3)); put(bmiBase,Buffer.alloc(64,0x97));
    const src = srcBase + 8, bmi = bmiBase + 8;
    put(src,Buffer.from('010200e5','hex')); // 3 pixels plus DWORD padding
    put(bmi,Buffer.alloc(46)); w(bmi,40); w(bmi+4,3); w(bmi+8,-1);
    w(bmi+12,1 | (8 << 16)); w(bmi+32,3);
    put(bmi+40,Buffer.from('020000000100','hex')); // WORD remap [2,0,1]
    immutable.push([srcBase,read(srcBase,20)],[bmiBase,read(bmiBase,64)]);
    check('initial literal destination');
    saved = api('SaveDC',dc); assert(saved > 0);
    assert.equal(api('SelectPalette',dc,b,0),a); selectedPalette = b;
    assert.equal(api('GetCurrentObject',dc,5),b);
    assert.equal(api('SetDIBitsToDevice',dc,0,0,3,1,0,0,0,1,src,bmi,1),1);
    // Independent literal BGR bytes, never calculated by the renderer or palette helper.
    Buffer.from('ccbbaa003020100060504000','hex').copy(target.expected,0);
    check('palette B top row; lower row untouched');
    assert.notEqual(api('RestoreDC',dc,-1),0); saved = 0; selectedPalette = a;
    assert.equal(api('GetCurrentObject',dc,5),a);
    check('restored palette A does not repaint existing B pixels');
    assert.equal(api('SetDIBitsToDevice',dc,0,1,3,1,0,0,0,1,src,bmi,1),1);
    Buffer.from('332211006655440099887700','hex').copy(target.expected,12);
    check('restored palette A lower row; B row untouched');
    console.log(JSON.stringify({ observations, literalPixelBuffers: true }));
  } finally {
    const errors = [], close = fn => { try { fn(); } catch (error) { errors.push(error); } };
    if (saved) close(() => { assert.notEqual(api('RestoreDC',dc,-1),0); selectedPalette = palettes[0]; });
    if (oldPalette) close(() => assert.equal(api('SelectPalette',dc,oldPalette,0),selectedPalette));
    for (const p of palettes) close(() => assert.equal(api('DeleteObject',p),1));
    if (oldBitmap) close(() => assert.equal(api('SelectObject',dc,oldBitmap),selected));
    for (const d of dibs) close(() => assert.equal(api('DeleteObject',d.handle),1));
    if (dc) close(() => assert.equal(api('DeleteDC',dc),1));
    if (dll) close(() => assert.equal(call(r(iat('FreeLibrary')),[dll]),1));
    close(() => assert.equal(e.guest_span_cursor_bytes(),0));
    close(() => assert.equal(e.guest_span_overflow_count(),0));
    for (const p of allocations.reverse()) close(() => e.guest_free(p));
    if (errors.length) throw new AggregateError(errors,'resource cleanup failed');
    console.log(JSON.stringify({ resourcesClosed: true, calls, stdcall: true, nonvolatileRegisters: true }));
  }
  console.log('PASS public SaveDC palette replacement and restored indexed DIB colors with independent literal pixels');
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });

