'use strict';

// Original Enigma's loader aborts if this public export is absent. Exercise
// actual name/ordinal thunks and x86 stdcall frames, without game or network.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {MiniPe} = require('./helpers/mini-pe');
const {bootRenderHarness} = require('./render-helper');
const {checkLoadPeEntry} = require('../lib/process-boot');

(async () => {
  const p = new MiniPe({imports: {
    'KERNEL32.dll': ['LoadLibraryA', 'GetProcAddress', 'VirtualAlloc', 'VirtualProtect', 'VirtualFree'],
    'WS2_32.dll': ['WSAStartup', 'WSACleanup', 'WSAGetLastError', 'gethostbyname'],
  }});
  p.data('ws2', 'WS2_32.dll'); p.data('ws1', 'WSOCK32.dll');
  p.data('reverse', 'gethostbyaddr'); p.data('own', 'PC');
  for (const [n, size] of [['wsa', 512], ['address', 8], ['old', 4]]) p.data(n, size);
  p.label('entry'); p.ret();
  const bytes = process.env.WINE_TEST_WASM ? fs.readFileSync(process.env.WINE_TEST_WASM)
    : require('./compile-src').compileSrcWasm();
  const {exports: e, memory} = await bootRenderHarness({fonts: 'none',
    prebuiltModule: new WebAssembly.Module(bytes)});
  const pe = p.build('entry'); new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const rd = a => e.guest_read32(a) >>> 0, wr = (a, v) => e.guest_write32(a, v >>> 0);
  const stack = (e.guest_alloc(16384) >>> 0) + 8192;
  const text = a => { let s = ''; for (let i = 0; i < 128; i++) {
    const b = e.guest_read8(a + i); if (!b) return s; s += String.fromCharCode(b);
  } throw Error('unterminated name'); };
  function invoke(ptr, args) {
    wr(stack, 0); args.forEach((v, i) => wr(stack + 4 + 4 * i, v));
    wr(stack + 4 + 4 * args.length, 0xbadc0ffe);
    e.set_esp(stack); e.set_eip(ptr); e.clear_yield();
    const saved = [0x12345678, 0x23456789, 0x3456789a, 0x456789ab];
    [e.set_ebx, e.set_esi, e.set_edi, e.set_ebp].forEach((fn, i) => fn(saved[i]));
    for (let i = 0; i < 64 && e.get_eip() && !e.get_yield_reason(); i++) e.run(2048);
    assert.equal(e.get_eip(), 0, 'returned to caller'); assert.equal(e.get_yield_reason(), 0);
    assert.equal(e.get_esp(), stack + 4 + 4 * args.length, 'stdcall cleanup');
    assert.equal(rd(stack + 4 + 4 * args.length), 0xbadc0ffe, 'stack guard');
    assert.deepEqual([e.get_ebx(), e.get_esi(), e.get_edi(), e.get_ebp()].map(v => v >>> 0), saved);
    return e.get_eax() >>> 0;
  }
  const api = (name, ...args) => invoke(rd(p.iat.get(name)), args);
  const functions = [];
  for (const name of ['ws1', 'ws2']) {
    const mod = api('LoadLibraryA', p.addr(name)); assert(mod);
    // htonl and ntohl perform the same swap on the little-endian x86 guest.
    const spelling = p.addr('address');
    Buffer.from('htonl\0').forEach((v, i) => e.guest_write8(spelling + i, v));
    const htonl = api('GetProcAddress', mod, spelling); assert(htonl, 'htonl by name');
    for (const [input, output] of [[0, 0], [0x11223344, 0x44332211], [0xffffffff, 0xffffffff]]) {
      assert.equal(invoke(htonl, [input]), output);
    }
    const ordHtonl = api('GetProcAddress', mod, 8); assert(ordHtonl);
    assert.equal(invoke(ordHtonl, [0x12345678]), 0x78563412, 'htonl ordinal 8');
    const byName = api('GetProcAddress', mod, p.addr('reverse'));
    assert(byName, 'gethostbyaddr is exported by name: ' + name);
    const byOrdinal = api('GetProcAddress', mod, 51);
    assert(byOrdinal, 'gethostbyaddr is exported at ordinal 51: ' + name);
    functions.push(byName, byOrdinal);
  }
  const address = p.addr('address'), error = () => api('WSAGetLastError');
  const reject = (fn, args, expected) => {
    const before = Array.from({length: 8}, (_, i) => e.guest_read8(address + i));
    assert.equal(invoke(fn, args), 0); assert.equal(error(), expected);
    assert.deepEqual(Array.from({length: 8}, (_, i) => e.guest_read8(address + i)), before);
  };
  reject(functions[0], [address, 4, 2], 10093);
  assert.equal(api('WSAStartup', 0x101, p.addr('wsa')), 0);
  const he = api('gethostbyname', p.addr('own')); assert(he);
  const ownAddress = rd(rd(rd(he + 12)));
  for (const fn of functions) {
    wr(address, ownAddress); wr(address + 4, 0xdecafbad);
    const host = invoke(fn, [address, 4, 2]); assert(host);
    assert.equal(text(rd(host)), 'PC'); assert.equal(rd(host + 8), 0x00040002);
    const aliases = rd(host + 4); assert(aliases, 'empty alias vector is nonnull');
    assert.equal(rd(aliases), 0);
    const list = rd(host + 12); assert(list); assert.equal(rd(list + 4), 0);
    assert.equal(rd(rd(list)), ownAddress, 'network byte order retained');
    assert.equal(rd(address + 4), 0xdecafbad);
    reject(fn, [address, 4, 23], 10047);
    reject(fn, [address, 3, 2], 10014); reject(fn, [address, -1, 2], 10014);
    reject(fn, [0, 4, 2], 10014); reject(fn, [0xfffffffe, 4, 2], 10014);
    wr(address, 0x027100cb); reject(fn, [address, 4, 2], 11001); // 203.0.113.2, no virtual record
  }
  const page = api('VirtualAlloc', 0, 8192, 0x3000, 4); assert(page);
  wr(page + 4094, ownAddress);
  assert.equal(api('VirtualProtect', page + 4096, 4096, 1, p.addr('old')), 1);
  reject(functions[0], [page + 4094, 4, 2], 10014);
  assert.equal(api('VirtualFree', page, 0, 0x8000), 1);
  assert.equal(api('WSACleanup'), 0);
  reject(functions[0], [address, 4, 2], 10093);
  console.log('PASS gethostbyaddr name/ordinal, actual ABI, virtual-host layout, errors, protected span and startup lifecycle');
})().catch(e => { console.error(e); process.exitCode = 1; });
