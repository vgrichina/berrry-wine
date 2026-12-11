#!/usr/bin/env node
'use strict';

// Whole production module, public x86 imports, real registered windows and
// GetPixel on the actual default-painted window DC. No FlashWindow oracle
// reads FLASH_TABLE; the table snapshot only detects invalid-handle writes.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('assert');
const fs = require('fs');
const crypto = require('crypto');
const { MiniPe } = require('./helpers/mini-pe');
const { bootRenderHarness } = require('./render-helper');
const { REGIONS } = require('../lib/region-map.generated');
const u32 = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];

function fixture() {
  const p = new MiniPe({ imports: {
    'USER32.dll': ['RegisterClassExA', 'CreateWindowExA', 'DestroyWindow',
      'UnregisterClassA', 'FlashWindow', 'SetActiveWindow', 'GetActiveWindow',
      'GetForegroundWindow', 'GetFocus', 'SendMessageA', 'DefWindowProcA',
      'DefWindowProcW', 'GetWindowRect', 'GetClientRect', 'GetWindowLongA',
      'GetWindowDC', 'GetDC', 'ReleaseDC', 'IsWindow', 'GetUpdateRect',
      'PeekMessageA', 'DispatchMessageA'],
    'GDI32.dll': ['GetPixel', 'CreateSolidBrush', 'DeleteObject'],
  } });
  for (const n of ['DefaultCaption', 'CustomCaption']) {
    p.data(n, n); p.data(n + 'WC', 48);
    const b = p.blobs.find(b => b.at === p.addr(n + 'WC') - 0x401000).bytes;
    b.writeUInt32LE(48, 0); b.writeUInt32LE(0x400000, 20);
    b.writeUInt32LE(p.addr(n), 40);
  }
  p.dataLabel('CustomCaptionWC', 8, 'proc');
  for (const n of ['continued', 'ncpaint', 'ncactivate', 'activate', 'paint', 'erase']) p.data(n, 4);
  p.data('rect', 16); p.data('msg', 28); p.data('title', 'Caption');
  p.label('entry'); p.ret();
  p.label('proc');
  for (const [msg, count] of [[0x85, 'ncpaint'], [0x86, 'ncactivate'],
    [6, 'activate'], [15, 'paint'], [20, 'erase']]) {
    p.cmpArg(8, msg); p.jnz('after' + count); p.incMem(count); p.label('after' + count);
  }
  p.jmpImport('DefWindowProcA');
  return { p, image: p.build('entry') };
}

(async () => {
  const file = process.argv.find(a => a.endsWith('.wasm')) || process.env.WINE_TEST_WASM;
  const bytes = file ? fs.readFileSync(file) : require('./compile-src').compileSrcWasm();
  console.log('module SHA256=' + crypto.createHash('sha256').update(bytes).digest('hex'));
  const invalidations = [];
  const { exports: e, memory, hostCtx, renderer, host } = await bootRenderHarness({
    fonts: 'none', prebuiltModule: new WebAssembly.Module(bytes),
    beforeInstantiate: (_ctx, host) => {
      const invalidate = host.invalidate_frame;
      host.invalidate_frame = h => { invalidations.push(h >>> 0); return invalidate(h); };
    },
  });
  const { p, image } = fixture();
  new Uint8Array(memory.buffer).set(image, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(image.length))); e.set_api_log(0);
  const allocations = [], windows = [];
  const alloc = n => { const a = e.guest_alloc(n) >>> 0; assert(a); allocations.push(a); return a; };
  const rd = a => e.guest_read32(typeof a === 'string' ? p.addr(a) : a) >>> 0;
  const wr = (a, v) => e.guest_write32(typeof a === 'string' ? p.addr(a) : a, v >>> 0);
  const raw = (a, n) => new Uint8Array(memory.buffer, e.guest_to_wasm(a) >>> 0, n);
  const stackBase = alloc(262144), stack = stackBase + 258048;
  let calls = 0, passed = 0, failed = 0;
  function check(label, actual, expected) {
    try { assert.deepStrictEqual(actual, expected); passed++; }
    catch { failed++; console.log('FAIL ' + label + ': ' + JSON.stringify({ actual, expected })); }
  }
  function api(name, ...args) {
    const body = args.slice().reverse().flatMap(v => [0x68, ...u32(v)]);
    body.push(0xba, ...u32(rd(p.iat.get(name))), 0xff, 0xd2,
      0xc7, 5, ...u32(p.addr('continued')), 1, 0, 0, 0, 0xc3);
    const pc = alloc(body.length); raw(pc, body.length).set(body);
    raw(stackBase, 262144).fill(0xa5); wr(stack, 0); wr('continued', 0);
    const regs = { ebx: 0x12345678, ebp: 0x23456789, esi: 0x3456789a, edi: 0x456789ab };
    for (const [r, v] of Object.entries(regs)) e['set_' + r](v);
    e.set_esp(stack); e.set_eip(pc); e.clear_yield();
    for (let i = 0; i < 128 && e.get_eip() && !e.get_yield_reason(); i++) e.run(4096);
    assert.equal(e.get_eip(), 0, 'finite public x86 return: ' + name);
    assert.equal(e.get_yield_reason(), 0); assert.equal(rd('continued'), 1);
    assert.equal(e.get_esp() >>> 0, stack + 4, name + ' stdcall ESP');
    for (const [r, v] of Object.entries(regs)) assert.equal(e['get_' + r]() >>> 0, v, name + ' ' + r);
    assert(raw(stackBase, 4096).every(b => b === 0xa5));
    assert(raw(stack + 4, 4092).every(b => b === 0xa5));
    assert.equal(e.get_sync_msg_depth(), 0); calls++;
    return e.get_eax() >>> 0;
  }
  const rect = (h, client = false) => {
    assert(api(client ? 'GetClientRect' : 'GetWindowRect', h, p.addr('rect')));
    return Array.from({ length: 4 }, (_, i) => rd(p.addr('rect') + i * 4));
  };
  const queries = h => [api('GetActiveWindow'), api('GetForegroundWindow'), api('GetFocus'),
    api('GetWindowLongA', h, -16), rect(h), rect(h, true)];
  const counts = () => ['ncpaint', 'ncactivate', 'activate', 'paint', 'erase'].map(rd);
  const pixel = (h, x = 4, y = 4, client = false) => {
    const dc = api(client ? 'GetDC' : 'GetWindowDC', h); assert(dc);
    const c = api('GetPixel', dc, x, y); assert(api('ReleaseDC', h, dc)); return c;
  };
  const paint = (h, wide = false) => {
    check('default WM_NCPAINT result', api(wide ? 'DefWindowProcW' : 'SendMessageA', h, 0x85, 1, 0), 0);
    return pixel(h);
  };
  const drainNC = h => {
    let n = 0;
    while (api('PeekMessageA', p.addr('msg'), h, 0x83, 0x85, 1)) {
      assert(++n < 32, 'finite NC message pump');
      api('DispatchMessageA', p.addr('msg'));
    }
    return n;
  };
  const create = (custom = false, parent = 0) => {
    const h = api('CreateWindowExA', 0, p.addr(custom ? 'CustomCaption' : 'DefaultCaption'),
      p.addr('title'), parent ? 0x50c40000 : 0x10cf0000, 8, 8, 180, 110, parent, 0, 0x400000, 0);
    assert(h); windows.push(h); assert(api('IsWindow', h)); return h;
  };
  const active = 0x800000, inactive = 0x808080;
  try {
    const brush = api('CreateSolidBrush', 0x332211); assert(brush);
    for (const n of ['DefaultCaption', 'CustomCaption']) {
      if (n === 'DefaultCaption') wr(p.addr(n + 'WC') + 8, rd(p.iat.get('DefWindowProcA')));
      wr(p.addr(n + 'WC') + 32, brush);
      assert(api('RegisterClassExA', p.addr(n + 'WC')));
    }
    const a = create(), b = create(true), c = create(true);
    api('SetActiveWindow', a);
    check('actual active/foreground/focus ownership', queries(a).slice(0, 3), [a, a, a]);
    check('initial active default caption', paint(a), active);
    check('initial inactive custom default-chain caption', paint(b), inactive);
    const nc = rd('ncpaint'); paint(b); check('actual custom WNDPROC receives NC paint', rd('ncpaint'), nc + 1);
    const flash = (h, invert, priorColor, nextColor, label) => {
      drainNC(h);
      check(label + ' prepaint', paint(h), priorColor);
      const before = queries(h), beforeCounts = counts(); invalidations.length = 0;
      const result = api('FlashWindow', h, invert);
      check(label + ' prior drawn BOOL', +!!result, +(priorColor === active));
      check(label + ' canonical BOOL', result === 0 || result === 1, true);
      check(label + ' ownership/style/geometry', queries(h), before);
      check(label + ' no synchronous paint/activation callbacks', counts(), beforeCounts);
      check(label + ' frame invalidation target', invalidations, [h]);
      check(label + ' queued NC paint delivered', drainNC(h) > 0, true);
      check(label + ' pump painted actual caption', pixel(h), nextColor);
      check(label + ' actual postpaint', paint(h), nextColor);
      if (!(before[3] & 0x40000000)) {
        check(label + ' actual gradient far endpoint', pixel(h, 175),
          nextColor === active ? 0xd08410 : 0xc0c0c0);
      }
    };
    flash(a, 1, active, inactive, 'initial active TRUE');
    flash(a, 1, inactive, active, 'active repeated TRUE');
    flash(b, 1, inactive, active, 'initial inactive TRUE');
    flash(b, 1, active, inactive, 'inactive repeated TRUE');
    for (const h of [a, b]) {
      const normal = h === a ? active : inactive, inverted = h === a ? inactive : active;
      flash(h, 2, normal, inverted, 'noncanonical even TRUE ' + h);
      flash(h, 0, inverted, normal, 'FALSE restoration ' + h);
      flash(h, 0, normal, normal, 'repeated FALSE ' + h);
      flash(h, 0x80000000, normal, inverted, 'negative TRUE ' + h);
      flash(h, 0xffffffff, inverted, normal, 'negative repeated TRUE ' + h);
    }
    flash(b, 1, inactive, active, 'first sibling');
    flash(c, 1, inactive, active, 'second sibling');
    flash(b, 0, active, inactive, 'restore only first sibling');
    check('other sibling remains drawn active', paint(c), active);
    api('SetActiveWindow', c);
    check('activation while flash bit set uses existing painter', paint(c), inactive);
    flash(c, 0, inactive, active, 'restore newly active sibling');
    check('former foreground now inactive', paint(a), inactive);
    check('Unicode default paint same state', paint(c, true), active);
    flash(c, 1, active, inactive, 'active before deactivation');
    api('SetActiveWindow', a);
    flash(c, 0, active, inactive, 'restore deactivated flashed window');
    api('SetActiveWindow', 0);
    check('cleared active ownership query', api('GetActiveWindow'), 0);
    check('renderer retains main foreground independently', host.foreground_window(), a);
    check('public foreground retains existing main ownership', api('GetForegroundWindow'), a);
    flash(c, 1, inactive, active, 'flash without guest active ownership');
    flash(c, 0, active, inactive, 'restore without guest active ownership');
    api('SetActiveWindow', c);
    const child = create(true, a);
    flash(child, 1, active, inactive, 'existing child caption behavior');
    flash(child, 0, inactive, active, 'child restoration');
    // Independent class-brush client paint: public erase/default paint must
    // continue to own the client and validate its damage after flashing.
    const dc = api('GetDC', b); assert(dc);
    check('class WM_ERASEBKGND handled', api('SendMessageA', b, 20, dc, 0), 1);
    assert(api('ReleaseDC', b, dc));
    check('real class brush client pixel', pixel(b, 20, 20, true), 0x332211);
    check('custom default WM_PAINT result', api('SendMessageA', b, 15, 0, 0), 0);
    check('default paint validates client', api('GetUpdateRect', b, 0, 0), 0);
    check('WM_NCACTIVATE does not transfer active ownership',
      (api('SendMessageA', b, 0x86, 1, -1), api('GetActiveWindow')), c);
    check('existing NC activation semantics remain painter-derived', paint(b), inactive);
    const slot = h => Array.from({ length: 256 }, (_, i) => i).find(i => e.wnd_lookup_slot(i) === h);
    const dead = create(true), oldSlot = slot(dead);
    flash(dead, 1, inactive, active, 'retire flashed window');
    assert(api('DestroyWindow', dead));
    const table = () => Buffer.from(memory.buffer, REGIONS.FLASH_TABLE.base, REGIONS.FLASH_TABLE.size).toString('hex');
    const damage = () => windows.filter(h => e.wnd_lookup_live(h))
      .map(h => [h, e.nc_flags_test(h), e.paint_flag_test(h)]);
    for (const [h, invert] of [[0, 1], [0, 0], [0x1234abcd, 2], [dead, 1], [dead, 0]]) {
      const before = table(), ownership = queries(c), cb = counts(), flags = damage(); invalidations.length = 0;
      check('invalid result ' + h, api('FlashWindow', h, invert), 0);
      check('invalid never mutates any flash slot ' + h, table(), before);
      check('invalid never invalidates a frame ' + h, invalidations, []);
      check('invalid preserves queries ' + h, queries(c), ownership);
      check('invalid preserves callbacks ' + h, counts(), cb);
      check('invalid preserves all live damage flags ' + h, damage(), flags);
    }
    const reused = create(true);
    check('real retired slot reused', slot(reused), oldSlot);
    check('new slot has normal caption', paint(reused), inactive);
    flash(reused, 1, inactive, active, 'reused slot first flash');
    flash(reused, 0, active, inactive, 'reused slot restoration');
    for (const h of windows.slice().reverse()) if (api('IsWindow', h)) assert(api('DestroyWindow', h));
    for (const n of ['CustomCaption', 'DefaultCaption']) assert(api('UnregisterClassA', p.addr(n), 0x400000));
    assert(api('DeleteObject', brush));
    console.log(JSON.stringify({ passed, failed, publicCalls: calls, liveWindows: Object.keys(renderer.windows).length }));
    if (failed) process.exitCode = 1;
  } finally {
    if (hostCtx.stopAudio) hostCtx.stopAudio();
    for (const a of allocations.reverse()) e.guest_free(a);
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
