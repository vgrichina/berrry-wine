'use strict';
// Win98 guest API compatibility, through literal x86 calls to public exports.
// Contract/layout: Microsoft GetStartupInfoA/W and STARTUPINFOA/W documentation:
// https://learn.microsoft.com/windows/win32/api/processthreadsapi/nf-processthreadsapi-getstartupinfow
// https://learn.microsoft.com/windows/win32/api/processthreadsapi/ns-processthreadsapi-startupinfoa
// The runtime currently supplies only show state. Zero unused fields below are
// this emulator's boot contract, not claims about arbitrary Windows parents.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { checkLoadPeEntry, applyStartupShow } = require('../lib/process-boot');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const names = process.argv.includes('--wide-first')
  ? ['GetStartupInfoW', 'GetStartupInfoA'] : ['GetStartupInfoA', 'GetStartupInfoW'];
let calls = 0, outputs = 0;
const put = (e, p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
const bytes = (e, p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
function expectedInfo(show) {
  // Every byte independently authored; no production initializer/layout helper.
  const b = Buffer.alloc(68);
  b.writeUInt32LE(68, 0); b.writeUInt32LE(1, 44); b.writeUInt16LE(show, 48);
  return b;
}
async function processFixture(module, pid, startup) {
  const h = await bootRenderHarness({ fonts: 'none', prebuiltModule: module });
  const e = h.exports, allocations = [], virtual = [], peers = [h];
  // The host publishes startup data BEFORE the public PE load, as at launch.
  applyStartupShow(e, startup);
  const pe = makeFixture(); new Uint8Array(h.memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length)), 'public PE entry must be valid');
  e.set_api_log(0); e.set_process_id(pid);
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const str = s => { const b = Buffer.from(s + '\0'); const p = alloc(b.length); put(e, p, b); return p; };
  const stackBase = alloc(4096), stack = stackBase + 2048, pc = alloc(128);
  function call(cpu, entry, args) {
    const body = [], word = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b); };
    for (const arg of args.slice().reverse()) { body.push(0x68); word(arg); }
    body.push(0xba); word(entry); body.push(0xff, 0xd2, 0xc3);
    assert(body.length <= 128); put(cpu, pc, body); cpu.invalidate_code_range(pc, 128);
    const expected = Buffer.alloc(4096, 0x6d); put(cpu, stackBase, expected);
    expected.writeUInt32LE(0, 2048); cpu.guest_write32(stack, 0);
    args.forEach((v, i) => expected.writeUInt32LE(v >>> 0, 2048 - args.length * 4 + i * 4));
    expected.writeUInt32LE(pc + body.length - 1, 2048 - args.length * 4 - 4);
    const saved = { ebx: 0x12345678, ebp: 0x456789ab, esi: 0x23456789, edi: 0x3456789a };
    for (const [reg, value] of Object.entries(saved)) cpu['set_' + reg](value);
    cpu.set_eax(0x81234567); cpu.set_esp(stack); cpu.clear_yield(); cpu.set_eip(pc);
    for (let n = 0; n < 32 && cpu.get_eip(); n++) {
      cpu.run(64); assert.equal(cpu.get_yield_reason(), 0, 'synchronous public call');
    }
    assert.equal(cpu.get_eip(), 0, 'finite guest continuation');
    assert.equal(cpu.get_esp() >>> 0, stack + 4, 'stdcall removes exactly its arguments');
    assert.deepEqual(bytes(cpu, stackBase, 4096), expected, 'all caller stack bytes');
    assert.deepEqual(bytes(cpu, pc, body.length), Buffer.from(body), 'caller code unchanged');
    for (const [reg, value] of Object.entries(saved)) assert.equal(cpu['get_' + reg]() >>> 0, value, reg);
    assert.equal(cpu.guest_span_cursor_bytes(), 0); assert.equal(cpu.guest_span_overflow_count(), 0);
    calls++; return cpu.get_eax() >>> 0;
  }
  const kernel = call(e, e.guest_read32(iat('GetModuleHandleA')), [str('kernel32.dll')]); assert(kernel);
  const entries = {};
  for (const name of [...names, 'HeapCreate', 'HeapAlloc', 'HeapSize', 'HeapValidate', 'HeapFree', 'HeapDestroy',
    'VirtualAlloc', 'VirtualFree', 'GetCurrentThreadId', 'GetCurrentProcessId', 'SetLastError', 'GetLastError']) {
    entries[name] = call(e, e.guest_read32(iat('GetProcAddress')), [kernel, str(name)]); assert(entries[name], name);
  }
  const api = (cpu, name, ...args) => call(cpu, entries[name], args);
  assert.equal(api(e, 'GetCurrentProcessId'), pid);
  const heap = api(e, 'HeapCreate', 0x04000000, 4096, 0); assert(heap);
  const shared = api(e, 'HeapAlloc', heap, 8, 112); assert(shared >= 0x80000000 && shared < 0x81000000);
  assert.equal(api(e, 'HeapSize', heap, 0, shared), 112);
  assert.equal(api(e, 'HeapValidate', heap, 0, shared), 1);
  const linear = alloc(112), unrelated = alloc(89);
  const decoy = Buffer.alloc(89, 0x72); put(e, unrelated, decoy);
  // Valid guest-adjacent sparse allocations with a physical spacer: an affine
  // pointer assumption cannot accidentally pass these split-output cases.
  const reserve = p => { assert.equal(api(e, 'VirtualAlloc', p, 65536, 0x3000, 4), p); virtual.push(p); return p; };
  const first = reserve(0x30000000), spacer = reserve(0x28000000), second = reserve(0x30010000);
  assert.notEqual(e.guest_to_wasm(second) >>> 0, (e.guest_to_wasm(first) + 65536) >>> 0, 'nonaffine output mapping');
  const spacerGuard = Buffer.alloc(65536, 0xc7); put(e, spacer, spacerGuard);
  const layouts = [['linear', linear], ['shared', shared], ['sparse', first + 8192],
    ...[1, 2, 3, 4, 43, 44, 45, 48, 49, 50, 51, 52, 65, 67].map(n => ['split-' + n, second - n - 16])];
  const init = cpu => cpu.init_thread(15, e.get_image_base(), e.get_code_start(), e.get_code_end(),
    e.get_thunk_base(), e.get_thunk_end(), e.get_num_thunks(), e.get_rsrc_rva());
  async function thread(tid) {
    if (tid === 1) return e;
    const peer = await bootRenderHarness({ fonts: 'none', prebuiltModule: module, memory: h.memory });
    peers.push(peer);
    const cpu = peer.exports;
    cpu.init_thread(tid - 1, e.get_image_base(), e.get_code_start(), e.get_code_end(),
      e.get_thunk_base(), e.get_thunk_end(), e.get_num_thunks(), e.get_rsrc_rva());
    cpu.set_api_log(0); return cpu;
  }
  function audit(cpu, show, phase, selected = layouts) {
    const tid = api(cpu, 'GetCurrentThreadId'); assert(tid >= 1 && tid <= 16);
    assert.equal(api(cpu, 'GetCurrentProcessId'), pid, 'process identity across instances');
    // Both translations remain forbidden: no mirror/mapping weakening.
    assert.throws(() => cpu.guest_to_wasm(shared), /ESHAREDHEAP_LINEAR_ACCESS/);
    assert.throws(() => cpu.test_g2w_slow(shared), /ESHAREDHEAP_LINEAR_ACCESS/);
    for (const name of names) for (const [kind, p] of selected) {
      const label = `${phase}/TID${tid}/${name}/${kind}`;
      const expected = Buffer.alloc(112, (tid * 17 + outputs) % 254 + 1); put(cpu, p, expected);
      const inactive = p === shared ? linear : shared, inactiveGuard = Buffer.alloc(112, 0xb9);
      put(cpu, inactive, inactiveGuard);
      // Check the allocation really is readable/writable before the API call.
      assert.deepEqual(bytes(cpu, p, 112), expected, label + ' fixture mapping precondition');
      api(cpu, 'SetLastError', 0x87654321);
      api(cpu, name, p + 16); // VOID: no assertion on incidental EAX.
      assert.equal(api(cpu, 'GetLastError'), 0x87654321, label + ' last error');
      expectedInfo(show).copy(expected, 16);
      assert.deepEqual(bytes(cpu, p, 112), expected, label + ' all fields plus all 44 canary bytes');
      assert.deepEqual(bytes(cpu, inactive, 112), inactiveGuard, label + ' inactive output');
      assert.deepEqual(bytes(cpu, unrelated, 89), decoy, label + ' unrelated allocation');
      outputs++;
    }
    assert.deepEqual(bytes(cpu, spacer, 65536), spacerGuard, 'entire physical spacer unchanged');
    assert.equal(api(cpu, 'HeapSize', heap, 0, shared), 112);
    assert.equal(api(cpu, 'HeapValidate', heap, 0, shared), 1);
    console.log(`PASS ${phase} PID${pid} TID${tid} show=${show} A/W layouts=${selected.length}`);
  }
  // Caller data is neither input nor a size negotiation: poison includes cb.
  // Start with the originally failing path in either public encoding.
  audit(e, startup ?? 1, 'launch');
  return { e, api, audit, thread, init, linear, shared, layouts,
    async close() {
      assert.equal(api(e, 'HeapFree', heap, 0, shared), 1);
      assert.equal(api(e, 'HeapDestroy', heap), 1);
      for (const p of virtual.reverse()) assert.equal(api(e, 'VirtualFree', p, 0, 0x8000), 1);
      for (const p of allocations.reverse()) e.guest_free(p);
      for (const peer of peers) peer.hostCtx.stopAudio?.();
    } };
}
(async () => {
  const wasm = fs.readFileSync(process.argv.find(s => s.endsWith('.wasm')) || 'build/wine-assembly.wasm');
  const module = new WebAssembly.Module(wasm);
  const a = await processFixture(module, 3964);
  const cpus = [];
  for (let tid = 1; tid <= 16; tid++) {
    const cpu = await a.thread(tid); cpus.push(cpu);
    assert.equal(a.api(cpu, 'GetCurrentThreadId'), tid, 'REAL thread identity, not a local label');
    a.audit(cpu, 1, 'default');
  }
  // All supported runtime-owned SW commands. Writes by a non-main instance
  // must be visible to every real guest TID; querying does not consume them.
  for (const show of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 11]) {
    applyStartupShow(cpus[15], show);
    for (const cpu of cpus) a.audit(cpu, show, 'authored', a.layouts.slice(0, 3));
  }
  a.init(cpus[15]); assert.equal(a.api(cpus[15], 'GetCurrentThreadId'), 16);
  a.audit(cpus[15], 11, 'same-process rejoin');
  // Distinct memory/process: its default boot must not inherit process A.
  const b = await processFixture(module, 3965);
  b.audit(b.e, 1, 'isolated-default');
  applyStartupShow(b.e, 0); b.audit(b.e, 0, 'isolated-hide');
  b.audit(b.e, 0, 'B writes system allocation held by A', [['foreign-shared', a.shared]]);
  a.audit(cpus[15], 11, 'A unchanged by B');
  applyStartupShow(a.e, 3); a.audit(cpus[15], 3, 'A changed');
  b.audit(b.e, 0, 'B unchanged by A');
  await b.close(); await a.close();
  const c = await processFixture(module, 3966, 0);
  c.audit(c.e, 0, 'authored-hide survives PE load'); await c.close();
  console.log(JSON.stringify({ passed: true, calls, outputs, realTIDs: 16, outputBytes: 68,
    allCanaries: true, rawSharedMappingForbidden: true, resourcesClosed: true,
    moduleSHA256: crypto.createHash('sha256').update(wasm).digest('hex') }));
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
