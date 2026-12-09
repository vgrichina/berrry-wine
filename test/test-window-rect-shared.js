#!/usr/bin/env node
'use strict';
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Guest window/input coordinate compatibility; never real user input.
// RECT: four signed LONGs; client coordinates start at (0,0), window uses screen.
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getclientrect
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindowrect
async function main() {
  const wasm = fs.readFileSync(process.argv[2] || require('node:path').join(__dirname, '../build/wine-assembly.wasm'));
  console.log('module sha256', crypto.createHash('sha256').update(wasm).digest('hex'));
  const { exports: e, memory, renderer } = await bootRenderHarness({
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
  function call(entry, args, callback = false) {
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
    if (!callback) assert.equal(r(lowGuard), 0x1234abcd);
    assert.equal(r(stack + 4), 0xabcd1234);
    if (!callback) assert.deepEqual(args.map((_, i) => r(argBase + i * 4)), args.map(v => v >>> 0));
    for (const [reg, value] of Object.entries(saved)) assert.equal(e[`get_${reg}`]() >>> 0, value, reg);
    assert.equal(e.guest_span_cursor_bytes(), 0, 'every public return releases spans');
    calls++; return e.get_eax() >>> 0;
  }
  const dll = call(r(iat('LoadLibraryA')), [string('user32.dll')]); assert(dll);
  const kernel = call(r(iat('GetModuleHandleA')), [string('kernel32.dll')]); assert(kernel);
  function entry(name) {
    if (!entries[name]) {
      entries[name] = call(r(iat('GetProcAddress')), [/^Heap/.test(name) ? kernel : dll, string(name)]);
      assert(entries[name], name);
    }
    return entries[name];
  }
  const api = (name, ...args) => call(entry(name), args, /^(CreateWindowExA|MoveWindow|DestroyWindow)$/.test(name));
  let heap = 0, shared = 0, hwnd = 0, registered = false;
  const cls = string('AllocatedRectContract'), wc = alloc(40);
  // Authored x86 wndproc tail-calls the public DefWindowProcA thunk.
  const wndproc = alloc(7), jump = Buffer.alloc(7);
  jump[0] = 0xb8; jump.writeUInt32LE(entry('DefWindowProcA'), 1);
  jump[5] = 0xff; jump[6] = 0xe0;
  jump.forEach((v, i) => e.guest_write8(wndproc + i, v));
  for (let i=0;i<40;i++) e.guest_write8(wc+i,0);
  w(wc+4,wndproc); w(wc+16,0x400000); w(wc+36,cls);
  const observations = [], failures = [];
  try {
    assert(api('RegisterClassA',wc)); registered = true;
    // WS_OVERLAPPEDWINDOW, no menu/ex-style. Emulator Win98 nonclient mapping:
    // 4px sizing frame, top 4+19px caption+1px separator, bottom 4px.
    // Outer (-31,-47,237,139) => screen [-31,-47,206,92],
    // client origin screen (-27,-23), client extent 229x111.
    hwnd = api('CreateWindowExA',0,cls,string('RECT contract'),0x00cf0000,31,47,237,139,0,0,0x400000,0);
    assert(hwnd);
    // Explicit public placement avoids renderer creation-time origin clamping.
    assert.equal(api('MoveWindow',hwnd,-31,-47,237,139,0),1);
    heap = api('HeapCreate',0x04000000,4096,0); assert(heap);
    shared = api('HeapAlloc',heap,8,48); assert(shared);
    assert(shared >= 0x80000000 && shared < 0x81000000,'allocated HEAP_SHARED authority');
    assert.equal(api('HeapSize',heap,0,shared),48);
    assert.equal(api('HeapValidate',heap,0,shared),1);
    const linear = alloc(48); assert(linear < 0x80000000);
    const bytes = p => Buffer.from(Array.from({length:48},(_,i)=>e.guest_read8(p+i)));
    const cases = [
      ['GetClientRect','0000000000000000e50000006f000000',[0,0,229,111]],
      ['GetWindowRect','e1ffffffd1ffffffce0000005c000000',[-31,-47,206,92]],
    ];
    // Repeat with different complete poison patterns; expected bytes never
    // derive from renderer state, a previous RECT, or the opposite mapping.
    for (let repeat=0;repeat<2;repeat++) for (const [name,hex,fields] of cases) {
      for (const [label,p,other] of [['linear',linear,shared],['shared',shared,linear]]) {
        for(let i=0;i<48;i++) e.guest_write8(p+i,(i*17+0x53+repeat*29)&255);
        const otherBefore=bytes(other), expected=bytes(p);
        Buffer.from(hex,'hex').copy(expected,16);
        const returned=api(name,hwnd,p+16), actual=bytes(p);
        const signed=[0,4,8,12].map(o=>actual.readInt32LE(16+o));
        const exact=actual.equals(expected);
        const observation={repeat,name,label,returned,signed,hex:actual.subarray(16,32).toString('hex'),exact};
        observations.push(observation); console.log(JSON.stringify(observation));
        if(returned!==1 || !exact || JSON.stringify(signed)!==JSON.stringify(fields)) failures.push(observation);
        assert.deepEqual(bytes(other),otherBefore,'independent output untouched');
      }
    }
  } catch (error) {
    console.error('contract failure before cleanup:', error.stack || error);
    throw error;
  } finally {
    if (hwnd) {
      assert.equal(api('DestroyWindow',hwnd),1);
      assert.equal(api('IsWindow',hwnd),0);
      assert(!renderer.windows[hwnd],'renderer window retired');
    }
    if (registered) assert.equal(api('UnregisterClassA',cls,0x400000),1);
    if (shared) {
      assert.equal(api('HeapValidate',heap,0,shared),1);
      assert.equal(api('HeapFree',heap,0,shared),1);
    }
    if (heap) assert.equal(api('HeapDestroy',heap),1);
    assert.equal(call(r(iat('FreeLibrary')),[dll]),1);
    assert.equal(e.guest_span_cursor_bytes(),0);
    assert.equal(e.guest_span_overflow_count(),0);
    for(const p of allocations.reverse()) e.guest_free(p);
    console.log(JSON.stringify({passed:observations.length===8 && failures.length===0,calls,readbacks:observations.length,
      guards:true,stdcall:true,nonvolatileRegisters:true,resourcesClosed:true,observations,failures}));
  }
  assert.equal(observations.length,8);
  assert.deepEqual(failures,[]);
}
main().catch(error=>{console.error(error.stack || error);process.exitCode=1;});

