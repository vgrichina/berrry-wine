'use strict';
// The clock-spin detector's polling-loop shape (docs/re-notes/heroes3-demo.md).
// Heroes III waits for its 180 ms animation deadline in a loop that reads
// timeGetTime from six (ret, ESP) sites per pass, asks IsIconic,
// GetCursorPos, ScreenToClient and an uncontended critical section between
// them, and spends ~2,250 blocks per pass recomputing the same idle answer.
// Each of those three facts used to defeat the detector on its own (a
// four-entry context MRU, "non-poll API work", the 64-block work limit).
// The pass pumps an empty queue (PeekMessage) once. This test models that
// pass and the loops the widening must still refuse: no empty peek (a
// compute loop calling a helper that reads the clock -- Heroes III's own AI
// calling the same idle hook), a local that moves (chunked work), a register
// that moves (per-object work), a gap beyond $spin_poll_work_max, real API
// work, and the widening switched off.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { bootRenderHarness } = require('./render-helper');

const extraWat = `
  (func (export "test_context_read")
      (param $stack i32) (param $ret i32) (param $value i32) (result i32)
    (i32.store offset=16 (global.get $reg_base) (local.get $stack))
    (call $gs32 (local.get $stack) (local.get $ret))
    (global.set $current_thunk_eip (i32.const 0x07501000))
    (global.set $yield_reason (i32.const 0))
    (global.set $yield_flag (i32.const 0))
    (global.set $handler_set_eip (i32.const 0))
    (if (call $clock_spin_step (local.get $value))
      (then (return (call $clock_spin_arm (local.get $value)))))
    (i32.const 0))
  (func (export "test_poke") (param $addr i32) (param $value i32)
    (call $gs32 (local.get $addr) (local.get $value)))
`;

const api = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'src', 'api_table.json'), 'utf8'));
const id = name => {
  const row = api.find(r => r.name === name);
  assert.ok(row, `api_table.json has ${name}`);
  return row.id;
};
const POLLS = ['IsIconic', 'GetCursorPos', 'ScreenToClient', 'EnterCriticalSection',
  'LeaveCriticalSection', 'ClientToScreen', 'GetCurrentThreadId', 'GetWindowThreadProcessId'].map(id);

// Six sites, as the adventure-map wait reads them: distinct return PCs, two
// stack depths (the main loop's frame and the idle hook's frame below it).
const OUTER = 0x110400, INNER = 0x110380;
const SITES = [
  [OUTER, 0x418b4a], [OUTER, 0x407ab4], [INNER, 0x4c867e],
  [INNER - 0x40, 0x4e397d], [INNER - 0x40, 0x4e3a71], [INNER, 0x4c87d9],
];

(async () => {
  const { exports: e } = await bootRenderHarness({ extraWat, fonts: 'none' });
  const k = e.get_spin_park_k() >>> 0;
  const workMax = e.get_spin_work_max() >>> 0;
  const pollMax = e.get_spin_poll_work_max() >>> 0;
  assert.ok(k > 0 && workMax > 0, 'detector on by default');
  assert.ok(pollMax > workMax, `polling-loop widening on by default (${pollMax} > ${workMax})`);
  assert.strictEqual(e.get_spin_poll_stack_bytes() >>> 0, 256);

  // One pass of the wait loop. perRead blocks after each read, the poll
  // queries between reads, and an optional hook that models what changes.
  let parkYield = -1;
  const MSG = 0x400000 + 0x2000;
  let peeking = true, passNo = 0, peekEvery = 1, queries = true;
  const pass = (value, perRead, hook) => {
    let parked = 0;
    if (peeking && (passNo++ % peekEvery) === 0) assert.strictEqual(e.test_peek_spin_once(MSG) & 1, 0, 'the pump itself does not park');
    SITES.forEach(([stack, ret], i) => {
      if (e.test_context_read(stack, ret, value)) { parked++; parkYield = e.get_yield_reason(); }
      if (queries) e.test_spin_mark_api_id(POLLS[i % POLLS.length]);
      e.test_spin_retire_blocks(perRead);
      if (hook) hook(i);
    });
    return parked;
  };
  // First pass (counting from 1) whose reads park, or -1.
  const firstPark = (perRead, hook, passes = k * 3) => {
    e.test_spin_reset();
    e.set_edi(0x5000); e.set_esi(0x6000); e.set_ebx(0); e.set_ebp(OUTER + 0x40);
    for (let p = 1; p <= passes; p++) if (pass(777, perRead, hook)) return p;
    return -1;
  };
  const before = () => e.get_clock_spin_parks() >>> 0;

  // ~2,250 blocks per pass, 375 per read: every context's gap is far above
  // the tight limit and inside the widened one.
  let parks0 = before();
  const parkedAt = firstPark(375);
  assert.strictEqual(parkedAt, k, `the polling pass parks at the Kth pass (got ${parkedAt})`);
  assert.strictEqual(before() - parks0, 1, 'exactly one park for one millisecond');
  assert.strictEqual(parkYield, 14, 'clock park yield');

  // A compute loop: the same reads, poll queries, gaps and a frozen stack
  // and registers (a helper's own frame), but nothing asks for messages.
  // Both relaxations are off for it: the queries are work again and the gap
  // is held to the tight limit, which is the detector as it was before.
  peeking = false;
  assert.strictEqual(firstPark(375), -1, 'no empty PeekMessage, no widened gap');
  assert.strictEqual(firstPark(8), -1, 'no empty PeekMessage, the poll queries are work');
  queries = false;
  assert.strictEqual(firstPark(8), k, 'clock reads alone with a tight gap park without a pump, as before');
  assert.strictEqual(firstPark(375), -1, 'and the wide gap is still work for them');
  queries = true;
  peeking = true;
  // The AI's shape: one pump, then several passes of helper reads before the
  // next. A pump only counts between two reads of the same context.
  peekEvery = 3;
  assert.strictEqual(firstPark(375), -1, 'a pump every third pass never parks');
  peekEvery = 1;

  // Chunked work: the loop keeps its progress in a local, so a stack word
  // above the read changes every pass.
  let chunk = 0;
  assert.strictEqual(firstPark(375, i => { if (i === 5) e.test_poke(OUTER + 0x20, ++chunk); }), -1,
    'a local that moves between reads refuses the widened gap');
  // The same chunked loop inside the tight limit is still a spin (the stack
  // test only guards the widening).
  assert.strictEqual(firstPark(8, i => { if (i === 5) e.test_poke(OUTER + 0x20, ++chunk); }), k,
    'a moving local with a tight gap still parks, as before');

  // Per-object work: a callee-saved register changes every pass.
  let obj = 0;
  assert.strictEqual(firstPark(375, i => { if (i === 5) e.set_edi(0x00a00000 + (++obj) * 0x1b0); }), -1,
    'a register that moves between reads never parks');

  // A gap above $spin_poll_work_max is work whatever the stack says.
  const wide = Math.ceil((pollMax + 1) / SITES.length);
  assert.strictEqual(firstPark(wide), -1, `more than ${pollMax} blocks per context never parks`);

  // Real API work between reads (a blit, a delivered message) resets.
  const blt = id('BitBlt');
  assert.strictEqual(firstPark(375, i => { if (i === 2) e.test_spin_mark_api_id(blt); }), -1,
    'a non-poll API in the pass never parks');

  // Either knob at 0 restores the tight limit alone.
  e.set_spin_poll_work_max(0);
  assert.strictEqual(firstPark(375), -1, 'spin_poll_work_max=0 disables the widening');
  e.set_spin_poll_work_max(pollMax);
  e.set_spin_poll_stack_bytes(0);
  assert.strictEqual(firstPark(375), -1, 'spin_poll_stack_bytes=0 disables the widening');
  e.set_spin_poll_stack_bytes(256);

  // Six sites alone (no widening needed) exceed a four-entry MRU: tight gaps.
  assert.strictEqual(firstPark(4), k, 'a six-site cycle with tight gaps parks');

  console.log('PASS polling-loop widening: six-site pass with poll queries parks; moving local/register, ' +
    'no pump, wide gap, real API work and disabled knobs refuse');
})().catch(err => { console.error(err); process.exitCode = 1; });
