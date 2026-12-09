#!/usr/bin/env node
// Issue #43 (lifecycle): every $yield_reason the WAT can store is named in
// lib/guest-rpc.js YIELD_REASONS, and the host loops refuse anything else.
//
// The list is re-derived from src/ on every run: a new
// `(global.set $yield_reason (i32.const N))` or `(call $spin_park (i32.const
// N))` without a YIELD_REASONS entry fails here, before some host loop meets
// it as a silent hang. Non-constant stores are allowed only where they
// restore a value saved from $yield_reason itself.
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const Rpc = require('../lib/guest-rpc.js');

const root = path.join(__dirname, '..');
const srcDir = path.join(root, 'src');
const wat = fs.readdirSync(srcDir).filter(f => f.endsWith('.wat'))
  .map(f => [f, fs.readFileSync(path.join(srcDir, f), 'utf8')]);

const codes = new Set();
const dynamic = [];
for (const [file, text] of wat) {
  for (const m of text.matchAll(/\(global\.set \$yield_reason\s+\(i32\.const (\d+)\)\)/g)) codes.add(+m[1]);
  for (const m of text.matchAll(/\(call \$spin_park \(i32\.const (\d+)\)\)/g)) codes.add(+m[1]);
  for (const m of text.matchAll(/\(global\.set \$yield_reason\s+(\((?!i32\.const)[^\n]*)/g)) dynamic.push(`${file}: ${m[1].trim()}`);
}
codes.delete(0);

// 1. The WAT's set and the JS table are the same set.
const named = new Set(Object.keys(Rpc.YIELD_REASONS).map(Number));
const missing = [...codes].filter(c => !named.has(c));
const stale = [...named].filter(c => !codes.has(c));
assert.deepStrictEqual(missing, [], `yield codes set in src/ without a YIELD_REASONS entry: ${missing}`);
assert.deepStrictEqual(stale, [], `YIELD_REASONS entries nothing in src/ sets: ${stale}`);

// 2. Non-constant stores only restore a saved reason or forward spin_park's.
const allowed = [/local\.get \$old_yield_reason/, /local\.get \$old_reason/, /local\.get \$reason/,
  /global\.get \$mm_timer_resume_yield/, /global\.get \$wave_callback_saved_yield_reason/,
  /i32\.load offset=84/, /i32\.load offset=168 \(local\.get \$frame\)/]; // saved-frame restores
for (const line of dynamic) {
  assert(allowed.some(re => re.test(line)), `unreviewed non-constant $yield_reason store: ${line}`);
}

// 3. The header comment names each code.
const header = wat.find(([f]) => f === '01-header.wat')[1];
const decl = header.split('\n').find(l => /\(global \$yield_reason /.test(l));
for (const c of named) assert(new RegExp(`\\b${c}=`).test(decl), `src/01-header.wat $yield_reason comment omits ${c}`);

// 4. Errors name the code and the loop; unknown codes are called unknown.
const known = Rpc.yieldReasonError(19, 'the browser main loop');
assert.strictEqual(known.code, 'EYIELD');
assert.strictEqual(known.yieldReason, 19);
assert(/yield 19 \(win16_nested_loader\) reached the browser main loop/.test(known.message), known.message);
const unknown = Rpc.yieldReasonError(4, 'the CLI main loop');
assert(/unknown yield 4 reached the CLI main loop/.test(unknown.message), unknown.message);
assert.strictEqual(Rpc.yieldReasonName(4), null);
assert.strictEqual(Rpc.yieldReasonName(23), 'com_interface');

// 5. The browser's cooperative set is a subset of the table, and the loops
//    that cannot be shown here by a run carry the guard text.
const hostText = fs.readFileSync(path.join(root, 'host.js'), 'utf8');
const coop = hostText.match(/static COOPERATIVE_MAIN_YIELDS = new Set\(\[([^\]]*)\]\)/);
assert(coop, 'host.js COOPERATIVE_MAIN_YIELDS missing');
for (const c of coop[1].split(',').map(Number)) assert(named.has(c), `COOPERATIVE_MAIN_YIELDS has undefined ${c}`);
assert(!coop[1].split(',').map(Number).includes(19) && !coop[1].split(',').map(Number).includes(23),
  'the browser main loop has no service for 19 or 23');
const guards = {
  'host.js': /_failUnservicedYield\(yieldReason, 'the browser main loop'/,
  'lib/thread-manager.js': /yieldReasonError\(r\.yield, `guest thread/,
  'lib/guest-worker.js': /yieldTable\.yieldReasonError\(ex\.get_yield_reason\(\), 'the guest Worker'\)/,
  'test/run.js': /yieldReasonError\(instance\.exports\.get_yield_reason\(\), 'the CLI main loop'\)/,
};
for (const [file, re] of Object.entries(guards)) {
  assert(re.test(fs.readFileSync(path.join(root, file), 'utf8')), `${file} lost its yield guard`);
}
assert(/_yieldReasonError\(r\.yield, 'the Threads main loop'\)/.test(hostText), 'Threads main loop lost its yield guard');

// 6. The host's stop path: an unserviced code stops the host and records it.
{
  const calls = [];
  const fake = {
    logToUI: m => calls.push(['log', m]),
    stop: o => calls.push(['stop', o]),
    onFatal: r => calls.push(['fatal', r.error.message]),
  };
  const src = hostText;
  // Pull the two methods out of the class text and bind them to the fake.
  const grab = name => {
    const start = src.indexOf(`  ${name}(`);
    assert(start > 0, name);
    let depth = 0, i = src.indexOf('{', start);
    for (; i < src.length; i++) { if (src[i] === '{') depth++; else if (src[i] === '}' && --depth === 0) break; }
    return src.slice(start, i + 1).replace(new RegExp(`^  ${name}`), 'function');
  };
  const GuestRpc = Rpc; // eslint-disable-line no-unused-vars
  fake._yieldReasonError = eval(`(${grab('_yieldReasonError')})`);
  fake._failUnservicedYield = eval(`(${grab('_failUnservicedYield')})`);
  const error = fake._failUnservicedYield(23, 'the browser main loop', 0x401000);
  assert.strictEqual(fake.yieldFailure, error);
  assert.deepStrictEqual(calls.map(c => c[0]), ['log', 'fatal', 'stop']);
  assert(/yield 23 \(com_interface\)/.test(calls[0][1]));
}

console.log(`PASS test-yield-reasons (${named.size} codes: ${[...named].sort((a, b) => a - b).join(',')})`);
