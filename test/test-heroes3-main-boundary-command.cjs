'use strict';
// Public MAIN scheduler admission with actual production classes and Worker queue.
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
      rootYield(on) { instance.exports.get_yield_reason=()=>on?10:0; },
      waitingFrame() { threadSendFrames.push({frameToken:1,wait:{epoch:7,kind:1,phase:'idle'}}); },
      replace(ex) { instance={exports:ex}; },
      retire(value) { scopedRetiring=value; },
      dispose() { heroes3CommittedReturns?.dispose(); }
    };`, context, {filename});
  context.fixture.install(exports,link.endpointIdentity);
  link.worker = {postMessage(message) { posted.push(message); }};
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
  return {host,link,calls,posted,context,deliver,event,close,
    get state() { return state; }, get rows() { return rows; },
    get diagnosticLoads() { return diagnosticLoads; }};
}

const hostSource = fs.readFileSync(path.resolve(__dirname,'../host.js'),'utf8');
function scheduler() {
  const ports = [], timers = new Map(); let timerId = 0;
  class Channel {
    constructor() {
      this.port1 = {onmessage:null};
      this.port2 = {postMessage:() => ports.push(this.port1)};
    }
  }
  const context = {console,URLSearchParams,MessageChannel:Channel,setTimeout:(fn,delay)=>{timers.set(++timerId,{fn,delay});return timerId;},clearTimeout:id=>timers.delete(id),
    require:createRequire(path.resolve(__dirname,'../host.js'))};
  vm.runInNewContext(hostSource+'\nglobalThis.WineAssembly=WineAssembly;',context);
  const wine = new context.WineAssembly(); wine.running = true;
  return {wine, timers, fire(id) {const t=timers.get(id);assert(t);timers.delete(id);t.fn();}, tick() { const port=ports.shift(); assert(port); port.onmessage(); },
    close() { wine.running=false; wine._pendingStep=null; wine._cancelDelayedStep();
      if(wine._stepListenPort)wine._stepListenPort.onmessage=null; ports.length=0; timers.clear(); }};
}

const flush = async () => { for (let i=0;i<12;i++) await Promise.resolve(); };
function production() {
  const f=fixture(), s=scheduler(), wine=s.wine;
  const instance={exports:{get_sync_table:()=>0}}, memory={buffer:new SharedArrayBuffer(require('../lib/guest-rpc').RPC_BASE+65536)};
  const threads=new ThreadManager(null,memory,instance,()=>({}));
  Object.assign(wine,{guestWorker:f.host,threadManager:threads,instance,memory,processId:12});
  Object.assign(f.host,{memory,module:{}});Object.assign(f.link,{memory,module:f.host.module});
  let delay=3, executions=0, afterStep=()=>{};
  async function step() {
    executions++; await f.link.slice(17); afterStep();
    if(wine.running) wine._scheduleStep(step,delay);
  }
  wine._scheduleStep(step);
  async function enter(action='arm', options) {
    const p=wine.heroes3CommittedReturns(action,options); p.catch(()=>{});
    // The already scheduled MAIN step must finish normally. This fixture
    // never calls boundary.enter or a public method with a fabricated lease.
    if(wine._stepTimeoutId)s.fire(wine._stepTimeoutId);
    s.tick();assert.equal(f.posted.at(-1).t,'slice');
    await f.deliver();await flush();
    return {p};
  }
  async function command(action,options) {
    const {p}=await enter(action,options);await f.deliver();return p;
  }
  return {...f,s,wine,threads,enter,command,get state(){return f.state;},get rows(){return f.rows;},
    get diagnosticLoads(){return f.diagnosticLoads;},get executions(){return executions;},
    setDelay(n){delay=n;},afterStep(fn){afterStep=fn;},close(){wine.running=false;f.close();s.close();}};
}

(async()=>{
  let groups=0;
  async function test(name,fn){const f=production();try{await fn(f);assert.equal(f.link._pending.size,0);
    assert.equal(f.link._retiringListeners.size,0);groups++;console.log('PASS '+name);}
    finally{f.close();}}
  await test('default off uses ordinary queued MAIN without diagnostic work',async f=>{
    assert.equal(f.wine._heroes3CommandBoundary,undefined);f.s.tick();await f.deliver();await flush();
    assert.deepEqual(f.calls,[['run',17]]);assert.equal(f.diagnosticLoads,0);
    assert.equal(f.wine._heroes3CommandBoundary,undefined);
  });
  await test('public arm/status/stop hold actual completed MAIN and free-run boundaries',async f=>{
    const {p}=await f.enter();assert(f.wine._heroes3CommandBoundary.continuation);
    assert(f.threads._writerObservationBoundary);assert.equal(f.executions,1);
    assert.equal(f.wine._pendingStep,null);assert.equal(f.wine._stepTimeoutId||0,0);
    await f.deliver();const arm=await p;assert.equal(arm.slot,0);assert.equal(arm.active,true);
    assert.equal(f.threads._writerObservationBoundary,null);assert.equal(f.wine._heroes3CommandBoundary,null);
    const timer=f.s.timers.get(f.wine._stepTimeoutId);assert.equal(timer.delay,3,'original continuation delay');
    f.event();const read=await f.command('status');assert.deepEqual(read.records,f.rows);assert.equal(read.records[0].length,20);
    assert.deepEqual((await f.command('status')).records,read.records,'retained raw snapshot replaces, not appends');
    const stop=await f.command('stop');assert.equal(stop.active,false);assert.equal(stop.statusScope,'frozen-last-read');
    assert.deepEqual(stop.records,read.records);assert.equal(f.state[6],0);
    await assert.rejects(f.wine.stopHeroes3CommittedReturns(),/arm owner/);
  });
  await test('aliases use same real scheduler; second arm refused without posting',async f=>{
    const p=f.wine.armHeroes3CommittedReturns();p.catch(()=>{});f.s.tick();await f.deliver();await flush();
    await f.deliver();await p;const n=f.posted.length;
    await assert.rejects(f.wine.armHeroes3CommittedReturns(),/already admitted/);assert.equal(f.posted.length,n);
    const status=f.wine.statusHeroes3CommittedReturns();status.catch(()=>{});
    f.s.fire(f.wine._stepTimeoutId);f.s.tick();await f.deliver();await flush();await f.deliver();await status;
    const stop=f.wine.stopHeroes3CommittedReturns();stop.catch(()=>{});
    f.s.fire(f.wine._stepTimeoutId);f.s.tick();await f.deliver();await flush();await f.deliver();await stop;
  });
  await test('conflicts, cooperative/missing owner and bounds refuse before any post',async f=>{
    for(const [object,key,value] of [[f.wine,'_d3dimPublicationArming',true],[f.wine,'_d3dimPublicationArmBoundary',{}],
      [f.wine,'_d3dimPublicationJoin',{}],[f.wine,'_frozen',true],[f.wine,'_hiddenPaused',true],
      [f.host,'localMainExports',()=>({})],[f.link,'slot',1],[f.link,'worker',null]]){
      const old=object[key];object[key]=value;await assert.rejects(f.wine.armHeroes3CommittedReturns(),/scheduler/);object[key]=old;
    }
    for(const timeoutMs of [0,5001,1.5])await assert.rejects(f.wine.armHeroes3CommittedReturns({timeoutMs}),/bounded/);
    await assert.rejects(f.wine.heroes3CommittedReturns('other'),/bounded/);assert.equal(f.posted.length,0);
    await assert.rejects(f.host.heroes3CommittedReturns('arm'),/admission/);
    await assert.rejects(f.link.heroes3CommittedReturns('arm'),/admission/);
  });
  await test('concurrent command and publication cannot borrow or replace admitted hold',async f=>{
    const {p}=await f.enter();const boundary=f.wine._heroes3CommandBoundary, n=f.posted.length;
    await assert.rejects(f.wine.armHeroes3CommittedReturns(),/scheduler/);
    await assert.rejects(f.wine.prepareD3dimGpsPublicationObservation(),/idle instrumented/);
    await assert.rejects(f.wine.armD3dimPublicationObservation(),/idle instrumented/);
    assert.equal(f.wine._heroes3CommandBoundary,boundary);assert.equal(f.posted.length,n);
    await f.deliver();await p;
  });
  for(const mode of ['pending','ready','host-write','thread-flight','spawn','send-loop','process-send','send-driver','send-result','foreign-free-hold'])
    await test('pre-post busy refusal: '+mode,async f=>{
      let cleanup=()=>{}, release;
      f.afterStep(()=>{
      if(mode==='pending'){const q=f.link.callExport('get_eip');q.catch(()=>{});cleanup=async()=>{await f.deliver();await q;};}
      if(mode==='ready')f.link._readyPromise={};
      if(mode==='host-write')f.host._hostWritesInFlight=1;
      if(mode==='thread-flight')f.threads.threads.set(2,{inFlight:true});
      if(mode==='spawn')f.threads._spawningWorkers={};
      if(mode==='send-loop')f.host._sendLoops=new Set([{}]);
      if(mode==='process-send')f.link.processSendPending=1;
      if(mode==='send-driver')f.link.sendDrivers=[{}];
      if(mode==='send-result')f.link.threadSendWaitResults=new Map([['1:1',{}]]);
      if(mode==='foreign-free-hold')release=f.threads.holdWriterObservationBoundary();
      });
      const {p}=await f.enter();
      await assert.rejects(p,/busy|already held/);assert(!f.posted.some(m=>m.t==='heroes3CommittedReturns'));
      if(release){assert(f.threads._writerObservationBoundary);release();}
      else assert.equal(f.threads._writerObservationBoundary,null);
      await cleanup();
    });
  await test('actual pending root-send receipt refuses before command posting',async f=>{
    // A real production request/reply records the root, even after _pending empties.
    f.context.fixture.rootYield(true);
    const q=f.link.beginProcessSendWait();await f.deliver();assert((await q).waitEpoch);
    f.context.fixture.rootYield(false);
    const {p}=await f.enter();await assert.rejects(p,/busy/);
    assert.equal(f.posted.filter(m=>m.t==='heroes3CommittedReturns').length,0);
  });
  await test('completed reservation receipt refuses before post; explicit cancel releases it',async f=>{
    f.context.fixture.waitingFrame();
    const token={frameToken:1,waitEpoch:7};const q=f.link.reserveThreadSendWait(token);
    await f.deliver();assert.equal((await q).reserved,true);
    const {p}=await f.enter();await assert.rejects(p,/busy/);
    assert.equal(f.posted.filter(m=>m.t==='heroes3CommittedReturns').length,0);
    const c=f.link.cancelThreadSendWait(token);await f.deliver();assert.equal((await c).cancelled,true);
    assert.equal(f.link._committedReturnSends.size,0);
  });
  for(const mode of ['root','frame','clean'])await test('snapshot adopt rebuilds diagnostic send fences: '+mode,async f=>{
    const js={sendWaits:{epoch:7,resumes:[],rootSend:mode==='root'?{frameToken:0,waitEpoch:7}:null},
      sendFrames:mode==='frame'?[{frameToken:1,wait:{epoch:7,kind:1,phase:'reserved'}}]:[]};
    const adopted=f.link.snapshotAdopt({globals:{},js});await f.deliver();await adopted;
    assert.equal(f.link._committedReturnSends.size,mode==='frame'?2:mode==='root'?1:0);
    const {p}=await f.enter();
    if(mode==='clean'){await f.deliver();await p;}
    else {await assert.rejects(p,/busy/);assert(!f.posted.some(m=>m.t==='heroes3CommittedReturns'));}
  });
  await test('boundary timeout removes only its hold, keeps queued MAIN continuation',async f=>{
    const queued=f.wine._pendingStep,p=f.wine.armHeroes3CommittedReturns({timeoutMs:8});p.catch(()=>{});
    const id=[...f.s.timers.keys()][0];f.s.fire(id);await assert.rejects(p,/MAIN boundary timed out/);
    assert.equal(f.wine._pendingStep,queued);assert.equal(f.wine._heroes3CommandBoundary,null);
    f.s.tick();await f.deliver();await flush();assert.equal(f.diagnosticLoads,0);
  });
  for (const replace of [false,true]) await test('free-run continuation uses original arguments and exact owner; replacement='+replace,async f=>{
    const link=new WorkerLink({slot:1,memory:f.wine.memory,module:f.host.module,typedTiming:false}), posts=[];
    link.worker={postMessage:m=>posts.push(m)};
    const thread={link,state:'active',tid:2,sleepCount:0};
    f.host.threadLinks.set(1,link);f.threads.threads.set(2,thread);
    const {p}=await f.enter();const sync={testSync:73};
    f.threads._freeRunDispatch(2,thread,31,sync);
    assert.equal(posts.length,0);assert.equal(f.threads._writerObservationBoundary.held.size,1);
    if(replace)f.threads.threads.set(2,{...thread,link:{}});
    await f.deliver();
    if(replace){await assert.rejects(p,/busy/);assert.equal(posts.length,0);}
    else {
      await p;assert.equal(posts.length,1);assert.equal(posts[0].steps,31);assert.equal(posts[0].sync,sync);
      link._onMessage({t:'sliceDone',seq:posts[0].seq,eip:1,yield:0,blocks:1});await flush();
      assert.equal(link._pending.size,0);assert.equal(thread.inFlight,false);assert.equal(thread.freeRunPending,false);
    }
    link.worker=null;link._stopped=true;
  });
  await test('finite reply timeout remains finite while broker awaits host; late reply cannot revive hold',async f=>{
    f.link.broker={awaitingHost:()=>true};const {p}=await f.enter('arm',{timeoutMs:5});
    await assert.rejects(p,/did not answer/);assert.equal(f.wine._heroes3CommandBoundary,null);
    assert.equal(f.threads._writerObservationBoundary,null);assert.equal(f.wine._stepTimeoutId||0,0);
    const n=f.posted.length;await f.deliver();await flush();assert.equal(f.posted.length,n);
    assert.equal(f.wine._stepTimeoutId||0,0);assert(f.wine._heroes3CommittedReturnOwner,'uncertain arm retained');
  });
  for(const mode of ['link','worker','endpoint','slot','guest','threads','instance','exports','memory','process','participant',
    'link-module','link-memory','guest-module','frozen','hidden'])
    await test('reply revalidates exact owner: '+mode,async f=>{
      const {p}=await f.enter();
      if(mode==='link')f.host.link={};if(mode==='worker')f.link.worker={};
      if(mode==='endpoint')f.link.endpointIdentity++;if(mode==='slot')f.link.slot=1;
      if(mode==='guest')f.wine.guestWorker={};if(mode==='threads')f.wine.threadManager={};
      if(mode==='instance')f.wine.instance={};if(mode==='exports')f.wine.instance.exports={};
      if(mode==='memory')f.wine.memory={};if(mode==='process')f.wine.processId++;
      if(mode==='participant')f.host.threadLinks.set(1,{});
      if(mode==='link-module')f.link.module={};if(mode==='link-memory')f.link.memory={};
      if(mode==='guest-module')f.host.module={};if(mode==='frozen')f.wine._frozen=true;
      if(mode==='hidden')f.wine._hiddenPaused=true;
      await f.deliver();await assert.rejects(p,/replaced|busy/);
      assert.equal(f.wine._heroes3CommandBoundary,null);assert.equal(f.threads._writerObservationBoundary,null);
      assert.equal(f.wine._stepTimeoutId||0,0);
    });
  await test('retirement while waiting for MAIN rejects immediately and preserves successor boundary',async f=>{
    const p=f.wine.armHeroes3CommittedReturns();p.catch(()=>{});
    const foreign={enter(){}};f.wine._heroes3CommandBoundary=foreign;f.link._beginRetiring();
    await assert.rejects(p,/retired/);assert.equal(f.wine._heroes3CommandBoundary,foreign);
    f.wine._heroes3CommandBoundary=null;
  });
  await test('retirement during command releases both own holds and ignores late replies',async f=>{
    const {p}=await f.enter();f.link._beginRetiring();await assert.rejects(p,/retired/);
    assert.equal(f.wine._heroes3CommandBoundary,null);assert.equal(f.threads._writerObservationBoundary,null);
    await f.deliver();assert.equal(f.wine._stepTimeoutId||0,0);
  });
  await test('reply failure cannot release a replacement free-run hold or MAIN continuation',async f=>{
    const {p}=await f.enter();const foreign={held:new Map()};
    f.threads._writerObservationBoundary=foreign;await f.deliver();await assert.rejects(p,/busy/);
    assert.equal(f.threads._writerObservationBoundary,foreign);assert.equal(f.wine._stepTimeoutId||0,0);
    f.threads._writerObservationBoundary=null;
  });
  await test('reply failure cannot replace or release a foreign MAIN hold',async f=>{
    const {p}=await f.enter();const continuation={step(){throw Error('foreign continuation');},delayMs:7};
    const foreign={continuation};f.wine._heroes3CommandBoundary=foreign;
    await f.deliver();await assert.rejects(p,/busy/);assert.equal(f.wine._heroes3CommandBoundary,foreign);
    assert.equal(foreign.continuation,continuation);assert.equal(f.wine._stepTimeoutId||0,0);
    f.wine._heroes3CommandBoundary=null;
  });
  await test('status revokes overflow/reset raw reports; stop preserves foreign primitive owner',async f=>{
    await f.command('arm');f.event();await f.command('status');for(let i=0;i<8;i++)f.event();
    const invalid=await f.command('status');assert.equal(invalid.validity,'invalid');assert.deepEqual(invalid.records,[]);
    f.state[4]++;f.state[5]=77;const n=f.calls.filter(c=>c[0]==='configure').length;
    await f.command('stop');assert.equal(f.calls.filter(c=>c[0]==='configure').length,n);assert.equal(f.state[6],1);
  });
  await test('Worker instance replacement invalidates status; stop never disables replacement',async f=>{
    await f.command('arm');f.context.fixture.replace({...f.wine.instance.exports});
    const status=await f.command('status');assert.equal(status.validity,'invalid');assert.deepEqual(status.records,[]);
    const n=f.calls.filter(c=>c[0]==='configure').length;await f.command('stop');
    assert.equal(f.calls.filter(c=>c[0]==='configure').length,n);
  });
  await test('stop refuses successor link before posting and never clears retained owner',async f=>{
    await f.command('arm');const admitted=f.wine._heroes3CommittedReturnOwner,n=f.posted.length;
    f.host.link=new WorkerLink({slot:0,typedTiming:false});f.host.link.worker={};
    await assert.rejects(f.wine.stopHeroes3CommittedReturns(),/admitted owner replaced/);
    assert.equal(f.posted.length,n);assert.equal(f.wine._heroes3CommittedReturnOwner,admitted);
  });
  await test('failed stop keeps admitted owner; no cleanup/retry command or continuation',async f=>{
    await f.command('arm');const admitted=f.wine._heroes3CommittedReturnOwner;
    const {p}=await f.enter('stop');const m=f.posted.at(-1),n=f.posted.length;
    f.link._onMessage({t:'error',seq:m.seq,stage:m.t,message:'authored stop failure'});
    await assert.rejects(p,/authored stop failure/);assert.equal(f.wine._heroes3CommittedReturnOwner,admitted);
    assert.equal(f.posted.length,n);assert.equal(f.wine._stepTimeoutId||0,0);
  });
  await test('foreign reply identity rejects raw report',async f=>{
    const {p}=await f.enter();const m=f.posted.at(-1);
    f.link._onMessage({t:'heroes3CommittedReturnsResult',seq:m.seq,
      observation:{endpointIdentity:f.link.endpointIdentity+1,slot:0}});
    await assert.rejects(p,/endpoint retired\/replaced/);assert.equal(f.threads._writerObservationBoundary,null);
  });
  await test('post failure cleans own holds and retains uncertainty without contacting endpoint',async f=>{
    f.afterStep(()=>{f.link.worker.postMessage=()=>{throw Error('authored clone failure');};});
    const {p}=await f.enter();await assert.rejects(p,/could not post/);
    assert.equal(f.wine._heroes3CommandBoundary,null);assert.equal(f.threads._writerObservationBoundary,null);
  });
  await test('independent publication hold still retains original continuation',async f=>{
    let held;const publication={enter(step,delayMs){held={step,delayMs};}};
    f.wine._d3dimPublicationArmBoundary=publication;
    f.s.tick();await f.deliver();await flush();assert(held);assert.equal(held.delayMs,3);
    assert.equal(f.wine._d3dimPublicationArmBoundary,publication);assert.equal(f.diagnosticLoads,0);
  });
  console.log(groups+' finite production MAIN command groups PASS; no guest/WASM execution');
})().catch(error=>{console.error(error);process.exitCode=1;});

