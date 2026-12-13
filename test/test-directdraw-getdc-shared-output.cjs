'use strict';

// Authored guest graphics data only. Public DLL/COM calls execute real x86
// stdcall frames against an unmodified production module. No Windows oracle.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Worker } = require('node:worker_threads');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { GuestThreadHost } = require('../lib/guest-thread-host');

async function main() {
  const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
  console.log('module sha256', crypto.createHash('sha256').update(wasm).digest('hex'));
  const h = await bootRenderHarness({ fonts: 'none', width: 8, height: 8,
    prebuiltModule: new WebAssembly.Module(wasm) });
  const e = h.exports, pe = makeFixture();
  new Uint8Array(h.memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0); e.init_dx_com_thunks();
  const allocs = [], alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocs.push(p); return p; };
  const put = (p, bytes) => bytes.forEach((v, i) => e.guest_write8(p + i, v));
  const read = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const w = (p, v) => e.guest_write32(p, v), r = p => e.guest_read32(p) >>> 0;
  const zero = n => { const p = alloc(n); put(p, Buffer.alloc(n)); return p; };
  const str = s => { const b = Buffer.from(s + '\0'); const p = alloc(b.length); put(p, b); return p; };
  const guid = words => { const p = zero(16); words.forEach((v, i) => w(p + i * 4, v)); return p; };
  const stack = alloc(8192) + 4096;
  let calls = 0;
  function program(entry, args) {
    assert(entry, 'public callable');
    const body = [], word = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b); };
    for (const arg of args.slice().reverse()) { body.push(0x68); word(arg); }
    body.push(0xb8); word(entry); body.push(0xff, 0xd0, 0xc3);
    const pc = alloc(body.length); put(pc, body); return pc;
  }
  function call(entry, args) {
    const pc = program(entry, args); w(stack, 0); w(stack + 4, 0x456789ab);
    e.set_esp(stack); e.clear_yield(); e.set_eip(pc);
    for (let i = 0; i < 128 && e.get_eip(); i++) { e.run(1000); assert.equal(e.get_yield_reason(), 0); }
    assert.equal(e.get_eip(), 0, 'bounded guest return');
    assert.equal(e.get_esp() >>> 0, stack + 4, 'public stdcall');
    assert.equal(r(stack + 4), 0x456789ab); assert.equal(e.guest_span_cursor_bytes(), 0);
    calls++; return e.get_eax() >>> 0;
  }
  const dlls = {}, entries = {};
  for (const name of ['kernel32', 'ddraw', 'gdi32']) {
    dlls[name] = call(r(iat('LoadLibraryA')), [str(name + '.dll')]); assert(dlls[name]);
  }
  function entry(dll, name) {
    const key = dll + name;
    if (!entries[key]) entries[key] = call(r(iat('GetProcAddress')), [dlls[dll], str(name)]);
    assert(entries[key], name); return entries[key];
  }
  const api = (dll, name, ...args) => call(entry(dll, name), args);
  const k = (name, ...args) => api('kernel32', name, ...args);
  const gdi = (name, ...args) => api('gdi32', name, ...args);
  const target = (obj, slot) => r(r(obj) + slot * 4);
  const com = (obj, slot, ...args) => call(target(obj, slot), [obj, ...args]);
  const ok = value => assert.equal(value, 0);
  const observations = [], failures = [];
  function check(name, actual, expected) {
    const row = { name, pass: true };
    try { assert.deepEqual(actual, expected); } catch { Object.assign(row, { pass: false, actual, expected }); failures.push(name); }
    observations.push(row); console.log(JSON.stringify(row));
  }
  const out = zero(4);
  ok(api('ddraw', 'DirectDrawCreateEx', 0, out,
    guid([0x15e65ec0, 0x11d23b9c, 0x60002fb9, 0x5bea9797]), 0));
  const dd = r(out); ok(com(dd, 20, 0, 8));
  const desc = zero(124);
  for (const [o, v] of [[0, 124], [4, 0x1007], [8, 1], [12, 2], [72, 32], [76, 0x60], [84, 8], [104, 0x840]]) w(desc + o, v);
  ok(com(dd, 6, desc, out, 0)); const surface = r(out);
  ok(com(dd, 6, desc, out, 0)); const other = r(out);
  const lock = zero(124); w(lock, 124); ok(com(surface, 25, 0, lock, 1, 0));
  const bits = r(lock + 36), pitch = r(lock + 16);
  assert.equal(pitch, 4); put(bits, [17, 18, 0xd7, 0xd7]); ok(com(surface, 32, 0));
  const colors = zero(1024); put(colors + 68, [17, 34, 203, 0, 61, 177, 29, 0]);
  ok(com(dd, 5, 4, colors, out, 0)); const palette = r(out);
  ok(com(surface, 31, palette)); check('attachment owns palette reference', com(palette, 2), 1);
  const views = [];
  for (const [version, words] of [
    [1, [0x6c14db81, 0x11cea733, 0x200021a5, 0x60e50baf]],
    [2, [0x57805885, 0x11cf6eec, 0x23a84194, 0x270ec103]],
    [3, [0xda044e00, 0x11d069b2, 0xaa00d5a1, 0xbbdfb800]],
    [4, [0x0b2b8630, 0x11d0ad35, 0x6000a68e, 0x5bea9797]],
    [7, [0x06675a80, 0x11d23b9b, 0x60002fb9, 0x5bea9797]],
  ]) { ok(com(surface, 0, guid(words), out)); views.push({ version, obj: r(out) }); }
  const info = zero(40); w(info, 40); w(info + 4, 2); w(info + 8, -1); w(info + 12, 1 | (32 << 16));
  const bitmap = gdi('CreateDIBSection', 0, info, 0, out, 0, 0), destBits = r(out);
  const dest = gdi('CreateCompatibleDC', 0), old = gdi('SelectObject', dest, bitmap); assert(old);
  const heap = k('HeapCreate', 0x04000000, 4096, 0); assert(heap);
  const shared = k('HeapAlloc', heap, 8, 32); assert(shared >= 0x80000000 && shared < 0x81000000);
  const left = k('HeapAlloc', heap, 8, 8), right = k('HeapAlloc', heap, 8, 8);
  assert.equal(right, left + 8, 'independently live adjacent authority blocks');
  const linear = zero(32);
  for (const p of [0x30000000, 0x31000000, 0x30001000]) assert.equal(k('VirtualAlloc', p, 4096, 0x3000, 4), p);
  assert.notEqual(e.guest_to_wasm(0x30001000), e.guest_to_wasm(0x30000000) + 4096, 'non-affine backing');
  const outputs = [['ordinary', linear + 8], ['shared aligned', shared + 8], ['shared unaligned', shared + 9],
    ['shared last DWORD', shared + 28], ...[5, 6, 7].map(n => ['shared split ' + (8 - n), left + n]),
    ...[4093, 4094, 4095].map(n => ['sparse split ' + (4096 - n), 0x30000000 + n])];
  const dcBefore = e.gdi_dc_state_used();
  const transient = () => ({ used: e.gdi_dc_state_used(), cache: [...h.gdi.surfacePresentations.keys()].sort() });
  function guards(p) { put(p - 4, Buffer.alloc(12, 0xa5)); }
  function verifyOutput(label, p, success) {
    check(label + ' exact bytes and guards', read(p - 4, 12).toString('hex'), success ? 'a5a5a5a501002000a5a5a5a5' : 'a5'.repeat(12));
  }
  // The literal HDC follows the authored public object creation order: dd,
  // first surface, second surface. It is not calculated from a DX record.
  function exercise(label, obj, p) {
    guards(p); const hr = com(obj, 17, p); check(label + ' Acquire', hr, 0);
    verifyOutput(label, p, hr === 0);
    if (hr) return;
    check(label + ' literal HDC', read(p, 4).readUInt32LE(), 0x200001);
    const cache = h.gdi.surfacePresentations.get(0x200001); assert(cache); cache.flush();
    check(label + ' attached upload RGB', Array.from(cache.canvas.getContext('2d').getImageData(0, 0, 1, 1).data), [17, 34, 203, 255]);
    put(destBits, Buffer.alloc(8, 0xb9));
    assert.equal(gdi('BitBlt', dest, 0, 0, 2, 1, 0x200001, 0, 0, 0xcc0020), 1);
    check(label + ' literal converted BGRA', read(destBits, 8).toString('hex'), 'cb2211001db13d00');
    guards(p); check(label + ' repeated acquisition', com(surface, 17, p), 0x8876026c); verifyOutput(label + ' repeated', p, false);
    const held = transient();
    check(label + ' invalid output while held', com(obj, 17, 0), 0x80070057);
    check(label + ' held DC unchanged', transient(), held);
    check(label + ' foreign ReleaseDC', com(other, 26, 0x200001), 0x80070057);
    check(label + ' wrong HDC ReleaseDC', com(obj, 26, 0x200002), 0x80070057);
    check(label + ' ReleaseDC through original', com(surface, 26, 0x200001), 0);
    check(label + ' transient DC retired', e.gdi_dc_state_used(), dcBefore);
    guards(p); check(label + ' reacquire', com(obj, 17, p), 0); verifyOutput(label + ' reacquire', p, true);
    check(label + ' ReleaseDC through view', com(obj, 26, 0x200001), 0);
    w(lock, 124); check(label + ' later public Lock', com(surface, 25, 0, lock, 1, 0), 0);
    check(label + ' later public Unlock', com(surface, 32, 0), 0);
    check(label + ' source and pitch guards', read(bits, 4).toString('hex'), '1112d7d7');
  }
  for (const view of views) for (const [kind, p] of outputs) exercise('Surface' + view.version + ' ' + kind, view.obj, p);
  // Preserve the established INVALIDPARAMS policy without allocating any DC,
  // modifying a mapped prefix or changing an already-held lock.
  for (const p of [0, 0x32000000, 0x30001ffd, 0x30001ffe, 0x30001fff, 0xffffffff]) {
    put(0x30001ff9, Buffer.alloc(7, 0xa5)); const before = transient();
    check('invalid output ' + p, com(surface, 17, p), 0x80070057);
    check('invalid output atomic state ' + p, transient(), before);
    check('invalid output prefix ' + p, read(0x30001ff9, 7).toString('hex'), 'a5'.repeat(7));
  }
  // Production guest Worker + GuestRpc transport, with actual public TIDs
  // 1..16. Every shared access is brokered to the same system authority.
  const logs = [], remote = new GuestThreadHost({ module: h.module, memory: h.memory,
    hostImports: h.host, sigs: require('../lib/host-import-sigs.generated.json').sigs,
    clockIntervalMs: 0, countCalls: true, workerUrl: path.resolve(__dirname, '../lib/guest-worker.js'),
    log: s => logs.push(s) });
  const rpcStack = alloc(8192) + 4096; let link, worker;
  async function rpc(entry, args) {
    const pc = program(entry, args); w(rpcStack, 0);
    await remote.callExport('set_esp', rpcStack); await remote.callExport('clear_yield'); await remote.callExport('set_eip', pc);
    for (let i = 0; i < 128 && await remote.callExport('get_eip'); i++) {
      await remote.callExport('run', 1000); assert.equal(await remote.callExport('get_yield_reason'), 0);
    }
    assert.equal(await remote.callExport('get_eip'), 0); assert.equal((await remote.callExport('get_esp')) >>> 0, rpcStack + 4);
    assert.equal(await remote.callExport('guest_span_cursor_bytes'), 0); return (await remote.callExport('get_eax')) >>> 0;
  }
  const tid = entry('kernel32', 'GetCurrentThreadId'), blit = entry('gdi32', 'BitBlt');
  try {
    await remote.start(); link = remote.link; worker = link.worker; assert(worker instanceof Worker);
    for (let slot = 0; slot < 16; slot++) {
      await remote.callExport('init_thread', slot, e.get_image_base(), e.get_code_start(), e.get_code_end(), e.get_thunk_base(), e.get_thunk_end(), e.get_num_thunks(), 0);
      await remote.callExport('set_api_log', 0); check('production public TID ' + (slot + 1), await rpc(tid, []), slot + 1);
      const view = views[slot % views.length];
      for (const [kind, p] of [outputs[0], outputs[1], outputs[4 + slot % 3], ...outputs.slice(7, 10)]) {
        guards(p); const label = 'Worker TID ' + (slot + 1) + ' ' + kind;
        const hr = await rpc(target(view.obj, 17), [view.obj, p]); check(label + ' Acquire', hr, 0); verifyOutput(label, p, hr === 0);
        if (hr) continue;
        put(destBits, Buffer.alloc(8, 0xb9));
        check(label + ' BitBlt', await rpc(blit, [dest, 0, 0, 2, 1, 0x200001, 0, 0, 0xcc0020]), 1);
        check(label + ' BGRA', read(destBits, 8).toString('hex'), 'cb2211001db13d00');
        check(label + ' ReleaseDC', await rpc(target(surface, 26), [surface, 0x200001]), 0);
        check(label + ' retired DC', e.gdi_dc_state_used(), dcBefore);
      }
    }
  } finally {
    await remote.stop(); assert.equal(remote.link, null); assert.equal(worker?.threadId, -1);
    assert(link?._retirementComplete); assert.equal(remote._startingLinks.size, 0); assert.equal(remote._retirementLinks?.size || 0, 0);
  }
  check('production Worker errors', logs.filter(s => /error|unexpected|failed/i.test(s)), []);
  for (const view of views) check('release Surface' + view.version + ' view', com(view.obj, 2), view.obj === surface ? 1 : 0);
  // Balance the last acquisition before final COM Release, then verify the
  // surface attachment retires. Releasing a surface with an outstanding DC
  // is outside this acquisition/writeback regression's ownership contract.
  ok(com(surface, 20, out)); check('retained public palette identity', r(out), palette);
  guards(shared + 8); const last = com(surface, 17, shared + 8); check('last shared Acquire', last, 0);
  if (!last) check('last ReleaseDC', com(surface, 26, 0x200001), 0);
  check('last surface Release', com(surface, 2), 0);
  check('no transient DC leak after final Release', e.gdi_dc_state_used(), dcBefore);
  check('attachment reference retired', com(palette, 2), 0);
  check('other surface Release', com(other, 2), 0); check('dd Release', com(dd, 2), 0);
  assert.equal(gdi('SelectObject', dest, old), bitmap); assert.equal(gdi('DeleteDC', dest), 1); assert.equal(gdi('DeleteObject', bitmap), 1);
  for (const p of [shared, left, right]) assert.equal(k('HeapFree', heap, 0, p), 1);
  assert.equal(k('HeapDestroy', heap), 1);
  for (const p of [0x30000000, 0x31000000, 0x30001000]) assert.equal(k('VirtualFree', p, 0, 0x8000), 1);
  assert.equal(e.guest_span_cursor_bytes(), 0);
  console.log(JSON.stringify({ calls, checks: observations.length, failures, workerStopped: true, scope: 'authored public guest graphics APIs only' }));
  assert.deepEqual(failures, [], 'GetDC shared output public acquisition/lifetime');
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
