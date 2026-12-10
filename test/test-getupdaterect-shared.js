'use strict';
// Public authored x86 callers and literal RECT expectations for emulated Win98.
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getupdaterect
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

async function main() {
  const wasm = fs.readFileSync(process.argv[2] || require('node:path').join(__dirname, '../build/wine-assembly.wasm'));
  console.log('module sha256', crypto.createHash('sha256').update(wasm).digest('hex'));
  const { exports: e, memory } = await bootRenderHarness({ fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm),
    beforeInstantiate: ctx => { ctx.sharedHeapOperation = require('../lib/shared-heap').systemOperation; },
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
  const stack = alloc(4096) + 2048;
  let calls = 0;
  function call(entry, args) {
    const body = [], dword = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b); };
    for (const arg of args.slice().reverse()) { body.push(0x68); dword(arg); }
    body.push(0xb8); dword(entry); body.push(0xff, 0xd0, 0xc3);
    const code = alloc(body.length); body.forEach((v, i) => e.guest_write8(code + i, v));
    const argBase = stack - args.length * 4, low = stack - 2048;
    w(low, 0x1234abcd); w(stack, 0); w(stack + 4, 0xabcd1234);
    const saved = { ebx: 0x12345678, esi: 0x23456789, edi: 0x3456789a, ebp: 0x456789ab };
    for (const [reg, v] of Object.entries(saved)) e[`set_${reg}`](v);
    e.set_esp(stack); e.clear_yield(); e.set_eip(code);
    for (let i = 0; i < 64 && e.get_eip(); i++) {
      e.run(64);
      if (e.get_yield_reason()) {
        assert.equal(e.get_yield_reason(), 5, 'only DLL unload yield');
        const outcome = require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer });
        assert(outcome && !outcome.terminal);
      }
    }
    assert.equal(e.get_eip(), 0, 'bounded guest return');
    assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall');
    assert.equal(r(low), 0x1234abcd); assert.equal(r(stack + 4), 0xabcd1234);
    assert.deepEqual(args.map((_, i) => r(argBase + i * 4)), args.map(v => v >>> 0), 'arguments');
    for (const [reg, v] of Object.entries(saved)) assert.equal(e[`get_${reg}`]() >>> 0, v, reg);
    assert.equal(e.guest_span_cursor_bytes(), 0, 'spans closed');
    calls++; return e.get_eax() >>> 0;
  }
  const dll = call(r(iat('LoadLibraryA')), [string('user32.dll')]); assert(dll);
  const kernel = call(r(iat('GetModuleHandleA')), [string('kernel32.dll')]); assert(kernel);
  const entries = {};
  function api(name, ...args) {
    if (!entries[name]) {
      entries[name] = call(r(iat('GetProcAddress')), [/^(Heap|SetLastError|GetLastError)/.test(name) ? kernel : dll, string(name)]);
      assert(entries[name], name);
    }
    return call(entries[name], args);
  }
  const linearOnly = process.argv[3] === 'linear';
  let heap = 0, shared = 0, root = 0, child = 0, queries = 0;
  const counts = { linear: 0, shared: 0, null: 0 };
  const put = (p, a) => a.forEach((v, i) => w(p + i * 4, v));
  const read = p => [0, 4, 8, 12].map(o => r(p + o));
  const bytes = p => Buffer.from(Array.from({ length: 160 }, (_, i) => e.guest_read8(p + i)));
  try {
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    shared = api('HeapAlloc', heap, 8, 160); assert(shared >= 0x80000000 && shared < 0x81000000);
    assert.equal(api('HeapSize', heap, 0, shared), 160);
    const bases = [alloc(160), shared], damage = alloc(16), fresh = alloc(16), ps = alloc(64);
    root = api('CreateWindowExA', 0, string('STATIC'), string('Update'), 0x90000000,
      0, 0, 120, 100, 0, 0, 0x400000, 0); assert(root);
    child = api('CreateWindowExA', 0, string('STATIC'), string('Child'), 0x50000000,
      5, 6, 80, 70, root, 0, 0x400000, 0); assert(child);
    function query(hwnd, kind, label, value, rectangle, erase = 0) {
      for (let alignment = 0; alignment < (kind < 0 ? 1 : 4); alignment++) {
        bases.forEach((p, k) => { for (let i = 0; i < 160; i++) e.guest_write8(p + i, (i * 17 + k * 31 + queries * 3) & 255); });
        const expected = bases.map(bytes), offset = 64 + alignment;
        if (kind >= 0 && rectangle) rectangle.forEach((v, i) => expected[kind].writeInt32LE(v, offset + i * 4));
        const tag = (kind < 0 ? 'null' : kind ? 'shared' : 'linear') + ' ' + label + ' alignment=' + alignment;
        console.log('CASE', tag);
        assert.equal(api('GetUpdateRect', hwnd, kind < 0 ? 0 : bases[kind] + offset, erase), value, tag + ' BOOL');
        bases.forEach((p, k) => assert.deepEqual(bytes(p), expected[k], tag + ' full allocation=' + k));
        assert.equal(e.get_sync_msg_depth(), 0, 'callbacks unwound');
        counts[kind < 0 ? 'null' : kind ? 'shared' : 'linear']++; queries++;
      }
    }
    for (const kind of linearOnly ? [0] : [0, 1]) {
      for (const [label, hwnd, other, full] of [
        ['main', root, child, [0, 0, 120, 100]], ['child', child, root, [0, 0, 80, 70]]]) {
        assert(api('ValidateRect', root, 0)); assert(api('ValidateRect', child, 0));
        query(hwnd, kind, label + ' clean', 0, [0, 0, 0, 0]);
        assert(api('RedrawWindow', hwnd, 0, 0, 2));
        query(hwnd, kind, label + ' internal paint only', 0, [0, 0, 0, 0]);
        put(damage, [3, 4, 17, 21]); assert(api('InvalidateRect', hwnd, damage, 0));
        query(hwnd, kind, label + ' dirty', 1, [3, 4, 17, 21]);
        query(hwnd, kind, label + ' repeat', 1, [3, 4, 17, 21]);
        query(other, kind, label + ' other clean', 0, [0, 0, 0, 0]);
        put(damage, [31, 33, 47, 52]); assert(api('InvalidateRect', hwnd, damage, 0));
        query(hwnd, kind, label + ' disjoint bounds', 1, [3, 4, 47, 52]);
        assert(api('ValidateRect', hwnd, 0));
        query(hwnd, kind, label + ' validated', 0, [0, 0, 0, 0]);
        put(damage, [-10, -20, 11, 13]); assert(api('InvalidateRect', hwnd, damage, 0));
        query(hwnd, kind, label + ' signed damage compatibility', 1, [-10, -20, 11, 13]);
        assert(api('ValidateRect', hwnd, 0)); assert(api('InvalidateRect', hwnd, 0, 0));
        query(hwnd, kind, label + ' full', 1, full);
        assert(api('ValidateRect', hwnd, 0));
        query(hwnd, kind, label + ' empty erase TRUE', 0, [0, 0, 0, 0], 1);
      }
    }
    assert(api('ValidateRect', root, 0));
    query(root, -1, 'clean', 0, null, 2);
    put(damage, [3, 4, 17, 21]); assert(api('InvalidateRect', root, damage, 0));
    query(root, -1, 'dirty', 1, null);
    const u32 = v => [v, v >>> 8, v >>> 16, v >>> 24].map(b => b & 255);
    const code = body => { const p = alloc(body.length); body.forEach((v, i) => e.guest_write8(p + i, v)); return p; };
    // Resolve these before assembling callback, without invoking an API with
    // made-up arguments. GetProcAddress itself is public guest code.
    for (const name of ['GetUpdateRect', 'InvalidateRect'])
      if (!entries[name]) entries[name] = call(r(iat('GetProcAddress')), [dll, string(name)]);
    const record = alloc(24);
    for (const kind of linearOnly ? [0] : [0, 1]) {
      const output = bases[kind] + 65;
      assert(api('SetWindowLongA', root, -4, code([0xb8, ...u32(1), 0xc2, 16, 0])));
      assert(api('BeginPaint', root, ps)); assert(api('EndPaint', root, ps));
      assert(api('ValidateRect', root, 0));
      put(damage, [3, 4, 17, 21]); put(fresh, [31, 33, 47, 52]); put(record, [0, 0, 0, 0, 0, 0]);
      const body = [0xff, 0x05, ...u32(record),
        ...[0, 4, 8, 12].flatMap(o => [0xa1, ...u32(output + o), 0xa3, ...u32(record + 4 + o)])];
      const invoke = (entry, args) => { for (const v of args.slice().reverse()) body.push(0x68, ...u32(v)); body.push(0xb8, ...u32(entry), 0xff, 0xd0); };
      invoke(entries.GetUpdateRect, [root, output, 2]);
      invoke(entries.InvalidateRect, [root, fresh, 1]);
      invoke(entries.GetUpdateRect, [root, output, 0]);
      body.push(0xa3, ...u32(record + 20), 0xb8, ...u32(1), 0xc2, 16, 0);
      // JE reaches erase body; every other message immediately returns TRUE.
      const callback = code([0x83, 0x7c, 0x24, 8, 0x14, 0x74, 8, 0xb8, ...u32(1), 0xc2, 16, 0, ...body]);
      assert(api('SetWindowLongA', root, -4, callback));
      assert(api('InvalidateRect', root, damage, 1));
      bases.forEach((p, k) => { for (let i = 0; i < 160; i++) e.guest_write8(p + i, (i * 19 + k) & 255); });
      const expected = bases.map(bytes);
      [3, 4, 47, 52].forEach((v, i) => expected[kind].writeInt32LE(v, 65 + i * 4));
      assert.equal(api('GetUpdateRect', root, output, 2), 1);
      assert.deepEqual(read(record), [1, 3, 4, 17], 'callback sees already-published output');
      assert.equal(r(record + 16), 21); assert.equal(r(record + 20), 1, 'nested BOOL');
      bases.forEach((p, k) => assert.deepEqual(bytes(p), expected[k], 'nested same-buffer output survives outer completion'));
      assert.equal(e.get_sync_msg_depth(), 0);
      assert(api('ValidateRect', root, 0));
      queries++;
    }
    assert.equal(counts.linear, 80); assert.equal(counts.shared, linearOnly ? 0 : 80); assert.equal(counts.null, 2);
  } catch (error) { console.error("PRIMARY", error.stack); throw error; } finally {
    if (root) { assert.equal(api('DestroyWindow', root), 1); root = child = 0; }
    if (shared) { assert.equal(api('HeapValidate', heap, 0, shared), 1); assert.equal(api('HeapFree', heap, 0, shared), 1); }
    if (heap) assert.equal(api('HeapDestroy', heap), 1);
    assert.equal(call(r(iat('FreeLibrary')), [dll]), 1);
    assert.equal(e.guest_span_cursor_bytes(), 0); assert.equal(e.guest_span_overflow_count(), 0);
    for (const p of allocations.reverse()) e.guest_free(p);
    console.log(JSON.stringify({ queries, counts, calls, resourcesClosed: true }));
  }
  console.log('PASS public GetUpdateRect literal RECTs, linear/shared/NULL, callback publication/reentry, full guards and ABI');
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
