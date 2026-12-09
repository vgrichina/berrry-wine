#!/usr/bin/env node
'use strict';

// Windows 98 emulator rendering compatibility: guest profile output only.
// Public API contract: https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-geticmprofilea
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

async function main() {
  const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
  const { exports: e, memory, hostCtx } = await bootRenderHarness({
    fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm),
  });
  let audioStopped = false;
  const stopAudio = () => {
    if (!audioStopped) { if (hostCtx.stopAudio) hostCtx.stopAudio(); audioStopped = true; }
  };
  const allocations = [], sharedAllocations = [], entries = {}, rows = [];
  let heap = 0, gdi = 0, dc = 0, kernel = 0, calls = 0;
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const str = s => { const b = Buffer.from(s + '\0'); const p = alloc(b.length); put(p, b); return p; };
  try {
    const pe = makeFixture(); new Uint8Array(memory.buffer).set(pe, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length)), 'fresh authored PE process'); e.set_api_log(0);
    const stackBase = alloc(4096), stack = stackBase + 2048;
    function call(entry, args) {
      const body = [], word = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b); };
      for (const v of args.slice().reverse()) { body.push(0x68); word(v); }
      body.push(0xba); word(entry); body.push(0xff, 0xd2, 0xc3);
      const pc = alloc(body.length); put(pc, body);
      const expected = Buffer.alloc(4096, 0x6d); put(stackBase, expected);
      expected.writeUInt32LE(0, 2048);
      args.forEach((v, i) => expected.writeUInt32LE(v >>> 0, 2048 - args.length * 4 + i * 4));
      expected.writeUInt32LE(pc + body.length - 1, 2048 - args.length * 4 - 4);
      e.guest_write32(stack, 0);
      const saved = { ebx: 0x12345678, ebp: 0x456789ab, esi: 0x23456789, edi: 0x3456789a };
      for (const [reg, value] of Object.entries(saved)) e['set_' + reg](value);
      e.set_eax(0x81234567); e.set_esp(stack); e.clear_yield(); e.set_eip(pc);
      for (let n = 0; n < 32 && e.get_eip(); n++) {
        e.run(64);
        if (e.get_yield_reason()) {
          assert.equal(e.get_yield_reason(), 5, 'only DLL unload may yield');
          const outcome = require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer });
          assert(outcome && !outcome.terminal, 'public DLL unload completed');
        }
      }
      assert.equal(e.get_eip(), 0, 'finite public x86 return');
      assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall removes exactly all arguments');
      assert.deepEqual(bytes(stackBase, 4096), expected, 'entire caller stack guards');
      for (const [reg, value] of Object.entries(saved)) assert.equal(e['get_' + reg]() >>> 0, value, reg);
      assert.equal(e.guest_span_cursor_bytes(), 0); assert.equal(e.guest_span_overflow_count(), 0);
      calls++; return e.get_eax() >>> 0;
    }
    function api(name, ...args) {
      if (!entries[name]) {
        entries[name] = call(e.guest_read32(iat('GetProcAddress')) >>> 0,
          [/^(Heap|GetLastError|SetLastError)/.test(name) ? kernel : gdi, str(name)]);
        assert(entries[name], name + ' public export');
      }
      return call(entries[name], args);
    }
    try {
      kernel = call(e.guest_read32(iat('GetModuleHandleA')) >>> 0, [str('kernel32.dll')]); assert(kernel);
      gdi = call(e.guest_read32(iat('LoadLibraryA')) >>> 0, [str('gdi32.dll')]); assert(gdi);
      dc = api('CreateCompatibleDC', 0); assert(dc);
      // W is not a native public export here. Win98 requires the separate
      // Microsoft Layer for Unicode. Do not silently call A under the W name
      // or count an absent export as successful UTF-16 output coverage.
      assert.equal(call(e.guest_read32(iat('GetProcAddress')) >>> 0,
        [gdi, str('GetICMProfileW')]), 0, 'W export currently unavailable');
      heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
      const shared = n => {
        const p = api('HeapAlloc', heap, 8, n); assert(p); sharedAllocations.push(p);
        assert(p >= 0x80000000 && p < 0x81000000, 'actual HEAP_SHARED allocation');
        assert.equal(api('HeapSize', heap, 0, p), n);
        assert.equal(api('HeapValidate', heap, 0, p), 1); return p;
      };
      // Separate allocations and full-allocation guards, including inactive outputs.
      const nameBlocks = [alloc(160), shared(160)], sizeBlocks = [alloc(36), shared(36)];
      const decoys = [alloc(80), shared(80)];
      assert(nameBlocks[0] < 0x80000000 && sizeBlocks[0] < 0x80000000);
      const blocks = [...nameBlocks.map(p => [p,160]), ...sizeBlocks.map(p => [p,36]), ...decoys.map(p => [p,80])];
      assert.equal(new Set(blocks.map(([p]) => p)).size, blocks.length);
      for (const [profile, literal, required] of [
        ['default', Buffer.from('sRGB Color Space Profile.icm\0', 'ascii'), 29],
        ['configured', Buffer.from('C:\\WINDOWS\\COLOR\\Game_Profile_47.icm\0', 'ascii'), 37],
      ]) {
        assert.equal(literal.length, required, 'literal count includes one NUL byte');
        if (profile === 'configured') {
          const input = str('C:\\WINDOWS\\COLOR\\Game_Profile_47.icm');
          assert.equal(api('SetICMProfileA', dc, input), 1);
          put(input, Buffer.alloc(required - 1, 0x58)); // Setter owns its copy.
        }
        for (let ni=0; ni<2; ni++) for(let si=0; si<2; si++) {
        const cases = [...Array.from({length: required}, (_,i) => [i,false,false,false]),
          [required,false,false,false], [required+7,false,false,false], [0xffffffff,false,false,false],
          [0,true,false,false], [7,false,true,false], [1,false,false,true]];
        for (const [capacity, nullName, nullSize, invalidDC] of cases) {
          const label = profile+'/'+ni+'/'+si+'/'+capacity+'/'+nullName+'/'+nullSize+'/'+invalidDC;
          const expected = blocks.map(([p,n],i) => {const b=Buffer.alloc(n,0xa1+i);put(p,b);return b;});
          expected[2+si].writeUInt32LE(capacity,16);put(sizeBlocks[si],expected[2+si]);
          const valid = !nullSize && !invalidDC, ok = valid && !nullName && capacity >= required;
          if(ok) literal.copy(expected[ni],16);
          if(valid) expected[2+si].writeUInt32LE(required,16);
          // Current emulator policies: NULL filename returns FALSE and
          // insufficient capacity preserves LastError. These differ from the
          // documented TRUE NULL query / ERROR_INSUFFICIENT_BUFFER (122).
          api('SetLastError', 0x13579bdf);
          const returned=api('GetICMProfileA',invalidDC ? 0 : dc,
            nullSize ? 0 : sizeBlocks[si]+16,nullName ? 0 : nameBlocks[ni]+16);
          assert.equal(returned,Number(ok),label+' BOOL');
          assert.equal(api('GetLastError'),0x13579bdf,label+' existing LastError policy');
          blocks.forEach(([p,n],i)=>assert.deepEqual(bytes(p,n),expected[i],label+' full allocation '+i));
          rows.push({label,returned,required,count:expected[2+si].readUInt32LE(16)});
        }
        }
      }
      assert.equal(rows.length, 312);
      for (const p of sharedAllocations) assert.equal(api('HeapValidate', heap, 0, p), 1);
    } finally {
      const failures = [], close = fn => { try { fn(); } catch(error) { failures.push(error); } };
      if(dc) close(() => { assert.equal(api('DeleteDC',dc),1); dc=0; });
      for (const p of sharedAllocations.reverse()) close(() => assert.equal(api('HeapFree',heap,0,p),1));
      if(heap) close(() => { assert.equal(api('HeapDestroy',heap),1); heap=0; });
      if(gdi) close(() => { assert.equal(call(e.guest_read32(iat('FreeLibrary')) >>> 0,[gdi]),1); gdi=0; });
      for (const p of allocations.reverse()) close(() => e.guest_free(p));
      close(() => assert.equal(e.guest_span_cursor_bytes(),0));
      close(() => assert.equal(e.guest_span_overflow_count(),0));
      if(failures.length) throw new AggregateError(failures,'resource cleanup');
      console.log('cleanup PASS DC/profile copy, all shared/linear/decoy allocations, heap, DLL reference, guest spans');
    }
    stopAudio();
    console.log(JSON.stringify({ passed: true, calls, queries: rows.length, configuredProfile: 'C:\\WINDOWS\\COLOR\\Game_Profile_47.icm', countIncludingNUL: 37,
      fullGuards: true, unrelatedAllocations: true, stdcall: true, nonvolatiles: true,
      resourcesClosed: true, unicodeOutputTested: false, publicWExport: 0,
      moduleSHA256: crypto.createHash('sha256').update(wasm).digest('hex'), rows }));
  } finally { stopAudio(); }
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
