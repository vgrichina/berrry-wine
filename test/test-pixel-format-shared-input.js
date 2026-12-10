#!/usr/bin/env node
'use strict';
// Windows 98 guest game rendering/API compatibility; no real user input.
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-choosepixelformat
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-setpixelformat
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/ns-wingdi-pixelformatdescriptor
// Literal authored PFD inputs. Expected index/validation/state are existing
// emulator policy, not a claim of native Windows selector qualification.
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
  const allocations = [], sharedAllocations = [], entries = {};
  let dc = 0, isolatedDC = 0, dll = 0, heap = 0, calls = 0, queries = 0, api, call;
  const mode = process.argv[3] || "all";
  const onlyLinear = process.argv.includes("--linear");
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const str = s => { const b = Buffer.from(s + '\0'); const p = alloc(b.length); put(p, b); return p; };
  try {
    const pe = makeFixture();
    new Uint8Array(memory.buffer).set(pe, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length)), 'authored PE process'); e.set_api_log(0);
    const stackBase = alloc(4096), stack = stackBase + 2048, pc = alloc(128);
    call = (entry, args) => {
      const body = [], word = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b); };
      for (const v of args.slice().reverse()) { body.push(0x68); word(v); }
      body.push(0xba); word(entry); body.push(0xff, 0xd2, 0xc3);
      assert(body.length <= 128); put(pc, body);
      const expected = Buffer.alloc(4096, 0x6d);
      put(stackBase, expected); expected.writeUInt32LE(0, 2048);
      args.forEach((v, i) => expected.writeUInt32LE(v >>> 0, 2048 - args.length * 4 + i * 4));
      expected.writeUInt32LE(pc + body.length - 1, 2048 - args.length * 4 - 4);
      e.guest_write32(stack, 0);
      const saved = { ebx: 0x12345678, ebp: 0x456789ab, esi: 0x23456789, edi: 0x3456789a };
      for (const [reg, value] of Object.entries(saved)) e['set_' + reg](value);
      e.set_eax(0x81234567); e.set_esp(stack); e.clear_yield(); e.set_eip(pc);
      for (let n = 0; n < 64 && e.get_eip(); n++) {
        e.run(64);
        if (e.get_yield_reason()) {
          assert.equal(e.get_yield_reason(), 5, 'only DLL unload yield');
          const outcome = require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer });
          assert(outcome && !outcome.terminal, 'DLL unload serviced');
        }
      }
      assert.equal(e.get_eip(), 0, 'finite compiled x86 return');
      assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall removes exactly all arguments');
      assert.deepEqual(bytes(stackBase, 4096), expected, 'complete call stack guards');
      for (const [reg, value] of Object.entries(saved)) assert.equal(e['get_' + reg]() >>> 0, value, reg);
      assert.equal(e.guest_span_cursor_bytes(), 0, 'no retained spans');
      assert.equal(e.guest_span_overflow_count(), 0, 'no span overflow');
      calls++; return e.get_eax() >>> 0;
    };
    const kernel = call(e.guest_read32(iat('GetModuleHandleA')), [str('kernel32.dll')]); assert(kernel);
    dll = call(e.guest_read32(iat('LoadLibraryA')), [str('gdi32.dll')]); assert(dll);
    api = (name, ...args) => {
      if (!entries[name]) {
        entries[name] = call(e.guest_read32(iat('GetProcAddress')),
          [/^(Heap|GetLastError|SetLastError)$/.test(name) || /^Heap/.test(name) ? kernel : dll, str(name)]);
        assert(entries[name], name + ' public export');
      }
      return call(entries[name], args);
    };
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    const sharedAlloc = n => {
      const p = api('HeapAlloc', heap, 8, n); assert(p); sharedAllocations.push(p);
      assert(p >= 0x80000000 && p < 0x81000000, 'actual allocated HEAP_SHARED address');
      assert.equal(api('HeapSize', heap, 0, p), n);
      assert.equal(api('HeapValidate', heap, 0, p), 1); return p;
    };
    const linear = alloc(112), shared = sharedAlloc(112), unrelated = sharedAlloc(73);
    assert(linear < 0x80000000, 'process-linear control'); assert.notEqual(shared, unrelated);
    const decoy = Buffer.from(Array.from({ length: 73 }, (_, i) => (0xe3 + i * 7) & 255));
    put(unrelated, decoy);
    dc = api('CreateCompatibleDC', 0); assert(dc, 'authored DC');
    assert.equal(api('GetPixelFormat', dc), 0, 'query does not require selecting a format');
    isolatedDC = api('CreateCompatibleDC',0); assert(isolatedDC && isolatedDC !== dc);
    const modes = mode === 'all' ? ['choose', 'set'] : [mode];
    const inputs = [['linear', linear, shared]];
    if (!onlyLinear) inputs.push(['shared', shared, linear]);
    const seedError = 0x12345678;
    const pfd = Buffer.from('28000100250000000018000000000000000000000000001808000000000000000000000000000000', 'hex');
    assert.equal(pfd.length, 40);
    function checked(name, args, expected, label) {
      const guardBefore = [bytes(linear,112),bytes(shared,112),bytes(unrelated,73)];
      api('SetLastError', seedError);
      assert.equal(api(name, ...args), expected, label);
      assert.equal(api('GetLastError'), seedError, label + ' LastError preserved');
      assert.deepEqual([bytes(linear,112),bytes(shared,112),bytes(unrelated,73)],
        guardBefore, label + ' all input/other allocations immutable');
      queries++;
    }
    for (const kind of modes) {
      assert(['choose','set'].includes(kind));
      if (kind === 'set') {
        for (const index of [0,2,0xffffffff]) {
          checked('SetPixelFormat',[dc,index,0],0,'unselected invalid index');
          assert.equal(api('GetPixelFormat',dc),0,'failure leaves DC unselected');
        }
        checked('SetPixelFormat',[dc,1,0],1,'initial NULL descriptor');
      }
      for (const [label, p, inactive] of inputs) {
        // Every possible DWORD alignment plus exact allocation tail.
        for (const offset of [32,33,34,35,72]) {
          for (const [variant, size, version] of [['valid',40,1],['size0',0,1],
            ['size39',39,1],['size41',41,1],['version0',40,0],['version2',40,2]]) {
            const expected = Buffer.from(Array.from({length:112}, (_,i)=>(i*19+queries*7+0x43)&255));
            const literal = Buffer.from(pfd); literal.writeUInt16LE(size); literal.writeUInt16LE(version,2);
            // Deliberately conflicting ignored selection fields retain the single-format policy.
            if (variant !== 'valid') literal.fill(0xff,4);
            literal.copy(expected,offset); put(p, expected);
            const other = bytes(inactive,112);
            const name = kind === 'choose' ? 'ChoosePixelFormat' : 'SetPixelFormat';
            const args = kind === 'choose' ? [dc,p+offset] : [dc,1,p+offset];
            checked(name,args,kind === 'choose' && variant !== 'valid' ? 0 : 1,
              kind+' '+label+' '+variant+' offset='+offset);
            assert.deepEqual(bytes(p,112), expected, 'full input allocation immutable');
            assert.deepEqual(bytes(inactive,112), other, 'full inactive allocation immutable');
            assert.deepEqual(bytes(unrelated,73), decoy, 'unrelated shared allocation immutable');
            if (kind === 'set') {
              checked('SetPixelFormat',[dc,2,p+offset],0,'unsupported index');
              assert.equal(api('GetPixelFormat',dc),1,'failed set preserves selected format');
            }
          }
        }
        console.log(JSON.stringify({kind,label,queries,passed:true}));
      }
      if (kind === 'choose') {
        // The current core consumes exactly the two WORD header, not all 40
        // descriptor bytes. Check a header at an allocation's exact end.
        for (const [label,p] of inputs) {
          put(p+108,Buffer.from('28000100','hex'));
          checked('ChoosePixelFormat',[dc,p+108],1,label+' exact-end header only');
        }
      }
      checked(kind === 'choose' ? 'ChoosePixelFormat' : 'SetPixelFormat',
        kind === 'choose' ? [dc,0] : [dc,1,0], kind === 'choose' ? 0 : 1,'NULL descriptor');
      for (const badDC of [0,0xdeadbeef]) {
        for (const pointer of [0,linear+32,...(onlyLinear ? [] : [shared+32])]) {
          checked(kind === 'choose' ? 'ChoosePixelFormat' : 'SetPixelFormat',
            kind === 'choose' ? [badDC,pointer] : [badDC,1,pointer],0,'invalid DC');
        }
      }
      if (kind === 'set') {
        // No descriptor bytes exist here. SetPixelFormat must ignore ppfd.
        for (const pointer of [1,0xffffffff]) {
          checked('SetPixelFormat',[dc,1,pointer],1,'ignored unreadable descriptor');
          checked('SetPixelFormat',[dc,0,pointer],0,'bad index before ignored descriptor');
        }
        checked('SetPixelFormat',[dc,1,0],1,'repeat existing format');
      }
    }
    assert.equal(api('GetPixelFormat',isolatedDC),0,'other DC remains unselected');
    assert.equal(api('GetPixelFormat',dc),modes.includes('set') ? 1 : 0,'selection state');
  } finally {
    try {
      const errors = [], clean = f => { try { f(); } catch (error) { errors.push(error); } };
      if (isolatedDC) clean(() => assert.equal(api('DeleteDC',isolatedDC),1));
      if (dc) clean(() => { assert.equal(api('DeleteDC', dc), 1); assert.equal(api('DeleteDC', dc), 0, 'second DeleteDC rejects retired DC'); });
      for (const p of sharedAllocations.reverse()) clean(() => assert.equal(api('HeapFree', heap, 0, p), 1));
      if (heap) clean(() => assert.equal(api('HeapDestroy', heap), 1));
      if (dll) clean(() => assert.equal(call(e.guest_read32(iat('FreeLibrary')), [dll]), 1));
      for (const p of allocations.reverse()) clean(() => e.guest_free(p));
      assert.deepEqual(errors, [], 'all cleanup operations succeeded');
      assert.equal(e.guest_span_cursor_bytes(), 0, 'final spans closed');
      console.log('cleanup PASS DC/shared allocations/heap/DLL/guest allocations');
    } finally { if (hostCtx.stopAudio) hostCtx.stopAudio(); }
  }
  console.log(JSON.stringify({ passed: true, calls, queries, fullGuards: true,
    stdcall: true, nonvolatiles: true, resourcesClosed: true,
    moduleSHA256: crypto.createHash('sha256').update(wasm).digest('hex') }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
