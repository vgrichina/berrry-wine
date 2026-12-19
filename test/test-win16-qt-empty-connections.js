'use strict';

// A public direct QT call must not interpret unrelated PE bytes as LS32 rows
// before any ThunkConnect32 connection arena has been allocated.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {createHostImports} = require('../lib/host-imports');
const {serviceNeGuestYieldSync} = require('../lib/ne-guest-bridge');
const {neQtFixture} = require('./helpers/ne-qt-fixture');
const {SharedHeap} = require('../lib/shared-heap');
const R = require('../lib/region-map.generated');

async function main() {
  require('./evidence-inputs').defaultTestWasm();
  const module = await WebAssembly.compile(fs.readFileSync(process.env.WA_TEST_WASM));
  const memory = new WebAssembly.Memory({initial:8192, maximum:8192, shared:true});
  const heap = new SharedHeap(), calls = [];
  const imports = createHostImports({getMemory:()=>memory.buffer, renderer:null, resourceJson:{},
    sharedHeapOperation(...args) { calls.push(args.slice(0,5)); return heap.call(...args); }});
  imports.host.memory = memory;
  const e = (await WebAssembly.instantiate(module, imports)).exports;
  const bytes = new Uint8Array(memory.buffer), view = new DataView(memory.buffer);
  const read = p => e.guest_read32(p) >>> 0;
  const arena = () => view.getUint32(R.BASE.WIN16_LS_CONNECTIONS + 412, true);
  const service = f => serviceNeGuestYieldSync({exports:e, memoryBuffer:memory.buffer,
    findDllSync:()=>f.ne, neInvokeOptions:{maxBlocks:4096, sliceBlocks:64}});

  for (const published of [1, 0x4ede7c2d]) {
    const f = neQtFixture();
    bytes.set(f.pe, e.get_staging());
    assert.equal(e.load_pe(f.pe.length) >>> 0, f.entry);
    e.set_eip(f.entry); e.set_esp(0x7408000); e.guest_write32(0x7408000, 0);
    let request = 0n;
    for (let i=0; i<100; i++) {
      e.run(1000);
      assert.equal(e.get_yield_reason(), 18);
      request = e.win16_guest_request_token();
      if (e.win16_guest_request_field(request, 0) === 4) break;
      assert(service(f));
    }
    assert.equal(e.win16_guest_request_field(request, 0), 4, 'actual public QT request');
    assert.equal(arena(), 0, 'LoadLibrary16/GetProcAddress16 did not create an LS32 pair');
    // Choose unused bytes inside this authored PE section using its actual
    // mapping. Their row alignment is only meaningful to the broken scan.
    const row = Math.ceil((e.guest_to_wasm(f.entry) >>> 0) / 2048) - 1;
    const p = row * 2048;
    const ownedStart = e.guest_to_wasm(0x401000) >>> 0;
    assert(p >= ownedStart && p + 236 < (e.guest_to_wasm(f.entry) >>> 0));
    const saved = [168,224,232].map(n=>view.getUint32(p+n,true));
    view.setUint32(p+168, 256, true);
    view.setUint32(p+224, published, true);
    view.setUint32(p+232, 0x80000000, true);
    const s = e.get_esp() >>> 0, b = e.get_ebp() >>> 0, ret = read(s);
    try { assert(service(f), 'direct QT invokes its actual NE export'); }
    finally { [168,224,232].forEach((n,i)=>view.setUint32(p+n,saved[i],true)); }
    assert.equal(calls.length, 0, 'unrelated bytes never cause a shared authority access');
    assert.equal(arena(), 0, 'direct QT does not fabricate a connection');
    assert.equal(e.get_eip() >>> 0, f.afterQt);
    assert.equal(e.get_esp() >>> 0, s+4+f.cleanup);
    assert.equal(e.get_ebp() >>> 0, b);
    assert.equal(read(s), ret);
    assert.equal(e.get_eax() >>> 0, f.expected.eax);
    assert.equal(e.get_edx() >>> 0, f.expected.edx);
    assert.equal(e.get_ecx() >>> 0, f.expected.ecx);
    assert.equal(read(b-4), 0xfacebeef, 'actual NE writes through the stack alias');
    for (let i=0; i<100 && e.get_eip(); i++) {
      e.run(1000);
      if (e.get_yield_reason() === 18) assert(service(f));
      else assert.equal(e.get_yield_reason(), 0);
    }
    assert.equal(e.get_eip(), 0, 'ordinary PE FreeLibrary16 and return');
    assert.equal(e.get_esp() >>> 0, 0x7408004);
    assert.equal(heap.live.size, 0);
  }
  assert.throws(()=>heap.call(10,0x80000000,4,0,0), {code:'ESHAREDHEAP_ACCESS'},
    'the authority still rejects unallocated reads');
  console.log('PASS direct public QT with absent LS32 arena and unrelated PE row bytes; authority remains strict');
}
main().catch(error=>{console.error(error); process.exitCode=1;});
