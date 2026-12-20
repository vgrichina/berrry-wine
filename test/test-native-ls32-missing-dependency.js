'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const {pairingImages} = require('./test-native-ls32-connection');
const {neLifecycleImage} = require('./helpers/ne-lifecycle-image');
const {createHostImports} = require('../lib/host-imports');
const {createNeLifecycle} = require('../lib/ne-lifecycle');
const bridge = require('../lib/ne-guest-bridge');
const {NeLoadError} = require('../lib/ne-load-error');

(async () => {
  const memory = new WebAssembly.Memory({initial:8192, maximum:8192, shared:true});
  const imports = createHostImports({getMemory:()=>memory.buffer, renderer:null, resourceJson:{}});
  imports.host.memory = memory;
  const wasm=process.env.WA_TEST_WASM||require('node:path').join(__dirname,'../build/wine-assembly.wasm');
  const e = (await WebAssembly.instantiate(fs.readFileSync(wasm), imports)).instance.exports;
  const cpu = () => ['get_eip','get_esp','get_eax','get_edx','get_sreg_cs',
    'get_sreg_ds','get_sreg_ss','get_sync_msg_depth'].map(k=>e[k]());
  const park = f => {
    new Uint8Array(memory.buffer).set(f.bytes,e.get_staging());
    assert.equal(e.load_pe(f.bytes.length),f.entry);
    e.invalidate_code_range(f.base,0x3000);
    e.set_eip(f.entry);e.set_esp(0x7408000);e.run(1000);
    assert.equal(e.get_yield_reason(),18);
    const token=e.win16_guest_request_token();
    assert.equal(e.win16_guest_request_field(token,0),5);
    return token;
  };
  for (const async of [false,true]) {
    const f=pairingImages({name:'PRESENT'}),token=park(f),before=cpu();
    // Authored NE declares a real additional dependency; the companion itself
    // is resident. A missing leaf must never complete its PE connection CALL.
    const companion=neLifecycleImage({dependencies:['KERNEL','LEAF']});
    const seen=[];
    const find=(file,full)=>{seen.push(file);return file==='present.dll'?companion:null;};
    const opts={exports:e,memoryBuffer:memory.buffer,findDllSync:find,
      findDll:async (...args)=>find(...args),checkNeOwner:()=>{}};
    const missing=error=>error instanceof NeLoadError&&error.guestCode===2&&/LEAF/.test(error.message);
    if(async) await assert.rejects(bridge.serviceNeGuestYield(opts),missing);
    else assert.throws(()=>bridge.serviceNeGuestYieldSync(opts),missing);
    assert(seen.includes('present.dll'));assert(seen.includes('leaf.dll'));
    assert.deepEqual(cpu(),before,'failure preserves the exact parked architectural state');
    assert.equal(e.win16_guest_request_valid(token),1,'failure does not consume the connection');
    assert.equal(e.guest_read32(f.data+8),0,'no target table published');
    assert.equal(e.guest_read8(f.data+36),0xcc,'unconnected QT guard preserved');
    assert.equal(e.guest_read8(f.data+68),0xcc,'unconnected FT guard preserved');
    assert.equal(createNeLifecycle(e,memory,[]).liveModule('PRESENT'),false);
    e.win16_guest_request_cancel();e.clear_yield();
  }
  const f=pairingImages({name:'CONNECTED'});park(f);
  const opts={exports:e,memoryBuffer:memory.buffer,findDllSync:()=>f.ne};
  assert.equal(bridge.serviceNeGuestYieldSync(opts),true);
  assert.equal(e.get_eax(),1);
  assert.notEqual(e.guest_read32(f.data+8),0,'available companion publishes a real connection');
  bridge.retireNativeFtConnections(opts);
  assert.equal(e.guest_read8(f.data+68),0xcc);
  console.log('PASS native PE LS32 missing dependency preserves parked caller in sync/async services; valid NE connects');
})().catch(error=>{console.error(error);process.exitCode=1;});
