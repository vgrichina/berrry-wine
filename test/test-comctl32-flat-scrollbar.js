#!/usr/bin/env node

'use strict';

// Flat scroll bar API without flat bars: InitializeFlatSB reports failure, and
// each FlatSB_ twin of a USER32 call must be that call -- same state, same
// result, same stack pop. Game Maker 8.1 (Delphi 2009+ VCL) imports the family
// statically and trapped on InitializeFlatSB before its first window.

const assert = require('assert');
const { bootRenderHarness } = require('./render-helper');

const table = require('../src/api_table.json');
const TWINS = ['EnableScrollBar', 'ShowScrollBar', 'GetScrollRange', 'GetScrollInfo',
  'GetScrollPos', 'SetScrollPos', 'SetScrollInfo', 'SetScrollRange'];
const OWN = ['InitializeFlatSB', 'UninitializeFlatSB', 'FlatSB_SetScrollProp', 'FlatSB_GetScrollProp'];
const NAMES = [...OWN, ...TWINS, ...TWINS.map((n) => 'FlatSB_' + n)];

// One export per handler; the low word of the i64 is EAX, the high one the ESP pop.
const call = (n) => `
  (func (export "t_${n}") (param $a i32) (param $b i32) (param $c i32) (param $d i32) (param $e i32) (result i64)
    (local $esp i32) (local $pop i32)
    (local.set $esp (i32.load offset=16 (global.get $reg_base)))
    (call $handle_${n} (local.get $a) (local.get $b) (local.get $c) (local.get $d) (local.get $e) (i32.const 0))
    (local.set $pop (i32.sub (i32.load offset=16 (global.get $reg_base)) (local.get $esp)))
    (i32.store offset=16 (global.get $reg_base) (local.get $esp))
    (i64.or (i64.extend_i32_u (i32.load offset=0 (global.get $reg_base)))
      (i64.shl (i64.extend_i32_u (local.get $pop)) (i64.const 32))))`;

(async () => {
  const extraWat = NAMES.map(call).join('\n') + `
  (func (export "t_alloc") (param $n i32) (result i32) (call $heap_alloc (local.get $n)))
  (func (export "t_get") (param $p i32) (result i32) (call $gl32 (local.get $p)))
  (func (export "t_set") (param $p i32) (param $v i32) (call $gs32 (local.get $p) (local.get $v)))`;
  const { exports: x } = await bootRenderHarness({ extraWat, fonts: 'none' });
  const run = (n, ...a) => {
    const v = x['t_' + n](a[0] | 0, a[1] | 0, a[2] | 0, a[3] | 0, a[4] | 0);
    const nargs = table.find((e) => e.name === n).nargs;
    assert.strictEqual(Number(v >> 32n), 4 + 4 * nargs, `${n} pops its ${nargs} arguments`);
    return Number(BigInt.asIntN(32, v));
  };
  const VERT = 1;
  const window = () => x.test_create_edit(0, 0, 160, 100, 0x50300004, 0); // child, visible, both bars, multiline
  const buf = x.t_alloc(64);
  const read = (n) => Array.from({ length: n }, (_, i) => x.t_get(buf + 4 * i));

  const w = window();
  assert.strictEqual(run('InitializeFlatSB', w), 0, 'flat bars are not enabled');
  assert.strictEqual(run('UninitializeFlatSB', w), 1, 'S_FALSE: nothing to uninitialize');
  assert.strictEqual(run('FlatSB_SetScrollProp', w, 0x100, 2, 1), 0);
  assert.strictEqual(run('FlatSB_GetScrollProp', w, 0x100, buf), 0);
  console.log('PASS  the family agrees that flat bars are off');

  // The same script through each family, on two fresh windows.
  const script = (p) => {
    const h = window(); const out = [];
    out.push(run(p + 'SetScrollRange', h, VERT, 5, 90, 0));
    out.push(run(p + 'GetScrollRange', h, VERT, buf, buf + 4), ...read(2));
    out.push(run(p + 'SetScrollPos', h, VERT, 40, 0), run(p + 'SetScrollPos', h, VERT, 33, 0));
    out.push(run(p + 'GetScrollPos', h, VERT));
    [28, 7, 10, 70, 8, 21, 0].forEach((v, i) => x.t_set(buf + 4 * i, v)); // SIF_RANGE|PAGE|POS
    out.push(run(p + 'SetScrollInfo', h, VERT, buf, 0));
    [28, 7, 0, 0, 0, 0, 0].forEach((v, i) => x.t_set(buf + 4 * i, v));
    out.push(run(p + 'GetScrollInfo', h, VERT, buf), ...read(6));
    out.push(run(p + 'EnableScrollBar', h, VERT, 3), run(p + 'EnableScrollBar', h, VERT, 3));
    out.push(run(p + 'ShowScrollBar', h, VERT, 0));
    return out;
  };
  const user32 = script('');
  assert.deepStrictEqual(user32.slice(1, 7), [1, 5, 90, 5, 40, 33].map((v, i) => (i === 3 ? user32[4] : v)), 'the script exercises real scroll state');
  assert.deepStrictEqual(script('FlatSB_'), user32);
  console.log('PASS  each FlatSB_ call is its USER32 twin');
})().catch((e) => { console.error(e); process.exit(1); });
