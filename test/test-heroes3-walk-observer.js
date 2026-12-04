'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {create} = require('../lib/heroes3-walk-observer');
const {GuestThreadHost} = require('../lib/guest-thread-host');

// Small authored WASM fixture: real import crossings and register getters,
// without game media, a built emulator module, or scratch evidence dependencies.
function fixtureModule() {
  const u = n => {const a=[]; do {let b=n&127; n>>>=7; a.push(b|(n?128:0));} while(n); return a;};
  const s = n => {const a=[]; let more=true; while(more) {let b=n&127; n>>=7;
    more=!((n===0&&!(b&64))||(n===-1&&(b&64))); a.push(b|(more?128:0));} return a;};
  const str = text => [...u(Buffer.byteLength(text)), ...Buffer.from(text)];
  const vec = values => [...u(values.length), ...values.flat()];
  const section = (id, bytes) => [id, ...u(bytes.length), ...bytes];
  const constant = n => [0x41,...s(n)];
  const globalGet = n => [0x23,...u(n)], globalSet = n => [0x24,...u(n)];
  const functions = [], exports = [];
  const add = (name, type, body) => {
    exports.push([...str(name),0,...u(functions.length+2)]);
    functions.push({type, body:[0,...body,0x0b]});
  };
  const regNames = ['esp','eip','esi','edi','eax','yield_reason','api_log'];
  const initial = [4096,0x4d2280,0x502000,2,77,0,1,0,0,0];
  regNames.forEach((name,i) => {
    add('get_'+name,0,globalGet(i));
    exports.push([...str('fixture_'+name),3,...u(i)]);
  });
  add('guest_to_wasm',1,[0x20,0,...constant(256),0x6a]);
  add('set_api_log',2,[0x20,0,...globalSet(6)]);
  add('fixture_set_mode',2,[0x20,0,...globalSet(7)]);
  add('get_present_frame_ends',0,[...globalGet(9),...constant(1),0x6a,...globalSet(9),...globalGet(8)]);
  add('fixture_present_reads',0,globalGet(9));
  add('test_present_frame_reset',4,[...constant(0),...globalSet(8)]);
  add('test_present_frame_end',4,[...globalGet(8),...constant(1),0x6a,...globalSet(8)]);
  exports.push([...str('fixture_present_total'),3,...u(8)]);
  add('enter',4,[...constant(64),...constant(11),0x10,0]);
  add('leave',4,[...globalGet(0),...constant(4),0x6a,...globalSet(0),0x10,1]);
  add('run',2,[...constant(4096),...globalSet(0),
    ...globalGet(8),...constant(2),0x6a,...globalSet(8),
    ...globalGet(7),...constant(1),0x46,0x04,0x40,0x00,0x0b,
    ...globalGet(7),...constant(2),0x46,0x04,0x40,...constant(18),...globalSet(5),0x0b,
    ...globalGet(6),0x04,0x40,...constant(64),...constant(11),0x10,0,0x0b,
    ...globalGet(0),...constant(4),0x6a,...globalSet(0),
    ...globalGet(4),...constant(1),0x6a,...globalSet(4),
    ...globalGet(6),0x04,0x40,0x10,1,0x0b]);
  add('get_last_run_blocks',0,constant(1));
  const types = [[0x60,0,1,0x7f],[0x60,1,0x7f,1,0x7f],
    [0x60,1,0x7f,0],[0x60,2,0x7f,0x7f,0],[0x60,0,0]];
  const imports = [[...str('host'),...str('log'),0,3],
    [...str('host'),...str('log_api_exit'),0,4],
    [...str('host'),...str('memory'),2,3,1,...u(8192)]];
  return new WebAssembly.Module(new Uint8Array([0,97,115,109,1,0,0,0,
    ...section(1,vec(types)),...section(2,vec(imports)),
    ...section(3,vec(functions.map(f=>u(f.type)))),
    ...section(6,vec(initial.map(n=>[0x7f,1,...constant(n),0x0b]))),
    ...section(7,vec(exports)),
    ...section(10,vec(functions.map(f=>[...u(f.body.length),...f.body])))]));
}
const moduleFixture = fixtureModule();
function seed(memory) {
  new Uint8Array(memory.buffer,64,11).set(Buffer.from('timeGetTime'));
  const view = new DataView(memory.buffer);
  view.setUint32(4096+256,0x474850,true);
  view.setUint32(4096+256+4+0x18,50,true);
  view.setUint32(4096+256+4+0x14,3,true);
}
function local(options={}) {
  const memory = new WebAssembly.Memory({initial:1,maximum:8192,shared:true}); seed(memory);
  let time=10, timer=null, reads=0;
  const originalError = new Error('original import error');
  const host={memory,log(){if(options.logError)throw originalError;},
    log_api_exit(){if(options.exitError)throw originalError;}};
  let instance;
  let replacement=null;
  const observer=create({host,memory,getExports(){reads++;return replacement || instance.exports;},
    endpoint:23,slot:0,now:()=>time,
    schedule(fn){timer=fn; return 123;},cancel(){timer=null;}});
  instance=new WebAssembly.Instance(moduleFixture,{host});
  return {observer,host,ex:instance.exports,originalError,memory,
    setTime(t){time=t;},replaceExports(ex){replacement=ex;},fireTimer(){timer?.();},reads:()=>reads};
}
async function main() {
  let f=local();
  f.ex.enter(); assert.equal(f.reads(),0,'dormant hook does not read registers');
  let report=f.observer.arm({maxRecords:1,timeoutMs:100});
  assert.equal(report.endpointIdentity,23);
  f.ex.enter(); f.ex.leave(); report=f.observer.report();
  assert.equal(report.reason,'capacity'); assert.equal(report.records.length,1);
  assert.deepEqual([report.records[0].duration,report.records[0].count,report.records[0].ordinal],[50,3,2]);
  assert.equal(report.records[0].status,'handler-completed');
  assert.equal(report.records[0].tick,77);
  assert.equal(report.presentation.delta,0);
  f.ex.test_present_frame_end();
  assert.equal(f.observer.report().presentation.endTotal,0,'stopped endpoint is frozen');
  report.records[0].tick=999; assert.equal(f.observer.report().records[0].tick,77,'records copied');
  console.log('PASS real WASM import/getter pairing, finite capacity, dormant hook and detached report');

  f=local(); f.observer.arm(); f.ex.enter(); f.ex.enter();
  assert.equal(f.observer.report().reason,'intervening-log');
  assert(f.observer.report().unfinished); assert.equal(f.observer.report().records.length,0);
  f=local(); f.observer.arm(); f.ex.fixture_yield_reason.value=8; f.ex.enter(); f.ex.leave();
  assert.equal(f.observer.report().records[0].tick,null,'parked handler cannot supply completed timing');
  f=local(); f.observer.arm(); f.ex.enter(); f.ex.fixture_eip.value=123; f.ex.leave();
  assert.equal(f.observer.report().records[0].status,'incomplete-or-redirected');
  console.log('PASS intervening log, parked handler and redirected return rejection');

  f=local(); f.observer.arm({timeoutMs:5}); f.ex.enter(); f.setTime(15); f.ex.leave();
  assert.equal(f.observer.report().reason,'deadline'); assert.equal(f.observer.report().records.length,0);
  f=local(); f.observer.arm({timeoutMs:5}); f.setTime(15); f.fireTimer();
  assert.equal(f.observer.report().reason,'deadline');
  f=local(); f.observer.arm(); const newer=()=>{}; f.host.log=newer; f.observer.dispose();
  assert.equal(f.host.log,newer,'retirement preserves a later wrapper');
  assert.throws(()=>f.observer.arm(),/unavailable/);
  console.log('PASS callback and import deadlines plus ownership-preserving retirement');

  for(const key of ['logError','exitError']) {
    f=local({[key]:true}); f.observer.arm();
    if(key==='exitError')f.ex.enter();
    assert.throws(()=>key==='logError'?f.ex.enter():f.ex.leave(),e=>e===f.originalError);
    assert.equal(f.observer.report().reason,key==='logError'?'host-log-error':'host-exit-error');
  }
  f=local();
  for(const options of [{maxRecords:0},{maxRecords:257},{timeoutMs:Infinity},{timeoutMs:30001}])
    assert.throws(()=>f.observer.arm(options),RangeError);
  f.observer.arm(); assert.throws(()=>f.observer.arm(),/already armed/); f.observer.dispose();
  console.log('PASS exact original import errors and strict finite arm validation');

  f=local(); f.ex.test_present_frame_end(); f.observer.arm();
  f.ex.test_present_frame_end(); f.ex.test_present_frame_end();
  report=f.observer.report();
  assert.deepEqual([report.presentation.startTotal,report.presentation.endTotal,report.presentation.delta],[1,3,2]);
  report.presentation.delta=999;
  assert.equal(f.observer.report().presentation.delta,2,'counter report detached');
  f.ex.test_present_frame_reset(); report=f.observer.report();
  assert.equal(report.reason,'presentation-invalid');
  assert.equal(report.presentation.reason,'counter-decreased');
  assert.equal(report.presentation.delta,null);
  f.ex.fixture_present_total.value=10;
  assert.equal(f.observer.report().presentation.delta,null,'invalidity is sticky');
  report=f.observer.arm(); assert.equal(report.presentation.startTotal,10,'rearm starts a new baseline');
  f.ex.fixture_present_total.value=-1; f.observer.report();
  f.ex.test_present_frame_end();
  assert.equal(f.observer.report().presentation.reason,'counter-decreased','u32 wrap refused');
  f=local(); f.replaceExports({...f.ex,get_present_frame_ends:undefined});
  assert.throws(()=>f.observer.arm(),/missing export get_present_frame_ends/);
  assert.equal(f.observer.report().active,false);
  f=local(); f.observer.arm(); f.replaceExports({...f.ex});
  assert.equal(f.observer.report().presentation.reason,'instance-replaced');
  f=local(); f.observer.arm(); f.setTime(9);
  assert.equal(f.observer.report().presentation.reason,'clock-reset');
  console.log('PASS cumulative endpoints, frozen detached totals, reset/wrap refusal, fresh generation, missing source, instance and clock fences');

  // Real Node Worker transport and production init/slice/retirement handlers.
  // Shared virtual memory spans the broker regions; no emulator or game runs.
  for(const enabled of [false,true]) {
    const memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true}); seed(memory);
    const sigs={log:{params:['i32','i32'],results:[]},log_api_exit:{params:[],results:[]}};
    const host=new GuestThreadHost({memory,module:moduleFixture,sigs,hostImports:{log(){},log_api_exit(){}},
      heroes3WalkObservation:enabled,clockIntervalMs:0,workerUrl:path.resolve(__dirname,'../lib/guest-worker.js')});
    try {
      await host.start();
      assert.equal(await host.callExport('get_api_log'),enabled?1:0,'normal logging default preserved');
      if(!enabled) {
        await host.link.slice(1);
        assert.equal(await host.callExport('fixture_present_reads'),0,'disabled default never samples presentation getter');
        assert.equal(await host.callExport('get_present_frame_ends'),2,'disabled observer preserves real WASM counter');
        await assert.rejects(host.observeHeroes3Walk('arm'),/not enabled/);
        console.log('PASS real production Worker default path stays disabled'); continue;
      }
      report=await host.observeHeroes3Walk('arm',{maxRecords:1,timeoutMs:2000});
      assert.equal(report.endpointIdentity,host.link.endpointIdentity);
      const slice=await host.link.slice(1);
      assert.equal(slice.trapped,null,JSON.stringify(slice));
      report=await host.observeHeroes3Walk('status');
      assert.equal(report.reason,'capacity'); assert.equal(report.records.length,1);
      assert.equal(report.records[0].tick,78,'actual owning WASM instance ran');
      assert.equal(report.presentation.delta,2,'Worker reads cumulative counter from owning WASM');
      assert.equal(report.records[0].presentationTotal,2);
      await host.link.slice(1);
      assert.equal((await host.observeHeroes3Walk('status')).presentation.endTotal,2,'capacity freezes endpoint despite further slices');
      await host.observeHeroes3Walk('arm');
      await host.callExport('test_present_frame_reset');
      report=await host.observeHeroes3Walk('status');
      assert.equal(report.reason,'intervening-command:callExport');
      assert.equal(report.presentation.startTotal,4);
      assert.equal(report.presentation.endTotal,4,'command stops BEFORE reset');
      report=await host.observeHeroes3Walk('arm');
      assert.equal(report.presentation.startTotal,0,'post-reset arm has fresh baseline');
      await host.observeHeroes3Walk('stop');

      // Replace the public main link while an actual Worker reply is pending.
      const originalLink=host.link;
      const pendingReport=host.observeHeroes3Walk('status');
      host.link={slot:0};
      try { await assert.rejects(pendingReport,/main Worker replaced/); }
      finally {host.link=originalLink;}
      const originalEndpoint=host.link.endpointIdentity;
      const endpointReport=host.observeHeroes3Walk('status');
      host.link.endpointIdentity++;
      try { await assert.rejects(endpointReport,/endpoint replaced/); }
      finally {host.link.endpointIdentity=originalEndpoint;}
      await host.observeHeroes3Walk('arm');
      await host.callExport('get_eip');
      assert.equal((await host.observeHeroes3Walk('status')).reason,'intervening-command:callExport');
      await host.observeHeroes3Walk('arm',{timeoutMs:1});
      await new Promise(resolve=>setTimeout(resolve,15));
      assert.equal((await host.observeHeroes3Walk('status')).reason,'deadline');
      await host.callExport('fixture_set_mode',1);
      await host.observeHeroes3Walk('arm');
      assert((await host.link.slice(1)).trapped,'actual fixture WASM trap reaches Worker handler');
      assert.equal((await host.observeHeroes3Walk('status')).reason,'cpu-trapped');
      await host.callExport('fixture_set_mode',2);
      await host.observeHeroes3Walk('arm');
      await host.link.slice(1);
      assert.equal((await host.observeHeroes3Walk('status')).reason,'cpu-service-or-detach',
        'loader boundary closes capture before service can clear the yield or fail');
      await assert.rejects(host.link._ask({t:'heroes3WalkObservation',endpointIdentity:host.link.endpointIdentity+1,action:'arm'}),/owner unavailable/);
      await host.observeHeroes3Walk('arm');
      await host.stop();
      await assert.rejects(host.observeHeroes3Walk('arm'));
      console.log('PASS real production Worker arm/slice/status, context fence, deadline, trap, loader boundary, identity and retirement');
    } finally {await host.stop();}
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
