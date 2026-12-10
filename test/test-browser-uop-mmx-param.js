#!/usr/bin/env node
'use strict';
// ?uop-mmx=decline / ?no-uop-mmx: the browser twin of run.js --uop-mmx=decline
// and --no-uop-mmx (07e set_uop_mmx: 0 off, 1 lowered = default, 2 declined).
// The page reads the query into WineSuperops.uopMmx; host.js must hand it to
// the main instance, to the guest Worker (Threads, the page default) and to
// every spawned guest thread, or the control arm is only half declined.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { INHERITED_WASM_GLOBALS } = require('../lib/worker-imports');

const ROOT = path.join(__dirname, '..');
const index = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const host = fs.readFileSync(path.join(ROOT, 'host.js'), 'utf8');
const wat = fs.readFileSync(path.join(ROOT, 'src', '07e-uop-compiler.wat'), 'utf8');

// The page's parse, evaluated against each query it accepts.
const parse = index.split('\n').filter(l => /WineSuperops\.uopMmx\s*=/.test(l));
assert.strictEqual(parse.length, 2, 'index.html parses ?no-uop-mmx and ?uop-mmx=decline');
const fn = new Function('location', 'window', parse.join('\n') + '; return window.WineSuperops.uopMmx;');
const q = search => fn({ search }, { WineSuperops: {} });
assert.strictEqual(q(''), undefined, 'no query leaves the default (lowered)');
assert.strictEqual(q('?uop-mmx=decline'), 2);
assert.strictEqual(q('?debug&perf&uop-mmx=decline'), 2);
assert.strictEqual(q('?no-uop-mmx'), 0);
assert.strictEqual(q('?uop-mmx=on'), undefined, 'an unknown value is ignored');

// host.js: every delivery path.
assert(/const uopMmx = \(uop && \(uopMmxArg === 0 \|\| uopMmxArg === 2\)\) \? uopMmxArg : 1;/.test(host),
  'host.js maps WineSuperops.uopMmx to 0/1/2 and only when the tier is on');
assert(host.includes('this.instance.exports.set_uop_mmx(uopMmx)'), 'main instance');
assert(host.includes("this.guestWorker.callExport('set_uop_mmx', uopMmx)"), 'guest Worker');
assert(host.includes("recordInheritedWasmGlobal('set_uop_mmx', uopMmx)"), 'spawned threads');
assert(INHERITED_WASM_GLOBALS.some(r => r.setter === 'set_uop_mmx'),
  'set_uop_mmx is an inheritable global');
assert(/\(global \$uc_mmx\s+\(mut i32\) \(i32\.const 1\)\)/.test(wat),
  'the WAT default stays 1 (lowered), which host.js leaves untouched');

console.log('PASS  ?uop-mmx=decline / ?no-uop-mmx reach main, Worker and thread instances');
