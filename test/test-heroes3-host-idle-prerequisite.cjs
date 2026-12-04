'use strict';
// Admission prerequisite controls, NOT a committed-return public host wrapper.
// Actual production classes/Worker queue; inert transport and JS exports only.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {createRequire} = require('node:module');
const {WorkerLink, GuestThreadHost} = require('../lib/guest-thread-host');
const {ThreadManager} = require('../lib/thread-manager');
const copy = value => JSON.parse(JSON.stringify(value));

function fixture() {
  let state = [0,0,0,0,0,0,0], rows = [], diagnosticLoads = 0;
  const calls = [], posted = [], deliveries = [];
  const exports = {
    configure_committed_returns(token, a, b, on) {
      calls.push(['configure', token, a, b, on]);
      state = [0,0,0,0,state[4]+1,token>>>0,on?1:0]; rows = [];
    },
    committed_return_status: k => { calls.push(['status',k]); return state[k]; },
    committed_return_field: (i,k) => { calls.push(['field',i,k]); return rows[i][k]; },
    run: steps => calls.push(['run',steps]),
    get_eip: () => 0x474850, get_yield_reason: () => 0,
    get_last_run_blocks: () => 1,
  };
  const host = new GuestThreadHost({hostImports:{},clockIntervalMs:0});
  const link = new WorkerLink({slot:0,typedTiming:false});
  host.link = link;
  const filename = path.resolve(__dirname,'../lib/guest-worker.js');
  const workerRequire = createRequire(filename);
  let receive;
  const context = {console,performance,setTimeout,clearTimeout,Atomics,SharedArrayBuffer,
    require(name) {
      if (name === 'worker_threads') return {parentPort:{
        on(_event, fn) { receive = fn; },
        postMessage(message) { link._onMessage(copy(message)); },
      }};
      if (name === './heroes3-committed-returns') diagnosticLoads++;
      return workerRequire(name);
    }};
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(filename,'utf8') + `
    globalThis.fixture = {
      install(ex,id) { instance={exports:ex}; endpointIdentity=id; workerSlot=0; },
      pending(value) { threadSendWaits.rootSend=value; },
      retire(value) { scopedRetiring=value; },
      dispose() { heroes3CommittedReturns?.dispose(); }
    };`, context, {filename});
  context.fixture.install(exports,link.endpointIdentity);
  link.worker = {postMessage(message) { posted.push(message); }};
  // Deliberately low-level, test-only transport: exposes why a public wrapper
  // must obtain scheduler admission before it reaches _ask, not just await it.
  const command = action => link._ask({t:'heroes3CommittedReturns',
    endpointIdentity:link.endpointIdentity,action});
  async function deliver() {
    const message = posted[deliveries.length]; assert(message, 'posted command');
    deliveries.push(message); await receive(message);
  }
  function event() {
    if (!state[6]) return;
    state[1]++;
    if (rows.length === 8) { state[2]++; state[3] |= 4; return; }
    rows.push([state[1],state[4],state[5],9,1,0x480000,0x474850,
      0x50fffc,0x510000,16,32,48,64,80,0x88123400,2,3,50,0,0]);
    state[0]++;
  }
  function close() {
    context.fixture.dispose();
    for (const [seq,pending] of link._pending) {
      link._pending.delete(seq); pending.reject(Error('fixture retired'));
    }
    link.worker = null; link._stopped = true; host._stopped = true;
    host.link = null;
  }
  return {host,link,calls,posted,context,command,deliver,event,close,
    get state() { return state; }, get rows() { return rows; },
    get diagnosticLoads() { return diagnosticLoads; }};
}

const hostSource = fs.readFileSync(path.resolve(__dirname,'../host.js'),'utf8');
function scheduler() {
  const ports = [];
  class Channel {
    constructor() {
      this.port1 = {onmessage:null};
      this.port2 = {postMessage:() => ports.push(this.port1)};
    }
  }
  const context = {console,URLSearchParams,MessageChannel:Channel,setTimeout,clearTimeout,
    require:createRequire(path.resolve(__dirname,'../host.js'))};
  vm.runInNewContext(hostSource+'\nglobalThis.WineAssembly=WineAssembly;',context);
  const wine = new context.WineAssembly(); wine.running = true;
  return {wine, tick() { const port=ports.shift(); assert(port); port.onmessage(); },
    close() { wine.running=false; wine._pendingStep=null; wine._cancelDelayedStep();
      if(wine._stepListenPort)wine._stepListenPort.onmessage=null; ports.length=0; }};
}

(async () => {
  let checks = 0;
  async function test(label, fn) {
    const f=fixture();
    try { await fn(f); assert.equal(f.link._pending.size,0); checks++; console.log('PASS '+label); }
    finally { f.close(); }
  }
  await test('ordinary main execution remains default off', async f => {
    const pending=f.link.slice(17); await f.deliver(); await pending;
    assert.deepEqual(f.calls,[['run',17]]); assert.equal(f.diagnosticLoads,0);
    const status=f.command('status'); await f.deliver();
    await assert.rejects(status,/default off/); assert.equal(f.diagnosticLoads,0);
  });
  await test('idle low-level main transport preserves raw snapshot and explicit stop', async f => {
    let pending=f.command('arm'); await f.deliver(); const arm=(await pending).observation;
    assert.equal(arm.endpointIdentity,f.link.endpointIdentity); assert.equal(arm.slot,0);
    f.event(); pending=f.command('status'); await f.deliver(); const read=(await pending).observation;
    assert.deepEqual(read.records,f.rows); assert.equal(read.records[0].length,20);
    pending=f.command('status'); await f.deliver();
    assert.deepEqual((await pending).observation.records,read.records);
    pending=f.command('stop'); await f.deliver(); const stop=(await pending).observation;
    assert.equal(stop.active,false); assert.equal(stop.statusScope,'frozen-last-read');
    assert.equal(f.state[6],0); assert.deepEqual(stop.records,read.records);
  });
  await test('overflow revokes whole epoch and stop preserves foreign configuration', async f => {
    let p=f.command('arm'); await f.deliver(); await p;
    f.event(); p=f.command('status'); await f.deliver(); assert.equal((await p).observation.records.length,1);
    for(let i=0;i<8;i++)f.event();
    p=f.command('status'); await f.deliver(); const invalid=(await p).observation;
    assert.equal(invalid.validity,'invalid'); assert.deepEqual(invalid.records,[]);
    f.state[4]++; f.state[5]=77; const count=f.calls.filter(c=>c[0]==='configure').length;
    p=f.command('stop'); await f.deliver(); await p;
    assert.equal(f.calls.filter(c=>c[0]==='configure').length,count); assert.equal(f.state[6],1);
  });
  await test('pending slice does not prevent low-level post: admission must precede transport', async f => {
    const slice=f.link.slice(23), arm=f.command('arm');
    assert.deepEqual(f.posted.map(m=>m.t),['slice','heroes3CommittedReturns']);
    assert.equal(f.link._pending.size,2);
    await f.deliver(); await slice; await f.deliver(); await arm;
  });
  await test('send reservation and retired Worker refuse only after transport post', async f => {
    for(const mode of ['send','retired']) {
      if(mode==='send')f.context.fixture.pending({token:1});
      else {f.context.fixture.pending(null); f.context.fixture.retire(true);}
      const before=f.posted.length, p=f.command('arm');
      assert.equal(f.posted.length,before+1);
      await f.deliver(); await assert.rejects(p,/owner unavailable/);
    }
    assert.equal(f.diagnosticLoads,0);
  });
  await test('free-run hold does not hold MAIN scheduler with empty pending map', async f => {
    const s=scheduler(), threads=new ThreadManager(null,{buffer:new SharedArrayBuffer(65536)},
      {exports:{get_sync_table:()=>0}},()=>({}));
    const release=threads.holdWriterObservationBoundary();
    try {
      assert.equal(f.link._pending.size,0);
      let slice;
      s.wine._scheduleStep(()=>{slice=f.link.slice(29);});
      assert.equal(f.link._pending.size,0,'scheduled continuation is invisible to link');
      s.tick(); assert.equal(f.posted[0].t,'slice');
      await f.deliver(); await slice;
    } finally {release(); s.close();}
    assert.equal(threads._writerObservationBoundary,null);
  });
  await test('existing scheduler MAIN hold actually retains its continuation', async f => {
    const s=scheduler(); let held, slice;
    try {
      // This is the existing publication-specific seam owned by WineAssembly,
      // not a handle GuestThreadHost can acquire or validate for H3.
      s.wine._d3dimPublicationArmBoundary={enter(step,delayMs){held={step,delayMs};}};
      s.wine._scheduleStep(()=>{slice=f.link.slice(31);},2);
      assert(held); assert.equal(f.posted.length,0); assert.equal(held.delayMs,2);
      s.wine._d3dimPublicationArmBoundary=null;
      s.wine._scheduleStep(held.step); s.tick();
      await f.deliver(); await slice;
    } finally {s.wine._d3dimPublicationArmBoundary=null; s.close();}
  });
  await test('earlier API observer still rejects missing and cooperative main owner', async f => {
    f.host.link=null; await assert.rejects(f.host.observeHeroes3Walk('status'),/main owning Worker/);
    f.host.localMainExports=()=>({});
    await assert.rejects(f.host.observeHeroes3Walk('status'),/main owning Worker/);
    f.host.link=f.link;
  });
  await test('earlier API observer retains link/worker/endpoint reply fences', async f => {
    f.link.heroes3WalkObservation=true;
    for(const mode of ['link','worker','endpoint','foreign','retirement']) {
      const oldWorker=f.link.worker, oldEndpoint=f.link.endpointIdentity;
      const pending=f.host.observeHeroes3Walk('status');
      const msg=f.posted.at(-1);
      if(mode==='link')f.host.link={};
      if(mode==='worker')f.link.worker={};
      if(mode==='endpoint')f.link.endpointIdentity++;
      if(mode==='retirement')f.link._stopping=true;
      f.link._onMessage({t:'heroes3WalkObservationResult',seq:msg.seq,slot:0,
        endpointIdentity:mode==='foreign'?oldEndpoint+1:oldEndpoint});
      await assert.rejects(pending,/replaced/);
      f.host.link=f.link; f.link.worker=oldWorker; f.link.endpointIdentity=oldEndpoint; f.link._stopping=false;
    }
  });
  await test('production dispatcher preserves Worker rejection and post failure', async f => {
    f.link.heroes3WalkObservation=true;
    const pending=f.host.observeHeroes3Walk('status'), msg=f.posted.at(-1);
    f.link._onMessage({t:'error',seq:msg.seq,stage:msg.t,message:'authored failure'});
    await assert.rejects(pending,/authored failure/);
    f.link.worker={postMessage(){throw Error('authored clone failure');}};
    await assert.rejects(f.host.observeHeroes3Walk('status'),/could not post.*authored clone failure/);
  });
  console.log(checks+' finite production admission prerequisite groups PASS; public H3 committed-return wrapper remains unavailable');
})().catch(error=>{console.error(error);process.exitCode=1;});
