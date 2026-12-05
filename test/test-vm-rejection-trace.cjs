'use strict';

const assert = require('assert/strict');
const fs = require('fs');
const crypto = require('crypto');
const R = require('../lib/region-map.generated');
const sigs = require('../lib/host-import-sigs.generated.json').sigs;
const {createHostImports} = require('../lib/host-imports');
const hash = b => crypto.createHash('sha256').update(b).digest('hex');

(async () => {
  const {prepareModuleBytes} = require('../lib/snapshot/wasm-state');
  const module = await WebAssembly.compile(prepareModuleBytes(fs.readFileSync(process.env.WINE_ASSEMBLY_WASM || 'build/wine-assembly.wasm')));
  const memory = new WebAssembly.Memory({initial:8192, maximum:8192, shared:true});
  const outcomes = [];
  for (const enabled of [false, true]) {
    new Uint8Array(memory.buffer).fill(0);
    const host = {memory}, events = [];
    for (const [name, sig] of Object.entries(sigs)) host[name] = sig.results.length ? () => 0 : () => {};
    let e;
    const globals = () => Object.fromEntries(Object.entries(e).filter(([,v]) => v instanceof WebAssembly.Global).map(([k,v]) => [k,String(v.value)]));
    host.heap_oom_trace = (size, reason, guest, branch) => {
      if (reason !== 6) return;
      const before = hash(new Uint8Array(memory.buffer)), g = globals();
      const dv = new DataView(memory.buffer), u = a => dv.getUint32(a,true);
      const reservations = [];
      for (let i=0; i<u(R.BASE.VIRTUAL_MAP_STATE+16); i++) {
        const p=R.BASE.VIRTUAL_RESERVE_TABLE+i*8, base=(u(p)&0xfffff000)>>>0, bytes=u(p+4);
        if ((guest>>>0)>=base && (guest>>>0)<base+bytes) reservations.push({base,bytes});
      }
      events.push({size:size>>>0,reason,guest:guest>>>0,branch,reservations});
      assert.equal(hash(new Uint8Array(memory.buffer)),before,'observer memory neutrality');
      assert.deepEqual(globals(),g,'observer globals neutrality');
    };
    e = (await WebAssembly.instantiate(module,{host})).exports;
    e.init_thread(0,0x400000,0,0,0,0,0);
    e.heap_init(R.BASE.GUEST_HEAP_BASE-R.BASE.GUEST_BASE+0x400000);
    const beforeArm=globals(); e.set_virtual_rejection_trace(enabled?16:0);
    const diagnosticGlobals=Object.keys(beforeArm).filter(k=>beforeArm[k]!==globals()[k]);
    assert.equal(diagnosticGlobals.length,enabled?1:0);
    const capacity=R.END.VIRTUAL_BACKING_BASE-R.BASE.VIRTUAL_BACKING_BASE;
    const full=e.test_virtual_reserve_down(capacity)>>>0;
    assert(full); assert.equal(e.test_virtual_map_commit(full,capacity)>>>0,full,'real successful commit');
    assert.equal(events.length,0,'successful commit stays silent');
    const failed=e.test_virtual_reserve_down(1<<20)>>>0;
    assert(failed); assert.equal(e.test_virtual_map_commit(failed,1<<20),0,'real backing exhaustion');
    const fallback=e.guest_alloc(367200)>>>0;
    assert(fallback,'heap succeeds through ordinary fallback despite sparse refusal');
    for(let i=0;i<20;i++) assert.equal(e.test_virtual_map_commit(failed,65536),0);
    if(enabled) {
      assert.equal(events.length,16,'bounded callbacks');
      assert.equal(events[0].branch,1,'captured split terminal branch');
      assert.equal(events[0].size,65536);
      assert.equal(events[0].guest,failed);
      assert.deepEqual(events[0].reservations,[{base:failed,bytes:1<<20}],'reservation visible before release');
    } else assert.equal(events.length,0,'default diagnostics off');
    const g=globals(); for(const k of diagnosticGlobals)delete g[k];
    outcomes.push({full,failed,fallback,memory:hash(new Uint8Array(memory.buffer)),globals:g});
  }
  // The trace budget is the sole intentionally differing exported global.
  for(const k of Object.keys(outcomes[0].globals)) if(!(k in outcomes[1].globals))delete outcomes[0].globals[k];
  assert.deepEqual(outcomes[1],outcomes[0],'diagnostics on/off preserve allocator state and results');
  for(const enabled of [false,true]) {
    const h=createHostImports({getMemory:()=>memory.buffer,traceHost:enabled?new Set(['heap_oom_trace']):new Set()}).host;
    const old=console.log, lines=[];console.log=(...a)=>lines.push(a.join(' '));
    try {h.heap_oom_trace(65536,6,0x20000000,1);} finally {console.log=old;}
    assert.equal(lines.some(x=>x.startsWith('[vm-rejection]')),enabled);
  }
  console.log('PASS real success, pre-release split refusal, successful heap fallback, observer neutrality, default off and 16-event cap');
})().catch(e=>{console.error(e);process.exitCode=1;});
