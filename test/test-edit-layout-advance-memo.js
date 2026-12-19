#!/usr/bin/env node
// A wrapped EDIT lays its whole text out again for every appended line. The
// byte path must measure each distinct byte once per build, not each character,
// and its breaks must equal an independent greedy wrap over direct
// measurements, including after WM_SETFONT (a kept advance would be stale).
'use strict';
const assert = require('node:assert/strict');
const path = require('path');
const { createHostImports } = require('../lib/host-imports');
const { compileSrcWasm } = require('./compile-src');
const { mountBundledFonts } = require('./render-helper');
const RegionMap = require('../lib/region-map.generated.js');

const WM_SETFONT = 0x30, EM_GETLINECOUNT = 0xBA, EM_LINEINDEX = 0xBB;
const STYLE = 0x50200004; // WS_CHILD | WS_VISIBLE | WS_VSCROLL | ES_MULTILINE
const WIDTH = 220;

(async () => {
  let patched = 0;
  const wasm = compileSrcWasm((name, source) => {
    if (path.basename(name) === '13-exports.wat') return source + `
  (global $test_measures (mut i32) (i32.const 0))
  (func (export "test_measures") (result i32) (global.get $test_measures))
  (func (export "test_measure") (param $hwnd i32) (param $font i32) (param $ch i32) (result i32)
    (local $dc i32) (local $old i32) (local $w i32)
    (local.set $dc (i32.add (local.get $hwnd) (i32.const 0x40000)))
    (local.set $old (call $gdi_native_select_object (local.get $dc) (local.get $font)))
    (local.set $w (call $host_measure_text (local.get $dc)
      (call $g2w (local.get $ch)) (i32.const 1) (i32.const 0)))
    (drop (call $gdi_native_select_object (local.get $dc) (local.get $old)))
    (local.get $w))
`;
    if (path.basename(name) !== '10f-gdi-dc.wat') return source;
    const head = `    (local $bitmap_result i32) (local $decode_cp i32)\n    (if (i32.le_s (local.get $count)`;
    const i = source.indexOf(head, source.indexOf('(func $host_measure_text '));
    if (i < 0) return source;
    patched++;
    const at = source.indexOf('\n', i) + 1;
    return source.slice(0, at) + '    (global.set $test_measures (i32.add (global.get $test_measures) (i32.const 1)))\n' + source.slice(at);
  });
  assert.equal(patched, 1, 'measurement counter was not installed');
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const ctx = { getMemory: () => memory.buffer, renderer: null, onExit() {},
    resourceJson: { menus: {}, dialogs: {}, strings: {}, bitmaps: {} } };
  const base = createHostImports(ctx);
  mountBundledFonts(ctx);
  base.host.memory = memory;
  for (const n of ['create_thread', 'exit_thread', 'terminate_thread', 'create_event', 'set_event', 'reset_event', 'wait_single', 'wait_multiple'])
    base.host[n] = () => 0;
  base.host.com_create_instance = () => 0x80004002;
  const { instance: { exports: e } } = await WebAssembly.instantiate(wasm, base);
  ctx.exports = e;
  const u8 = new Uint8Array(memory.buffer);
  const guestString = s => {
    const g = e.guest_alloc(s.length + 1), p = RegionMap.g2w(g, e.get_image_base());
    for (let i = 0; i < s.length; i++) u8[p + i] = s.charCodeAt(i);
    u8[p + s.length] = 0;
    return g;
  };

  const words = 'loaded sarge from bots/sarge_t.c, WWWW iiii illicit MMMM jumping 0123456789\tquick'.split(' ');
  let text = '';
  for (let i = 0; i < 90; i++) {
    for (let j = 0; j <= i % 13; j++) text += words[(i * 7 + j * 3) % words.length] + ' ';
    text += i % 11 === 5 ? 'x'.repeat(140) : '';
    text += i % 3 ? '\r\n' : '\n';
  }
  const bytes = new Set(text).size;
  const edit = e.test_create_edit(0, 0, WIDTH, 96, STYLE, guestString(text));
  const cell = e.guest_alloc(2);
  const reference = font => {
    const widths = new Map(), width = c => {
      if (!widths.has(c)) { u8[RegionMap.g2w(cell, e.get_image_base())] = c.charCodeAt(0); widths.set(c, e.test_measure(edit, font, cell)); }
      return widths.get(c);
    };
    const max = WIDTH - 16 - 8, starts = [];
    let start = 0;
    outer: while (start <= text.length) {
      starts.push(start);
      let space = -1, w = 0, pos = start;
      for (; pos < text.length; pos++) {
        const c = text[pos];
        if (c === '\r' || c === '\n') { start = pos + (c === '\r' && text[pos + 1] === '\n' ? 2 : 1); continue outer; }
        if (c === ' ') space = pos;
        w += width(c);
        if (w > max && pos > start) { start = space > start ? space + 1 : pos; continue outer; }
      }
      break;
    }
    assert(Math.max(...widths.values()) > Math.min(...widths.values()), 'font is not proportional; the test would prove little');
    return starts;
  };
  const layouts = [];
  for (const font of [0x30021, 0x3001D, 0x30021]) {
    e.send_message(edit, WM_SETFONT, font, 0);
    const before = e.test_measures();
    const count = e.send_message(edit, EM_GETLINECOUNT, 0, 0);
    const starts = Array.from({ length: count }, (_, i) => e.send_message(edit, EM_LINEINDEX, i, 0));
    const measures = e.test_measures() - before;
    const expected = reference(font);
    assert.deepEqual(starts, expected, `line starts, font ${font.toString(16)}`);
    // Other users of the layout may measure a little; one build per byte value.
    assert(measures <= 2 * bytes, `${measures} measurements for ${text.length} characters, ${bytes} distinct`);
    layouts.push(expected);
    console.log(`font 0x${font.toString(16)}: ${count} lines exact, ${measures} measurements for ${text.length} characters`);
  }
  assert.notDeepEqual(layouts[0], layouts[1], 'the two fonts wrap alike; stale advances would go unseen');
  console.log('PASS edit layout advance memo');
})().catch(err => { console.error(err); process.exit(1); });
