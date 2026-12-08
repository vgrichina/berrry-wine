#!/usr/bin/env node
'use strict';

// Threads mode (guest main in a Worker) has its own stop paths: a guest trap
// reported by the Worker, a yield the loop cannot service, and a thrown worker
// loop (including a guest-thread Worker that failed to spawn). They used to
// logToUI + stop() only, so the browser shell's onStopped put the desktop back
// with no crash report -- indistinguishable from the app calling ExitProcess.
// Each of those stops must also reach onFatal, the cooperative crash UI.

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.resolve(__dirname, '..');
const host = fs.readFileSync(path.join(root, 'host.js'), 'utf8');

// 1. Each Threads-mode fatal stop reports before it stops.
const sites = [
  '[threads] guest trapped in worker:',
  'is not supported in worker mode yet',
  '[threads] worker loop failed:',
];
for (const marker of sites) {
  const at = host.indexOf(marker);
  assert(at > 0, `host.js should still contain the Threads stop "${marker}"`);
  const stopAt = host.indexOf('self.stop({ repaint: false });', at);
  assert(stopAt > at, `"${marker}" should be followed by its stop()`);
  const between = host.slice(at, stopAt);
  assert(between.includes('self._reportThreadsFatal('),
    `"${marker}" must report through _reportThreadsFatal before stop(), `
    + 'or the shell shows the desktop with no crash report');
}

// 2. The helper itself forwards to onFatal with the crash-report shape the
// shell's showCrashReport reads ({ error, state, tag }), and survives a
// throwing or absent handler.
const start = host.indexOf('  _reportThreadsFatal(message, state = \'\') {');
assert(start > 0, 'host.js should define _reportThreadsFatal');
const end = host.indexOf('\n  }\n', start);
const methodSrc = host.slice(start, end + 4);
const Klass = vm.runInNewContext(`(class { ${methodSrc} })`, { Error, console: { error() {} } });

const seen = [];
const w = new Klass();
w.onFatal = crash => seen.push(crash);
w._reportThreadsFatal('worker loop failed: boom', 'EIP=0x1234');
assert.strictEqual(seen.length, 1, 'onFatal should be called once');
assert(seen[0].error instanceof Error || (seen[0].error && seen[0].error.message),
  'crash.error should be an Error');
assert.strictEqual(seen[0].error.message, 'worker loop failed: boom');
assert.strictEqual(seen[0].state, 'EIP=0x1234');
assert(String(seen[0].tag).includes('threads'), 'crash.tag should name Threads mode');

const thrower = new Klass();
thrower.onFatal = () => { throw new Error('ui gone'); };
thrower._reportThreadsFatal('x');           // must not throw
new Klass()._reportThreadsFatal('no handler'); // must not throw

console.log('browser threads fatal report: ok');
