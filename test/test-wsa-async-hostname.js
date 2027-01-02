'use strict';

// Authored PE, actual public name/ordinal thunks and x86 stdcall frames.
// No game assets or host network. Microsoft winsock.h async lookup contract.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {MiniPe} = require('./helpers/mini-pe');
const {bootRenderHarness} = require('./render-helper');
const {checkLoadPeEntry} = require('../lib/process-boot');

(async () => {
  const p = new MiniPe({imports: {
    'WSOCK32.dll': ['WSAStartup', 'WSACleanup', 'gethostname', 'gethostbyname',
      'WSAAsyncGetHostByName', 'WSACancelAsyncRequest', 'WSAGetLastError',
      'WSAAsyncGetHostByAddr', 'OrdReverse', 'OrdLookup', 'OrdCancel'],
    'WS2_32.dll': ['OrdLookup2', 'OrdReverse2'],
    'KERNEL32.dll': ['VirtualAlloc', 'VirtualProtect', 'VirtualFree', 'LoadLibraryA', 'GetProcAddress'],
    'USER32.dll': ['CreateWindowExA', 'DestroyWindow', 'PeekMessageA', 'DispatchMessageA',
      'RegisterClassA'],
  }});
  for (const [name, ordinal] of [['OrdLookup', 103], ['OrdCancel', 108], ['OrdLookup2', 103],
    ['OrdReverse', 102], ['OrdReverse2', 102]]) {
    const hint = p.importBytes.readUInt32LE(p.iat.get(name) - 0x401000);
    let replaced = 0;
    for (let i = 0; i + 4 <= p.importBytes.length; i += 4) {
      if (p.importBytes.readUInt32LE(i) === hint) {
        p.importBytes.writeUInt32LE((0x80000000 | ordinal) >>> 0, i); replaced++;
      }
    }
    assert.equal(replaced, 2, 'ILT and IAT use the requested ordinal');
  }
  p.data('class', 'AsyncLookup'); p.data('title', 'test'); p.data('wc', 40);
  p.data('ws2Name', 'WS2_32.dll'); p.data('reverseName', 'WSAAsyncGetHostByAddr');
  p.dataLabel('wc', 4, 'proc');
  const wc = p.blobs.find(b => b.at === p.addr('wc') - 0x401000).bytes;
  wc.writeUInt32LE(p.addr('class'), 36);
  for (const n of ['count', 'procPtr']) p.data(n, 4);
  p.dataLabel('procPtr', 0, 'proc');
  for (const [n, size] of [['wsa', 512], ['msg', 28], ['query', 512], ['guard', 1100]]) p.data(n, size);
  p.label('entry'); p.ret();
  p.label('proc'); p.cmpArg(8, 0x81); p.jz('create');
  p.cmpArg(8, 0x4ab); p.jnz('other'); p.incMem('count');
  p.label('other'); p.movEax(0); p.ret(16);
  p.label('create'); p.movEax(1); p.ret(16);
  const moduleBytes = process.env.WINE_TEST_WASM ? fs.readFileSync(process.env.WINE_TEST_WASM)
    : require('./compile-src').compileSrcWasm();
  const {exports: e, memory} = await bootRenderHarness({fonts: 'none',
    prebuiltModule: new WebAssembly.Module(moduleBytes)});
  const pe = p.build('entry'); new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const a = n => typeof n === 'string' ? p.addr(n) : n;
  const rd = n => e.guest_read32(a(n)) >>> 0;
  const wr = (n, v) => e.guest_write32(a(n), v >>> 0);
  const stack = (e.guest_alloc(16384) >>> 0) + 12288;
  function api(name, ...args) {
    wr(stack, 0); wr(stack + 4 + args.length * 4, 0xbadc0ffe);
    args.forEach((v, i) => wr(stack + 4 + i * 4, v));
    e.set_esp(stack); e.set_eip(typeof name === 'number' ? name : rd(p.iat.get(name))); e.clear_yield();
    e.set_ebx(0x12345678); e.set_esi(0x23456789); e.set_edi(0x3456789a); e.set_ebp(0x456789ab);
    for (let i = 0; i < 64 && e.get_eip() && !e.get_yield_reason(); i++) e.run(2048);
    assert.equal(e.get_eip(), 0, name + ' returns'); assert.equal(e.get_yield_reason(), 0);
    assert.equal(e.get_esp(), stack + 4 + args.length * 4, name + ' stdcall ABI');
    assert.equal(rd(stack + 4 + args.length * 4), 0xbadc0ffe, 'stack guard');
    assert.deepEqual([e.get_ebx(), e.get_esi(), e.get_edi(), e.get_ebp()].map(v => v >>> 0),
      [0x12345678, 0x23456789, 0x3456789a, 0x456789ab]);
    return e.get_eax() >>> 0;
  }
  const query = s => {Buffer.from(s + '\0').forEach((v, i) => e.guest_write8(p.addr('query') + i, v)); return p.addr('query');};
  const buf = p.addr('guard') + 4;
  const fill = () => {for (let i = 0; i < 1100; i++) e.guest_write8(p.addr('guard') + i, 0xa5);};
  const unchanged = () => {for (let i = 0; i < 1100; i++) assert.equal(e.guest_read8(p.addr('guard') + i), 0xa5);};
  const peek = remove => api('PeekMessageA', p.addr('msg'), 0, 0x4ab, 0x4ab, remove ? 1 : 0);
  const take = (handle, error, size) => {
    assert.equal(peek(true), 1); assert.equal(rd(p.addr('msg') + 4), 0x4ab);
    assert.equal(rd(p.addr('msg') + 8), handle);
    const lp = rd(p.addr('msg') + 12); assert.equal(lp >>> 16, error);
    if (size !== undefined) assert.equal(lp & 0xffff, size);
    assert.equal(peek(true), 0, 'exactly one completion');
    return lp & 0xffff;
  };
  assert.equal(api('WSAAsyncGetHostByName', 0, 0x4ab, query('PC'), buf, 1024), 0);
  assert.equal(api('WSAGetLastError'), 10093);
  assert.equal(api('WSAAsyncGetHostByAddr', 0, 0x4ab, p.addr('query'), 4, 2, buf, 1024), 0);
  assert.equal(api('WSAGetLastError'), 10093);
  assert.equal(api('WSACancelAsyncRequest', 1), 0xffffffff); assert.equal(api('WSAGetLastError'), 10093);
  assert.equal(api('WSAStartup', 0x101, p.addr('wsa')), 0);
  assert.equal(api('gethostname', p.addr('query'), 512), 0);
  assert.equal(e.guest_read8(p.addr('query')), 80);
  assert.equal(e.guest_read8(p.addr('query') + 1), 67);
  assert(api('RegisterClassA', p.addr('wc')));
  const create = () => api('CreateWindowExA', 0, p.addr('class'), p.addr('title'), 0, 0, 0, 32, 32, 0, 0, 0x400000, 0);
  const hwnd = create(); assert(hwnd);
  const ws2 = api('LoadLibraryA', p.addr('ws2Name')); assert(ws2);
  const reverseName2 = api('GetProcAddress', ws2, p.addr('reverseName')); assert(reverseName2);
  const reverseFunctions = ['WSAAsyncGetHostByAddr', 'OrdReverse', 'OrdReverse2', reverseName2];
  const ownAddress = 0x0100000a; // 10.0.0.1, the default virtual machine, in network bytes.
  for (const fn of reverseFunctions) {
    fill(); wr('query', ownAddress);
    const handle = api(fn, hwnd, 0x4ab, p.addr('query'), 4, 2, buf, 1024); assert(handle);
    unchanged(); assert.equal(rd('count'), 0, 'reverse result is deferred');
    wr('query', 0x027100cb); // Original address is copied, not borrowed.
    take(handle, 0, 35);
    assert.equal(rd(buf), buf + 32); assert.equal(rd(buf + 4), buf + 16);
    assert.equal(rd(buf + 8), 0x00040002); assert.equal(rd(buf + 12), buf + 20);
    assert.equal(rd(buf + 16), 0); assert.equal(rd(buf + 20), buf + 28);
    assert.equal(rd(buf + 24), 0); assert.equal(rd(buf + 28), ownAddress);
    assert.deepEqual([0, 1, 2].map(i => e.guest_read8(buf + 32 + i)), [80, 67, 0]);
    assert.equal(rd(buf - 4), 0xa5a5a5a5); assert.equal(e.guest_read8(buf + 35), 0xa5);
    for (const [address, length, family, error] of [
      [p.addr('query'), 4, 2, 11001], // No authoritative record for 203.0.113.2.
      [p.addr('query'), 4, 23, 10047], [p.addr('query'), 3, 2, 10014],
      [p.addr('query'), -1, 2, 10014], [0, 4, 2, 10014], [0xfffffffe, 4, 2, 10014],
    ]) {
      fill(); const h = api(fn, hwnd, 0x4ab, address, length, family, buf, 1024);
      assert(h); take(h, error, 0); unchanged();
    }
    wr('query', ownAddress);
    for (const cap of [0, 34, -1]) {
      fill(); const h = api(fn, hwnd, 0x4ab, p.addr('query'), 4, 2, buf, cap);
      assert(h); take(h, 10055, 35); unchanged();
    }
    fill(); let h = api(fn, hwnd, 0x4ab, p.addr('query'), 4, 2, 0, 1024);
    assert(h); take(h, 10014, 35); unchanged();
    h = api(fn, hwnd, 0x4ab, p.addr('query'), 4, 2, buf, 1024);
    assert.equal(api('OrdCancel', h), 0); assert.equal(peek(true), 0); unchanged();
  }
  for (const name of ['WSAAsyncGetHostByName', 'OrdLookup', 'OrdLookup2']) {
    fill(); query('PC');
    const h = api(name, hwnd, 0x4ab, p.addr('query'), buf, 1024); assert(h);
    unchanged(); assert.equal(rd('count'), 0, 'no synchronous callback');
    query('changed-after-return');
    take(h, 0, 35);
    assert.equal(rd(buf), buf + 32); assert.equal(rd(buf + 4), buf + 16);
    assert.equal(rd(buf + 8), 0x00040002); assert.equal(rd(buf + 12), buf + 20);
    assert.equal(rd(buf + 16), 0); assert.equal(rd(buf + 20), buf + 28); assert.equal(rd(buf + 24), 0);
    assert.equal(rd(buf + 28), 0x0100000a); assert.equal(e.guest_read8(buf + 32), 80);
    assert.equal(e.guest_read8(buf + 33), 67); assert.equal(e.guest_read8(buf + 34), 0);
    assert.equal(rd(buf - 4), 0xa5a5a5a5); assert.equal(e.guest_read8(buf + 35), 0xa5);
    assert.equal(api('WSACancelAsyncRequest', h), 0xffffffff); assert.equal(api('WSAGetLastError'), 10022);
  }
  // Sizing retry, exact fit, short and negative lengths; errors are messages.
  for (const cap of [0, 1, 16, 34, -1]) {
    fill(); const h = api('OrdLookup', hwnd, 0x4ab, query('PC'), buf, cap);
    assert(h); take(h, 10055, 35); unchanged();
  }
  fill(); let h = api('OrdLookup', hwnd, 0x4ab, query('PC'), buf, 35); take(h, 0, 35);
  assert.equal(e.guest_read8(buf + 35), 0xa5);
  for (const input of ['unknown.invalid', '']) {
    fill(); h = api('OrdLookup', hwnd, 0x4ab, query(input), buf, 1024); take(h, 11001, 0); unchanged();
  }
  for (const ptr of [0, 0xfffffff0]) {
    fill(); h = api('OrdLookup', hwnd, 0x4ab, ptr, buf, 1024); take(h, 10014, 0); unchanged();
    h = api('OrdLookup', hwnd, 0x4ab, query('PC'), ptr, 1024); take(h, 10014, 35); unchanged();
  }
  fill(); h = api('OrdLookup', hwnd, 0x4ab, query('PC'), buf, 0x7fffffff);
  take(h, 10014, 35); unchanged();
  fill(); h = api('OrdLookup', hwnd, 0x4ab, query('x'.repeat(256)), buf, 1024);
  take(h, 11001, 0); unchanged();
  const sparse = api('VirtualAlloc', 0x30000000, 8192, 0x3000, 4); assert.equal(sparse, 0x30000000);
  assert.equal(api('VirtualProtect', sparse, 4096, 2, p.addr('wsa')), 1);
  h = api('OrdLookup', hwnd, 0x4ab, query('PC'), sparse, 1024); take(h, 10014, 35);
  assert.equal(rd(sparse), 0, 'read-only result page untouched');
  assert.equal(api('VirtualProtect', sparse, 4096, 1, p.addr('wsa')), 1);
  h = api('OrdLookup', hwnd, 0x4ab, sparse, buf, 1024); take(h, 10014, 0);
  assert.equal(api('VirtualProtect', sparse, 8192, 4, p.addr('wsa')), 1);
  // Unaligned output spans two pages; validate the complete advertised span.
  h = api('OrdLookup', hwnd, 0x4ab, query('PC'), sparse + 4093, 35); take(h, 0, 35);
  assert.equal(rd(sparse + 4093), sparse + 4093 + 32);
  assert.equal(api('VirtualProtect', sparse + 4096, 4096, 1, p.addr('wsa')), 1);
  h = api('OrdLookup', hwnd, 0x4ab, query('PC'), sparse + 4093, 35); take(h, 10014, 35);
  // Reverse address validation covers every byte before any input read.
  assert.equal(api('VirtualProtect', sparse, 8192, 4, p.addr('wsa')), 1);
  wr(sparse + 4094, ownAddress);
  assert.equal(api('VirtualProtect', sparse + 4096, 4096, 1, p.addr('wsa')), 1);
  fill(); h = api('OrdReverse', hwnd, 0x4ab, sparse + 4094, 4, 2, buf, 1024);
  take(h, 10014, 0); unchanged();
  assert.equal(api('VirtualFree', sparse, 0, 0x8000), 1);
  fill(); h = api('OrdLookup', hwnd, 0x4ab, query('127.0.0.1'), buf, 1024);
  take(h, 0, 42); assert.equal(rd(buf + 28), 0x0100007f);
  fill(); h = api('OrdLookup', hwnd, 0x4ab, query('PC'), buf, 1024);
  assert.equal(api('OrdCancel', h), 0); assert.equal(peek(true), 0); unchanged();
  assert.equal(api('OrdCancel', h), 0xffffffff); assert.equal(api('WSAGetLastError'), 10022);
  assert.equal(api('OrdCancel', 0), 0xffffffff);
  const pending = [];
  for (let i = 0; i < 16; i++) pending.push(api('OrdLookup', hwnd, 0x4ab, query('PC'), buf, 1024));
  assert.equal(new Set(pending).size, 16); assert(pending.every(Boolean));
  assert.equal(api('OrdLookup', hwnd, 0x4ab, query('PC'), buf, 1024), 0);
  assert.equal(api('WSAGetLastError'), 10035);
  for (const h of pending) assert.equal(api('OrdCancel', h), 0);
  assert.equal(peek(true), 0);
  // Name and reverse work share one bounded, uniquely handled request pool.
  const mixed = [];
  wr('query', ownAddress);
  for (let i = 0; i < 16; i++) mixed.push(i & 1
    ? api('OrdReverse', hwnd, 0x4ab, p.addr('query'), 4, 2, buf, 1024)
    : api('OrdLookup', hwnd, 0x4ab, p.addr('reverseName'), buf, 1024));
  assert(mixed.every(Boolean)); assert.equal(new Set(mixed).size, 16);
  assert.equal(api('OrdReverse', hwnd, 0x4ab, p.addr('query'), 4, 2, buf, 1024), 0);
  assert.equal(api('WSAGetLastError'), 10035);
  for (const handle of mixed) assert.equal(api('OrdCancel', handle), 0);
  assert.equal(peek(true), 0);
  // Pump on a different emulated thread: notify the HWND owner, once.
  const owner = e.get_current_thread_id();
  h = api('OrdLookup', hwnd, 0x4ab, query('pC'), buf, 1024);
  e.set_current_thread_id(owner + 1); e.vlan_pump();
  assert.equal(peek(true), 0, 'foreign pump does not steal owner message');
  e.set_current_thread_id(owner); take(h, 0, 35);
  wr('query', ownAddress);
  h = api('OrdReverse', hwnd, 0x4ab, p.addr('query'), 4, 2, buf, 1024);
  e.set_current_thread_id(owner + 1); e.vlan_pump();
  assert.equal(peek(true), 0, 'foreign reverse pump does not steal owner message');
  e.set_current_thread_id(owner); take(h, 0, 35);
  assert.equal(api('WSAStartup', 0x101, p.addr('wsa')), 0);
  h = api('OrdLookup', hwnd, 0x4ab, query('PC'), buf, 1024);
  assert.equal(api('WSACleanup'), 0); take(h, 0, 35, 'nonfinal cleanup retains pending request');
  fill(); h = api('OrdLookup', hwnd, 0x4ab, query('PC'), buf, 1024);
  wr('query', ownAddress);
  const reverseCleanup = api('OrdReverse', hwnd, 0x4ab, p.addr('query'), 4, 2, buf, 1024);
  assert(reverseCleanup);
  assert.equal(api('WSACleanup'), 0); assert.equal(peek(true), 0); unchanged();
  assert.equal(api('WSAStartup', 0x101, p.addr('wsa')), 0);
  assert.equal(api('OrdCancel', h), 0xffffffff);
  fill(); h = api('OrdLookup', hwnd, 0x4ab, query('PC'), buf, 1024);
  assert.equal(api('DestroyWindow', hwnd), 1); assert.equal(peek(true), 0); unchanged();
  const hwnd2 = create(); assert(hwnd2);
  h = api('OrdLookup', hwnd2, 0x4ab, query('PC'), buf, 1024);
  assert.equal(peek(false), 1); assert.equal(rd('count'), 0);
  assert.equal(api('DispatchMessageA', p.addr('msg')), 0); assert.equal(rd('count'), 1);
  take(h, 0, 35);
  assert.equal(api('DestroyWindow', hwnd2), 1); assert.equal(api('WSACleanup'), 0);
  console.log('PASS public Winsock async name/reverse: name/ordinals, 5/7-arg ABI, admission, layout, bounds, errors, messages, cancellation and lifecycle');
})().catch(error => {console.error(error); process.exitCode = 1;});
