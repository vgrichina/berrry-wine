#!/usr/bin/env node
'use strict';

// Original Win98 guest clipboard notifications; no host clipboard access.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { MiniPe } = require('./helpers/mini-pe');
const { bootRenderHarness } = require('./render-helper');
const { checkLoadPeEntry } = require('../lib/process-boot');

function fixture() {
  const names = ['SetClipboardViewer', 'GetClipboardViewer', 'ChangeClipboardChain',
    'RegisterClassA', 'CreateWindowExA', 'SendMessageA', 'OpenClipboard',
    'EmptyClipboard', 'CloseClipboard', 'SetClipboardData', 'GetClipboardData',
    'GetClipboardOwner', 'DestroyWindow', 'GetLastError'];
  const p = new MiniPe({ imports: { 'USER32.dll': names.filter(n => n !== 'GetLastError'),
    'KERNEL32.dll': ['GetLastError'] } });
  for (const n of ['a', 'b', 'c']) {
    p.data(n + 'name', 'Viewer' + n); p.data(n + 'wc', 40);
    p.dataLabel(n + 'wc', 4, n + 'proc');
    const b = p.blobs.find(b => b.at === p.addr(n + 'wc') - 0x401000).bytes;
    b.writeUInt32LE(0x400000, 16); b.writeUInt32LE(p.addr(n + 'name'), 36);
    for (const field of ['next', 'draw', 'change', 'wp', 'lp', 'read', 'reopen', 'remove', 'hold', 'opened', 'answer', 'destroy']) p.data(n + field, 4);
  }
  p.data('text', 'guest clipboard');
  p.label('entry'); p.ret();
  for (const n of ['a', 'b', 'c']) {
    const done = n + 'done', forward = n + 'forward';
    p.label(n + 'proc');
    p.cmpArg(8, 0x81); p.jnz(n + 'message'); p.movEax(1); p.ret(16);
    p.label(n + 'message');
    p.cmpArg(8, 2); p.jnz(n + 'drawcheck');
    p.loadEax(n + 'destroy'); p.testEax(); p.jz(done);
    p.pushMem(n + 'next'); p._b(0xff, 0x74, 0x24, 8); p.callImport('ChangeClipboardChain');
    p.jmp(done);
    p.label(n + 'drawcheck');
    p.cmpArg(8, 0x308); p.jnz(n + 'chain');
    p.incMem(n + 'draw');
    p.loadEax(n + 'reopen'); p.testEax(); p.jz(n + 'removecheck');
    p.push(0); p.callImport('OpenClipboard'); p.storeEax(n + 'opened');
    p.push(1); p.callImport('GetClipboardData'); p.storeEax(n + 'read');
    p.loadEax(n + 'hold'); p.testEax(); p.jnz(n + 'removecheck');
    p.callImport('CloseClipboard');
    p.label(n + 'removecheck');
    p.loadEax(n + 'remove'); p.testEax(); p.jz(forward);
    p.pushMem(n + 'next'); p._b(0xff, 0x74, 0x24, 8); p.callImport('ChangeClipboardChain');
    p.jmp(done);
    p.label(n + 'chain'); p.cmpArg(8, 0x30d); p.jnz(done);
    p.incMem(n + 'change');
    p._b(0x8b, 0x44, 0x24, 12); p.storeEax(n + 'wp');
    p._b(0x8b, 0x44, 0x24, 16); p.storeEax(n + 'lp');
    p.loadEax(n + 'next'); p._b(0x3b, 0x44, 0x24, 12); p.jnz(forward);
    p._b(0x8b, 0x44, 0x24, 16); p.storeEax(n + 'next'); p.jmp(done);
    p.label(forward); p.loadEax(n + 'next'); p.testEax(); p.jz(done);
    for (let i = 0; i < 3; i++) p._b(0xff, 0x74, 0x24, 16);
    p.pushMem(n + 'next'); p.callImport('SendMessageA');
    p.label(done); p.loadEax(n + 'answer'); p.ret(16);
  }
  return { bytes: p.build('entry'), p };
}

(async () => {
  const file = process.env.WINE_TEST_WASM;
  const bytes = file ? fs.readFileSync(file) : require('./compile-src').compileSrcWasm(undefined,
    { tailCalls: !process.argv.includes('--compat') });
  const { exports: e, memory } = await bootRenderHarness({ fonts: 'none', prebuiltModule: new WebAssembly.Module(bytes) });
  const { bytes: image, p } = fixture();
  new Uint8Array(memory.buffer).set(image, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(image.length))); e.set_api_log(0);
  const rd = n => e.guest_read32(typeof n === 'string' ? p.addr(n) : n) >>> 0;
  const wr = (n, v) => e.guest_write32(typeof n === 'string' ? p.addr(n) : n, v);
  const stack = (e.guest_alloc(16384) >>> 0) + 12288;
  let calls = 0;
  function api(name, ...args) {
    wr(stack, 0); wr(stack - 128, 0xdeadbeef); wr(stack + 4 + args.length * 4, 0xcafef00d);
    args.forEach((v, i) => wr(stack + 4 + i * 4, v));
    e.set_esp(stack); e.set_eip(rd(p.iat.get(name))); e.clear_yield();
    for (const [r, v] of Object.entries({ ebx: 0x12345678, ebp: 0x23456789, esi: 0x3456789a, edi: 0x456789ab })) e['set_' + r](v);
    for (let i = 0; i < 100 && e.get_eip() && !e.get_yield_reason(); i++) e.run(2048);
    assert.equal(e.get_eip(), 0, name + ' guest return'); assert.equal(e.get_yield_reason(), 0);
    assert.equal(e.get_esp(), stack + 4 + args.length * 4, name + ' stdcall');
    for (const [r, v] of Object.entries({ ebx: 0x12345678, ebp: 0x23456789, esi: 0x3456789a, edi: 0x456789ab })) assert.equal(e['get_' + r]() >>> 0, v, r);
    assert.equal(rd(stack - 128), 0xdeadbeef); assert.equal(rd(stack + 4 + args.length * 4), 0xcafef00d);
    calls++; return e.get_eax() >>> 0;
  }
  const windows = {};
  for (const n of ['a', 'b', 'c']) {
    assert(api('RegisterClassA', p.addr(n + 'wc')));
    windows[n] = api('CreateWindowExA', 0, p.addr(n + 'name'), 0, 0x80000000, 0, 0, 32, 32, 0, 0, 0x400000, 0);
    assert(windows[n]);
  }
  assert.equal(api('SetClipboardViewer', windows.a), 0); assert.equal(rd('adraw'), 1);
  assert.equal(api('GetClipboardViewer'), windows.a);
  wr('bnext', api('SetClipboardViewer', windows.b)); assert.equal(rd('bnext'), windows.a);
  wr('cnext', api('SetClipboardViewer', windows.c)); assert.equal(rd('cnext'), windows.b);
  assert.equal(api('GetClipboardViewer'), windows.c);
  const counts = () => ['a', 'b', 'c'].map(n => rd(n + 'draw'));
  const before = counts();
  assert.equal(api('OpenClipboard', windows.a), 1); assert.equal(api('CloseClipboard'), 1);
  assert.deepEqual(counts(), before, 'read-only close sends no change');
  wr('creopen', 1);
  assert.equal(api('OpenClipboard', windows.a), 1); assert.equal(api('EmptyClipboard'), 1);
  assert.equal(api('SetClipboardData', 1, p.addr('text')), p.addr('text'));
  assert.deepEqual(counts(), before, 'notifications deferred until close');
  assert.equal(api('CloseClipboard'), 1);
  assert.deepEqual(counts(), before.map(n => n + 1), 'one head notification forwarded by real guest procedures');
  assert.equal(rd('copened'), 1, 'viewer can reopen the released clipboard');
  assert(rd('cread'), 'viewer reads the new guest clipboard data');
  assert.equal(rd(rd('cread')), rd(p.addr('text')), 'viewer sees published guest text');
  assert.equal(api('GetClipboardOwner'), windows.a, 'closing and viewer reads preserve clipboard owner');
  wr('canswer', 0x87654321);
  assert.equal(api('ChangeClipboardChain', windows.b, windows.a), 0x87654321, 'full-width real callback result');
  wr('canswer', 0);
  assert.equal(rd('cchange'), 1); assert.equal(rd('cwp'), windows.b); assert.equal(rd('clp'), windows.a);
  assert.equal(rd('cnext'), windows.a);
  const removed = counts();
  assert.equal(api('OpenClipboard', windows.a), 1); assert.equal(api('EmptyClipboard'), 1); assert.equal(api('CloseClipboard'), 1);
  assert.deepEqual(counts(), [removed[0] + 1, removed[1], removed[2] + 1]);
  assert.equal(api('SetClipboardViewer', 0xfedcba98), 0); assert.equal(api('GetLastError'), 1400);
  assert.equal(api('GetClipboardViewer'), windows.c, 'invalid insertion preserves chain');
  assert.equal(api('ChangeClipboardChain', windows.c, windows.a), 1);
  assert.equal(api('GetClipboardViewer'), windows.a);
  assert.equal(api('ChangeClipboardChain', windows.a, 0), 1); assert.equal(api('GetClipboardViewer'), 0);
  assert.equal(api('CloseClipboard'), 0, 'failed close does not notify');
  // Reentrant initial DRAW removes itself; Set still returns its captured predecessor.
  assert.equal(api('SetClipboardViewer', windows.a), 0);
  wr('cnext', windows.a); wr('cremove', 1);
  assert.equal(api('SetClipboardViewer', windows.c), windows.a);
  assert.equal(api('GetClipboardViewer'), windows.a);
  assert.equal(api('ChangeClipboardChain', windows.a, 0), 1);
  // A reentrant viewer may retain a new open transaction after the outer close.
  wr('cremove', 0); wr('cnext', 0); wr('chold', 1);
  assert.equal(api('SetClipboardViewer', windows.c), 0);
  assert.equal(api('OpenClipboard', windows.a), 0, 'initial notification retained viewer transaction');
  assert.equal(api('CloseClipboard'), 1);
  assert.equal(api('OpenClipboard', windows.a), 1);
  assert.equal(api('EmptyClipboard'), 1);
  assert.equal(api('CloseClipboard'), 1);
  assert.equal(api('OpenClipboard', windows.a), 0, 'outer close preserves callback open ownership');
  assert.equal(api('GetLastError'), 5);
  assert.equal(api('CloseClipboard'), 1);
  wr('chold', 0); wr('creopen', 0);
  // WM_DESTROY must be able to unlink while its HWND is still registered.
  wr('cdestroy', 1);
  assert.equal(api('DestroyWindow', windows.c), 1);
  assert.equal(api('GetClipboardViewer'), 0, 'guest WM_DESTROY removes viewer head');
  assert.equal(api('SetClipboardViewer', windows.c), 0, 'destroyed HWND cannot register');
  assert.equal(api('GetLastError'), 1400);
  assert.equal(api('GetClipboardViewer'), 0);
  const deadDraw = rd('cdraw');
  assert.equal(api('OpenClipboard', windows.a), 1);
  assert.equal(api('EmptyClipboard'), 1); assert.equal(api('CloseClipboard'), 1);
  assert.equal(rd('cdraw'), deadDraw, 'removed/destroyed viewer never notified');
  console.log(`PASS clipboard viewer chain: ${calls} public x86 calls, synchronous guest forwarding, reentry, mutation/close, removal, invalid HWND, ABI guards`);
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
