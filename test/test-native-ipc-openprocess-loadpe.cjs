'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs');
const fixture = require('./helpers/native-ipc-openprocess-pe.cjs');
const { bootRenderHarness } = require('./render-helper');
const { checkLoadPeEntry } = require('../lib/process-boot');
(async () => {
  const module = await WebAssembly.compile(fs.readFileSync(process.env.QUERY_WASM || 'build/wine-assembly.wasm'));
  const { exports: e, memory } = await bootRenderHarness({ fonts: 'none', prebuiltModule: module });
  let count = 0;
  for (const child of [false, true]) for (const pipe of [false, true]) for (const code of [0, 37, 259, 0xfedcba98]) {
    const image = fixture({ child, pipe, code, wide: code === 259 });
    new Uint8Array(memory.buffer).set(image, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(image.length))); count++;
  }
  const image = fixture({ baseline: true });
  new Uint8Array(memory.buffer).set(image, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(image.length))); count++;
  for (const options of [{ rootOnly: true }, { pipe: true, isolationHold: true }]) {
    const extra = fixture(options); new Uint8Array(memory.buffer).set(extra, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(extra.length))); count++;
  }
  console.log('PASS native IPC OpenProcess authored PE load gate ' + count);
})().catch(error => { console.error(error); process.exitCode = 1; });
