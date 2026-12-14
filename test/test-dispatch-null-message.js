'use strict';

// Public USER32 calls in a loaded synthetic PE, with real x86 RET 16,
// nested DispatchMessage and a guest continuation after each dispatch.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {MiniPe} = require('./helpers/mini-pe');
const {bootRenderHarness} = require('./render-helper');

function image() {
  const names = ['RegisterClassA', 'RegisterClassW', 'CreateWindowExA', 'CreateWindowExW',
    'DispatchMessageA', 'DispatchMessageW', 'SetWindowLongA', 'CallWindowProcA',
    'SendMessageA', 'DestroyWindow', 'CreateDialogIndirectParamA', 'GetTickCount'];
  const p = new MiniPe({imports: {'USER32.dll': names.filter(n => n !== 'GetTickCount'),
    'KERNEL32.dll': ['GetTickCount']}});
  for (const n of ['procPtr', 'timerPtr', 'driverAPtr', 'driverWPtr', 'continuedAPtr',
    'continuedWPtr', 'subPtr', 'dlgPtr']) p.data(n, 4);
  p.data('classA', 'NullDispatchA'); p.data('classW', Buffer.from('NullDispatchW\0', 'utf16le'));
  p.data('static', 'STATIC'); p.data('title', 'dispatch'); p.data('tab', 'SysTabControl32');
  p.data('wat', 'NullNative');
  for (const wc of ['wcA', 'wcW', 'wcTab', 'wcWat']) p.data(wc, 40);
  for (const [wc, name] of [['wcA', 'classA'], ['wcW', 'classW'], ['wcTab', 'tab'], ['wcWat', 'wat']]) {
    const b = p.blobs.find(b => b.at === p.addr(wc) - 0x401000).bytes;
    b.writeUInt32LE(0x400000, 16); b.writeUInt32LE(p.addr(name), 36);
    p.dataLabel(wc, 4, 'proc');
  }
  const template = Buffer.alloc(24); template.writeUInt32LE(0x80000000, 0);
  template.writeUInt16LE(40, 14); template.writeUInt16LE(30, 16); p.data('template', template);
  for (const n of ['msg', 'nested']) p.data(n, 28);
  for (const n of ['count', 'timerCount', 'result', 'reenter', 'nestedResult', 'oldProc',
    'after', 'afterEsp', 'beforeEsp', 'tick', 'callbackEsp', 'callbackRet']) p.data(n, 4);
  p.data('args', 16); p.data('timerArgs', 16);
  for (const [n, label] of [['procPtr', 'proc'], ['timerPtr', 'timer'], ['driverAPtr', 'driverA'],
    ['driverWPtr', 'driverW'], ['continuedAPtr', 'continuedA'], ['continuedWPtr', 'continuedW'],
    ['subPtr', 'sub'], ['dlgPtr', 'dlg']]) p.dataLabel(n, 0, label);
  const capture = dest => {
    for (let i = 0; i < 4; i++) {
      p._b(0x8b, 0x44, 0x24, 4 + i * 4); p.storeEax(p.addr(dest) + i * 4);
    }
    p._b(0x89, 0xe0); p.storeEax('callbackEsp');
    p._b(0x8b, 0x04, 0x24); p.storeEax('callbackRet');
  };
  p.label('entry'); p.ret();
  for (const api of ['A', 'W']) {
    p.label('driver' + api);
    p._b(0x89, 0xe0); p.storeEax('beforeEsp');
    p.pushData('msg'); p.callImport('DispatchMessage' + api);
    p.label('continued' + api);
    p.storeEax('after'); p._b(0x89, 0xe0); p.storeEax('afterEsp'); p.ret();
  }
  p.label('proc');
  p.cmpArg(8, 0x81); p.jz('nccreate');
  p.incMem('count'); capture('args');
  p.loadEax('reenter'); p.testEax(); p.jz('done');
  p.movEax(0); p.storeEax('reenter');
  p.pushData('nested'); p.callImport('DispatchMessageW'); p.storeEax('nestedResult');
  p.label('done'); p.loadEax('result'); p.ret(16);
  p.label('nccreate'); p.movEax(1); p.ret(16);
  p.label('sub'); p.incMem('count'); capture('args');
  // Chain through the actual builtin procedure before returning our own LONG.
  for (let i = 0; i < 4; i++) p._b(0xff, 0x74, 0x24, 16);
  p.pushMem('oldProc'); p.callImport('CallWindowProcA');
  p.loadEax('result'); p.ret(16);
  p.label('timer'); p.incMem('timerCount'); capture('timerArgs');
  p.movEax(0xaabbccdd); p.ret(16); // TIMERPROC is void; do not assert this value.
  p.label('dlg'); p.cmpArg(8, 0); p.jnz('dlgOther');
  p.incMem('count'); capture('args');
  p.pushMem('result'); p.push(0); p._b(0xff, 0x74, 0x24, 12); p.callImport('SetWindowLongA');
  p.movEax(1); p.ret(16);
  p.label('dlgOther'); p.movEax(0); p.ret(16);
  return {bytes: p.build('entry'), p};
}

(async () => {
  const file = process.argv.find(a => a.endsWith('.wasm')) || process.env.WINE_TEST_WASM;
  const bytes = file ? fs.readFileSync(file) : require('./compile-src').compileSrcWasm();
  console.log('module SHA256=' + crypto.createHash('sha256').update(bytes).digest('hex'));
  const {exports: e, memory} = await bootRenderHarness({fonts: 'none',
    prebuiltModule: new WebAssembly.Module(bytes), extraHostOverrides: {get_ticks: () => 0x12345678}});
  const {bytes: pe, p} = image();
  new Uint8Array(memory.buffer).set(pe, e.get_staging()); assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const addr = n => typeof n === 'string' ? p.addr(n) : n;
  const rd = n => e.guest_read32(addr(n)) >>> 0, wr = (n, v) => e.guest_write32(addr(n), v >>> 0);
  const stack = (e.guest_alloc(16384) >>> 0) + 12288;
  function call(entry, ...args) {
    wr(stack, 0); wr(stack - 128, 0xdeadbeef); wr(stack + 4 + args.length * 4, 0xcafef00d);
    args.forEach((v, i) => wr(stack + 4 + i * 4, v));
    e.set_esp(stack); e.set_eip(entry); e.clear_yield(); e.set_eax(0x11223344);
    e.set_ebx(0x55667788); e.set_ebp(0x66778899); e.set_esi(0x778899aa); e.set_edi(0x8899aabb);
    for (let i = 0; i < 64 && e.get_eip() && !e.get_yield_reason(); i++) e.run(2048);
    assert.equal(e.get_eip(), 0, 'bounded guest return'); assert.equal(e.get_yield_reason(), 0);
    assert.equal(e.get_esp(), stack + 4 + args.length * 4, 'exact stdcall cleanup');
    assert.deepEqual([e.get_ebx(), e.get_ebp(), e.get_esi(), e.get_edi()].map(v => v >>> 0),
      [0x55667788, 0x66778899, 0x778899aa, 0x8899aabb]);
    assert.equal(rd(stack - 128), 0xdeadbeef); assert.equal(rd(stack + 4 + args.length * 4), 0xcafef00d);
    return e.get_eax() >>> 0;
  }
  const api = (n, ...a) => call(rd(p.iat.get(n)), ...a);
  assert(api('RegisterClassA', p.addr('wcA'))); assert(api('RegisterClassW', p.addr('wcW')));
  assert(api('RegisterClassA', p.addr('wcTab')));
  wr(p.addr('wcWat') + 4, 0xffff0001); assert(api('RegisterClassA', p.addr('wcWat')));
  const create = (suffix, klass) => api('CreateWindowEx' + suffix, 0, p.addr(klass),
    suffix === 'W' ? p.addr('classW') : p.addr('title'), 0x80000000, 0, 0, 40, 30, 0, 0, 0x400000, 0);
  const a = create('A', 'classA'), w = create('W', 'classW'), native = create('A', 'static');
  const tab = create('A', 'tab'), wat = create('A', 'wat');
  const dlg = api('CreateDialogIndirectParamA', 0x400000, p.addr('template'), 0, rd('dlgPtr'), 0);
  assert(a && w && native); assert.notEqual(a, w);
  assert(tab && wat && dlg);
  const failures = []; let passed = 0;
  const only = process.argv.find(a => a.startsWith('--only='))?.slice(7);
  const check = (name, fn) => {if (only && !name.includes(only)) return;
    try {fn(); passed++; console.log('PASS ' + name);}
    catch (error) {failures.push(name); console.error('FAIL ' + name + '\n' + error.stack);}};
  function dispatch(suffix, h, msg, wp, lp, reenter = false) {
    const diagnosticStatus = () => [0, 1, 2, 3].map(i => e.native_user_selected_status(i));
    assert.deepEqual(diagnosticStatus(), [0, 0, 0, 0], 'selected diagnostic defaults inactive');
    wr('count', 0); wr('timerCount', 0); wr('reenter', +reenter); wr('nestedResult', 0);
    [h, msg, wp, lp, 0x10203040, 0x50607080, 0x90a0b0c0].forEach((v, i) => wr(p.addr('msg') + 4 * i, v));
    const before = Array.from({length: 7}, (_, i) => rd(p.addr('msg') + i * 4));
    call(rd('driver' + suffix + 'Ptr'));
    assert.equal(rd('beforeEsp'), stack); assert.equal(rd('afterEsp'), stack, 'guest continuation ESP');
    assert.deepEqual(Array.from({length: 7}, (_, i) => rd(p.addr('msg') + i * 4)), before, 'const MSG');
    assert.deepEqual(diagnosticStatus(), [0, 0, 0, 0], 'inactive enter/real guest return creates no diagnostic owner/frame');
  }
  for (const suffix of ['A', 'W']) {
    for (const h of [a, w]) for (const [wp, lp, result] of [[0, 0, 0], [0x81234567, 0xfedcba98, 0x87654321],
      [0xffffffff, rd('timerPtr'), 0x12345678]]) check(`${suffix} valid WM_NULL ${h}/${wp}/${lp}`, () => {
      wr('result', result); dispatch(suffix, h, 0, wp, lp);
      assert.equal(rd('count'), 1); assert.equal(rd('timerCount'), 0);
      assert.deepEqual(Array.from({length: 4}, (_, i) => rd(p.addr('args') + i * 4)), [h, 0, wp, lp]);
      assert.equal(rd('callbackEsp'), stack - 20);
      assert.equal(rd('callbackRet'), rd('continued' + suffix + 'Ptr'), 'exact guest continuation address');
      assert.equal(rd('after'), result, 'full LRESULT through real RET 16 and continuation');
    });
    check(suffix + ' ordinary message independent callback control', () => {
      wr('result', 0x89abcdef); dispatch(suffix, a, 0x401, 7, 9);
      assert.equal(rd('count'), 1); assert.equal(rd('after'), 0x89abcdef);
    });
    for (const msg of [0, 0x401, 0x113]) check(suffix + ' ignored thread ' + msg, () => {
      dispatch(suffix, 0, msg, 0xffffffff, msg === 0x113 ? 0 : rd('timerPtr'));
      assert.equal(rd('count'), 0); assert.equal(rd('timerCount'), 0); assert.equal(rd('after'), 0);
    });
    check(suffix + ' ordinary WM_TIMER goes to WNDPROC', () => {
      wr('result', 0xf1234567); dispatch(suffix, a, 0x113, 42, 0);
      assert.equal(rd('count'), 1); assert.equal(rd('timerCount'), 0); assert.equal(rd('after'), 0xf1234567);
    });
    for (const h of [0, a]) check(suffix + ' TIMERPROC exception ' + h, () => {
      api('GetTickCount'); wr('tick', e.get_eax());
      dispatch(suffix, h, 0x113, 42, rd('timerPtr'));
      assert.equal(rd('count'), 0); assert.equal(rd('timerCount'), 1);
      assert.deepEqual(Array.from({length: 4}, (_, i) => rd(p.addr('timerArgs') + i * 4)), [h, 0x113, 42, rd('tick')]);
    });
    check(suffix + ' builtin native WM_NULL and ordinary control', () => {
      dispatch(suffix, native, 0, 0x81234567, 0xfedcba98); assert.equal(rd('after'), 0); assert.equal(rd('count'), 0);
      assert.equal(api('SendMessageA', native, 0xe, 0, 0), 8, 'STATIC title length independent native control');
    });
    check(suffix + ' registered tab mirror retains guest WNDPROC', () => {
      wr('result', 0x82345678); dispatch(suffix, tab, 0, 7, 0xfedcba98);
      assert.equal(rd('count'), 1); assert.equal(rd('after'), 0x82345678);
      assert.deepEqual(Array.from({length: 4}, (_, i) => rd(p.addr('args') + i * 4)), [tab, 0, 7, 0xfedcba98]);
    });
    check(suffix + ' WAT native WM_NULL completes host continuation', () => {
      dispatch(suffix, wat, 0, 0x81234567, 0xfedcba98);
      assert.equal(rd('count'), 0); assert.equal(rd('timerCount'), 0); assert.equal(rd('after'), 0);
    });
    check(suffix + ' dialog wrapper keeps DWL_MSGRESULT', () => {
      wr('result', 0x87654321); dispatch(suffix, dlg, 0, 0x81234567, 0xfedcba98);
      assert.equal(rd('count'), 1); assert.equal(rd('timerCount'), 0); assert.equal(rd('after'), 0x87654321);
      assert.deepEqual(Array.from({length: 4}, (_, i) => rd(p.addr('args') + i * 4)), [dlg, 0, 0x81234567, 0xfedcba98]);
    });
    check(suffix + ' nested public dispatch preserves outer continuation', () => {
      [w, 0x402, 0xabcdef01, 0x12345678].forEach((v, i) => wr(p.addr('nested') + i * 4, v));
      wr('result', 0x98765432); dispatch(suffix, a, 0, 7, 9, true);
      assert.equal(rd('count'), 2); assert.equal(rd('nestedResult'), 0x98765432); assert.equal(rd('after'), 0x98765432);
    });
  }
  wr('oldProc', api('SetWindowLongA', native, -4, rd('subPtr'))); assert(rd('oldProc'));
  for (const suffix of ['A', 'W']) check(suffix + ' subclass chains native WM_NULL', () => {
    wr('result', 0xfedcba98); dispatch(suffix, native, 0, 0x81234567, 0xfedcba98);
    assert.equal(rd('count'), 1); assert.equal(rd('after'), 0xfedcba98);
    assert.deepEqual(Array.from({length: 4}, (_, i) => rd(p.addr('args') + i * 4)), [native, 0, 0x81234567, 0xfedcba98]);
  });
  for (const h of [dlg, wat, tab, native, w, a]) assert(api('DestroyWindow', h));
  console.log(JSON.stringify({passed, failed: failures.length, failures}));
  assert(passed + failures.length > 0, 'selected at least one runtime case');
  assert.equal(failures.length, 0, failures.join(', '));
  if (!only) assert.equal(passed, 38, 'retained full public dispatch matrix');
  if (!only) require('./test-dispatch-null-message.cjs').run();
})().catch(error => {console.error(error.stack || error); process.exitCode = 1;});
