'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs');
const fixture = require('./helpers/terminateprocess-pe.cjs');
const { bootRenderHarness } = require('./render-helper');
const { checkLoadPeEntry } = require('../lib/process-boot');
(async () => {
  const module = await WebAssembly.compile(fs.readFileSync(process.env.QUERY_WASM || 'build/wine-assembly.wasm'));
  const { exports: e, memory } = await bootRenderHarness({ fonts: 'none', prebuiltModule: module });
  let count = 0;
  for (const native of [false, true]) for (const child of [false, true]) for (const pipe of [false, true])
    for (const mode of ['target', 'pseudo', 'real', 'duplicate']) for (const code of [0, 37, 259, 0xfedcba98]) {
      const image = fixture({ native, child, pipe, mode, code });
      new Uint8Array(memory.buffer).set(image, e.get_staging());
      assert(checkLoadPeEntry(e.load_pe(image.length))); count++;
    }
  console.log('PASS TerminateProcess authored checked PE entries ' + count);
})().catch(error => { console.error(error); process.exitCode = 1; });
