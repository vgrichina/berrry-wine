'use strict';
// test-xthread-send-fixture.js -- the committed cross-thread send fixtures are
// exactly what test/helpers/xthread-send-pe.js generates.
//
//   tl;dr
//   test/binaries/snapshot/xthread-send.exe          == build()
//   test/binaries/snapshot/xthread-send-workers.exe  == build({ threadSender: true })
//   Regenerate with: node test/helpers/xthread-send-pe.js [--workers]
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { build } = require('./helpers/xthread-send-pe');

for (const [file, opts] of [['xthread-send.exe', {}], ['xthread-send-workers.exe', { threadSender: true }]]) {
  const committed = fs.readFileSync(path.join(__dirname, 'binaries/snapshot', file));
  assert.ok(Buffer.from(build(opts).bytes).equals(committed), `${file} matches its generator`);
}
console.log('test-xthread-send-fixture: ok');
