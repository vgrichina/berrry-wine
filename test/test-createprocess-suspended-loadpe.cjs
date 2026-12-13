'use strict';
// Validate the authored public fixtures before browser qualification.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fixture = require('./helpers/createprocess-suspended-pe.cjs');
const { bootRenderHarness } = require('./render-helper');
const { checkLoadPeEntry } = require('../lib/process-boot');
(async () => {
  const module = await WebAssembly.compile(fs.readFileSync(process.env.QUERY_WASM || 'build/wine-assembly.wasm'));
  const { exports: e, memory } = await bootRenderHarness({ fonts: 'none', prebuiltModule: module });
  let count = 0;
  for (const wide of [false, true]) for (const flags of [0, 4]) for (const mode of ['parent', 'child']) {
    const image = fixture({ wide, flags, mode, dll: mode === 'child' });
    new Uint8Array(memory.buffer).set(image, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(image.length)), 'authored PE staging must succeed');
    count++;
  }
  console.log('PASS authored suspended process PE load gate', count);
})().catch(error => { console.error(error); process.exitCode = 1; });
