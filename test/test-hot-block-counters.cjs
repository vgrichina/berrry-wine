'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { compile } = require('../tools/watx.js');

// Compile the production diagnostic function, rather than a JS model of it.
const source = fs.readFileSync(path.join(__dirname, '../src/04-cache.wat'), 'utf8');
const begin = source.indexOf('  (func $hot_block_hist_record ');
const end = source.indexOf('  (func $sib_consumer_hist_record ', begin);
assert.ok(begin >= 0 && end > begin);
const count = 32768;
const moduleSource = `
(memory 4)
(export "memory" (memory 0))
(global $HOT_BLOCK_HIST i32 (i32.const 0))
(global $HOT_BLOCK_HIST_COUNT i32 (i32.const ${count}))
(global $hot_block_hist_collisions (mut i32) (i32.const 0))
(global $edge_hist_enabled i32 (i32.const 0))
(global $edge_hist_prev (mut i32) (i32.const 0))
(func $edge_hist_record (param i32 i32) (unreachable))
${source.slice(begin, end)}
(export "record" (func $hot_block_hist_record))
(func (export "drops") (result i32) (global.get $hot_block_hist_collisions))`;
const wasm = new WebAssembly.Module(compile(moduleSource, new Map(), { mode: 'production' }).wasmBinary);

test('production block histogram retains colliding keys across table wrap', () => {
  const { exports: e } = new WebAssembly.Instance(wasm);
  const addresses = Array.from({ length: 8 }, (_, i) => 0x41fff0 + i * 0x20000);
  for (let pass = 0; pass < 2; pass++) for (const address of addresses) e.record(address);
  const words = new Uint32Array(e.memory.buffer);
  const entries = new Map();
  for (let i = 0; i < count; i++) if (words[2 * i]) entries.set(words[2 * i], words[2 * i + 1]);
  assert.deepEqual(entries, new Map(addresses.map(address => [address, 2])));
  assert.equal(e.drops(), 0);
  assert.ok(words[0], 'probe wraps from the final bucket to the first slot');
});

test('production block histogram bounds a full-table miss and reports the loss', () => {
  const { exports: e } = new WebAssembly.Instance(wasm);
  const words = new Uint32Array(e.memory.buffer);
  for (let i = 0; i < count; i++) { words[2 * i] = i + 1; words[2 * i + 1] = 3; }
  const before = words.slice();
  e.record(0x700000);
  assert.equal(e.drops(), 1);
  assert.deepEqual(words, before);
  e.record(1);
  assert.equal(e.drops(), 1, 'a retained key is still counted in a full table');
  assert.equal(words[1], 4);
});
