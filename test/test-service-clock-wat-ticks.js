#!/usr/bin/env node
'use strict';
// The service clock answers GetTickCount/timeGetTime/QPC in WAT when the
// calling instance is the clock's only one on the stack (13-exports.wat
// $host_get_ticks). This compiles the PRODUCTION $svc_flush_self,
// $service_clock_ticks and $host_get_ticks forms over a modeled $blocks_now and
// drives them through the real lib/batch-clock.js ledger, checking:
//   1. every WAT answer equals what the JS clock returns for the same blocks,
//      including uint32 counter wrap, paused ms, advanceIdle and a high bps;
//   2. two instances (a nested one on the stack) fall back to the host import;
//   3. a clock bound with { wat: false } (an observer) never answers in WAT;
//   4. host flushes (svc_flush) and WAT flushes never count a block twice.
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

// One clock, N instances over one memory. guest_ticks() models a guest
// GetTickCount: it runs inside an export, as guest code does.
function world({ bps = 5000, wat = true, bind = true, instances = 1, nest = () => {} } = {}) {
  const memory = new WebAssembly.Memory({ initial: 1, maximum: 1, shared: true });
  const clock = createServiceClock(bps);
  if (bind) clock.bindMemory(memory.buffer, BASE, { wat });
  let hostCalls = 0;
  const list = [];
  for (let i = 0; i < instances; i++) {
    const raw = new WebAssembly.Instance(module_, { host: { memory, nest: () => nest(), get_ticks: () => { hostCalls++; return clock.getTicks(); } } });
    const exports = raw.exports;
    list.push({ raw: exports, wrapped: clock.wrapInstance({ exports }).exports });
  }
  return { clock, list, hostCalls: () => hostCalls };
}

// 1. Exactness against a JS-only twin fed the same blocks.
for (const bps of [5000, 1000, 7, 0x7fffffff]) {
  const a = world({ bps }), b = world({ bps, bind: false });
  const [ia] = a.list, [ib] = b.list;
  let seed = 12345;
  const rnd = n => (seed = (seed * 1103515245 + 12345) >>> 0) % n;
  ia.raw.model_blocks.value = ib.raw.model_blocks.value = 0xFFFFFF00 | 0; // wraps soon
  for (let step = 0; step < 4000; step++) {
    const d = rnd(4) === 0 ? rnd(100000) : rnd(40);
    ia.raw.model_blocks.value = (ia.raw.model_blocks.value + d) | 0;
    ib.raw.model_blocks.value = (ib.raw.model_blocks.value + d) | 0;
    if (rnd(50) === 0) { const ms = rnd(30); a.clock.advanceIdle(ms); b.clock.advanceIdle(ms); }
    if (rnd(200) === 0) { const p = rnd(5000); a.clock.state.pausedMs = p; b.clock.state.pausedMs = p; }
    const wa = ia.wrapped.guest_ticks() >>> 0, wb = ib.wrapped.guest_ticks() >>> 0;
    assert.equal(wa, wb, `bps ${bps} step ${step}: WAT ${wa} != host ${wb}`);
    if (rnd(10) === 0) assert.equal(a.clock.batchTicks(), b.clock.batchTicks(), 'JS reads agree');
    assert.equal(a.clock.retiredBlocks(), b.clock.retiredBlocks(), 'ledger counts each block once');
  }
  assert.equal(a.hostCalls(), 0, `bps ${bps}: the solo instance never crossed`);
  assert(b.hostCalls() > 0, 'unbound twin used the host');
}

// 2. A second instance on the stack: the WAT answer would miss its blocks.
{
  let inner = null, seen = null;
  const w = world({ instances: 2, nest: () => { seen = inner.wrapped.guest_ticks(); } });
  const outer = w.list[0]; inner = w.list[1];
  outer.raw.model_blocks.value = 5000;   // outer ran 1 s worth before nesting
  outer.wrapped.run_nest();
  assert.equal(w.hostCalls(), 1, 'two instances on the stack fall back to the host import');
  assert.equal(seen, 1000, 'the host answer includes the outer instance blocks');
  assert.equal(inner.wrapped.guest_ticks(), 1000, 'solo again: WAT answer agrees');
  assert.equal(w.hostCalls(), 1, 'solo inner read stays in WAT');
}

// 3. Observed get_ticks stays on the host.
{
  const w = world({ wat: false });
  w.list[0].raw.model_blocks.value = 5000;
  assert.equal(w.list[0].wrapped.guest_ticks(), 1000);
  assert.equal(w.hostCalls(), 1, 'wat:false always asks the host');
}

// 4. A clock that never bound memory never uses svc_flush (legacy SAB ledger).
{
  const w = world({ bind: false });
  w.list[0].raw.model_blocks.value = 10;
  assert.equal(w.list[0].wrapped.guest_ticks(), 2);
  assert.equal(w.clock.retiredBlocks(), 10n);
}
console.log('PASS service clock WAT ticks equal the host clock (wrap, pause, idle, bps), fall back when nested or observed');
