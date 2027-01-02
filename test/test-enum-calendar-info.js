#!/usr/bin/env node
'use strict';
const assert = require('node:assert/strict');
const { bootRenderHarness } = require('./render-helper');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { MiniPe } = require('./helpers/mini-pe');
(async () => {
  const { exports: e, memory } = await bootRenderHarness({ fonts: 'none', extraWat: `
    (func (export "calendar_begin") (param $callback i32) (param $locale i32) (param $calendar i32) (param $type i32) (result i32)
      (global.set $last_error (i32.const 1234))
      (global.set $eip (i32.const 0))
      (i32.store offset=16 (global.get $reg_base) (i32.const 0x07000000))
      (call $gs32 (i32.const 0x07000000) (i32.const 0))
      (call $handle_EnumCalendarInfoA (local.get $callback) (local.get $locale)
        (local.get $calendar) (local.get $type) (i32.const 0) (i32.const 0))
      (i32.load (global.get $reg_base)))
  ` });
  const pe = new MiniPe({ imports: {} }); pe.label('entry'); pe.ret();
  const fixture = pe.build('entry'); new Uint8Array(memory.buffer).set(fixture, e.get_staging());
  assert.ok(checkLoadPeEntry(e.load_pe(fixture.length)));
  const observed = e.guest_alloc(8) >>> 0;
  const u32 = n => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, n >>> 24];
  const callbacks = [0, 1].map(result => {
    const addr = e.guest_alloc(32) >>> 0;
    const code = [0x8b, 0x44, 0x24, 4, 0xa3, ...u32(observed),
      0xff, 0x05, ...u32(observed + 4), 0xb8, ...u32(result), 0xc2, 4, 0];
    code.forEach((v, i) => e.guest_write8(addr + i, v)); return addr;
  });
  const read = p => { let s = ''; for (let i = 0; i < 128; i++) {
    const ch = e.guest_read8(p + i); if (!ch) return s; s += String.fromCharCode(ch);
  } throw Error('unterminated calendar string'); };
  const names = new Map([[1, '1'], [2, 'Gregorian Calendar'], [3, '0'], [4, 'A.D.'],
    [5, 'M/d/yy'], [6, 'dddd, MMMM d, yyyy'], [7, 'Monday'], [13, 'Sunday'],
    [14, 'Mon'], [20, 'Sun'], [21, 'January'], [32, 'December'], [33, ''],
    [34, 'Jan'], [45, 'Dec'], [46, ''], [47, 'MMMM, yyyy'], [48, '2029']]);
  for (const [type, expected] of names) {
    e.guest_write32(observed, 0); e.guest_write32(observed + 4, 0);
    e.calendar_begin(callbacks[1], 0x409, -1, type);
    assert.equal(e.get_eip() >>> 0, callbacks[1], 'actual guest callback entered');
    const parameter = e.guest_read32((e.get_esp() >>> 0) + 4) >>> 0;
    assert.equal(read(parameter), expected, 'calendar type ' + type);
    for (let i = 0; i < 20 && e.get_eip(); i++) e.run(1000);
    assert.equal(e.get_eip(), 0); assert.equal(e.get_eax(), 1);
    assert.equal(e.guest_read32(observed) >>> 0, parameter);
    assert.equal(e.guest_read32(observed + 4), 1, 'exactly one installed Gregorian calendar');
    assert.equal(e.get_esp() >>> 0, 0x07000014, 'callback and API frames both removed');
    assert.equal(e.test_call_GetLastError(), 1234);
  }
  for (const [callback, locale, calendar, type, error] of [
    [0, 0x409, 1, 2, 87], [callbacks[1], 0x411, 1, 2, 87],
    [callbacks[1], 0x409, 2, 2, 87], [callbacks[1], 0x409, 1, 0, 1004],
    [callbacks[1], 0x409, 1, 0x20000002, 1004],
  ]) {
    assert.equal(e.calendar_begin(callback, locale, calendar, type), 0);
    assert.equal(e.get_eip(), 0); assert.equal(e.test_call_GetLastError(), error);
    assert.equal(e.get_esp() >>> 0, 0x07000014);
  }
  for (const locale of [0x400, 0x800]) {
    e.guest_write32(observed + 4, 0);
    e.calendar_begin(callbacks[0], locale, 1, 0xc0000002);
    for (let i = 0; i < 20 && e.get_eip(); i++) e.run(1000);
    assert.equal(e.guest_read32(observed + 4), 1, 'FALSE callback is not repeated');
    assert.equal(e.get_eip(), 0); assert.equal(e.get_esp() >>> 0, 0x07000014);
  }
  console.log('PASS EnumCalendarInfoA: real x86 callback, Gregorian fields, default aliases, flags/errors, FALSE stop and continuation stack cleanup');
})().catch(error => { console.error(error); process.exitCode = 1; });
