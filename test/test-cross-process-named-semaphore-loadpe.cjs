'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fixture = require('./helpers/cross-process-named-semaphore-pe.cjs');
const { bootRenderHarness } = require('./render-helper');
const { checkLoadPeEntry } = require('../lib/process-boot');
(async () => {
  const module = await WebAssembly.compile(fs.readFileSync(process.env.QUERY_WASM || 'build/wine-assembly.wasm'));
  const { exports: e, memory } = await bootRenderHarness({ fonts: 'none', prebuiltModule: module });
  let count = 0;
  for (const api of ['A', 'W']) for (const mode of ['parent', 'child', 'isolation-seed', 'isolation-probe']) for (const threads of (mode.startsWith('isolation') ? [0] : [0, 15])) {
    const image = fixture({ api, mode, threads });
    new Uint8Array(memory.buffer).set(image, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(image.length)), 'authored PE staging must succeed');
    count++;
  }
  console.log('PASS authored named semaphore PE load gate', count);
})().catch(error => { console.error(error); process.exitCode = 1; });
