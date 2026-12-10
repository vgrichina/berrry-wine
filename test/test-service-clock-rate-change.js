#!/usr/bin/env node
'use strict';
// B:cpu-rate:N / control {"action":"cpu-rate"} re-price a service-clock block
// mid-run (lib/batch-clock.js setBlocksPerSecond). GTA III boots cheaply at a
// slow modeled CPU, but in gameplay its Miles mixer + reverb costs ~3M blocks
// per guest second -- 15x a 200000 blocks/s CPU -- and the game starves
// (docs/re-notes/gta3.md). Raising the rate at first control must not move the
// clock. This compiles the PRODUCTION $svc_flush_self, svc_attach,
// $service_clock_ticks and $host_get_ticks forms over a modeled $blocks_now
// (as test-service-clock-wat-ticks.js does) and checks:
//   1. a rate change keeps the current millisecond, in JS and in WAT, both up
//      and down, and later blocks are priced at the new rate;
//   2. random block/rate/idle sequences keep WAT == JS and never run backwards;
//   3. a snapshot-style restore (ledger + $svc_bps carried over, a fresh clock
//      launched at the old rate) adopts the saved rate without rebasing;
//   4. a change inside an export, or a bad rate, is refused;
//   5. an unchanged rate leaves rateChanged() false, so the snapshot 'clock'
//      part of a run that never changes it is byte-identical to before.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { compileClosure } = require('../tools/watx-closure');
const { createServiceClock } = require('../lib/batch-clock');

const root = path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'src/13-exports.wat'), 'utf8').replace(/;;[^\n]*/g, '');
function form(marker) {
  const start = src.indexOf(marker); assert(start >= 0, marker);
  let depth = 0;
  for (let i = start; i < src.length; i++) {
    if (src[i] === '(') depth++;
    else if (src[i] === ')' && --depth === 0) return src.slice(start, i + 1);
  }
  throw Error('unclosed ' + marker);
}
const BASE = 0x100;
const source = `(import "host" "memory" (memory 1 1 shared))
  (import "host" "get_ticks" (func $host_get_ticks_import (result i32)))
  (import "host" "nest" (func $nest))
  (global $SERVICE_CLOCK i32 (i32.const ${BASE}))
  (global $svc_last (mut i32) (i32.const 0))
  (global $svc_bps (mut i32) (i32.const 0))
  (global $model_blocks (mut i32) (i32.const 0))
  (export "model_blocks" (global $model_blocks))
  (export "svc_bps" (global $svc_bps))
  (export "svc_last" (global $svc_last))
  (func $blocks_now (result i32) (global.get $model_blocks))
  (func (export "get_blocks_now") (result i32) (global.get $model_blocks))
  ${form('(func $svc_flush_self')}
  ${form('(func (export "svc_flush")')}
  ${form('(func (export "svc_attach")')}
  ${form('(func $service_clock_ticks')}
  ${form('(func $host_get_ticks')}
  (func (export "guest_ticks") (result i32) (call $host_get_ticks))
  (func (export "run_nest") (call $nest))`;
const compiled = compileClosure({ source, vfs: new Map() }, { tailCalls: false });
assert(compiled.success, compiled.error);
const module_ = new WebAssembly.Module(compiled.wasmBinary);

function world({ bps, memory, nest = () => {} }) {
  memory = memory || new WebAssembly.Memory({ initial: 1, maximum: 1, shared: true });
  const clock = createServiceClock(bps);
  clock.bindMemory(memory.buffer, BASE, { wat: true });
  let hostCalls = 0, pending = 0;
  const raw = new WebAssembly.Instance(module_, { host: { memory, nest: () => {
    if (!pending) return nest(clock);
    raw.model_blocks.value = (raw.model_blocks.value + pending) | 0; pending = 0;
  },
    get_ticks: () => { hostCalls++; return clock.getTicks(); } } }).exports;
  const wrapped = clock.wrapInstance({ exports: raw }).exports;
  // Blocks retire only while an export runs (the facade flushes them on the
  // way out), so model a guest run as an export that retires them.
  const run = blocks => { pending = blocks; wrapped.run_nest(); };
  return { memory, clock, raw, wrapped, run, hostCalls: () => hostCalls };
}

// 1. Continuity and slope, up and down.
{
  const w = world({ bps: 200000 });
  w.run(200000 * 7 + 1234);                         // 7.00617 s at 200k
  const t0 = w.wrapped.guest_ticks() >>> 0;
  assert.equal(t0, 7006);
  assert.equal(w.clock.rateChanged(), false);
  w.clock.setBlocksPerSecond(10000000);
  assert.equal(w.clock.getBlocksPerSecond(), 10000000);
  assert.equal(w.raw.svc_bps.value, 10000000, 'the WAT reader took the new rate');
  assert.equal(w.clock.rateChanged(), true);
  assert.equal(w.clock.batchTicks(), t0, 'JS: the change keeps the current ms');
  assert.equal(w.wrapped.guest_ticks() >>> 0, t0, 'WAT: the change keeps the current ms');
  w.run(10000000);                                  // one second at the new price
  assert.equal(w.wrapped.guest_ticks() >>> 0, t0 + 1000, 'WAT prices later blocks at the new rate');
  assert.equal(w.clock.batchTicks(), t0 + 1000);
  w.clock.setBlocksPerSecond(5000);                 // and back down to a slow CPU
  assert.equal(w.wrapped.guest_ticks() >>> 0, t0 + 1000, 'slowing down keeps the ms too');
  assert(w.clock.state.pausedMs < 0, 'a slow-down leaves a negative offset');
  w.run(5000);
  assert.equal(w.wrapped.guest_ticks() >>> 0, t0 + 2000);
  assert.equal(w.clock.batchTicks(), t0 + 2000);
  assert.equal(w.hostCalls(), 0, 'the solo instance never crossed');
}

// 2. Random walks: WAT == JS, monotone, through rate changes, idle and wrap.
for (const seed0 of [1, 77, 4242]) {
  const w = world({ bps: 200000 });
  let seed = seed0;
  const rnd = n => (seed = (seed * 1103515245 + 12345) >>> 0) % n;
  w.raw.model_blocks.value = 0xFFFF0000 | 0;        // the uint32 counter wraps
  const rates = [5000, 200000, 2000000, 10000000, 0x7fffffff];
  let last = 0;
  for (let step = 0; step < 3000; step++) {
    w.run(rnd(4) === 0 ? rnd(300000) : rnd(50));
    if (rnd(40) === 0) w.clock.setBlocksPerSecond(rates[rnd(rates.length)]);
    if (rnd(60) === 0) w.clock.advanceIdle(rnd(20));
    const wat = w.wrapped.guest_ticks() >>> 0;
    assert.equal(wat, w.clock.batchTicks(), `seed ${seed0} step ${step}: WAT ${wat} != JS`);
    assert(wat >= last, `seed ${seed0} step ${step}: clock ran backwards ${last} -> ${wat}`);
    last = wat;
  }
}

// 3. Snapshot restore: memory (ledger) and globals ($svc_bps, $svc_last) come
// back; the relaunched clock still has the launch rate until the clock part
// applies the saved one.
{
  const a = world({ bps: 200000 });
  a.run(4000000);
  a.clock.setBlocksPerSecond(10000000);
  a.run(25000000);
  const want = a.wrapped.guest_ticks() >>> 0;
  assert.equal(want, 20000 + 2500);
  const memory = new WebAssembly.Memory({ initial: 1, maximum: 1, shared: true });
  const b = world({ bps: 200000, memory });
  new Uint8Array(memory.buffer).set(new Uint8Array(a.memory.buffer));
  b.raw.model_blocks.value = a.raw.model_blocks.value;
  b.raw.svc_bps.value = a.raw.svc_bps.value;
  b.raw.svc_last.value = a.raw.svc_last.value;
  b.clock.restoreReaders(a.clock.snapshotReaders());
  b.clock.adoptBlocksPerSecond(a.clock.getBlocksPerSecond());
  assert.equal(b.clock.batchTicks(), want, 'adopt does not rebase the restored offset');
  assert.equal(b.wrapped.guest_ticks() >>> 0, want);
  assert.equal(b.clock.rateChanged(), true, 'the restored clock part carries the rate again');
  b.run(10000000);
  assert.equal(b.wrapped.guest_ticks() >>> 0, want + 1000, 'restored run keeps the adopted price');
}

// 4. Refusals.
{
  let inside = null;
  const w = world({ bps: 200000, nest: clock => {
    try { clock.setBlocksPerSecond(1000000); } catch (e) { inside = e; }
  } });
  w.wrapped.run_nest();
  assert(inside && /inside an export/.test(inside.message), 'refused under an export');
  assert.equal(w.clock.getBlocksPerSecond(), 200000);
  for (const bad of [0, -5, 1.5, NaN, 2 ** 60])
    assert.throws(() => w.clock.setBlocksPerSecond(bad), /positive safe integer/, String(bad));
}

// 5. Setting the launch rate again is a no-op and leaves the part unchanged.
{
  const w = world({ bps: 5000 });
  w.run(12345);
  const before = w.clock.state.pausedMs;
  w.clock.setBlocksPerSecond(5000);
  assert.equal(w.clock.state.pausedMs, before);
  assert.equal(w.clock.rateChanged(), false);
}
console.log('PASS service clock rate change keeps the current ms in JS and WAT, prices later blocks at the new rate, survives restore, refuses inside exports');
