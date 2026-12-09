#!/usr/bin/env node
'use strict';

// Build an offline-only WASM artifact that counts which $g2w translation path
// real applications use. Production WAT remains branch-free: this tool patches
// the source closure in memory and writes a separately named module.

const fs = require('fs');
const os = require('os');
const path = require('path');

const { compileSrcWasm } = require('../test/compile-src');
const { appendSection, hashOfLayout } = require('./region-layout-hash');

const DEFAULT_OUT = path.join(os.tmpdir(), 'wine-assembly-page-stats.wasm');
const STAT_NAMES = Object.freeze([
  'direct',
  'dib',
  'packed_hit',
  'packed_miss',
  'span_packed_hit',
  'span_packed_miss',
]);

function getArg(name, fallback) {
  const prefix = `--${name}=`;
  const hit = process.argv.find(arg => arg.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : fallback;
}

function replaceOne(source, needle, replacement, label) {
  const first = source.indexOf(needle);
  if (first < 0 || source.indexOf(needle, first + 1) >= 0) {
    throw new Error(`page-translation-stats: expected exactly one ${label}`);
  }
  return source.slice(0, first) + replacement + source.slice(first + needle.length);
}

function instrumentRegisters(source) {
  const missMarker = '  (func $g2w_miss (param $ga i32) (result i32)';
  const helper = String.raw`  ;; Offline-only counters injected by
  ;; tools/build-page-translation-stats.js. TEST_SCRATCH is shared by every
  ;; WASM instance, so main and guest threads contribute to one process total.
  (func $g2w_stat_inc (param $slot i32)
    (drop (i32.atomic.rmw.add
      (i32.add (global.get $TEST_SCRATCH)
        (i32.shl (local.get $slot) (i32.const 2)))
      (i32.const 1))))

`;
  source = replaceOne(source, missMarker, helper + missMarker, '$g2w_miss marker');

  // Direct window: $g2w is the g2w-fast macro, expanded at every hot
  // translation site, so this counts every direct-window hit wherever the
  // macro inlines it. The bound is $g2w_direct_end (the window end unless an
  // oversized EXE's tail is page-backed).
  source = replaceOne(source,
    String.raw`      (if (result i32) (i32.lt_u (local.get $g2w_wa) (global.get $g2w_direct_end))
        (then (local.get $g2w_wa))`,
    String.raw`      (if (result i32) (i32.lt_u (local.get $g2w_wa) (global.get $g2w_direct_end))
        (then (call $g2w_stat_inc (i32.const 0)) (local.get $g2w_wa))`,
    'direct return');

  // DIB window, in $g2w_slow: the ordinary return and the armed lazy
  // GPU-surface return after it both translate into DIB backing.
  source = replaceOne(source,
    String.raw`        (br_if $lazy (i32.atomic.load (region.addr $GPS_LAZY 4)))
        (return (i32.add`,
    String.raw`        (br_if $lazy (i32.atomic.load (region.addr $GPS_LAZY 4)))
        (call $g2w_stat_inc (i32.const 1))
        (return (i32.add`,
    'DIB return');
  source = replaceOne(source,
    String.raw`    ;; A lazy GPU-surface entry is armed (09a8gv): settle what this touches.
`,
    String.raw`    ;; A lazy GPU-surface entry is armed (09a8gv): settle what this touches.
    (call $g2w_stat_inc (i32.const 1))
`,
    'lazy DIB return');

  source = replaceOne(source,
    String.raw`    (local.set $wa (call $guest_page_translate (local.get $ga)))
    (if (i32.ne (local.get $wa) (global.get $NULL_SENTINEL))
      (then (return (local.get $wa))))
    (return (call $g2w_miss (local.get $ga))))`,
    String.raw`    (local.set $wa (call $guest_page_translate (local.get $ga)))
    (if (i32.ne (local.get $wa) (global.get $NULL_SENTINEL))
      (then
        (call $g2w_stat_inc (i32.const 2))
        (return (local.get $wa))))
    (call $g2w_stat_inc (i32.const 3))
    (return (call $g2w_miss (local.get $ga))))`,
    'packed result');

  // Sparse affine span: the page walk's result, whatever census follows it.
  source = replaceOne(source,
    String.raw`    (local.set $wa (call $guest_page_affine_span (local.get $ga) (local.get $len)))
`,
    String.raw`    (local.set $wa (call $guest_page_affine_span (local.get $ga) (local.get $len)))
    (if (i32.eq (local.get $wa) (global.get $NULL_SENTINEL))
      (then (call $g2w_stat_inc (i32.const 5)))
      (else (call $g2w_stat_inc (i32.const 4))))
`,
    'packed affine result');

  return source;
}

function instrumentExports(source) {
  const marker = '  ;; --trace-esp wiring (test harness uses this). Pass hi=0 to disable';
  const bytes = STAT_NAMES.length * 4;
  const exports = String.raw`  ;; Offline-only page-translation census exports.
  (func (export "reset_guest_page_stats")
    (memory.fill (global.get $TEST_SCRATCH) (i32.const 0) (i32.const ${bytes})))
  (func (export "get_guest_page_stat_count") (result i32)
    (i32.const ${STAT_NAMES.length}))
  (func (export "get_guest_page_stat") (param $slot i32) (result i32)
    (if (result i32) (i32.lt_u (local.get $slot) (i32.const ${STAT_NAMES.length}))
      (then
        (i32.atomic.load
          (i32.add (global.get $TEST_SCRATCH)
            (i32.shl (local.get $slot) (i32.const 2)))))
      (else (i32.const 0))))
  (func (export "test_guest_page_map")
      (param $ga i32) (param $len i32) (result i32)
    (call $virtual_map_commit (local.get $ga) (local.get $len)))
  (func (export "test_guest_page_affine_span")
      (param $ga i32) (param $len i32) (result i32)
    (call $g2w_affine_span (local.get $ga) (local.get $len)))

`;
  return replaceOne(source, marker, exports + marker, 'debug export marker');
}

function instrumentSource(filename, source) {
  if (filename === '03-registers.wat') return instrumentRegisters(source);
  if (filename === '13-exports.wat') return instrumentExports(source);
  return source;
}

function buildInstrumented(outPath = DEFAULT_OUT) {
  const raw = compileSrcWasm(instrumentSource);
  const stamped = appendSection(raw, hashOfLayout());
  new WebAssembly.Module(stamped);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, stamped);
  return { outPath, bytes: stamped.length, wasm: stamped };
}

function main() {
  const outPath = path.resolve(getArg('out', DEFAULT_OUT));
  const result = buildInstrumented(outPath);
  console.log(`page-translation-stats: wrote ${result.outPath} (${result.bytes} bytes)`);
  console.log(`run with: node test/run.js --no-build --wasm=${result.outPath} --guest-page-stats ...`);
}

if (require.main === module) {
  try { main(); }
  catch (err) { console.error(err && err.stack || err); process.exit(1); }
}

module.exports = { DEFAULT_OUT, STAT_NAMES, instrumentSource, buildInstrumented };
