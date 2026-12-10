#!/usr/bin/env node
// The Miles service thread's code-page working set against a worker's page
// indexes. Heroes III's adventure map runs MSS32's mixer and MP3DEC.ASI's x87
// synthesis on guest thread T1: 21 distinct code pages in one 1048-batch
// window (measured with --handler-hist-thread=1 --hist-json-blocks=0, listed
// below). The default worker layout has 16 page indexes, so every audio
// service tick evicted a live page and re-decoded it: 359,528 T1 block decodes
// and 16,679 index evictions in that window. Layout 2 (expandedWorkerCodeCache)
// gives a worker 32. This test replays the measured page set through the real
// $page_create / clock-eviction path in a worker instance under both layouts,
// and pins the registry policy that selects layout 2 for the Miles apps.
//
// Run: node test/test-miles-worker-page-index.js

const assert = require('assert');
const { bootRenderHarness } = require('./render-helper');
const { APPS } = require('../lib/apps');

// Pages (guest VA >> 12) executed by Heroes III T1, batches 1945..2993 of the
// minimap-drag window: MSS32 at 0x840000, MP3DEC.ASI at 0xcb0000.
const H3_T1_PAGES = [0x841, 0x842, 0x844, 0x84d, 0x84e, 0x84f, 0x857, 0x858, 0x859,
  0x85c, 0x85e, 0x86e, 0x86f, 0xcb4, 0xcb5, 0xcb6, 0xcb7, 0xcb8, 0xcb9, 0xcba, 0xcbc];

const EXTRA_WAT = `
  (func (export "test_mw_slots") (result i32) (global.get $PAGE_INDEX_SLOTS))
  ;; Enter a page as the dispatcher does: a live directory entry is a hit and
  ;; sets its referenced bit; a miss compiles (indexes) the page.
  (func (export "test_mw_enter") (param i32) (result i32) (local $slot i32)
    (local.set $slot (call $page_dir_slot (local.get 0)))
    (if (i32.eq (i32.load (local.get $slot)) (local.get 0))
      (then (i32.store offset=24 (local.get $slot) (i32.const 1)) (return (i32.const 1))))
    (i32.ne (call $page_create (local.get 0) (i32.const 1)) (i32.const 0)))
  (func (export "test_mw_evicts") (result i32) (global.get $page_index_evicts))
`;

(async () => {
  for (const id of ['heroes3_demo', 'warcraft3_demo']) {
    const app = APPS[id];
    assert(app, `${id} is registered`);
    assert.strictEqual(app.expandedWorkerCodeCache, true, `${id}: Miles worker gets 32 page indexes`);
    assert.notStrictEqual(app.workerHeavyCodeCache, true, `${id}: main keeps its 512 indexes`);
  }

  const { exports: e, module, host, gdi } = await bootRenderHarness({ extraWat: EXTRA_WAT, fonts: 'none' });
  const pages = H3_T1_PAGES.map(p => p << 12);
  const evictsOver = (mode, rounds) => {
    e.set_page_index_layout(mode);
    const w = new WebAssembly.Instance(module, { host, gdi }).exports;
    w.init_thread(1, e.get_image_base(), e.get_code_start(), e.get_code_end(),
      e.get_thunk_base(), e.get_thunk_end(), e.get_num_thunks(), 0);
    const before = w.test_mw_evicts();
    // One audio tick walks the mixer and decoder pages in execution order.
    for (let r = 0; r < rounds; r++) for (const p of pages) assert(w.test_mw_enter(p), `page ${p.toString(16)} indexed`);
    return { slots: w.test_mw_slots(), evicts: w.test_mw_evicts() - before };
  };

  const small = evictsOver(0, 50);
  assert.strictEqual(small.slots, 16);
  assert(small.evicts >= 50 * (pages.length - 16),
    `16 indexes thrash on the 21-page Miles set (${small.evicts} evictions in 50 ticks)`);

  const expanded = evictsOver(2, 50);
  assert.strictEqual(expanded.slots, 32);
  assert.strictEqual(expanded.evicts, 0, '32 indexes hold the whole Miles set');
  e.set_page_index_layout(0);

  console.log(`PASS Miles worker page set: ${pages.length} pages, layout 0 ${small.evicts} evictions / 50 ticks, ` +
    `layout 2 ${expanded.evicts}; heroes3_demo and warcraft3_demo select layout 2`);
})().catch(error => { console.error(error.stack || error); process.exit(1); });
