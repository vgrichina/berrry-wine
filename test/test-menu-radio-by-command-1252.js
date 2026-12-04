#!/usr/bin/env node
'use strict';

// Narrow-range continuation of the pending menu-radio-selection-1244 fixture.
// One MF_BYCOMMAND consequence: an out-of-range item between group members
// in display order must retain its complete state. No additional mode matrix.
const assert = require('assert');
const { bootRenderHarness } = require('./render-helper');

const apis = {
  CreatePopupMenu: 0, AppendMenuA: 4, SetMenuItemInfoA: 4,
  GetMenuItemInfoA: 4, GetMenuState: 3, CheckMenuRadioItem: 5, DestroyMenu: 1,
};
const extraWat = Object.entries(apis).map(([name, count]) => `
  (func (export "radio1252_${name}") ${Array.from({ length: count }, (_, i) => `(param $a${i} i32)`).join(' ')} (result i32)
    (call $handle_${name} ${Array.from({ length: 5 }, (_, i) => i < count ? `(local.get $a${i})` : '(i32.const 0)').join(' ')} (i32.const 0))
    (i32.load (global.get $reg_base)))`).join('\n');

(async () => {
  const { exports: e } = await bootRenderHarness({ extraWat, fonts: 'none', width: 16, height: 16 });
  const allocated = [];
  let menu = 0;
  const alloc = size => {
    const p = e.guest_alloc(size) >>> 0;
    assert(p, 'guest allocation');
    allocated.push(p);
    return p;
  };
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const stack = alloc(128);
  const call = (name, ...args) => {
    for (let i = 0; i < 128; i++) e.guest_write8(stack + i, 0x3c);
    e.set_esp(stack + 32);
    e.set_ebx(0x13572468); e.set_ebp(0x23456789);
    e.set_esi(0x3456789a); e.set_edi(0x456789ab);
    const registers = [e.get_ebx(), e.get_ebp(), e.get_esi(), e.get_edi()];
    const result = e[`radio1252_${name}`](...args);
    assert.strictEqual(e.get_esp(), stack + 36 + 4 * apis[name], `${name} stdcall cleanup`);
    assert(bytes(stack, 128).equals(Buffer.alloc(128, 0x3c)), `${name} stack bytes preserved`);
    assert.deepStrictEqual([e.get_ebx(), e.get_ebp(), e.get_esi(), e.get_edi()], registers,
      `${name} preserves nonvolatile registers`);
    return result;
  };
  const labels = ['Low', 'Medium', 'High'];
  const ids = [709, 717, 701]; // outside717 lies between the two group members
  const states = [0x1008, 0x8, 3]; // checked/default, outside checked, selected disabled
  const types = [0x200, 0x200, 0];
  const input = alloc(44);
  const out = alloc(76);
  const text = alloc(40);
  const info = (p, mask, type = 0, state = 0, data = 0) => {
    for (let i = 0; i < 44; i++) e.guest_write8(p + i, 0);
    [44, mask, type, state].forEach((value, i) => e.guest_write32(p + i * 4, value));
    e.guest_write32(p + 32, data);
  };
  const query = id => {
    for (let i = 0; i < 76; i++) e.guest_write8(out + i, 0xa5);
    for (let i = 0; i < 40; i++) e.guest_write8(text + i, 0x6d);
    const p = out + 16;
    info(p, 0x163); // state, id, data, string, ftype
    e.guest_write32(p + 36, text + 8);
    e.guest_write32(p + 40, 24);
    const before = bytes(p, 44);
    assert.strictEqual(call('GetMenuItemInfoA', menu, id, 0, p), 1);
    assert(bytes(out, 16).equals(Buffer.alloc(16, 0xa5)), 'leading struct guard');
    assert(bytes(p + 44, 16).equals(Buffer.alloc(16, 0xa5)), 'trailing struct guard');
    const returned = bytes(p, 44);
    for (let i = 0; i < 44; i++) {
      if (![8, 12, 16, 32, 40].some(offset => i >= offset && i < offset + 4)) {
        assert.strictEqual(returned[i], before[i], `unrequested struct byte ${i}`);
      }
    }
    const labelLength = e.guest_read32(p + 40);
    assert(labelLength < 24);
    const expectedText = Buffer.alloc(40, 0x6d);
    Buffer.from(labels[ids.indexOf(id)] + '\0').copy(expectedText, 8);
    assert(bytes(text, 40).equals(expectedText), 'full text buffer and guards');
    assert.strictEqual(labelLength, labels[ids.indexOf(id)].length);
    return { type: e.guest_read32(p + 8), state: e.guest_read32(p + 12),
      id: e.guest_read32(p + 16), data: e.guest_read32(p + 32) >>> 0,
      // Radio type is queried through MENUITEMINFO, not GetMenuState.
      stateQuery: call('GetMenuState', menu, id, 0) & ~0x200 };
  };
  try {
    menu = call('CreatePopupMenu') >>> 0;
    assert(menu);
    for (let i = 0; i < 3; i++) {
      const p = alloc(labels[i].length + 1);
      Buffer.from(labels[i] + '\0').forEach((b, j) => e.guest_write8(p + j, b));
      assert.strictEqual(call('AppendMenuA', menu, 0, ids[i], p), 1);
      info(input, 0x121, types[i], states[i], 0x12340000 + i);
      const before = bytes(input, 44);
      assert.strictEqual(call('SetMenuItemInfoA', menu, ids[i], 0, input), 1);
      assert(bytes(input, 44).equals(before), 'set input preserved');
    }
    const before = ids.map(query);
    console.log('BASELINE', JSON.stringify(before));
    before.forEach((item, i) => assert.deepStrictEqual(item, {
      type: types[i], state: states[i], id: ids[i], data: 0x12340000 + i,
      stateQuery: states[i],
    }, 'public setup round trip'));
    {
      const selected = 701;
      const result = call('CheckMenuRadioItem', menu, 701, 709, selected, 0);
      const after = ids.map(query);
      console.log('SELECTION', JSON.stringify({ selected, result, after }));
      assert.notStrictEqual(result, 0, 'CheckMenuRadioItem succeeds on authored menu');
      after.forEach((item, i) => assert.deepStrictEqual(item, ids[i] === 717 ? before[i] : {
        ...before[i], type: (before[i].type & ~0x200) | (ids[i] === selected ? 0x200 : 0),
        state: (before[i].state & ~8) | (ids[i] === selected ? 8 : 0),
        stateQuery: (before[i].stateQuery & ~8) | (ids[i] === selected ? 8 : 0),
      }, `command ${ids[i]} changes only checked/radio flags`));
      assert.strictEqual(after.filter(item => item.state & 8).length, 2);
      assert.strictEqual(after.filter(item => item.type & 0x200).length, 2);
    }
    console.log('PASS MF_BYCOMMAND numeric range701..709 selects701 clears709 preserves outside717 in middle position; full public guards and ABI');
  } finally {
    if (menu) assert.strictEqual(call('DestroyMenu', menu), 1, 'destroy authored menu');
    for (const p of allocated.reverse()) e.guest_free(p);
    console.log('CLEANUP guest menu destroyed and caller allocations freed');
  }
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
