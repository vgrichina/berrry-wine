'use strict';
// The CLI's wait_single imports sample a named wait entry (hrtime plus the
// caller clock domain, a procfs read and readlink on Linux) only for a wait
// that consumes one: a nonzero wait on an authority-issued event. Every other
// wait used to sample it too, ~4% of a threaded app's CLI CPU
// (docs/re-notes/gta3.md). This counts samples through the real adapters
// extracted from test/run.js, the way test-named-event-cli-end-to-end.js does.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ThreadManager } = require('../lib/thread-manager');

const cli = fs.readFileSync(path.join(__dirname, 'run.js'), 'utf8');
function mainAdapter(tm) {
  const start = cli.indexOf('  h.wait_single = ');
  const end = cli.indexOf('\n  h.wait_multiple', start);
  assert(start > 0 && end > start);
  const h = {};
  new Function('h', 'threadManager', 'nestedSyncMessage', 'win32ThreadId', cli.slice(start, end))
    (h, tm, () => false, () => 1);
  return h;
}
function workerAdapter(tm, h, instance) {
  const start = cli.indexOf('    wh.wait_single = ');
  const end = cli.indexOf('\n    };', start) + 7;
  assert(start > 0 && end > start);
  const wh = {};
  new Function('wh', 'workerInstance', 'threadManager', 'tid', 'h', cli.slice(start, end))(wh, instance, tm, 1, h);
  return wh;
}

const memory = new WebAssembly.Memory({ initial: 2, maximum: 2, shared: true });
const tm = new ThreadManager({}, memory, { exports: { get_sync_table: () => 0 } }, () => ({ host: {} }));
tm._log = () => {};
let samples = 0;
const seen = [];
tm.captureNamedWaitEntry = () => { samples++; return { version: 1, clock: { tick: '1', domain: 'test' } }; };
tm.waitSingle = (handle, timeout, threadId, entry) => { seen.push(entry); return 0x102; };

const LOCAL = 0x1234, NAMED = 0x2345;
tm._issuedAuthorityEvents.add(NAMED);
const h = mainAdapter(tm);
const wh = workerAdapter(tm, h, { exports: { get_sync_msg_depth: () => 0 } });

// Non-authority waits: poll, finite, INFINITE, and a tagged (bit 31) named
// handle, which waitSingle refuses before reading any entry.
for (const adapter of [h, wh]) {
  // The worker adapter routes a tagged named handle to the authority path.
  const cases = [[LOCAL, 0], [LOCAL, 100], [LOCAL, -1], ...(adapter === h ? [[NAMED | 0x80000000, 100]] : [])];
  for (const [handle, timeout] of cases) {
    samples = 0; seen.length = 0;
    adapter.wait_single(handle, timeout);
    assert.equal(samples, 0, `no entry sampled for ${handle.toString(16)}/${timeout}`);
    assert.equal(seen[0], undefined);
  }
}
// Authority waits still sample exactly once and hand that entry to waitSingle.
for (const timeout of [100, -1]) {
  samples = 0; seen.length = 0;
  h.wait_single(NAMED, timeout);
  assert.equal(samples, 1, `main adapter samples a named ${timeout} wait`);
  assert.equal(seen[0].clock.domain, 'test');
  samples = 0; seen.length = 0;
  wh.wait_single(NAMED, timeout);
  assert.equal(samples, 1, `worker adapter samples a named ${timeout} wait`);
  assert.equal(seen[0].clock.domain, 'test');
}
// A caller-supplied entry is passed through untouched, unsampled.
samples = 0; seen.length = 0;
const own = { version: 1, clock: { tick: '2', domain: 'own' } };
h.wait_single(NAMED, 100, own);
assert.equal(samples, 0); assert.equal(seen[0], own);

// Direct waitSingle callers apply the same predicate (namedWaitEntryFor).
const direct = new ThreadManager({}, memory, { exports: { get_sync_table: () => 0 } }, () => ({ host: {} }));
direct._issuedAuthorityEvents.add(NAMED);
let directSamples = 0;
direct.captureNamedWaitEntry = () => { directSamples++; return { version: 1, clock: { tick: '1', domain: 'test' } }; };
assert.equal(direct.namedWaitEntryFor(LOCAL, 100), undefined);
assert.equal(direct.namedWaitEntryFor(NAMED, 0), undefined);
assert.equal(directSamples, 0);
assert.equal(direct.namedWaitEntryFor(NAMED, 100).clock.domain, 'test');
assert.equal(directSamples, 1);

// Worker (--threads) side: polls and INFINITE skip the sample; finite samples first.
const rpc = fs.readFileSync(path.join(__dirname, '../lib/guest-rpc.js'), 'utf8');
const wrap = rpc.slice(rpc.indexOf('      host.wait_single = (handle, timeout) => {'));
const early = wrap.indexOf('return waitSingle(handle, timeout);');
const capture = wrap.indexOf('const entry = captureWaitEntry();');
assert(early > 0 && capture > early, 'guest-rpc samples after the poll/INFINITE return');
assert(!/\S/.test(wrap.slice(early + 'return waitSingle(handle, timeout);'.length, capture)
  .replace(/^\s*\/\/.*$/gm, '')), 'a finite wait samples before anything else');

console.log('PASS named wait entry sampled only for authority-issued waits');
