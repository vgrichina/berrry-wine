'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs');
const fixture = require('./helpers/input-idle-pe.cjs');
const { bootRenderHarness } = require('./render-helper');
const { checkLoadPeEntry } = require('../lib/process-boot');
(async () => {
  const module = await WebAssembly.compile(fs.readFileSync(process.env.QUERY_WASM || 'build/wine-assembly.wasm'));
  const { exports:e, memory } = await bootRenderHarness({ fonts:'none', prebuiltModule:module });
  let count=0;
  for(const mode of ['console','gui','window','thread','self']) for(const child of [false,true]) for(const wide of [false,true]) {
    const pe=fixture({mode,child,wide}); new Uint8Array(memory.buffer).set(pe,e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length))); count++;
  }
  for(const child of [false,true]) for(const wide of [false,true]) {const pe=fixture({mode:'console',pipe:true,child,wide});new Uint8Array(memory.buffer).set(pe,e.get_staging());assert(checkLoadPeEntry(e.load_pe(pe.length)));count++;}
  console.log('PASS input-idle checked PE entries '+count);
})().catch(error => { console.error(error); process.exitCode=1; });
