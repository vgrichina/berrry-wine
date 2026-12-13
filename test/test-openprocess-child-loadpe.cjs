'use strict';
// Validate the authored public fixtures before browser qualification.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fixture = require('./helpers/openprocess-child-pe.cjs');
const { bootRenderHarness } = require('./render-helper');
const { checkLoadPeEntry } = require('../lib/process-boot');
(async () => {
  const module = await WebAssembly.compile(fs.readFileSync(process.env.QUERY_WASM || 'build/wine-assembly.wasm'));
  const { exports: e, memory } = await bootRenderHarness({ fonts: 'none', prebuiltModule: module });
  let count = 0;
  for (const wide of [false, true]) for (const phase of ['pending', 'live', 'suspended', 'completed', 'stop-child', 'cancel-child', 'parent-stop']) for (const mode of ['parent', 'child']) {
    const image = fixture({ wide, phase, mode });
    new Uint8Array(memory.buffer).set(image, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(image.length)), 'authored PE staging must succeed');
    count++;
  }
  const self = fixture({ mode: 'self' });
  new Uint8Array(memory.buffer).set(self, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(self.length)), 'self process PE staging must succeed');
  count++;
  console.log('PASS authored OpenProcess process PE load gate', count);
})().catch(error => { console.error(error); process.exitCode = 1; });
