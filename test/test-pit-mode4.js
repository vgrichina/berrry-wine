'use strict';
// 8254 mode 4, software-triggered strobe (Intel 231164-005): Interstate '76
// Arsenal and Battlezone program channel 2 with control 0xb8 to time a
// calibration loop. OUT is high after the control word; a count N transfers on
// the next clock and counts down ONCE; OUT is low for exactly the one clock the
// counting element holds 0 (N+1 clocks after the write); the element then
// wraps and keeps counting with OUT high, and nothing reloads until the count
// is written again. The gate inhibits counting but is not a trigger.
const assert = require('assert/strict');
const root = require('path').resolve(__dirname, '..');
const { createHostImports } = require(root + '/lib/host-imports');
const memory = new ArrayBuffer(65536);
let ticks = 0;
const ctx = { getMemory: () => memory, pitNowMs: () => ticks ? (ticks + 0.25) * 1000 / 1193182 : 0,
  wallNowMs: () => 0, guestNowMs: () => 0 };
const host = createHostImports(ctx).host;
const w = (p, v) => host.pit_io(p, v, 1, 1), r = p => host.pit_io(p, 0, 0, 1);
const count = () => r(0x42) | r(0x42) << 8;
const out = () => (r(0x61) & 32) >> 5;
const status = () => { w(0x43, 0xe8); return r(0x42); };
const time = t => { ticks = t; };

// Control word: OUT high, NULL COUNT set, mode bits reported.
w(0x61, 1);
w(0x43, 0xb8);
assert.equal(out(), 1, 'OUT high after the mode-4 control word');
assert.equal(status(), 0x80 | 0x40 | 0x38, 'status: OUT high, null count, RW=3 mode=4');

// Initial count 5 written at clock 1000: transfer at 1001, strobe at 1006.
time(1000); w(0x42, 5);
time(1003); assert.equal(out(), 1, 'first byte alone does not start counting');
w(0x42, 0);
assert.equal(status() & 0x40, 0x40, 'count not yet transferred');
time(1004); assert.equal(count(), 5, 'CR -> CE on the next clock');
assert.equal(status() & 0x40, 0, 'null count clears on transfer');
time(1008); assert.equal(count(), 1); assert.equal(out(), 1, 'OUT stays high while counting');
time(1009); assert.equal(count(), 0); assert.equal(out(), 0, 'OUT low at terminal count (N+1 after write)');
assert.equal(status() & 0x80, 0, 'read-back status reports OUT low');
time(1010); assert.equal(out(), 1, 'strobe lasts exactly one clock');
assert.equal(count(), 0xffff, 'counting element wraps, no reload');
time(1020); assert.equal(count(), 0xfff5, 'and keeps decrementing');

// The strobe never repeats without a rewrite, even when CE passes 0 again.
time(1009 + 65536); assert.equal(count(), 0); assert.equal(out(), 1, 'single strobe per count write');
time(1009 + 65536 + 1); assert.equal(out(), 1);

// A rewrite while counting is taken on the next clock and re-arms the strobe.
time(70000); w(0x42, 3); w(0x42, 0);
time(70001); assert.equal(count(), 3, 'rewrite transfers on the next clock while counting');
time(70004); assert.equal(out(), 0, 'rewritten count strobes N+1 after the write');
time(70005); assert.equal(out(), 1);

// Gate low inhibits counting (OUT unaffected); a rising gate is not a trigger.
time(80000); w(0x42, 10); w(0x42, 0);
time(80003); assert.equal(count(), 8);
w(0x61, 0); time(80500); assert.equal(count(), 8, 'gate low holds the count');
w(0x61, 1); time(80501); assert.equal(count(), 7, 'gate high resumes without reloading');
time(80508); assert.equal(out(), 0, 'strobe after the inhibited interval');

// Count 1 is legal in mode 4 (illegal only in mode 2); 0 means 65536.
time(90000); w(0x42, 1); w(0x42, 0);
time(90001); assert.equal(out(), 1);
time(90002); assert.equal(out(), 0, 'count 1 strobes two clocks after the write');
time(100000); w(0x42, 0); w(0x42, 0);
time(100001); assert.equal(count(), 0, 'count 0 loads 65536 (reads as 0)'); assert.equal(out(), 1, 'and is not terminal');
time(100001 + 65536); assert.equal(out(), 0, '65536 clocks later is terminal count');

// LSB-only access (control 0x98) and other modes still refuse loudly.
time(200000); w(0x43, 0x98); w(0x42, 4);
time(200005); assert.equal(out(), 0, 'LSB-only access strobes too');
for (const control of [0xb0, 0xb2, 0xb6, 0xba, 0xb9])
  assert.throws(() => w(0x43, control), /only binary modes 2 and 4/);
// Reprogramming to mode 2 restores mode-2 rules (count 1 illegal).
w(0x43, 0xb4); assert.throws(() => { w(0x42, 1); w(0x42, 0); }, /illegal in mode 2/);
console.log('PASS PIT mode 4: one-shot countdown, one-clock strobe at TC, wrap without reload, rewrite/gate/LSB access');
