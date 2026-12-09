#!/usr/bin/env node
'use strict';
// Windows98 game/API compatibility; authored guest calls, no external media.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const { exportStore } = require('../lib/storage');

async function main() {
  const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
  const { exports: e, memory, hostCtx } = await bootRenderHarness({
    fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm),
  });
  const allocations = [], sharedAllocations = [], entries = {}, inputs = [];
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const str = s => { const b = Buffer.from(s + '\0'); const p = alloc(b.length); put(p, b); return p; };
  const guardedInput = literal => {
    const b = Buffer.alloc(64, 0x37), p = alloc(64); literal.copy(b, 16); put(p, b);
    inputs.push([p, b]); return p + 16;
  };
  const target = 'c:\\shared.ini', vfs = hostCtx.vfs;
  const hadTarget = vfs.files.has(target), previousTarget = vfs.files.get(target);
  const storeBefore = exportStore(), ioBefore = new Map(vfs._threadIo);
  // [Save]\r\nSlot=Az7_qP\r\n. Explicit bytes, independent of production parsing.
  const source = Buffer.from('5b536176655d0d0a536c6f743d417a375f71500d0a', 'hex');
  const entry = { data: source, attrs: 0x80 };
  let heap = 0, calls = 0, queries = 0, api;
  try {
    const pe = makeFixture(); new Uint8Array(memory.buffer).set(pe, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length)), 'authored PE process'); e.set_api_log(0);
    const stackBase = alloc(4096), stack = stackBase + 2048, pc = alloc(128);
    const call = (address, args) => {
      const body = [], word = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b); };
      for (const v of args.slice().reverse()) { body.push(0x68); word(v); }
      body.push(0xba); word(address); body.push(0xff, 0xd2, 0xc3);
      assert(body.length <= 128); put(pc, body);
      const expected = Buffer.alloc(4096, 0x6d); put(stackBase, expected);
      expected.writeUInt32LE(0, 2048);
      args.forEach((v, i) => expected.writeUInt32LE(v >>> 0, 2048 - args.length * 4 + i * 4));
      expected.writeUInt32LE(pc + body.length - 1, 2048 - args.length * 4 - 4);
      e.guest_write32(stack, 0);
      const saved = { ebx: 0x12345678, ebp: 0x456789ab, esi: 0x23456789, edi: 0x3456789a };
      for (const [reg, value] of Object.entries(saved)) e['set_' + reg](value);
      e.set_eax(0x81234567); e.set_esp(stack); e.clear_yield(); e.set_eip(pc);
      for (let n = 0; n < 64 && e.get_eip(); n++) {
        e.run(64); assert.equal(e.get_yield_reason(), 0, 'resident synchronous public call');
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
    api = (name, ...args) => {
      if (!entries[name]) {
        entries[name] = call(e.guest_read32(iat('GetProcAddress')), [kernel, str(name)]);
        assert(entries[name], name + ' public export prerequisite');
      }
      return call(entries[name], args);
    };
    vfs.files.set(target, entry);
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    const sharedAlloc = n => {
      const p = api('HeapAlloc', heap, 8, n); assert(p); sharedAllocations.push(p);
      assert(p >= 0x80000000 && p < 0x81000000, 'actual allocated HEAP_SHARED address');
      assert.equal(api('HeapSize', heap, 0, p), n);
      assert.equal(api('HeapValidate', heap, 0, p), 1); return p;
    };
    const linear = alloc(64), shared = sharedAlloc(64), unrelated = sharedAlloc(73);
    assert(linear < 0x80000000, 'process-linear control'); assert.notEqual(shared, unrelated);
    const decoy = Buffer.from(Array.from({ length: 73 }, (_, i) => (0xe3 + i * 7) & 255));
    put(unrelated, decoy); put(linear, Buffer.alloc(64, 0x91)); put(shared, Buffer.alloc(64, 0x72));
    const cases = [
      ['A', '5361766500', '536c6f7400', '433a5c7368617265642e696e6900', '417a375f715000'],
      ['W', '53006100760065000000', '53006c006f0074000000',
        '43003a005c007300680061007200650064002e0069006e0069000000', '41007a0037005f00710050000000'],
    ];
    for (const [suffix, sectionHex, keyHex, pathHex, outputHex] of cases) {
      if (process.argv.includes('--wide-only') && suffix !== 'W') continue;
      const section = guardedInput(Buffer.from(sectionHex, 'hex'));
      const key = guardedInput(Buffer.from(keyHex, 'hex'));
      const file = guardedInput(Buffer.from(pathHex, 'hex'));
      const literal = Buffer.from(outputHex, 'hex'), outputs = [];
      for (const [label, p, inactive] of [['linear', linear, shared], ['shared', shared, linear]]) {
        const expected = Buffer.from(Array.from({ length: 64 }, (_, i) => (0x53 + i * 17 + queries * 29) & 255));
        expected.fill(0xa7, 24, 24 + literal.length); put(p, expected);
        const inactiveBefore = bytes(inactive, 64); literal.copy(expected, 24);
        const name = 'GetPrivateProfileString' + suffix;
        const count = api(name, section, key, 0, p + 24, 7, file);
        assert.equal(count, 6, name + '/' + label + ' count excludes NUL');
        assert.deepEqual(bytes(p, 64), expected, name + '/' + label + ' literal/NUL/full allocation guards');
        assert.deepEqual(bytes(inactive, 64), inactiveBefore, 'full inactive buffer unchanged');
        assert.deepEqual(bytes(unrelated, 73), decoy, 'full unrelated allocation unchanged');
        for (const [input, original] of inputs) assert.deepEqual(bytes(input, 64), original, 'full input allocation unchanged');
        assert.equal(vfs.files.get(target), entry); assert.deepEqual(Buffer.from(entry.data), source);
        assert.deepEqual(exportStore(), storeBefore, 'resident read creates no persisted override');
        outputs.push(bytes(p + 24, literal.length)); queries++;
        console.log(JSON.stringify({ name, label, count, outputHex: outputs.at(-1).toString('hex'), fullGuards: true }));
      }
      assert.deepEqual(outputs[0], outputs[1], 'independently checked linear/shared bytes agree');
    }
    for (const p of sharedAllocations) assert.equal(api('HeapValidate', heap, 0, p), 1);
  } finally {
    const errors = [], clean = f => { try { f(); } catch (error) { errors.push(String(error.stack || error)); } };
    clean(() => { if (hadTarget) vfs.files.set(target, previousTarget); else vfs.files.delete(target); });
    clean(() => assert.equal(vfs.files.get(target), previousTarget, 'VFS entry restored'));
    clean(() => assert.equal(vfs.files.has(target), hadTarget));
    clean(() => assert.deepEqual(exportStore(), storeBefore, 'persistent INI resources unchanged'));
    clean(() => {
      for (const [id] of vfs._threadIo) if (!ioBefore.has(id)) vfs.releaseIoState(id);
      assert.deepEqual(new Map(vfs._threadIo), ioBefore, 'VFS IO resources restored');
    });
    for (const p of sharedAllocations.reverse()) clean(() => assert.equal(api('HeapFree', heap, 0, p), 1));
    if (heap) clean(() => assert.equal(api('HeapDestroy', heap), 1));
    for (const p of allocations.reverse()) clean(() => e.guest_free(p));
    clean(() => assert.equal(e.guest_span_cursor_bytes(), 0));
    if (hostCtx.stopAudio) clean(() => hostCtx.stopAudio());
    console.log(JSON.stringify({ cleanup: errors.length === 0, errors, calls, queries,
      vfsRestored: vfs.files.get(target) === previousTarget, heapDLLGuestResourcesClosed: errors.length === 0 }));
    assert.deepEqual(errors, [], 'all cleanup operations succeeded');
  }
  console.log(JSON.stringify({ passed: true, calls, queries, fullGuards: true, stdcall: true,
    nonvolatiles: true, moduleSHA256: crypto.createHash('sha256').update(wasm).digest('hex') }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
