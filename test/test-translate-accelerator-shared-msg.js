#!/usr/bin/env node
'use strict';
// Guest Win98 keyboard API compatibility only, never real-user input capture.
// Public x86 CreateAcceleratorTableA/TranslateAcceleratorA and actual callbacks.
// The literal oracle is independent of the production matcher and handler.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

async function main() {
  const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
  const { exports: e, memory, renderer, hostCtx } = await bootRenderHarness({
    fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm),
  });
  const allocations = [], sharedAllocations = [], entries = {};
  let dll = 0, heap = 0, hwnd = 0, registered = false, calls = 0, queries = 0;
  const tables = []; let wndproc = 0, callbackEntries = 0;
  let api, cls, call;
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const str = s => { const b = Buffer.from(s + '\0'); const p = alloc(b.length); put(p, b); return p; };
  try {
    const pe = makeFixture();
    new Uint8Array(memory.buffer).set(pe, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length)), 'authored PE process'); e.set_api_log(0);
    const stackBase = alloc(4096), stack = stackBase + 2048, pc = alloc(128);
    call = (entry, args, callback = false) => {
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
      for (let n = 0; n < 4096 && e.get_eip(); n++) {
        if (e.get_eip() === wndproc) { assert.equal(e.guest_span_cursor_bytes(), 0, "no span across guest callback"); callbackEntries++; }
        e.run(1);
        if (e.get_yield_reason()) {
          assert.equal(e.get_yield_reason(), 5, 'only DLL unload yield');
          const outcome = require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer });
          assert(outcome && !outcome.terminal, 'DLL unload serviced');
        }
      }
      assert.equal(e.get_eip(), 0, 'finite x86 return');
      assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall removes exactly all arguments');
      // Window callbacks legitimately use the stack below the original frame.
      if (callback) { assert.deepEqual(bytes(stackBase, 256), expected.subarray(0, 256), "lower stack guards"); }
      if (callback) assert.deepEqual(bytes(stack, 2048), expected.subarray(2048), 'upper stack guards');
      else assert.deepEqual(bytes(stackBase, 4096), expected, 'complete call stack guards');
      for (const [reg, value] of Object.entries(saved)) assert.equal(e['get_' + reg]() >>> 0, value, reg);
      assert.equal(e.guest_span_cursor_bytes(), 0, 'no retained spans');
      assert.equal(e.guest_span_overflow_count(), 0, 'no span overflow');
      calls++; return e.get_eax() >>> 0;
    };
    const kernel = call(e.guest_read32(iat('GetModuleHandleA')), [str('kernel32.dll')]); assert(kernel);
    dll = call(e.guest_read32(iat('LoadLibraryA')), [str('user32.dll')]); assert(dll);
    api = (name, ...args) => {
      if (!entries[name]) {
        entries[name] = call(e.guest_read32(iat('GetProcAddress')),
          [/^(Heap|SetLastError|GetLastError)/.test(name) ? kernel : dll, str(name)]);
        assert(entries[name], name + ' public export');
      }
      return call(entries[name], args, /^(CreateWindowExA|DestroyWindow|TranslateAcceleratorA)$/.test(name));
    };
    const resolve = name => {
      if (!entries[name]) entries[name] = call(e.guest_read32(iat('GetProcAddress')), [dll, str(name)]);
      assert(entries[name], name); return entries[name];
    };
    const table = rows => {
      const source = alloc(rows.length * 6), original = Buffer.alloc(rows.length * 6, 0xcc);
      rows.forEach(([flags, key, command], i) => {
        original[i * 6] = flags; original.writeUInt16LE(key, i * 6 + 2);
        original.writeUInt16LE(command, i * 6 + 4);
      });
      put(source, original);
      const h = api('CreateAcceleratorTableA', source, rows.length); assert(h); tables.push(h);
      assert.deepEqual(bytes(source, original.length), original, 'ACCEL source preserved'); return h;
    };
    const variants = table([[1, 0x4b, 0x1234], [5, 0x4b, 0x1235],
      [9, 0x4b, 0x1236], [13, 0x4b, 0x1237]]);
    const alt = table([[17, 0x4b, 0x3456], [1, 0x4b, 0x4567]]);
    const system = table([[1, 0x4b, 0xf060]]);
    const nestedTable = table([[1, 0x4e, 0x2345]]);
    const chord = table([[13, 0x4b, 0x5678]]);
    const ascii = table([[0, 0x71, 0x6789]]);
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    const sharedAlloc = n => {
      const p = api('HeapAlloc', heap, 8, n); assert(p); sharedAllocations.push(p);
      assert(p >= 0x80000000 && p < 0x81000000, 'actual allocated HEAP_SHARED authority');
      assert.equal(api('HeapSize', heap, 0, p), n);
      assert.equal(api('HeapValidate', heap, 0, p), 1); return p;
    };
    const linear = alloc(67), shared = sharedAlloc(67), unrelated = sharedAlloc(73);
    const nested = sharedAlloc(28), nestedLinear = alloc(28), nestedArg = alloc(4);
    const log = alloc(128), count = alloc(4), reenter = alloc(4), nestedResult = alloc(4);
    const unrelatedBytes = Buffer.alloc(73, 0xa7); put(unrelated, unrelatedBytes);
    const nestedBytes = Buffer.alloc(28);
    [0x76543210, 0x100, 0x4e, 0x00250001, 0x12345678, 123, 456]
      .forEach((v, i) => nestedBytes.writeUInt32LE(v, i * 4));
    put(nested, nestedBytes); put(nestedLinear, nestedBytes);
    // Authored stdcall window procedure: record literal arguments, then make
    // one nested public TranslateAcceleratorA call when requested. Only the
    // volatile EAX/ECX/EDX registers are used. RET 16 returns an arbitrary
    // LRESULT so the accelerator must supply its own BOOL success.
    wndproc = alloc(256);
    const code = [], word = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); code.push(...b); };
    const emit = (...b) => code.push(...b);
    emit(0x8b, 0x0d); word(count); emit(0xc1, 0xe1, 4, 0x81, 0xc1); word(log);
    for (let i = 0; i < 4; i++) emit(0x8b, 0x44, 0x24, 4 + i * 4, 0x89, 0x41, i * 4);
    emit(0xff, 0x05); word(count);
    emit(0x83, 0x3d); word(reenter); emit(1, 0x0f, 0x85); const skip = code.length; word(0);
    emit(0xc7, 0x05); word(reenter); word(0);
    emit(0xff, 0x35); word(nestedArg); emit(0x68); word(nestedTable);
    emit(0xff, 0x74, 0x24, 12); // original hwnd, after two pushes
    emit(0xb8); word(resolve('TranslateAcceleratorA')); emit(0xff, 0xd0, 0xa3); word(nestedResult);
    const finish = code.length;
    emit(0xb8); word(0xdeadbeef); emit(0xc2, 16, 0);
    const callback = Buffer.from(code); callback.writeInt32LE(finish - skip - 4, skip); put(wndproc, callback);
    cls = str('TranslateAccelSharedMSG_2820'); const wc = alloc(40);
    put(wc, Buffer.alloc(40)); e.guest_write32(wc + 4, wndproc);
    e.guest_write32(wc + 16, 0x400000); e.guest_write32(wc + 36, cls);
    assert(api('RegisterClassA', wc)); registered = true;
    hwnd = api('CreateWindowExA', 0, cls, str('Guest accelerator fixture'), 0x80000000,
      31, 47, 237, 139, 0, 0, 0x400000, 0); assert(hwnd);
    const rows = [
      { name: 'ordinary', h: variants, cmd: 0x11234 },
      { name: 'Shift', h: variants, mods: 1, cmd: 0x11235 },
      { name: 'Ctrl', h: variants, mods: 2, cmd: 0x11236 },
      { name: 'Shift+Ctrl', h: variants, mods: 3, cmd: 0x11237 },
      { name: 'queued Alt context after release', h: alt, msg: 0x104, lp: 0x20000001, cmd: 0x13456 },
      { name: 'SYSKEYDOWN no context with live Alt', h: alt, msg: 0x104, mods: 4, cmd: 0x14567 },
      { name: 'KEYDOWN live Alt', h: alt, mods: 4, cmd: 0x13456 },
      { name: 'system command origin', h: system, cmd: 0xf060, out: 0x112 },
      { name: 'ASCII mapping', h: ascii, key: 0x51, cmd: 0x16789 },
      { name: 'exact modifiers reject', h: chord, mods: 1 },
      { name: 'key up', h: variants, msg: 0x101 },
      { name: 'system key up', h: variants, msg: 0x105 },
      { name: 'character', h: variants, msg: 0x102 },
      { name: 'unrelated message', h: variants, msg: 0x111 },
      { name: 'wrong key', h: variants, key: 0x5a },
      { name: 'unknown table', h: 0x7fff1234 },
      { name: 'null table', h: 0 },
      { name: 'null MSG', h: variants, nullMsg: true },
      { name: 'reentrant shared MSG callback', h: variants, cmd: 0x11234, nested: true },
    ];
    // All four byte alignments and exact allocation-tail MSG. Run every linear
    // control before the first shared query so baseline failure is attributable.
    for (const [label, p, other] of [['linear', linear, shared], ['shared', shared, linear]]) {
      for (const offset of [16, 17, 18, 19, 39]) for (const row of rows) {
        const expected = Buffer.from(Array.from({ length: 67 }, (_, i) => (i * 13 + queries * 17) & 255));
        const message = Buffer.alloc(28);
        // MSG.hwnd is deliberately different: the API's hwnd selects delivery.
        [0x76543210, row.msg ?? 0x100, row.key ?? 0x4b, row.lp ?? 0x00250001,
          0xa1b2c3d4, 0xfffffff1, 0x12345678].forEach((v, i) => message.writeUInt32LE(v >>> 0, i * 4));
        message.copy(expected, offset); put(p, expected); const inactive = bytes(other, 67);
        for (const [i, vk] of [16, 17, 18].entries()) renderer.pokeKeyDownState(vk, !!((row.mods || 0) & (1 << i)));
        put(log, Buffer.alloc(128, 0xcd)); e.guest_write32(count, 0);
        e.guest_write32(reenter, row.nested ? 1 : 0); e.guest_write32(nestedResult, 0xabcdef01);
        e.guest_write32(nestedArg, label === 'linear' ? nestedLinear : nested);
        api('SetLastError', 0x13572468);
        const beforeCallbacks = callbackEntries;
        console.log(JSON.stringify({ begin: row.name, label, offset, queries }));
        const result = api('TranslateAcceleratorA', hwnd, row.h, row.nullMsg ? 0 : p + offset);
        assert.equal(result, row.cmd === undefined ? 0 : 1, row.name + ' exact BOOL');
        assert.equal(api('GetLastError'), 0x13572468, 'LastError preserved');
        const expectedRecords = row.cmd === undefined ? [] : [[hwnd, row.out ?? 0x111, row.cmd, 0]];
        if (row.nested) expectedRecords.push([hwnd, 0x111, 0x12345, 0]);
        assert.equal(e.guest_read32(count), expectedRecords.length, 'synchronous literal callback count');
        expectedRecords.forEach((record, i) => assert.deepEqual(
          Array.from({ length: 4 }, (_, j) => e.guest_read32(log + i * 16 + j * 4) >>> 0), record,
          row.name + ' literal callback arguments'));
        assert.deepEqual(bytes(log + expectedRecords.length * 16, 128 - expectedRecords.length * 16),
          Buffer.alloc(128 - expectedRecords.length * 16, 0xcd), 'callback record guards');
        // WM_SYSCOMMAND uses the existing synchronous nested send loop; the
        // ordinary path exposes its callback EIP to this outer stepping loop.
        if (!row.out) assert(callbackEntries - beforeCallbacks >= expectedRecords.length, 'actual x86 callbacks observed');
        if (row.nested) assert.equal(e.guest_read32(nestedResult), 1, 'nested public translation BOOL');
        assert.deepEqual(bytes(p, 67), expected, 'MSG and every allocation guard unchanged');
        assert.deepEqual(bytes(other, 67), inactive, 'inactive input unchanged');
        assert.deepEqual(bytes(nested, 28), nestedBytes, 'nested MSG unchanged');
        assert.deepEqual(bytes(nestedLinear, 28), nestedBytes, 'linear nested MSG unchanged');
        assert.deepEqual(bytes(unrelated, 73), unrelatedBytes, 'unrelated shared allocation unchanged');
        queries++;
      }
    }
    assert.equal(queries, rows.length * 10);
    for (const p of sharedAllocations) assert.equal(api('HeapValidate', heap, 0, p), 1);
  } finally {
    try {
      const errors = [], clean = f => { try { f(); } catch (error) { errors.push(error); } };
      for (const vk of [16, 17, 18]) renderer.pokeKeyDownState(vk, false);
      if (hwnd) clean(() => { assert.equal(api('DestroyWindow', hwnd), 1); assert.equal(api('IsWindow', hwnd), 0);
        assert(!renderer.windows[hwnd], 'renderer window retired'); });
      if (registered) clean(() => assert.equal(api('UnregisterClassA', cls, 0x400000), 1));
      for (const h of tables.reverse()) clean(() => assert.equal(api('DestroyAcceleratorTable', h), 1));
      for (const p of sharedAllocations.reverse()) clean(() => assert.equal(api('HeapFree', heap, 0, p), 1));
      if (heap) clean(() => assert.equal(api('HeapDestroy', heap), 1));
      if (dll) clean(() => assert.equal(call(e.guest_read32(iat('FreeLibrary')), [dll]), 1));
      for (const p of allocations.reverse()) clean(() => e.guest_free(p));
      assert.deepEqual(errors, [], 'all cleanup operations succeeded');
      assert.equal(e.guest_span_cursor_bytes(), 0, 'final spans closed');
      console.log('cleanup PASS window/class/tables/shared allocations/heap/DLL/guest allocations');
    } finally { if (hostCtx.stopAudio) hostCtx.stopAudio(); }
  }
  console.log(JSON.stringify({ passed: true, calls, queries, callbackEntries, fullGuards: true,
    stdcall: true, nonvolatiles: true, resourcesClosed: true,
    moduleSHA256: crypto.createHash('sha256').update(wasm).digest('hex') }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
