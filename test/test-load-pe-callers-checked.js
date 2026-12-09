'use strict';
// No host-side load_pe caller may treat a negative failure code as success
// (issue #43): tools/check-load-pe-callers.js scans test/, tools/ and lib/.
// The classifier itself is checked on the forms it must tell apart.
const assert = require('assert/strict');
const path = require('path');
const { execFileSync } = require('child_process');
const { sites } = require('../tools/check-load-pe-callers');

const kinds = src => sites(src).map(s => s.kind);
assert.deepEqual(kinds('assert(e.load_pe(pe.length));'), ['unchecked']);
assert.deepEqual(kinds('  e.load_pe(n);\n'), ['unchecked']);
assert.deepEqual(kinds('const entry = e.load_pe(n);\nrun(entry);'), ['unchecked']);
assert.deepEqual(kinds('assert(checkLoadPeEntry(e.load_pe(n)));'), ['checked']);
assert.deepEqual(kinds('a(e.load_pe(n) >= 0);'), ['compared']);
assert.deepEqual(kinds('assert.strictEqual(e.load_pe(n) | 0, -9, "x");'), ['compared']);
assert.deepEqual(kinds('assert.equal(e.load_pe(n) >>> 0, 0x401000);'), ['compared']);
assert.deepEqual(kinds('const entry = e.load_pe(n);\nif (entry < 0) throw 1;'), ['compared']);
assert.deepEqual(kinds('f.load_pe=(...a)=>{x();return ex.load_pe(...a);};'), ['forwarded']);
assert.deepEqual(kinds('const src = `e.load_pe(n);`;'), ['text']);
assert.deepEqual(kinds('// e.load_pe(n);\nx();'), ['text']);

const out = execFileSync(process.execPath, [path.join(__dirname, '..', 'tools', 'check-load-pe-callers.js')],
  { encoding: 'utf8' });
assert.match(out, /check-load-pe-callers: OK/);
console.log('test-load-pe-callers-checked: classifier and tree scan pass');
