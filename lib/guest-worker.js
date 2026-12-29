// The guest's main thread, running in a Worker.
//
// Receives the compiled module and the shared memory from the page, instantiates
// against them with brokered host imports (lib/guest-rpc.js), and then runs
// slices on command. Host calls go back to the main thread; the guest's own
// execution never leaves this thread, which is the entire point: the UI thread
// is no longer in the guest's critical path.
//
// This worker deliberately does NOT own the renderer, the audio graph or the
// registry. Those stay where the browser keeps them, and the broker reaches
// them. See docs/design-real-threads.md.

'use strict';

// This file runs in two hosts: a browser Worker (the shipped path) and a Node
// worker_thread (test/run.js --threads). The message bodies below are identical
// in both — only the bootstrap differs, so the fork is isolated here rather than
// duplicated into a second worker file that would drift.
//
// The Node host exists because worker mode had no automated coverage at all:
// every test ran the cooperative backend, and the wait-completion bug that made
// worker mode quietly wrong for a whole phase was found by hand in a browser.
const IS_WEB_WORKER = typeof importScripts === 'function';
let parentPort = null;

// The page puts its one deploy identity on this Worker's own URL. Read it
// before loading dependencies so this entire nested graph is one cache
// generation; Node worker_threads use require() and need no browser key.
const SOURCE_VERSION = IS_WEB_WORKER
  ? (new URL(self.location.href).searchParams.get('v') || 'dev')
  : 'node';
// Opt-in bootstrap observations use a separate message type, never RPC or a
// guest lock. Keep the ordinary batched import unchanged. Worker timestamps
// distinguish execution from delayed delivery on a busy owning host.
const STARTUP_STAGES = IS_WEB_WORKER &&
  new URL(self.location.href).searchParams.get('startupStages') === '1';
let startupStageSequence = 0;
function startupStage(stage, identity = null, slot = null) {
  if (!STARTUP_STAGES || startupStageSequence >= 16) return;
  self.postMessage({ t: 'startupStage', stage, sequence: ++startupStageSequence,
    at: performance.timeOrigin + performance.now(), sourceURL: self.location.href,
    endpointIdentity: identity, slot });
}
startupStage('script-enter');
const versionedWorkerUrl = source => {
  const separator = source.includes('?') ? '&' : '?';
  return source + separator + 'v=' + encodeURIComponent(SOURCE_VERSION);
};

if (IS_WEB_WORKER) {
  // The generated memory map first: guest-rpc.js and dll-loader.js read their
  // region bases out of the global it installs (Node gets it through require()).
  const WORKER_SCRIPTS = Object.freeze([
    'region-map.generated.js',
    'mem-utils.js',
    'worker-imports.js',
    'gl-command-stream.js',
    'render-worker.js',
    'd3d-command-stream.js',
    'render-clear.js',
    // GPU stream v2 doorbell: guest-rpc rings the render Worker directly.
    'gpu-stream.generated.js',
    'gpu-stream-doorbell.js',
    'guest-rpc.js',
    'thread-send-waits.js',
    'dll-loader.js',
    // Dynamic LoadLibrary dependencies use the same real-DLL policy as boot
    // and the CLI, including system DLLs imported only by ordinal.
    'dll-registry.js',
    'ne-load-error.js',
    'ne-image.js',
    'ne-invoke.js',
    'ne-lifecycle.js',
    'ne-sources.js',
    'ne-guest-bridge.js',
    'process-boot.js',
    'deusex-draw-observer.js',
  ]);
  // The DLL loader drives guest execution — it sets EIP/ESP and calls run() to
  // execute each DllMain — so it belongs on whichever thread owns the instance.
  startupStage('imports-enter');
  importScripts(...WORKER_SCRIPTS.map(versionedWorkerUrl));
  startupStage('imports-complete');
} else {
  parentPort = require('worker_threads').parentPort;
  // The bodies below reach for `self.DllLoader` and the global `GuestRpc`, the
  // names importScripts would have defined. Node has no `self`, so alias it.
  globalThis.self = globalThis;
  globalThis.workerImports = require('./worker-imports.js');
  globalThis.RenderWorker = require('./render-worker.js');
  globalThis.D3DCommandStream = require('./d3d-command-stream.js');
  globalThis.GuestRpc = require('./guest-rpc.js');
  globalThis.DllLoader = require('./dll-loader.js');
  globalThis.processBoot = require('./process-boot.js');
}

const GuestWorkerMemUtils = IS_WEB_WORKER ? self.memUtils : require('./mem-utils');
const DrawObserver = IS_WEB_WORKER ? self.DeusExDrawObserver : require('./deusex-draw-observer');
const CommandWriterHandoff = (IS_WEB_WORKER ? self.RenderWorker : require('./render-worker')).CommandWriterHandoff;
let commandWriterHandoff = null;
let synchronousFlipProducer = null, synchronousFlipGeneration = 0;
let drawObserver = null, drawObserverExpiry = null;
let deusexFlagOrigin = null; // single-use, fixed original XFlag trace
let cacheLoaderBinding = null;
let drakanBinding = null;
// True only inside a slice's own plain run() call (see endSlice below).
let plainSliceRun = false;
// Callback context transitions only. These records do not authenticate writers
// or allocation lifetimes and cannot establish continuous GLTron acceptance.
let callbackObservation = null, callbackObservationSerial = 0;
let writerSerial = 0, writerEnrollment = 0;
let writerView = null, writerCpu = 0, writerRowIndex = 0;
let logicalWriterRegistry = false;
const W = GuestRpc.WRITER;
const writerRow = () => writerRowIndex;
const writerActive = () => writerView && Atomics.load(writerView,1);
function writerInvalid(reason) {
  if (writerActive()) Atomics.compareExchange(writerView,2,0,reason);
}
function writerSnapshot() {
  const v=writerView, session=Atomics.load(v,1), records=[], members=[];
  for(let i=0;i<W.CPUS;i++) {
    const row=W.ROW+i*W.ROW_WORDS,cpu=Atomics.load(v,row);
    if(cpu) members.push({cpu,slot:Atomics.load(v,row+4),identity:Atomics.load(v,row+1),session:Atomics.load(v,row+2),owner:Atomics.load(v,row+5),state:Atomics.load(v,row+3)});
  }
  const sequence=Atomics.load(v,4),limit=Atomics.load(v,5);
  if(sequence>limit)writerInvalid(2);
  for(let i=0;i<Math.min(sequence,limit) && !Atomics.load(v,2);i++) {
    const at=W.RECORD+i*W.RECORD_WORDS;
    if(Atomics.load(v,at)!==i+1){writerInvalid(5);break;}
    const r=Array.from({length:8},(_,j)=>Atomics.load(v,at+j)>>>0);
    records.push({session,sequence:r[0],cpu:r[1],slot:r[2],pc:r[3],address:r[4],width:r[5],value:r[6],identity:r[7]});
  }
  const invalid=Atomics.load(v,2);
  return {session,owner:Atomics.load(v,6),ready:!!Atomics.load(v,11),sequence,limit,members,
    invalid:invalid ? ['','unenrolled writer','store overflow','unsupported execution','writer detached','CPU record loss','writer busy','CPU registry overflow'][invalid] || 'invalid' : null,
    records:invalid?[]:records,scope:'enrolled scalar CPU writes; authenticated object construction/destruction/allocation lifetime OPEN'};
}
async function writerLock() {
  const until=performance.now()+5000;
  while(Atomics.compareExchange(writerView,3,0,writerCpu)!==0) {
    if(performance.now()>=until){writerInvalid(6);throw Error('writer admission deadline');}
    await new Promise(resolve=>setTimeout(resolve,1));
  }
}
function writerEnroll() {
  const v=writerView,row=writerRow();
  if((Atomics.load(v,row+3)&~4)!==2)throw Error('writer transport custody missing');
  instance.exports.native_store_arm(...[7,8,9,10].map(i=>Atomics.load(v,i)),2147483647);
  writerEnrollment=Atomics.load(v,1);
  Atomics.store(v,row+2,writerEnrollment);
  Atomics.store(v,row+5,Atomics.load(v,6));
}
function writerLeave() {
  if(!writerEnrollment)return;
  instance.exports.native_store_arm(0,0,0,0,2147483647);
  Atomics.store(writerView,writerRow()+2,0);
  Atomics.store(writerView,writerRow()+5,0);
  writerEnrollment=0;
}
async function writerControl(msg) {
  if(!writerView || !writerCpu)throw Error('owning shipped CPU required');
  if(msg.action==='status' && Atomics.load(writerView,2)) {
    send({t:'writerObservationResult',seq:msg.seq,observation:writerSnapshot()});return;
  }
  await writerLock();
  try {
    const v=writerView;
    if(msg.action==='start') {
      if(writerActive())throw Error('writer session already active');
      const ranges=msg.ranges,limit=msg.limit??64;
      if(!Array.isArray(ranges)||ranges.length!==4||ranges.some(n=>!Number.isInteger(n)||n<0||n>0xffffffff)||
          ranges[0]>=ranges[1]||ranges[2]>ranges[3]||!Number.isInteger(limit)||limit<1||limit>W.CAPACITY)
        throw Error('writer range/bound');
      if(writerSerial===2147483647)throw Error('writer session serial exhausted');
      Atomics.store(v,2,0);Atomics.store(v,4,0);Atomics.store(v,5,limit);Atomics.store(v,6,writerCpu);
      ranges.forEach((n,i)=>Atomics.store(v,7+i,n));Atomics.store(v,11,0);
      Atomics.store(v,1,++writerSerial);
      if(Atomics.load(v,13))writerInvalid(7);
      // The session is not ready yet. Each queued enroll is the barrier for
      // that CPU's previous command; commit requires every such barrier.
      writerEnroll();
    } else if(msg.action==='enroll') {
      if(!writerActive() || Atomics.load(v,11))throw Error('writer enrollment phase closed');
      writerEnroll();
    } else if(msg.action==='commit') {
      if(Atomics.load(v,6)!==writerCpu)throw Error('writer owner required');
      for(let i=0;i<W.CPUS;i++) {
        const row=W.ROW+i*W.ROW_WORDS;
        if(Atomics.load(v,row) && (Atomics.load(v,row+2)!==writerActive() ||
            Atomics.load(v,row+5)!==writerCpu ||
            (Atomics.load(v,row+3)&~4)!==2))writerInvalid(1);
      }
      if(!Atomics.load(v,2))Atomics.store(v,11,1);
    } else if(msg.action==='stop') {
      if(Atomics.load(v,6)!==writerCpu)throw Error('writer owner required');
      const observation=writerSnapshot();
      Atomics.store(v,1,0);
      // Clear only diagnostic session state; preserve actual CPU registrations.
      for(let i=2;i<16;i++)if(i!==3 && i!==13)Atomics.store(v,i,0);
      for(let i=W.RECORD;i<v.length;i++)Atomics.store(v,i,0);
      writerLeave();
      send({t:'writerObservationResult',seq:msg.seq,observation:{...observation,closed:true}});return;
    } else if(msg.action==='leave') {
      if(writerActive())throw Error('writer session still active');
      writerLeave();
    } else if(msg.action!=='status')throw Error('writer observation action');
    send({t:'writerObservationResult',seq:msg.seq,observation:writerSnapshot()});
  } finally {Atomics.store(writerView,3,0);}
}
const callbackReadExports = new Set([
  'get_eip','get_esp','get_ebp','get_eax','get_ebx','get_ecx','get_edx','get_esi','get_edi',
  'get_flag_op','get_flag_a','get_flag_b','get_flag_res','get_flag_sign_shift',
  'get_sreg_ds','get_sreg_es','get_sreg_ss','get_sreg_cs','get_fs_base',
  'get_yield_reason','get_current_thread_id','get_fpu_top','get_fpu_sw','get_fpu_tags',
  'get_audio_callback_trace','is_mm_timer_callback_active','guest_read32','guest_to_wasm',
]);
function drainCallbackObservation() {
  const o = callbackObservation;
  if (!o || o.invalid) return;
  const e = instance.exports;
  if(o.writerSession && (writerActive()!==o.writerSession.session ||
      Atomics.load(writerView,6)!==o.writerSession.owner || Atomics.load(writerView,2))) {
    o.invalid ||= 'writer session invalid';e.callback_feed_close();return;
  }
  if (e.callback_feed_invalid()) o.invalid = 'CPU transition overflow';
  const count = e.callback_feed_count();
  for (let i = 0; i < count && !o.invalid; i++) {
    if (o.records.length >= o.limit) { o.invalid = 'Worker transition overflow'; break; }
    const v = Array.from({length:15}, (_,j) => e.callback_feed_get(i,j) >>> 0);
    if (v[1] !== o.sequence + 1) { o.invalid = 'CPU transition sequence lost'; break; }
    o.sequence = v[1];
    o.records.push({session:o.session, endpointIdentity, slot:workerSlot,
      sequence:v[1], kind:['','suspend','admit','ret','restore','cancel','dispatch-suspend'][v[0]],
      context:[v[2],v[3]], root:[v[12],v[13]], depth:v[11], yield:v[14],
      cpu:Object.fromEntries(['pc','esp','ebp','eax','ecx','edx','saved'].map((k,j)=>[k,v[j+4]]))});
  }
  e.callback_feed_drain();
  if (o.invalid) e.callback_feed_close();
}
// Snapshot: a callback observation names this Worker's endpoint (a process
// counter, different in the restoring process) as 'self' while saved.
const endpointOut = o => JSON.parse(JSON.stringify(o, (k, v) =>
  k === 'endpointIdentity' && v === endpointIdentity ? 'self' : v));
const endpointIn = o => JSON.parse(JSON.stringify(o), (k, v) =>
  k === 'endpointIdentity' && v === 'self' ? endpointIdentity : k === 'slot' && typeof v === 'number' ? workerSlot : v);
function invalidateCallbackObservation(reason) {
  if (!callbackObservation || callbackObservation.closed) return;
  drainCallbackObservation();
  callbackObservation.invalid ||= reason;
  instance.exports.callback_feed_close();
}
function endDrawObservation(reason) {
  if (drawObserver) drawObserver.finish(reason);
  clearTimeout(drawObserverExpiry);
  drawObserverExpiry = null;
}

// Only the dedicated lookup reply can bypass the command queue. In
// particular, a slice or callExport must not mutate registers while an outer
// DllMain continuation is suspended awaiting a nested module's bytes.
let dllLookupSequence = 0;
const pendingDllLookups = new Map();
function findDllForWorker(fileName, fullName) {
  if (scopedRetiring) return Promise.reject(new Error('DLL callback endpoint retired'));
  const lookup = ++dllLookupSequence;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pendingDllLookups.delete(lookup);
      reject(new Error('DLL lookup timed out: ' + fullName));
    }, 30000);
    pendingDllLookups.set(lookup, { resolve, reject, timer, reply: 'dllLookupResult' });
    send({ t: 'dllLookup', endpointIdentity, lookup, fileName, fullName });
  });
}
function registerStartupResources(resourceId, results) {
  if (scopedRetiring) return Promise.reject(new Error('DLL callback endpoint retired'));
  const lookup = ++dllLookupSequence;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pendingDllLookups.delete(lookup);
      reject(new Error('DLL resource registration timed out'));
    }, 30000);
    pendingDllLookups.set(lookup, { resolve, reject, timer, reply: 'dllResourcesResult' });
    send({ t: 'dllResources', endpointIdentity, lookup, resourceId,
      results: results.map(r => ({ name:r.name, loadAddr:r.loadAddr, dllMain:r.dllMain,
        origBase:r.origBase, index:r.index, generation:r.generation })) });
  });
}
// DLL_THREAD_ATTACH can contend with the creator's CRT heap lock. Keep the
// callback frame parked while its owner runs in another Worker; never spin or
// treat this legal scheduling point as a failed initializer.
async function waitForDllCriticalSection(ex) {
  dllCallbackOwner?.check();
  if (ex.get_last_run_halt?.() !== 4) return false;
  // A DLL initializer can read a provider-backed file before the ordinary
  // scheduler starts. Fill through the same broker used by Worker ReadFile,
  // retaining the initializer's owner and continuation until the fill lands.
  if (ex.get_yield_reason?.() === 12) {
    const transport = namedWaitTransport;
    const fill = transport?.imports?.host?.io_fill_sync;
    const tid = ex.get_current_thread_id?.();
    if (instance?.exports !== ex || typeof fill !== 'function' ||
        !Number.isInteger(tid) || tid < 1 || tid > 16) return false;
    const buffer = ex.memory.buffer;
    const eip = ex.get_eip(), esp = ex.get_esp();
    const filled = await fill(tid);
    dllCallbackOwner?.check();
    if (filled !== 1 || instance?.exports !== ex || namedWaitTransport !== transport ||
        ex.memory.buffer !== buffer || ex.get_current_thread_id() !== tid ||
        ex.get_eip() !== eip || ex.get_esp() !== esp ||
        ex.get_yield_reason() !== 12 || ex.get_last_run_halt() !== 4) return false;
    // The retried ReadFile consumes the filled range or its latched read fault.
    ex.clear_yield();
    return true;
  }
  if (ex.get_yield_reason?.() !== 9) return false;
  const addr = ex.get_cs_wait_addr?.() >>> 0;
  const owner = ex.get_cs_wait_owner?.() >>> 0;
  const buffer = ex.memory.buffer;
  if (!addr || addr + 24 > buffer.byteLength || !owner || !ex.guest_to_wasm) return false;
  const view = new DataView(buffer);
  // Reject stale CS diagnostics from unrelated yield-9 console/IOCP waits.
  const argAt = ex.guest_to_wasm((ex.get_esp() + 4) >>> 0) >>> 0;
  if (argAt + 4 > buffer.byteLength ||
      (ex.guest_to_wasm(view.getUint32(argAt, true)) >>> 0) !== addr) return false;
  const parkedEip = ex.get_eip() >>> 0, parkedEsp = ex.get_esp() >>> 0;
  const sameFrame = () => (ex.get_eip() >>> 0) === parkedEip &&
    (ex.get_esp() >>> 0) === parkedEsp && ex.get_yield_reason() === 9;
  const readOwner = () => (addr & 3) === 0
    ? Atomics.load(new Int32Array(buffer, addr + 12, 1), 0) >>> 0
    : view.getUint32(addr + 12, true);
  while (readOwner() === owner) {
    await new Promise(resolve => setTimeout(resolve, 1));
    dllCallbackOwner?.check();
    if (!sameFrame()) return false;
  }
  if (!sameFrame()) return false;
  // This only admits a retry. EnterCriticalSection performs the actual CAS;
  // another owner winning that race parks the same callback again.
  ex.clear_yield();
  return true;
}

function workerDllOptions() {
  return { exports: instance.exports, memoryBuffer: memory.buffer,
    neBackend: 'worker', onBlockingYield: waitForDllCriticalSection,
    checkNeOwner: () => dllCallbackOwner.check(),
    findDll: findDllForWorker, advanceGuestTime,
    onLoaded: record => send({ t: 'dllMapped', record }),
    onUnloaded: record => send({ t: 'dllRetired', record }),
  };
}
let instance = null;
let comInterfaces = null, comDesktop = null, makeComInterfaces = null, comDesktopClaim = 0;
// Snapshot: the runtime's state, the serial of the desktop session it is
// registered on, this thread's identity stream (lib/com-ids.js) and, when
// the Worker runs on a PRIVATE desktop (no WINE_PROCESS_DESKTOP), that
// desktop's whole authority namespace (snapshot-all): no other part saves
// it, and adopt restores it into the fresh private authority before the
// runtime, so held proxies, exports and registrations are data here too.
const comSnapshot = () => {
  const state = comInterfaces.snapshotState().state;
  if (!state) return state;
  const out = { ...state, ids: require('./com-ids').state() };
  if (comDesktop && comDesktop.session)
    out.desktopSerial = Number(String(comDesktop.session).replace('session-', '')) || 0;
  if (comDesktop && !process.env.WINE_PROCESS_DESKTOP && state.owner) out.namespace = comDesktop.call({ op: 'snapshot-all' });
  return out;
};
let quake2LoadObservationSnapshot = null;
let quake2LoadObservation = null;
let quake2RetiredObservation = null;
let broker = null;
let advanceGuestTime = null;
let memory = null;
// Sleeps this Worker waited out itself (see the 'slice' handler), cumulative.
let localSleeps = 0;
// Empty message waits (yield 7) this Worker waited out itself, cumulative.
let localMessageWaits = 0;
let workerSlot = 0;
// How often a locally parked message wait re-checks for a message. Nothing
// notifies a post or a due timer, so this is the wake latency.
const LOCAL_MESSAGE_POLL_MS = 1;
let stats = null;
let namedWaitTransport = null;
// Drains the batched fire-and-forget imports (GuestRpc flushAsync). Called
// before every message this Worker posts and before it parks, so the page
// never sees a reply ahead of calls the guest made first.
let flushAsyncCalls = null;
let fenceRenderPublications = null;
let d3dCommands = null;
let sharedRenderPort = null;
let guestThreadDlls = [];
let guestThreadDetached = false;
const threadSendFrames = [];
const ThreadSendWaits = IS_WEB_WORKER ? self.ThreadSendWaits : require('./thread-send-waits');
const threadSendWaits = new ThreadSendWaits(threadSendFrames);
let terminalTransferDiagnostics = false;
let terminalTransferEntry = 0;
let endpointIdentity = null, scopedRetirement = null, scopedRetiring = false;
let heroes3WalkObservation = null;
let heroes3CommittedReturns = null;
let typedTiming = null;
let perfProbe = null;
let nativeUserCausal = null, nativeUserCausalExpiry = null;
let dllCallbackOwner = null;
let lastThreadSendFrameToken = 0;
function ownsThreadSendFrame(frameToken) {
  const top = threadSendFrames[threadSendFrames.length - 1];
  return !!top && top.frameToken === frameToken;
}

// asyncMultimediaTimer in Worker mode: one slice as ~1ms run quanta, with a
// due timeSetEvent callback injected at each boundary (fire_mm_timer) and a
// quantum ended early at the next timer deadline. The cooperative twin is
// WineAssembly._runCooperativeSlice. Returns the blocks retired.
let mmQuantumBlocks = 128;
let mmRateBlocks = 0, mmRateMs = 0;
function runServingMmTimers(ex, steps) {
  let left = Math.max(1, steps | 0);
  let total = 0;
  for (;;) {
    ex.fire_mm_timer();
    let quantum = Math.min(left, mmQuantumBlocks);
    let capped = false;
    const due = ex.mm_timer_ms_until_due() | 0;
    if (due > 0) {
      const cap = Math.max(16, Math.ceil(due * mmQuantumBlocks));
      if (cap < quantum) { quantum = cap; capped = true; }
    }
    const t0 = performance.now();
    ex.run(quantum);
    const ran = ex.get_last_run_blocks ? Math.max(0, ex.get_last_run_blocks() | 0) : 0;
    const elapsed = performance.now() - t0;
    total += ran;
    left -= ran;
    if (!capped && ran >= quantum) {
      // Target roughly 1ms per quantum, as the cooperative loop does, and
      // like it from at least 4ms of quanta: a whole-ms clock reads 0 or 1
      // for a single one, which could only shrink the quantum.
      mmRateBlocks += ran;
      mmRateMs += elapsed;
      if (mmRateMs >= 4) {
        mmQuantumBlocks = Math.max(16, Math.min(4096, quantum * 2, Math.floor(mmRateBlocks / mmRateMs)));
        mmRateBlocks = mmRateMs = 0;
      }
    }
    if (!ran || left <= 0 || !ex.get_last_run_halt || ex.get_last_run_halt() !== 1 ||
        (ex.get_yield_reason && ex.get_yield_reason()) || (ex.get_eip && !ex.get_eip())) break;
  }
  return total;
}

async function notifyGuestThreadDetach(ex) {
  writerInvalid(4);
  if (guestThreadDetached) return;
  guestThreadDetached = true;
  const L = self.DllLoader || {};
  if (!L.notifyDllThreadAsync) throw new Error('DLL notification driver is unavailable');
  await L.notifyDllThreadAsync({ ...workerDllOptions(), onLoadLibraryYield: async () => {
    await self.processBoot.handleLoadLibraryYield(workerDllOptions()); return true;
  } }, 3, guestThreadDlls);
  ex.thread_release_exe_tls?.();
}

function threadSendArgs(msg) {
  return {
    hwnd: msg.hwnd | 0, msg: msg.msg | 0,
    wparam: msg.wparam | 0, lparam: msg.lparam | 0,
    postKind: msg.postKind | 0,
    win16Identity: msg.win16Identity ? msg.win16Identity.slice() : null,
  };
}

function snapshotThreadSend(ex) {
  const g = name => ex[name] ? ex[name]() | 0 : 0;
  return {
    eip: g('get_eip'), esp: g('get_esp'), ebp: g('get_ebp'), eax: g('get_eax'),
    ebx: g('get_ebx'), ecx: g('get_ecx'), edx: g('get_edx'),
    esi: g('get_esi'), edi: g('get_edi'),
    handlerSetEip: g('get_handler_set_eip'), steps: g('get_steps'),
    yieldReason: g('get_yield_reason'), yieldFlag: g('get_yield_flag'),
    segments: ex.win16_sreg ? [0, 1, 2, 3, 4, 5].map(i => ex.win16_sreg(i)) : null,
  };
}

function restoreThreadSend(ex, s) {
  if (s.segments && ex.restore_thread_send_segments) ex.restore_thread_send_segments(...s.segments);
  ex.set_esp(s.esp); ex.set_ebp(s.ebp); ex.set_eax(s.eax);
  ex.set_ebx(s.ebx); ex.set_ecx(s.ecx); ex.set_edx(s.edx);
  ex.set_esi(s.esi); ex.set_edi(s.edi);
  ex.set_handler_set_eip(s.handlerSetEip); ex.set_steps(s.steps);
  ex.set_yield_state(s.yieldReason, s.yieldFlag);
  ex.set_eip(s.eip);
}

function threadSendYield(ex, trapped) {
  const y = ex.get_yield_reason ? ex.get_yield_reason() | 0 : 0;
  const base = {
    ...threadSendWaits.observe(y), trapped: trapped || null, yield: y,
    waitHandle: ex.get_wait_handle ? ex.get_wait_handle() >>> 0 : 0,
    waitHandlesPtr: ex.get_wait_handles_ptr ? ex.get_wait_handles_ptr() >>> 0 : 0,
    waitAll: ex.get_wait_all ? !!ex.get_wait_all() : false,
    waitTimeout: ex.get_wait_timeout ? ex.get_wait_timeout() >>> 0 : 0xFFFFFFFF,
    waitStackBytes: ex.get_wait_stack_bytes ? ex.get_wait_stack_bytes() | 0 : 12,
    waitMsgMask: ex.get_wait_msg_mask ? ex.get_wait_msg_mask() >>> 0 : 0,
  };
  if (y === 10) {
    return Object.assign(base, {
      nested: true,
      targetTid: ex.get_send_target_tid() | 0,
      hwnd: ex.get_send_hwnd() | 0, msg: ex.get_send_msg() | 0,
      wparam: ex.get_send_wparam() | 0, lparam: ex.get_send_lparam() | 0,
      postKind: ex.get_send_post_kind ? ex.get_send_post_kind() | 0 : 0,
      win16Identity: ex.get_send_win16_identity ? [0, 1, 2, 3].map(i => ex.get_send_win16_identity(i)) : null,
    });
  }
  if (y) return Object.assign(base, { blocked: true });
  return base;
}

function finishThreadSend(ex, result) {
  const entry = threadSendFrames.pop();
  if (entry && ex.thread_send_post) {
    const s = entry.send;
    result = ex.thread_send_post(
      s.hwnd, s.msg, s.wparam, s.lparam, s.postKind, result | 0) | 0;
  }
  if (entry) restoreThreadSend(ex, entry.snapshot);
  return result | 0;
}

function driveThreadSend(ex) {
  let trapped = null;
  for (let round = 0; round < 64; round++) {
    try {
      if (!threadSendWaits.driveLoader(ex)) ex.run(1000000);
    } catch (err) { trapped = String(err && err.message || err); }
    const publication = threadSendWaits.loaderPublication();
    if (!trapped && publication) return publication;
    if (trapped || (ex.get_yield_reason && (ex.get_yield_reason() | 0))) {
      return threadSendYield(ex, trapped);
    }
    if (!ex.get_eip || !(ex.get_eip() >>> 0)) {
      const result = ex.thread_send_end ? ex.thread_send_end() | 0 : ex.get_eax() | 0;
      return { done: true, result: finishThreadSend(ex, result) };
    }
  }
  return { blocked: true, yield: 0, budget: true };
}

function abortThreadSend(ex, restore) {
  const entry = threadSendFrames.pop();
  if (!entry) return false;
  // Balance thread_send_begin even when the WndProc trapped, exited its thread,
  // or blocked on an operation the synchronous dispatcher cannot service.
  if (ex.thread_send_end) ex.thread_send_end();
  // ExitThread/traps belong to the target thread and must remain visible to its
  // scheduler. Ordinary unsupported blocking yields abandon only this nested
  // callback and resume the interrupted target context.
  if (restore !== false) restoreThreadSend(ex, entry.snapshot);
  return true;
}

// Wait out an empty GetMessage/WaitMessage inside the slice (yield 7), as the
// local Sleep below does for Sleep. Ending the slice instead hands the wait to
// the page, which re-slices at once in free-run: NFS II SE's message thread
// made ~12,700 of those empty round trips a second, each a postMessage pair
// for nothing. True = a message is ready and the frame was resumed; false =
// the slice's time or the host step ran out, and the slice ends parked.
function waitMessageLocally(ex, local, t0) {
  // Mail from the page (a cross-thread SendMessage dispatch, an export call)
  // waits for this slice to end, so it ends the local wait too.
  const mail = GuestRpc.readMail(memory, workerSlot);
  for (;;) {
    if (resumeMessageWait(ex, false)) return true;
    const left = (local.maxMs | 0) - (performance.now() - t0);
    if (left <= 0 || GuestRpc.readMail(memory, workerSlot) !== mail) return false;
    if (flushAsyncCalls) flushAsyncCalls();
    if (GuestRpc.waitStepEpoch(memory, local.epoch, Math.min(LOCAL_MESSAGE_POLL_MS, left)))
      return resumeMessageWait(ex, false);
  }
}

function resumeMessageWait(ex, forceHostInput) {
  if (!ex.get_yield_reason || (ex.get_yield_reason() >>> 0) !== 7) return false;
  const hasLocal = ex.has_pending_message ? (ex.has_pending_message() | 0) : 0;
  if (ex.has_pending_message) namedWaitTransport?.sampleNativeMessageWait?.();
  const hasHostInput = forceHostInput || GuestRpc.readInputPending(memory);
  if (!hasLocal && !hasHostInput) return false;
  const retAddr = ex.guest_read32 ? ex.guest_read32(ex.get_esp()) >>> 0 : 0;
  const parked = ex.get_eip();
  if (ex.resume_message_wait && (ex.resume_message_wait() | 0)) {
    // A message that entered a USER hook (WH_KEYBOARD) already owns EIP:
    // overwriting it dropped the hook frame (NFS II SE's T1 message loop).
    if (ex.get_eip() === parked) ex.set_eip(retAddr);
    return true;
  }
  return false;
}

// --- stdcall epilogue audit (opt-in, --esp-audit) -------------------------
//
// A stdcall handler must leave ESP exactly 4*(nargs+1) higher than it found it:
// the return address plus the arguments. A cdecl one must move it by 4 — the
// return address only, because the caller cleans the arguments. The expected
// number per API is computed by the caller and passed in. tools/esp-epilogue.js checks that
// STATICALLY, by reading each handler's epilogue, which catches a mistyped
// constant and nothing else. What it cannot see is a handler that adjusts ESP
// somewhere other than its epilogue — a blocking API that pops on the pass that
// completes and must un-pop on the passes that park, a trampoline that builds a
// guest frame, a park helper that subtracts the wrong amount. Two of those were
// real bugs this month, and both presented the same way: a `ret` thousands of
// instructions later landing on data, with nothing near the crash to blame.
//
// This measures the rule as it actually happens, per call, per thread. It lives
// in the worker rather than in test/run.js because run.js reads
// instance.exports.get_esp() — the MAIN instance — and is therefore blind to
// exactly the threads that trap. Here the instance is local.
//
// The dispatch already calls log(name) on entry and log_api_exit() on exit, so
// there is nothing to add on the WAT side.
let espAudit = null;

function espAuditInit(expectedByName) {
  espAudit = {
    expect: expectedByName || {},
    name: null, esp: 0, eip: 0,
    calls: 0, checked: 0,
    // One entry per offending API, with the first delta seen. A single bad
    // handler is called thousands of times; the list is the interesting part.
    bad: new Map(),
  };
}

// Called on the dispatch's entry hook.
function espAuditEnter(namePtr, len) {
  if (!espAudit || !instance) return;
  // Everything here is wrapped: this is a diagnostic, and an exception thrown
  // out of a host import does not return an error to the guest, it TRAPS the
  // guest. A measurement that can kill the thing it measures is worse than no
  // measurement — an out-of-range name pointer alone would do it.
  try {
    const ex = instance.exports;
    const size = memory.buffer.byteLength;
    const ptr = namePtr >>> 0;
    let name = '';
    if (ptr > 0 && ptr < size) {
      const end = Math.min(ptr + Math.min(len >>> 0, 128), size);
      const bytes = new Uint8Array(memory.buffer, ptr, end - ptr);
      for (let i = 0; i < bytes.length && bytes[i]; i++) name += String.fromCharCode(bytes[i]);
    }
    espAudit.name = name || null;
    espAudit.esp = ex.get_esp ? ex.get_esp() >>> 0 : 0;
    espAudit.eip = ex.get_eip ? ex.get_eip() >>> 0 : 0;
    espAudit.calls++;
  } catch (_) { espAudit.name = null; }
}

// Called on the dispatch's exit hook, before $run's thunk auto-pop.
function espAuditExit() {
  if (!espAudit || !espAudit.name || !instance) return;
  const name = espAudit.name;
  espAudit.name = null;
  try {
    espAuditCompare(name);
  } catch (_) { /* see espAuditEnter: never trap the guest for a measurement */ }
}

function espAuditCompare(name) {
  const ex = instance.exports;
  const expected = espAudit.expect[name];
  if (expected === undefined) return;              // unknown arity or convention
  // A handler that parked or redirected EIP has not finished its call, so its
  // frame is deliberately still there. Those are the CACA000x continuations,
  // the blocking socket and section waits, and the synchronous wndproc sends.
  if (ex.get_yield_reason && (ex.get_yield_reason() >>> 0) !== 0) return;
  if (ex.get_eip && (ex.get_eip() >>> 0) !== espAudit.eip) return;
  const esp = ex.get_esp ? ex.get_esp() >>> 0 : 0;
  const delta = (esp - espAudit.esp) | 0;
  espAudit.checked++;
  if (delta !== expected && !espAudit.bad.has(name)) {
    espAudit.bad.set(name, { delta, expected, esp: espAudit.esp, eip: espAudit.eip });
  }
}

function espAuditReport() {
  if (!espAudit) return null;
  return {
    calls: espAudit.calls,
    checked: espAudit.checked,
    bad: [...espAudit.bad.entries()].map(([name, d]) => ({ name, ...d })),
  };
}

const rawSend = IS_WEB_WORKER ? (msg => self.postMessage(msg)) : (msg => parentPort.postMessage(msg));
const send = msg => {
  if (msg.t === 'error' || (msg.t === 'sliceDone' && msg.threadReturned))
    heroes3WalkObservation?.stop(msg.t === 'error' ? 'worker-error' : 'thread-returned');
  if (nativeUserCausal && (msg.t === 'sliceDone' || msg.t === 'error')) {
    nativeUserCausal.event(msg.t === 'error' ? 105 : 102, msg.yield || 0);
    if (msg.t === 'error') nativeUserCausal.close(110);
  }
  if (msg.t === 'error' && msg.stage === 'slice' && typedTiming) {
    typedTiming.record('slice-error', 'slice', msg.seq);
    typedTiming.scope = 0;
  }
  if (msg.t === 'sliceDone' && typedTiming) {
    typedTiming.record('slice-exit', 'slice', msg.seq, msg.eip, msg.blocks, msg.yield, msg.ms);
    typedTiming.scope = 0;
  }
  if (perfProbe && msg.t === 'sliceDone') msg.perfDelta = perfProbe.take(instance.exports);
  if (flushAsyncCalls) flushAsyncCalls(); rawSend(msg);
};

// Error structured clone drops custom properties in browsers. Copy the loader's
// existing outcome explicitly, including nested initiating/rollback failures.
function workerErrorDetails(error, seen = new Set()) {
  if (error == null || typeof error !== 'object') return error;
  if (seen.has(error)) return { message: '[circular error reference]' };
  seen.add(error);
  const result = {};
  for (const key of ['name', 'message', 'stack', 'dllInitializationFailed', 'callbackReservation']) {
    if (error[key] !== undefined) result[key] = error[key];
  }
  if (error.outcome) {
    const { fault, ...outcome } = error.outcome;
    result.outcome = { ...outcome, fault: workerErrorDetails(fault, new Set(seen)) };
  }
  if (error.cause !== undefined) result.cause = workerErrorDetails(error.cause, new Set(seen));
  if (Array.isArray(error.errors)) result.errors = error.errors.map(e => workerErrorDetails(e, new Set(seen)));
  return result;
}

// Registration is captured on the interpreter that actually called waveOutOpen.
// A recycled handle cannot authenticate an old queued callback.
const waveRegistrations = new Map();
const midiRegistrations = new Map();
let waveRegistrationSerial = 0;
let waveAcceptedToken = 0;
let waveAcceptedSignature = '';
let waveDeliveryFault = false;
function installWaveRegistrationImports(host) {
  for (const name of ['midi_stream_open', 'midi_out_open']) {
    const midiOpen = host[name];
    host[name] = function(device, callback, user, flags) {
      const type = (flags >>> 16) & 7;
      const ex = instance && instance.exports;
      const routed = (type === 1 || type === 3) && (callback >>> 0);
      // Old modules cannot authenticate this route. Reject before creating a
      // device, rather than promising callbacks that can never be delivered.
      if (routed && (!ex?.null_diag_root || !ex?.null_diag_token))
        throw new Error('MIDI owning invocation transport unavailable');
      const root = routed ? ex.null_diag_root() : 0n;
      const invocation = routed ? ex.null_diag_token() : 0n;
      if (routed && (!root || !invocation)) throw new Error('MIDI owner is not initialized');
      const handle = midiOpen.call(this, device, callback, user, flags) >>> 0;
      if (handle && routed) {
        const registration = { kind:'midi', handle, generation:++waveRegistrationSerial,
          callback:callback>>>0, instance:user>>>0, type, root, invocation,
          endpointIdentity, slot:workerSlot };
        midiRegistrations.set(handle, registration);
        send({t:'midiRegistered', registration});
      }
      return handle;
    };
  }
  const open = host.wave_out_open, close = host.wave_out_close;
  host.wave_out_open = function(...args) {
    const handle = open.apply(this, args) >>> 0;
    if (handle && (args[3] | 0) === 3 && (args[4] >>> 0)) {
      const registration = { handle, generation: ++waveRegistrationSerial,
        callback: args[4] >>> 0, instance: args[5] >>> 0 };
      waveRegistrations.set(handle, registration);
      send({t:'waveRegistered', registration});
    }
    return handle;
  };
  host.wave_out_close = function(handle, ...rest) {
    const result = close.call(this, handle, ...rest);
    if ((result | 0) === 0) {
      const registration = waveRegistrations.get(handle >>> 0);
      if (registration) {
        waveRegistrations.delete(handle >>> 0);
        send({t:'waveRetired', registration});
      }
    }
    return result;
  };
}
function offerWaveCallback(msg) {
  const reply = status => send({t:'waveCallbackResult',seq:msg.seq,status,token:msg.token});
  const r = msg.registration;
  const midi = r?.kind === 'midi';
  if (!Number.isSafeInteger(msg.token) || msg.token <= 0 || !r ||
      !Number.isSafeInteger(r.generation) || r.generation <= 0 ||
      ![r.handle,r.callback,r.instance,msg.waveHdr].every(x=>Number.isInteger(x)&&x>=0&&x<=0xffffffff) ||
      !r.handle || !r.callback || (!midi && !msg.waveHdr) ||
      (midi && (![1,3].includes(r.type) || ![0x3c7,0x3c8,0x3c9,0x3ca].includes(msg.midiMessage)))) return reply('invalid');
  const signature = [midi?'midi':'wave',r.handle,r.generation,r.callback,r.instance,msg.waveHdr,
    midi?r.type:0,midi?msg.midiMessage:0,midi?r.root:0,midi?r.invocation:0,
    midi?r.endpointIdentity:0,midi?r.slot:0].join(':');
  // A lost acknowledgement may be retried with precisely the same token/body.
  if (msg.token === waveAcceptedToken) return reply(signature === waveAcceptedSignature ? 'accepted' : 'token-conflict');
  if (msg.token < waveAcceptedToken) return reply('stale-token');
  if (msg.cancelled === true) return reply('retired');
  // Main currently has synchronous DLL initialization. Preserve the same guard
  // when an async transaction-capable loader is integrated independently.
  if (typeof dynamicLoadTransaction !== 'undefined' && (dynamicLoadTransaction || dynamicLoadDraining)) return reply('busy');
  if (msg.requestDeadline && Date.now() > msg.requestDeadline) return reply('expired');
  if (waveDeliveryFault) return reply('faulted');
  const live = (midi ? midiRegistrations : waveRegistrations).get(r.handle);
  if (!live || live.generation !== r.generation || live.callback !== r.callback || live.instance !== r.instance) return reply('retired');
  const ex=instance && instance.exports;
  if (!ex || !ex.get_eip() || ex.get_yield_reason()===2) return reply('retired');
  if (midi) {
    if (r.endpointIdentity !== endpointIdentity || r.slot !== workerSlot ||
        live.type !== r.type || live.root !== r.root || live.invocation !== r.invocation)
      return reply('retired');
    // current token validates the process epoch and native thread lease. The
    // opener may have returned from a child invocation; its root must survive.
    try {
      if (ex.null_diag_root() !== live.root || !ex.null_diag_token()) return reply('retired');
    } catch (_) { return reply('retired'); }
  }
  let admitted;
  try {
    admitted = !midi ? ex.fire_wave_out_callback_bound(r.handle,msg.waveHdr,r.callback,r.instance)
      : r.type === 1 ? ex.post_message_q(r.callback,msg.midiMessage,r.handle,msg.waveHdr)
      : ex.fire_midi_out_callback_bound(r.handle,msg.waveHdr,r.callback,r.instance,msg.midiMessage);
  }
  catch(error) {
    // A trap can follow partial EIP/stack mutation. Never offer this owner again.
    waveDeliveryFault=true;
    return reply('faulted');
  }
  if (!admitted) return reply('busy');
  // Commit before sending: a transport failure is ambiguous, never a fresh offer.
  waveAcceptedToken=msg.token; waveAcceptedSignature=signature;
  if (midi && msg.midiMessage === 0x3c8) {
    midiRegistrations.delete(r.handle);
    send({t:'midiRetired',registration:live});
  }
  return reply('accepted');
}

// Snapshot reply text (lib/snapshot/refusals.js, built here without the
// module, which a browser Worker does not load): the only refusal is a
// non-hermetic state; an invariant break is an error the host throws.
const nonHermetic = (key, detail) => `not hermetic (${key}): ${detail}`;
const invariantError = what => `snapshot invariant: Worker ${workerSlot}: ${what}`;
const handleMessage = async (msg) => {
  // Only ordinary slices extend this observation. Commands may run arbitrary
  // exports or restore globals; end coverage before admitting them.
  if (msg.t !== 'slice' && msg.t !== 'heroes3CommittedReturns' && heroes3CommittedReturns) {
    heroes3CommittedReturns.invalidate('intervening-command:' + msg.t);
    heroes3CommittedReturns.stop();
  }
  // Only ordinary slices may continue the observed guest context. Even export
  // reads can invoke arbitrary code; do not silently admit them as pure getters.
  if (msg.t !== 'slice' && msg.t !== 'heroes3WalkObservation')
    heroes3WalkObservation?.stop('intervening-command:' + msg.t);
  if (msg.t === 'waveCallback') {
    if (scopedRetiring || threadSendWaits.fenced()) {
      send({ t: 'waveCallbackResult', seq: msg.seq, status: 'busy', token: msg.token });
      return;
    }
    try { return offerWaveCallback(msg); } catch (error) {
      writerInvalid(3);
      invalidateCallbackObservation('callback delivery error');
      send({t:'waveCallbackResult',seq:msg.seq,status:'error',token:msg.token,error:String(error.message||error)});
      return;
    }
  }
  try {
    if (msg.t === 'heroes3CommittedReturns') {
      if (!Number.isSafeInteger(endpointIdentity) || msg.endpointIdentity !== endpointIdentity ||
          workerSlot !== 0 || scopedRetiring || threadSendFrames.length ||
          threadSendWaits.fenced() || threadSendWaits.rootSend)
        throw new Error('Heroes III committed-return owner unavailable');
      if (msg.action === 'arm' && !heroes3CommittedReturns) {
        if (IS_WEB_WORKER && !self.Heroes3CommittedReturns)
          importScripts(versionedWorkerUrl('heroes3-committed-returns.js'));
        const api = IS_WEB_WORKER ? self.Heroes3CommittedReturns : require('./heroes3-committed-returns');
        heroes3CommittedReturns = api.create({getExports: () => instance?.exports,
          endpoint: endpointIdentity, slot: workerSlot});
      }
      if (!heroes3CommittedReturns) throw new Error('Heroes III committed-return observation is default off');
      let observation;
      if (msg.action === 'arm') observation = heroes3CommittedReturns.arm();
      else if (msg.action === 'stop') observation = heroes3CommittedReturns.stop();
      else if (msg.action === 'status') observation = heroes3CommittedReturns.read();
      else throw new Error('Unknown committed-return observation action');
      send({t:'heroes3CommittedReturnsResult',seq:msg.seq,observation});
      return;
    }
    if (msg.t === 'heroes3WalkObservation') {
      if (!Number.isSafeInteger(endpointIdentity) || msg.endpointIdentity !== endpointIdentity ||
          scopedRetiring || threadSendFrames.length || threadSendWaits.fenced() ||
          !heroes3WalkObservation)
        throw new Error('Heroes III walk observation owner unavailable');
      if (msg.action === 'arm') heroes3WalkObservation.arm(msg.options);
      else if (msg.action === 'stop') heroes3WalkObservation.stop();
      else if (msg.action !== 'status') throw new Error('Unknown Heroes III observation action');
      send({t: 'heroes3WalkObservationResult', seq: msg.seq, ...heroes3WalkObservation.report()});
      return;
    }
    if (msg.t === 'synchronousFlipObservation') {
      const api = IS_WEB_WORKER ? self.RenderWorker : require('./render-worker');
      if (msg.action === 'arm') {
        if (synchronousFlipProducer || msg.endpointIdentity !== endpointIdentity || scopedRetiring ||
            threadSendFrames.length || threadSendWaits.fenced() || !commandWriterHandoff ||
            !msg.owner?.scope || msg.owner.endpointId !== endpointIdentity)
          throw new Error('synchronous Flip observation owner unavailable');
        synchronousFlipProducer = new api.SynchronousFlipProducer({ memory,
          journal: new api.SurfaceVersionJournal(msg.journalBuffer, msg.retainedBuffer),
          getExports: () => instance.exports, getHandoff: () => commandWriterHandoff,
          owner: msg.owner, generation: ++synchronousFlipGeneration, maxRecords: msg.maxRecords });
      } else if (msg.action === 'close') synchronousFlipProducer?.close();
      else if (msg.action !== 'read') throw new Error('unknown synchronous Flip observation action');
      send({ t: 'synchronousFlipObservationResult', seq: msg.seq,
        generation: synchronousFlipProducer?.generation, count: synchronousFlipProducer?.count,
        active: synchronousFlipProducer?.active });
      return;
    }
    if (msg.t === 'nativeUserCausal') {
      if (!nativeUserCausal) throw Error('Native USER causal configuration required at init');
      if (msg.endpointIdentity !== endpointIdentity || scopedRetiring)
        throw Error('Native USER causal owner retired or mismatched');
      if (msg.action === 'arm') {
        if (threadSendFrames.length || threadSendWaits.fenced() || threadSendWaits.rootSend)
          throw Error('Pending guest execution owns the Worker');
        nativeUserCausal.arm(msg.nonce, msg.selector);
        nativeUserCausalExpiry = setTimeout(() => nativeUserCausal?.close(109), 30000);
        nativeUserCausalExpiry.unref?.();
      } else if (msg.action === 'cancel') {
        nativeUserCausal.close(108); clearTimeout(nativeUserCausalExpiry);
      } else throw Error('Unknown native USER causal action');
      send({t:'nativeUserCausalResult',seq:msg.seq,armed:nativeUserCausal.active,
        imports:nativeUserCausal.imports,endpointIdentity});
      return;
    }
    if (msg.t === 'writerObservation') return await writerControl(msg);
    if (msg.t === 'callbackObservation') {
      drainCallbackObservation();
      if (msg.action === 'start') {
        if (callbackObservation && !callbackObservation.closed) throw Error('callback observation already owned');
        if (scopedRetiring || threadSendFrames.length || threadSendWaits.fenced() || threadSendWaits.rootSend)
          throw Error('Pending guest execution owns the Worker');
        const limit = msg.limit ?? 64;
        if (!Number.isInteger(limit) || limit < 1 || limit > 4096) throw Error('callback observation bound');
        if (!instance.exports.callback_feed_arm(1)) throw Error('callback context already active');
        const root = instance.exports.null_diag_root();
        callbackObservation = {session:++callbackObservationSerial, limit, sequence:0, records:[], invalid:null, closed:false,
          endpointIdentity, slot:workerSlot, root:[Number(root & 0xffffffffn),Number(root >> 32n)],
          ...(writerActive() ? {writerSession:{session:writerActive(),owner:Atomics.load(writerView,6)}} : {}),
          scope:'callback context transitions only; writer enrollment and authenticated object lifetime OPEN'};
      } else if (msg.action === 'stop') {
        instance.exports.callback_feed_close();
        if (callbackObservation) callbackObservation.closed = true;
      } else if (msg.action !== 'status') throw Error('unknown callback observation action');
      send({t:'callbackObservationResult',seq:msg.seq,observation:callbackObservation});
      return;
    }
    if (msg.t === 'quake2LoadObservation') {
      send({t:'quake2LoadObservation',seq:msg.seq,
        observation:quake2LoadObservationSnapshot ? quake2LoadObservationSnapshot() : null,
        retiredObservation:quake2RetiredObservation});
      return;
    }
    if (msg.t === 'drakanObserver') {
      if (!drakanBinding) throw Error('verified Drakan module bytes required at Worker init');
      if (msg.action === 'start') {
        if (scopedRetiring || threadSendFrames.length || threadSendWaits.fenced() || threadSendWaits.rootSend)
          throw Error('Pending guest execution owns the Worker');
        await drakanBinding.start(msg);
      } else if (msg.action === 'stop') drakanBinding.cancel('controller stop');
      else if (msg.action !== 'status') throw Error('unknown Drakan observer action');
      send({ t: 'drakanObserverResult', seq: msg.seq, result: drakanBinding.status() });
      return;
    }
    if (msg.t === 'cacheObservation') {
      if (msg.action === 'stop') cacheLoaderBinding?.stop('explicit-stop');
      else if (msg.action !== 'status') throw new Error('Unknown cache observation action');
      send({ t: 'cacheObservationResult', seq: msg.seq, result: cacheLoaderBinding?.snapshot() || null });
      return;
    }
    if (msg.t === 'drawObserver') {
      if (msg.action === 'start') {
        endDrawObservation('replaced-incomplete');
        drawObserver = null;
        if (scopedRetiring || threadSendFrames.length || threadSendWaits.fenced() || threadSendWaits.rootSend)
          throw new Error('Pending guest execution owns the Worker');
        drawObserver = new DrawObserver.OwningDrawObserver(instance.exports, msg.options);
        const expire = () => {
          if (!drawObserver || drawObserver.result) return;
          // Timers may fire just before their fractional monotonic deadline.
          // Re-arm rather than losing expiry while the guest is idle/yielded.
          if (!drawObserver.expire('worker-deadline-timer'))
            drawObserverExpiry = setTimeout(expire, Math.max(1, drawObserver.deadline - performance.now()));
        };
        drawObserverExpiry = setTimeout(expire, Math.max(1, drawObserver.deadline - performance.now()));
      } else if (msg.action === 'stop') endDrawObservation('stopped-incomplete');
      else if (msg.action !== 'status') throw new Error('Unknown Draw observer action');
      send({ t: 'drawObserverResult', seq: msg.seq,
        active: !!drawObserver && !drawObserver.result, result: drawObserver?.result || null });
      return;
    }
    // Other commands can execute or replace guest contexts (DllMain, sends,
    // exported mutators). End this bounded observation before that happens.
    if (!['slice', 'readExports', 'renderLegacyEvent'].includes(msg.t))
      endDrawObservation('intervening-command-incomplete');
    if (!['slice', 'readExports', 'renderLegacyEvent'].includes(msg.t) && drakanBinding?.observer)
      drakanBinding.cancel('intervening command');
    if (msg.t === 'retireScopedLoaders') {
      if (msg.endpointIdentity !== endpointIdentity || !Number.isSafeInteger(endpointIdentity))
        throw new Error('Scoped loader retirement identity mismatch');
      deusexFlagOrigin?.close('retirement');
      scopedRetiring = true;
      nativeUserCausal?.close(110);
      clearTimeout(nativeUserCausalExpiry);
      (IS_WEB_WORKER?self.NeGuestBridge:require('./ne-guest-bridge')).retireNativeFtConnections(workerDllOptions());
      if (comDesktop) await comDesktop.close();
      if (!scopedRetirement) scopedRetirement = { ...threadSendWaits.retireLoaders(),
        ...dllCallbackOwner?.receipt(), endpointIdentity };
      send({ t: 'scopedLoadersRetired', seq: msg.seq, ...scopedRetirement });
      return;
    }
    if (scopedRetiring) throw new Error('Callback endpoint retired');
    // A transaction may roll a parked root back on this same physical
    // endpoint. Adoption executes no guest code and replaces the whole SNAP,
    // including the reservation. Ordinary mutators retain the callback fence.
    const parkedSnapshotRollback = msg.t === 'snapshotAdopt' && msg.replaceParked === true &&
      logicalWriterRegistry && msg.endpointIdentity === endpointIdentity && msg.seq < 0 &&
      writerCpu && [2, 6].includes(Atomics.load(writerView, writerRowIndex + 3));
    if (threadSendWaits.fenced() && !parkedSnapshotRollback && ![
      'reserveThreadSendWait', 'cancelThreadSendWait', 'completeWait',
      'resumeThreadSendMessageWait', 'dispatchThreadSend', 'resumeThreadSendDispatch',
      'abortThreadSendDispatch', 'slice', 'callExport', 'readExports', 'renderLegacyEvent',
      'acknowledgeThreadSendResume', 'scopedThreadSendYield', 'scopedThreadSendLoader',
      'beginProcessSendWait', 'completeProcessSendWait',
      // A save runs no guest code; a parked root wait or frame is its data.
      'snapshotSave',
      'releaseMainMessagePoint',
    ].includes(msg.t)) throw new Error('Callback wait reservation fences command ' + msg.t);
    if (msg.t === 'releaseMainMessagePoint') {
      send({ t: 'mainMessagePointReleased', seq: msg.seq,
        ...threadSendWaits.releaseMainMessagePoint(instance.exports) });
      return;
    }
    if (msg.t === 'renderLegacyEvent') {
      sharedRenderPort?.onmessage?.({data:msg.message});
      if(msg.message?.t==='stats')sharedRenderPort.stats=msg.message.stats;
      return;
    }
    if (msg.t === 'init') {
      startupStage('init-received', msg.endpointIdentity, msg.slot);
      heroes3CommittedReturns?.dispose();
      heroes3CommittedReturns = null;
      heroes3WalkObservation?.dispose();
      heroes3WalkObservation = null;
      nativeUserCausal?.close(110);
      clearTimeout(nativeUserCausalExpiry);
      nativeUserCausal = null;
      if (synchronousFlipProducer) {
        commandWriterHandoff?.epoch.invalidate();
        synchronousFlipProducer.close(); synchronousFlipProducer = null;
      }
      if (quake2LoadObservation) {
        quake2LoadObservation.event('lifecycle','worker reinit/module/memory replacement',true);
        quake2RetiredObservation = quake2LoadObservation.snapshot();
      }
      quake2LoadObservation = null;
      quake2LoadObservationSnapshot = null;
      midiRegistrations.clear();
      cacheLoaderBinding?.stop('worker-instance-replaced');
      cacheLoaderBinding = null;
      endpointIdentity = msg.endpointIdentity;
      terminalTransferDiagnostics = msg.terminalTransferDiagnostics === true;
      terminalTransferEntry = 0;
      typedTiming = msg.typedTiming ? GuestRpc.createTimingRecorder(msg.typedTiming) : null;
      memory = msg.memory;
      // D3DIM is always GPU stream v2: this instance's WAT producer
      // (src/09abg-d3dim-gps.wat) writes the shared ring and kicks it; the
      // page's gpu_stream_kick hands it to its executor. No executor lives
      // here and there is no switch to turn on.
      if (msg.sharedRenderWorker) {
        const publication=msg.renderPublication?new self.RenderWorker.PublicationQueue(msg.renderPublication):null;
        const notify=()=>send({t:'renderPublished',slot:msg.slot|0});
        let encoder=null;
        const ensure=()=>encoder||(encoder=new self.D3DCommandStream.Encoder({
          getCommandWriterHandoff:()=>commandWriterHandoff,
          memory,module:msg.module,sigs:msg.sigs,explicitFence:true,strictReady:true,
          getImageBase:()=>instance.exports.get_image_base()>>>0,
          workerFactory:()=>sharedRenderPort={
            postMessage:message=>{
              if(publication&&message.t==='batch'){
                const data=new Uint32Array([message.index,message.bytes,message.commands,message.seq,message.imageBase]);
                publication.publish(3,msg.slot|0,new Uint8Array(data.buffer),notify);
              }else{
                publication?.fence(notify);
                send({t:'renderLegacy',message});
              }
            },
            terminate:()=>send({t:'renderLegacy',message:{t:'legacy-close'}}),
            onmessage:null,onerror:null,stats:null,
          },
        }));
        // Software-GL records only (0x20005 draw, 0x20006 texture upload,
        // 0x20001 fence); guest-rpc.js routes nothing else here. D3DIM is the
        // WAT producer's GPU stream and its old software records are retired.
        d3dCommands={call:(opcode,wa,length)=>ensure().call(opcode,wa,length),
          publish:()=>encoder?.publish(),
          snapshot:()=>Object.assign({},encoder?.snapshot(),sharedRenderPort?.stats),
          stop:()=>encoder?.stop(),
          // Snapshot: the encoder once opened (none opened: nothing to save).
          snapshotEncoder:()=>encoder, snapshotOpen:()=>ensure()};
      }
      if (IS_WEB_WORKER && !msg.sharedRenderWorker && !d3dCommands && msg.d3dRenderWorker && self.D3DCommandStream) {
        d3dCommands = new self.D3DCommandStream.Encoder({
          getCommandWriterHandoff:()=>commandWriterHandoff,
          memory, module: msg.module, sigs: msg.sigs,
          workerUrl: versionedWorkerUrl('d3d-render-worker.js'),
          getImageBase: () => instance.exports.get_image_base() >>> 0,
        });
      }
      workerSlot = msg.slot || 0;
      let quake2BrowserBinding=null;
      if(IS_WEB_WORKER && msg.quake2LoadObservation === true) {
        if(msg.drakanModuleBytes)throw Error('conflicting owning observation modules');
        importScripts(...['quake2-owning-load-core.js','quake2-browser-load-observer.js'].map(versionedWorkerUrl));
        quake2BrowserBinding=await self.Quake2BrowserLoadObserver.prepare({
          version:SOURCE_VERSION,slot:workerSlot,getExports:()=>instance.exports,
          getMemory:()=>memory.buffer,nativeWrites:msg.quake2NativeWriteObservation === true,
        });
      }
      const built = GuestRpc.createWorkerImports(memory, msg.sigs, rawSend, {
        timing: typedTiming, endpointIdentity, snapshotClock: msg.logicalWriterRegistry === true,
        slot: msg.slot || 0,
        guestToWasm: pointer => instance.exports.guest_to_wasm(pointer >>> 0) >>> 0,
        forwardGuestLogs: msg.forwardGuestLogs === undefined
          ? !!msg.forwardGlLogs : !!msg.forwardGuestLogs,
        getSyncMsgDepth: () => instance && instance.exports.get_sync_msg_depth
          ? instance.exports.get_sync_msg_depth() | 0 : 0,
        d3dCommands,
        synchronousFlipBoundary: (opcode, a, b) => opcode === 0x20008
          ? synchronousFlipProducer?.begin(a, b) || 0 : synchronousFlipProducer?.complete(a, b) || 0,
        invalidateSynchronousFlip: () => { if (synchronousFlipProducer) synchronousFlipProducer.active = false;
          commandWriterHandoff?.epoch.invalidate(); },
        sharedRenderWorker: !!msg.sharedRenderWorker,
        renderPublication: msg.renderPublication,
        getExports: () => instance.exports,
        // Ends the running slice early after a present (guest-rpc
        // check_input). Only a plain slice run() may be cut: the mm-timer
        // pump, the draw observer and the Drakan binding drive run()
        // themselves and own their block accounting.
        endSlice: () => {
          if (plainSliceRun && instance.exports.end_run_slice) instance.exports.end_run_slice();
        },
        constantImports: msg.constantImports || null,
        dxTraceLocal: !!msg.dxTraceLocal,
        waitByName: !!msg.rpcWaitByName,
        quake2LoadObservation: msg.quake2LoadObservation === true,
        quake2NativeWriteObservation: msg.quake2NativeWriteObservation === true,
        quake2OwningObserver: quake2BrowserBinding?.observer,
        onQuake2LoadObservation: (snapshot, observation) => {
          // Pull bounded evidence without a synchronous broker round trip.
          quake2LoadObservationSnapshot = snapshot;
          quake2LoadObservation = observation;
        },
      });
      advanceGuestTime = built.advanceGuestTime;
      if (msg.nativeUserCausal) {
        if (IS_WEB_WORKER) importScripts(versionedWorkerUrl('native-user-causal-observer.js'));
        const Observer = (IS_WEB_WORKER ? self.NativeUserCausalObserver : require('./native-user-causal-observer')).Observer;
        nativeUserCausal = new Observer(msg.nativeUserCausal, () => instance?.exports,
          () => { const pub = GuestRpc.views(memory, 0).pub;
            return {pending: Atomics.load(pub, GuestRpc.SLOT.INPUT_PENDING),
              generation: Atomics.load(pub, GuestRpc.SLOT.GEN)}; }, endpointIdentity);
        nativeUserCausal.wrap(built.imports.host);
      }
      // These three imports belong to this actual instance. Forwarding them
      // through ordinary synchronous RPC would run callbacks on another CPU.
      makeComInterfaces = () => {
        if (!comInterfaces) {
          const { ComInterfaceRuntime, comRuntimeSourcePin } = require('./com-interface-runtime');
          const { ProcessDesktop } = require('./process-desktop');
          comDesktop = new ProcessDesktop(comDesktopClaim ? { claim: comDesktopClaim } : undefined);
          // --entropy-seed: this Worker's COM identities (lib/com-ids.js).
          require('./com-ids').seedFromEntropy(`process ${comDesktop.processId} worker ${workerSlot}`);
          comInterfaces = new ComInterfaceRuntime({ getExports: () => instance.exports,
            getMemory: () => memory.buffer, desktop: comDesktop, isRetired: () => scopedRetiring,
            scheduledActivation: true,
            modulePin: process.env.WINE_COM_MODULE_SHA256, sourcePin: comRuntimeSourcePin(),
            information: (...args) => built.imports.host.com_localserver_information(...args),
            serviceYield: async ({ reason }) => {
              if (reason === 3) { await self.processBoot.handleComDllYield(workerDllOptions()); return true; }
              if (reason === 5 || reason === 18) { await self.processBoot.handleLoadLibraryYield(workerDllOptions()); return true; }
              return false;
            },
          });
        }
        return comInterfaces;
      };
      built.imports.host.com_interface_operation = (operation, frame, tid) => {
        if (IS_WEB_WORKER) return 0;
        return makeComInterfaces().enqueue(operation, frame, tid);
      };
      built.imports.host.com_interface_result = (frame, tid) => comInterfaces ? comInterfaces.result(frame, tid) : 0x80004001;
      namedWaitTransport = built;
      if (msg.heapImportContext)
        self.workerImports.bindNativeHeapImport(built.imports.host, msg.heapImportContext, () => instance.exports);
      const ordinaryEipLog = built.imports.host.log_eip;
      built.imports.host.log_eip = (...args) => {
        deusexFlagOrigin?.capture(args[0]);
        return ordinaryEipLog(...args);
      };
      stats = built.stats;
      flushAsyncCalls = built.flushAsync || null;
      fenceRenderPublications = built.fencePublications;
      // --esp-audit: measure the stdcall epilogue on this thread's own instance.
      // Wrapping the two hooks the dispatch already calls means the brokered
      // versions still run — the audit observes, it does not replace.
      if (msg.espExpect) {
        espAuditInit(msg.espExpect);
        const host = built.imports.host;
        const brokeredLog = host.log;
        const brokeredExit = host.log_api_exit;
        host.log = (ptr, len) => { espAuditEnter(ptr, len); return brokeredLog(ptr, len); };
        host.log_api_exit = (...a) => { espAuditExit(); return brokeredExit(...a); };
      }
      // CLI-only aggregate CPU ledger. Browser clocks retain their own policy.
      const cpuClock = msg.cpuService && !IS_WEB_WORKER
        ? require('./batch-clock').createServiceClock(msg.cpuService.blocksPerSecond,
          msg.cpuService.buffer, msg.cpuService.byteOffset || 0) : null;
      if (cpuClock) {
        built.imports.host.get_ticks = cpuClock.getTicks;
        cpuClock.wrapImports(built.imports.host);
      }
      installWaveRegistrationImports(built.imports.host);
      quake2LoadObservation?.wrapImports(built.imports.host);
      if (msg.heroes3WalkObservation === true) {
        if (IS_WEB_WORKER) importScripts(versionedWorkerUrl('heroes3-walk-observer.js'));
        const observer = IS_WEB_WORKER ? self.Heroes3WalkObserver : require('./heroes3-walk-observer');
        heroes3WalkObservation = observer.create({host: built.imports.host, memory,
          getExports: () => instance.exports, endpoint: endpointIdentity, slot: workerSlot});
      }
      deusexFlagOrigin?.close('instance-replaced');
      let selectedModule = quake2BrowserBinding ? quake2BrowserBinding.module : msg.module;
      drakanBinding?.cancel('instance replaced');
      drakanBinding = null;
      if (msg.drakanModuleBytes) {
        if (IS_WEB_WORKER) importScripts(...['drakan-passive-actor-observer.js', 'drakan-observer-worker.js'].map(versionedWorkerUrl));
        const drakan = IS_WEB_WORKER ? self.DrakanObserverWorker : require('./drakan-observer-worker');
        const verifiedBytes = new Uint8Array(msg.drakanModuleBytes).slice();
        await drakan.verifiedModuleSha256(verifiedBytes);
        // Instantiate precisely the verified bytes; a supplied Module object
        // cannot authenticate a separate byte buffer.
        selectedModule = await WebAssembly.compile(verifiedBytes);
        drakanBinding = new drakan.WorkerBinding({ getExports: () => instance.exports,
          memory, endpoint: endpointIdentity, slot: workerSlot, moduleBytes: verifiedBytes, send });
        built.imports.host.di_keyboard_buffer = drakanBinding.wrapKeyboardBuffer(built.imports.host.di_keyboard_buffer);
      }
      startupStage('instantiate-enter', msg.endpointIdentity, msg.slot);
      perfProbe = msg.perfProbe ? GuestRpc.instrumentGuest(built.imports, msg.perfProbe) : null;
      const result = await WebAssembly.instantiate(selectedModule, built.imports);
      startupStage('instantiate-complete', msg.endpointIdentity, msg.slot);
      instance = result.exports ? result : (result.instance || result);
      if (perfProbe) perfProbe.attach(instance.exports);
      // A finite MsgWaitForMultipleObjects parks by re-entering itself each
      // slice (yield 15) and keeps its deadline in WAT: the page cannot see
      // this instance's message queue, so it cannot resolve a yield-1 park.
      if (instance.exports.set_msgwait_park) instance.exports.set_msgwait_park(2);
      if (cpuClock) instance = cpuClock.wrapInstance(instance);
      if(instance.exports.writer_cpu_register) {
        logicalWriterRegistry = msg.logicalWriterRegistry === true;
        writerView=GuestRpc.writerSessionView(memory);
        const identity=Number.isSafeInteger(endpointIdentity) ? endpointIdentity : 0;
        writerCpu=instance.exports.writer_cpu_register(workerSlot,identity|0);
        writerRowIndex=(instance.exports.writer_cpu_row()-instance.exports.writer_session_base())>>>2;
        // The armed browser's memory owns logical CPU identity. The broker
        // separately authenticates this physical endpoint on its actual
        // transport. Restoring memory never resurrects a transport identity.
        if (logicalWriterRegistry) Atomics.store(writerView, writerRowIndex + 1, writerCpu);
        send({t:'writerRegistered',cpu:writerCpu,row:writerRowIndex,slot:workerSlot,identity:logicalWriterRegistry ? writerCpu : identity|0,
          endpointIdentity,
          transport:IS_WEB_WORKER ? null : require('worker_threads').threadId});
      }
      if (quake2LoadObservation) instance = {
        exports: quake2LoadObservation.wrapExports(instance.exports),
      };
      // Opt in before any loader gets this instance. The facade composes with
      // Draw observation and covers loader initialization as well as slices.
      if (msg.cacheObservation) {
        if (IS_WEB_WORKER) importScripts(...[
          'deusex-startup-cache-observer.js', 'deusex-inline-eviction-observer.js',
          'deusex-softdrv-cache-observer.js', 'deusex-cache-loader-binding.js',
        ].map(versionedWorkerUrl));
        const binding = IS_WEB_WORKER ? self.DeusExCacheLoaderBinding : require('./deusex-cache-loader-binding');
        cacheLoaderBinding = new binding.CacheLoaderBinding(instance.exports, {
          workerSlot, endpointIdentity, limits: msg.cacheObservation.limits,
        });
        instance = { exports: cacheLoaderBinding.exports };
      }
      dllCallbackOwner = self.DllLoader.bindDllCallbackOwner(instance.exports, endpointIdentity,
        { onBlockingYield: waitForDllCriticalSection });
      // This agent may block in a brokered host call (the page or the CLI's
      // main serves every import), which a nested WAT run relies on to fill a
      // lazy ReadFile it cannot yield for (11-seh $seh_fault_sync).
      instance.exports.set_guest_can_block?.(1);
      // Without forwarded guest logs the brokered log/log_api_exit hooks are
      // no-ops (guest-rpc), so skip the per-API name strlen and the two
      // wasm->JS crossings (09b-dispatch $api_log_on). An --esp-audit run still
      // needs them. A thread Worker's inherited set_api_log is applied later
      // and wins.
      if (!(msg.forwardGuestLogs === undefined ? !!msg.forwardGlLogs : !!msg.forwardGuestLogs)
          && !msg.espExpect && !heroes3WalkObservation) instance.exports.set_api_log?.(0);
      if (heroes3WalkObservation) instance.exports.set_api_log?.(1);
      // The GL bridge admits at most two packets; three rotating WAT slots
      // leave one writable while renderer-owned inputs remain immutable.
      // Old modules retain their copied-batch transport.
      if (msg.sharedRenderWorker && msg.d3dimGpu) instance.exports.gl_wat_stream_pool_enable?.(1);
      // Lazy Lock sync (d3dim_lazy_enable) is answered by the WAT producer
      // itself (0x20007 never leaves WAT), but it is still off until a host
      // turns it on. The GPU stream port (82193049e) dropped this call when
      // it retired the JS render owner, so the shared-WebGL default
      // (?no-lazy-sync opts out) silently became eager: GTA2 then read the
      // whole back buffer back at a Lock it never touches, once per frame.
      // A software launch starts eager (test-d3d-renderer-select-web.js).
      if (msg.sharedRenderWorker && msg.d3dimGpu && msg.d3dimLazySync !== false)
        instance.exports.d3dim_lazy_enable?.(1);
      startupStage('ready-send', msg.endpointIdentity, msg.slot);
      send({
        t: 'ready',
        midiCallbacks: ['null_diag_root','null_diag_token','fire_midi_out_callback_bound','post_message_q']
          .every(name => typeof instance.exports[name] === 'function'),
        exports: Object.keys(instance.exports).length,
        imports: built.names.length,
      });
      return;
    }

    if (msg.t === 'slice') {
      if (nativeUserCausal) {
        nativeUserCausal.scope = msg.seq;
        nativeUserCausal.event(101, msg.steps);
      }
      if (typedTiming) typedTiming.scope = msg.seq;
      typedTiming?.record('slice-enter', 'slice', msg.seq, instance.exports.get_eip?.() || 0, msg.steps);
      // A yielded SendMessage callback is resumed by its dispatch protocol.
      // An ordinary slice must not consume its return-to-zero sentinel: the
      // main scheduler would mistake that nested return for process exit.
      if (threadSendFrames.length || threadSendWaits.rootSend) {
        endDrawObservation('pending-guest-execution-incomplete');
        send({ t: 'sliceDone', seq: msg.seq, threadSendPending: true, blocks: 0, ms: 0 });
        return;
      }
      // Only the scheduler's due IOCP/console or qualified CS retry requests
      // this. A nested send can change the live yield after selection; never
      // clear that other wait, and never clear anything on a skipped slice.
      const retryYield = msg.retryYield9 === true ? (instance?.exports.get_yield_reason?.() | 0) : 0;
      const retryYieldChanged = retryYield !== 0 && retryYield !== 9;
      if (retryYield === 9) {
        instance.exports.clear_yield();
      }
      // Process-wide state that lives in per-instance globals has to be pushed in
      // before every slice, not just at spawn. The thunk cursor is the dangerous
      // one: $num_thunks is BOTH the count and the next free index, so an
      // instance running with a stale one hands out a thunk address another
      // instance already used. The guest then calls a thunk whose api id belongs
      // to a different function — which is how a guest ends up at EIP=0xffffffff
      // with no bad pointer anywhere in its own code. The cooperative scheduler
      // does exactly this sync around every slice; carrying it in the slice
      // message costs no extra round trip.
      if (msg.sync && instance && !retryYieldChanged) {
        const ex = instance.exports;
        if (msg.sync.csStealAfter && ex.set_cs_steal_after) {
          ex.set_cs_steal_after(msg.sync.csStealAfter | 0);
        }
        if (!ex.has_shared_dll_registry?.() && msg.sync.dllCount !== undefined && ex.get_dll_count
            && (msg.sync.dllCount | 0) > (ex.get_dll_count() | 0)) {
          if (ex.set_dll_count) ex.set_dll_count(msg.sync.dllCount | 0);
          else if (ex.test_set_dll_count) ex.test_set_dll_count(msg.sync.dllCount | 0);
        }
        if (msg.sync.numThunks !== undefined && ex.sync_thunk_state && ex.get_num_thunks
            && (msg.sync.numThunks >>> 0) > (ex.get_num_thunks() >>> 0)) {
          ex.sync_thunk_state(msg.sync.thunkEnd >>> 0, msg.sync.numThunks >>> 0);
        }
        // Renderer focus changes happen on the browser thread, while slot 0
        // owns the live guest globals and wndprocs. Apply the transition here,
        // before this slice can dequeue a following key. set_focus supplies
        // the real focus messages; set_focus_hwnd preserves the renderer path's
        // established fallback for guest wndprocs that do not update USER's
        // bookkeeping themselves (notably Win16 VB forms).
        // A display beat the page saw while this thread was parked in a
        // vblank wait (yield 13). Carried on the slice so a frame costs one
        // rendezvous instead of three: as two callExports ahead of the
        // slice, DX-Ball's Worker caught ~36 of 60 vblanks a second.
        if (msg.sync.vblank) {
          if (ex.vblank_tick) ex.vblank_tick();
          if (ex.clear_yield) ex.clear_yield();
        }
        if (msg.sync.focusHwnd !== undefined) {
          const focus = msg.sync.focusHwnd | 0;
          if (ex.set_focus) ex.set_focus(focus);
          if (ex.set_focus_hwnd && (!ex.get_focus_hwnd || (ex.get_focus_hwnd() | 0) !== focus)) {
            ex.set_focus_hwnd(focus);
          }
        }
      }

      // Message-wait resume, ported from ThreadManager.checkMainYield's yr===7
      // branch. It belongs here: every call it makes is on the guest instance,
      // which now lives in this thread, so what was a cross-thread problem is
      // three local calls. Clearing the yield without this leaves the guest
      // re-entering the wait forever — the window frame paints, the caption,
      // sysbuttons and scrollbars never do, because the messages that draw them
      // are never delivered.
      if (instance && !retryYieldChanged) resumeMessageWait(instance.exports, false);
      // One uninterrupted guest slice. The page is not blocked by it, but the
      // main thread publishes DirectDraw/GDI only after this reply, so the host
      // uses the duration and retired-block count to tune presentation cadence.
      const t0 = performance.now();
      let trapped = null;
      const ex = instance.exports;
      // Local timed sleep (msg.localSleep = { epoch, maxMs }): a short Sleep
      // does not end this slice. The Worker waits the Sleep out right here and
      // runs on, until the page ends the host step (bumps the step epoch). The
      // page grants one slice per thread per step, so otherwise a Sleep(5)
      // mixer thread wakes once per step — every 17-63ms on a busy page —
      // and a cursor-paced mixer like fmod's writes half the audio it should.
      // Cut short, the rest of the Sleep goes back as sleepLeftMs, and the next
      // slice brings it back as preWaitMs, so the thread does not sit out a
      // whole host step waiting for a page-side deadline.
      const local = !retryYieldChanged && msg.localSleep && ex.get_sleep_yielded ? msg.localSleep : null;
      let blocks = 0;
      let sleepYielded = false;
      let sleepMs = 0;
      let sleepLeftMs = 0;
      let preWaitMs = local ? Math.max(0, +local.preWaitMs || 0) : 0;
      if (preWaitMs > 0) {
        const wakeAt = t0 + preWaitMs;
        if (flushAsyncCalls) flushAsyncCalls();
        nativeUserCausal?.event(111, preWaitMs);
        const causalPreWait = GuestRpc.waitStepEpoch(memory, local.epoch, preWaitMs);
        nativeUserCausal?.event(112, 0);
        if (causalPreWait) {
          sleepLeftMs = Math.max(0, Math.ceil(wakeAt - performance.now()));
        }
        if (!sleepLeftMs) { localSleeps++; if (ex.seal_thunks) ex.seal_thunks(); }
      }
      const mmPump = !!(msg.sync && msg.sync.mmTimer) && !!ex.fire_mm_timer && !!ex.mm_timer_ms_until_due;
      // A different live wait owns this frame now. Report it unchanged to the
      // scheduler, without running guest code or consuming sleep/wait flags.
      while (!sleepLeftMs && !retryYieldChanged) {
        if (comInterfaces) await comInterfaces.drain();
        let ranBlocks = 0;
        try {
          if ((mmPump || drawObserver && !drawObserver.result) && drakanBinding?.observer)
            drakanBinding.cancel('another execution driver');
          if (mmPump) endDrawObservation('timer-callback-incomplete');
          if (mmPump) ranBlocks = runServingMmTimers(ex, msg.steps | 0);
          else if (drawObserver && !drawObserver.result) ranBlocks = drawObserver.run(ex, msg.steps | 0);
          else {
            if (drakanBinding?.observer) drakanBinding.run(ex, msg.steps | 0);
            else {
              plainSliceRun = true;
              try { ex.run(msg.steps | 0); } finally { plainSliceRun = false; }
            }
            ranBlocks = ex.get_last_run_blocks ? ex.get_last_run_blocks() | 0 : 0;
          }
        } catch (err) {
          trapped = String(err && err.message || err);
          if (!mmPump && ex.get_last_run_blocks) ranBlocks = ex.get_last_run_blocks() | 0;
        }
        blocks += ranBlocks;
        if (!trapped && ex.get_yield_reason?.() === 23) await comInterfaces.service();
        // A code the WAT does not define has no sequence on either side of
        // the RPC: report it as this slice's trap instead of a parked guest.
        // (GuestRpc is loaded at Worker start; a vm fixture may stub or omit it.)
        const yieldTable = typeof GuestRpc !== 'undefined' && typeof GuestRpc.yieldReasonName === 'function'
          ? GuestRpc : null;
        if (!trapped && yieldTable && ex.get_yield_reason && (ex.get_yield_reason() >>> 0)
            && !yieldTable.yieldReasonName(ex.get_yield_reason()))
          trapped = yieldTable.yieldReasonError(ex.get_yield_reason(), 'the guest Worker').message;
        // get_sleep_yielded reads AND clears the flag, so it must be read exactly
        // once per run — here, not by a later probe that would find it gone.
        sleepYielded = (!trapped && ex.get_sleep_yielded) ? !!ex.get_sleep_yielded() : false;
        sleepMs = (sleepYielded && ex.get_sleep_timeout) ? ex.get_sleep_timeout() >>> 0 : 0;
        if (local && !trapped && !sleepYielded && ex.get_yield_reason
            && (ex.get_yield_reason() >>> 0) === 7) {
          nativeUserCausal?.event(111, 7);
          const causalMessageWait = waitMessageLocally(ex, local, t0);
          nativeUserCausal?.event(112, 7);
          if (!causalMessageWait) break;
          localMessageWaits++;
          if (ex.seal_thunks) ex.seal_thunks();
          continue;
        }
        if (!local || trapped || !sleepYielded || !sleepMs || sleepMs > (local.maxMs | 0)) break;
        if ((ex.get_yield_reason && ex.get_yield_reason() >>> 0) || !(ex.get_eip && ex.get_eip())) break;
        if (performance.now() - t0 > (local.maxMs | 0)) break;
        const wakeAt = performance.now() + sleepMs;
        if (flushAsyncCalls) flushAsyncCalls();
        nativeUserCausal?.event(111, sleepMs);
        const causalSleepWait = GuestRpc.waitStepEpoch(memory, local.epoch, sleepMs);
        nativeUserCausal?.event(112, 0);
        if (causalSleepWait) {
          sleepLeftMs = Math.max(0, Math.ceil(wakeAt - performance.now()));
          sleepYielded = false;
          sleepMs = 0;
          break;
        }
        localSleeps++;
        // The slice's sync ran once, at its start, and a slice that sleeps
        // through can outlive many host steps. Adopt thunks another instance
        // allocated meanwhile (the cursor is shared; this instance's bound on
        // the zone is not), so a function pointer handed over by another
        // thread still dispatches here.
        if (ex.seal_thunks) ex.seal_thunks();
      }
      if (!trapped && ex.get_yield_reason?.() === 18) {
        // The loader may clear the yield or execute guest callbacks. Fence the
        // observed context before entering it, not just at the final reply.
        heroes3WalkObservation?.stop('cpu-service-or-detach');
        try {await self.processBoot.handleLoadLibraryYield(workerDllOptions());}
        catch(error) {trapped=String(error?.message||error);}
      }
      if(trapped) {
        try {(IS_WEB_WORKER?self.NeGuestBridge:require('./ne-guest-bridge')).retireNativeFtConnections(workerDllOptions());}
        catch(error) {trapped+='; native FT cleanup: '+String(error?.message||error);}
      }
      const sliceYield = ex.get_yield_reason ? ex.get_yield_reason() >>> 0 : 0;
      const sliceEip = ex.get_eip ? ex.get_eip() >>> 0 : 0;
      if (trapped || sliceYield === 18 || sliceYield === 2 || !sliceEip)
        heroes3WalkObservation?.stop(trapped ? 'cpu-trapped' : 'cpu-service-or-detach');
      if (trapped || sliceYield === 18 || sliceYield === 2 || !sliceEip)
        invalidateCallbackObservation(trapped ? 'CPU trapped' : 'CPU service/detach boundary');
      if (trapped || sliceYield || !sliceEip) writerInvalid(3);
      // A trap in a worker used to report its EIP and nothing else, which is the
      // least useful register in the case that actually happens: EIP=0xffffffff
      // means the guest jumped through a bad pointer, and the question is always
      // where it jumped FROM. Collected only on a trap, so the normal path pays
      // nothing. A slice that ends at EIP 0 without ExitThread (a return into
      // the zero the thread was started with, or a call through NULL) carries
      // them too: that is the only clue to where the thread went.
      let regs = null;
      if (trapped || (!sliceEip && sliceYield !== 2)) {
        const g = (name) => (ex[name] ? ex[name]() >>> 0 : 0);
        regs = {
          prevEip: g('get_dbg_prev_eip'), prev2Eip: g('get_dbg_prev2_eip'),
          esp: g('get_esp'), eax: g('get_eax'),
          ebx: g('get_ebx'), ecx: g('get_ecx'), edx: g('get_edx'),
          esi: g('get_esi'), edi: g('get_edi'), ebp: g('get_ebp'),
        };
      }
      const threadReturned = !trapped && sliceYield === 0 && !sliceEip
        && ex.get_thread_returned?.() === 1;
      // One scalar envelope at the actual terminal reply, before detach can
      // run guest code. No log stream, stack reads or extra clock sampling.
      let terminalTransfer;
      if (terminalTransferDiagnostics && !trapped && !sliceEip && sliceYield === 0) {
        const f = i => (ex.terminal_transfer_field?.(i) || 0) >>> 0;
        const site = f(0);
        terminalTransfer = {version:1, kind:site >= 2 && site <= 4 ? 'RET' : site === 5 ? 'JMP' : site === 6 ? 'CALL' : 'other',
          site, sourceEip:site ? f(1) || null : null, target:0, preEsp:site ? f(3) : null, postEsp:ex.get_esp() >>> 0,
          ownerTid:ex.get_current_thread_id() >>> 0, incarnation:endpointIdentity, entry:terminalTransferEntry};
      }
      const returnedDWORD = threadReturned ? ex.get_eax() >>> 0 : null;
      // Natural return and ExitThread both notify on the owning Worker before
      // its instance is torn down. Traps and host-side TerminateThread do not
      // execute arbitrary guest cleanup, matching the Windows distinction.
      if (!retryYieldChanged && !trapped && (sliceYield === 2 || threadReturned)) {
        await notifyGuestThreadDetach(ex);
        // The exit reply permits the scheduler to retire this owner. Admit
        // its final packets first, including draws issued by DLL detach.
        // This fences publication, not GPU completion; endpoint retirement
        // already waits for accepted rendering work.
        d3dCommands?.publish?.();
        fenceRenderPublications?.();
      }
      // Guest execution and detach callbacks have returned. This read is fully
      // synchronous on this instance; no host timestamp is guest event time.
      heroes3CommittedReturns?.read();
      if (trapped) {
        heroes3CommittedReturns?.invalidate('cpu-trapped');
        heroes3CommittedReturns?.stop();
      } else if (sliceYield === 2 || !sliceEip) heroes3CommittedReturns?.stop('thread-returned');
      send({
        t: 'sliceDone',
        waveCallbackActive:!!(ex.is_mm_timer_callback_active && ex.is_mm_timer_callback_active()),
        seq: msg.seq,
        ms: performance.now() - t0,
        blocks,
        localSleeps,
        localMessageWaits,
        eip: sliceEip,
        yield: sliceYield,
        threadReturned,
        returnedDWORD,
        ...(terminalTransfer ? {terminalTransfer} : {}),
        esp: ex.get_esp ? ex.get_esp() >>> 0 : 0,
        // Focus is a per-instance global. The browser-side instance is idle in
        // guest-main Worker mode, so keyboard routing needs this value carried
        // with the slice result it already receives.
        focusHwnd: ex.get_focus_hwnd ? ex.get_focus_hwnd() >>> 0 : 0,
        // Wait parameters, so the scheduler on the main thread can resolve a
        // wait without a second round trip per parked slice.
        namedWaitSequence: namedWaitTransport?.getNamedWaitSequence() || 0,
        waitHandle: ex.get_wait_handle ? ex.get_wait_handle() >>> 0 : 0,
        waitHandlesPtr: ex.get_wait_handles_ptr ? ex.get_wait_handles_ptr() >>> 0 : 0,
        waitAll: ex.get_wait_all ? !!ex.get_wait_all() : false,
        waitTimeout: ex.get_wait_timeout ? ex.get_wait_timeout() >>> 0 : 0xFFFFFFFF,
        waitStackBytes: ex.get_wait_stack_bytes ? ex.get_wait_stack_bytes() | 0 : 12,
        waitMsgMask: ex.get_wait_msg_mask ? ex.get_wait_msg_mask() >>> 0 : 0,
        sendTargetTid: ex.get_send_target_tid ? ex.get_send_target_tid() | 0 : 0,
        sendHwnd: ex.get_send_hwnd ? ex.get_send_hwnd() | 0 : 0,
        sendMsg: ex.get_send_msg ? ex.get_send_msg() | 0 : 0,
        sendWparam: ex.get_send_wparam ? ex.get_send_wparam() | 0 : 0,
        sendLparam: ex.get_send_lparam ? ex.get_send_lparam() | 0 : 0,
        sendPostKind: ex.get_send_post_kind ? ex.get_send_post_kind() | 0 : 0,
        sendWin16Identity: ex.get_send_win16_identity ? [0, 1, 2, 3].map(i => ex.get_send_win16_identity(i)) : null,
        serviceRunEndMs: ex.get_service_run_end_ms ? ex.get_service_run_end_ms() : undefined,
        sleepYielded,
        sleepMs,
        sleepLeftMs,
        // Until this thread's soonest WM_TIMER, -1 for none. A main thread
        // parked in GetMessage has nothing else that can wake it except input
        // (which wakes the host step directly), so the host parks on this
        // instead of re-polling the queue every step.
        vblankDeadline: ex.get_vblank_deadline_ms ? ex.get_vblank_deadline_ms() >>> 0 : 0,
        timerDue: ex.next_timer_due_ms ? ex.next_timer_due_ms() | 0 : -1,
        serviceReplyMs: ex.get_service_run_end_ms && ex.get_tick_count ? ex.get_tick_count() >>> 0 : undefined,
        spinDeadline: ex.get_spin_deadline_ms ? ex.get_spin_deadline_ms() >>> 0 : 0,
        // A clock spin park (yield 14): ms until the tick the guest is
        // spinning for, read here because both clocks live in this instance.
        spinOwedMs: sliceYield === 14 && ex.get_spin_deadline_ms && ex.get_tick_count
          ? ((ex.get_spin_deadline_ms() >>> 0) - (ex.get_tick_count() >>> 0)) | 0 : 0,
        // The same for a vblank park (yield 13: WaitForVerticalBlank, or a
        // Flip/Lock/Blt held by a pending vsync'd flip).
        vblankOwedMs: sliceYield === 13 && ex.get_vblank_deadline_ms && ex.get_tick_count
          ? ((ex.get_vblank_deadline_ms() >>> 0) - (ex.get_tick_count() >>> 0)) | 0 : 0,
        // Critical-section contention, so the scheduler can report it without a
        // round trip into this thread.
        csWaits: ex.get_cs_waits ? ex.get_cs_waits() >>> 0 : 0,
        csSteals: ex.get_cs_steals ? ex.get_cs_steals() >>> 0 : 0,
        // Every CS counter is a per-instance global, so the main thread's copy
        // reads 0 for whatever a worker did — and a Leave from a thread that did
        // not own the section is the one number that separates "the guest's own
        // lock order deadlocked" from "we lost a release and the section is now
        // owned by a thread that is not in it".
        csBadLeaves: ex.get_cs_bad_leaves ? ex.get_cs_bad_leaves() >>> 0 : 0,
        csBarges: ex.get_cs_barges ? ex.get_cs_barges() >>> 0 : 0,
        // The micro-op tier's counters are per instance too (installs, kills,
        // enters, blocks run inside programs), so a worker's are only visible
        // if it says them. Null while the tier is off.
        uop: ex.get_uop && ex.get_uop() && ex.uop_stats
          ? [2, 3, 4, 5].map(k => ex.uop_stats(k) >>> 0) : null,
        espAudit: espAuditReport(),
        csBadLeaveAddr: ex.get_cs_bad_leave_addr ? ex.get_cs_bad_leave_addr() >>> 0 : 0,
        csBadLeaveOwner: ex.get_cs_bad_leave_owner ? ex.get_cs_bad_leave_owner() >>> 0 : 0,
        // Which section, held by whom. A blocked thread is not a diagnosis; a
        // blocked thread naming its section and its holder is one.
        csWaitAddr: ex.get_cs_wait_addr ? ex.get_cs_wait_addr() >>> 0 : 0,
        csWaitOwner: ex.get_cs_wait_owner ? ex.get_cs_wait_owner() >>> 0 : 0,
        csParkEip: ex.get_cs_park_eip ? ex.get_cs_park_eip() >>> 0 : 0,
        thunkEnd: ex.get_thunk_end ? ex.get_thunk_end() >>> 0 : 0,
        numThunks: ex.get_num_thunks ? ex.get_num_thunks() >>> 0 : 0,
        trapped, regs,
        rpc: stats ? { sync: stats.sync, async: stats.async, local: stats.local, waitMs: stats.waitMs,
          gps: stats.gps ? { ...stats.gps } : null, byName: stats.byName || null } : null,
        d3d: d3dCommands ? d3dCommands.snapshot() : null,
      });
      return;
    }

    // Main-thread code occasionally needs to call an export on the guest
    // instance (renderer-input does this in three places). It cannot block on a
    // worker, so those are one-way: the call happens, the result comes back in
    // a message, and callers that need an answer have to be restructured to
    // publish it instead. Enumerated rather than general on purpose.

    // ---- snapshot (lib/snapshot, docs/snapshot.md S8) -----------------------
    // This Worker's SNAP: every mutable global of its instance (the module is
    // the snapshot session's gexport twin, so each is an exported Global) and
    // the worker-local JS state a parked guest thread carries. Live resources
    // this Worker owns that a SNAP does not carry are a refusal, named.
    if (msg.t === 'snapshotSave') {
      // Open cross-thread send frames are data (the host's driver records
      // say how each continues): the interrupted registers, the message, the
      // frame token and the wait reservations. A callback DLL load (lookup,
      // DllMain, publication) is settled: the host does not park its drive
      // loop until the load is published (_sendCallbackBusy), and a Worker
      // DLL lookup runs inside a command the host settle waits for; these
      // are the safety net for the settle bound.
      // After the host's settle these are invariants: reply an error the
      // host throws (fail fast), never a refusal.
      const broken = threadSendFrames.some(f => f.loaders?.length || f.loaderFault)
        ? invariantError('a callback DLL load inside a cross-thread send is still running after settle')
        : comInterfaces && comInterfaces.snapshotState().reason ? invariantError(comInterfaces.snapshotState().reason)
        : pendingDllLookups.size || scopedRetiring ? invariantError('a DLL lookup or retirement is still in flight after settle')
        : null;
      if (broken) { send({ t: 'snapshotSaved', seq: msg.seq, reason: null, error: broken }); return; }
      // The only refusals: non-hermetic state (nonHermetic, below).
      // A process-send root wait (threadSendWaits.rootSend) is data: the
      // host's send poll is parked between two asks of its send table; the
      // token rides in sendWaits and beginRootSend re-finds it on re-entry.
      // A COM runtime is data (ComInterfaceRuntime.snapshotState): on the
      // shared process desktop the namespace owner saves the authority side
      // and adopt reclaims this Worker's desktop session; on a private
      // desktop the SNAP carries that desktop's namespace (comSnapshot). A
      // parked activation is a record; no service runs between slices. A
      // render-Worker command stream, a synchronous Flip observation and a
      // callback observation are data (below). The refusals: diagnostic
      // sessions a controller arms on wall time -- a draw observer and the
      // native user-causal observer expire on a wall-clock deadline, a writer
      // session admits under one (and its shared view is the controller's).
      const busy = deusexFlagOrigin && (!deusexFlagOrigin.snapshot().closed || deusexFlagOrigin.snapshot().pendingStop) ? nonHermetic('wall-clock-observer', 'an XFlag trace is armed (wall-clock deadline)')
        : drawObserver ? nonHermetic('wall-clock-observer', 'a draw observer is armed (wall-clock deadline)')
        : nativeUserCausal ? nonHermetic('wall-clock-observer', 'a native user-causal observer is armed (wall-clock deadline)')
        : writerActive() ? nonHermetic('wall-clock-observer', 'a writer observation session is enrolled (wall-clock admission deadline)')
        : null;
      if (busy || msg.probe) { send({ t: 'snapshotSaved', seq: msg.seq, reason: busy }); return; }
      // A render-Worker command stream is data once drained: the producer's
      // slots and counters plus the render Worker's own globals (the
      // Encoder's snapshot API; either shape: the shared render Worker's
      // explicit-fence port, or a Worker of its own). No time bound: a
      // hermetic batch always replays.
      const encoderNow = d3dCommands ? (d3dCommands.snapshotEncoder ? d3dCommands.snapshotEncoder() : d3dCommands) : null;
      let d3dState = null;
      if (encoderNow) {
        await encoderNow.snapshotSettle();
        d3dState = { producer: encoderNow.snapshotState(), worker: await encoderNow.snapshotWorker() };
      }
      // A synchronous Flip observation is its producer's counters, leases and
      // journal bytes (SynchronousFlipProducer.snapshotState).
      const flipState = synchronousFlipProducer ? synchronousFlipProducer.snapshotState() : null;
      const ex = instance.exports, globals = {};
      for (const name of Object.keys(ex)) {
        if (!name.startsWith('__wrg')) continue;
        const v = ex[name].value;
        globals[name] = typeof v === 'bigint' ? { b: v.toString() } : Object.is(v, -0) ? { z: 1 }
          : Number.isNaN(v) ? { n: 1 } : v;
      }
      if (!Object.keys(globals).length) { send({ t: 'snapshotSaved', seq: msg.seq, reason: null, error: invariantError('the module is not the snapshot gexport twin') }); return; }
      // xlat: this instance's translation policy (07d xlat_policy_get), for
      // the VERIFY report only (outside the SNAP: adopt never reads it).
      send({ t: 'snapshotSaved', seq: msg.seq, reason: null,
        xlat: typeof ex.xlat_policy_get === 'function'
          ? Array.from({ length: ex.xlat_policy_count() }, (_, k) => ex.xlat_policy_get(k)) : null,
        snap: {
        globals,
        js: { rpc: namedWaitTransport?.snapshotState?.() || null, terminalTransferEntry, terminalTransferDiagnostics, guestThreadDlls, guestThreadDetached, mmQuantumBlocks, localSleeps, localMessageWaits,
          lastThreadSendFrameToken, waveRegistrationSerial,
          sendFrames: threadSendFrames.map(f => ({ ...f })),
          sendWaits: { epoch: threadSendWaits.epoch, resumes: [...threadSendWaits.resumes],
            rootSend: threadSendWaits.rootSend ? { ...threadSendWaits.rootSend } : null },
          // Live waveOut/MIDI callback registrations, as descriptions: adopt
          // re-creates them under the new endpoint and re-announces them to
          // the main-side link. The accepted-offer token keeps the main
          // link's next token fresh (its _waveToken rides in the descriptor).
          waves: [...waveRegistrations.values()].map(r => ({ ...r })),
          // (endpoint identity and slot are this Worker's; adopt supplies them)
          midis: [...midiRegistrations.values()].map(({ endpointIdentity: _e, slot: _s, ...r }) =>
            ({ ...r, root: String(r.root), invocation: String(r.invocation) })),
          waveAcceptedToken, waveAcceptedSignature, waveDeliveryFault,
          // A callback observation (its CPU feed is instance state, restored
          // with the globals) re-arms on adopt; this Worker's own endpoint is
          // written as 'self' in it and in its records.
          callbackObservation: callbackObservation ? endpointOut(callbackObservation) : null,
          callbackObservationSerial,
          d3d: d3dState, flip: flipState, flipGeneration: synchronousFlipGeneration,
          com: comInterfaces ? comSnapshot() : null },
      } });
      return;
    }
    // A retranslating load (docs/snapshot.md "Translation-only flags"): this
    // run's µop policy for a guest thread, i.e. what a spawn under this run
    // would give it: the module's boot values plus the setter calls a spawn
    // inherits (worker-imports INHERITED_WASM_GLOBALS, the same table
    // initGuestThread applies). Asked of a fresh Worker before the main
    // thread restores memory, so whatever a setter writes to shared memory is
    // overwritten by the restore, and its globals by the adopt that follows.
    if (msg.t === 'xlatProbe') {
      const ex = instance.exports;
      if (typeof ex.xlat_policy_get !== 'function') throw new Error('snapshot: this build has no xlat_policy_get');
      workerImports.applyInheritedWasmGlobals(ex, msg.wasmGlobals);
      send({ t: 'xlatProbed', seq: msg.seq,
        policy: Array.from({ length: ex.xlat_policy_count() }, (_, k) => ex.xlat_policy_get(k)) });
      return;
    }
    // Become the saved thread: a fresh instance takes the SNAP's globals (the
    // shared memory was restored by the main thread before this message).
    if (msg.t === 'snapshotAdopt') {
      if (msg.endpointIdentity !== endpointIdentity)
        throw new Error('snapshot adopt: physical endpoint identity mismatch');
      const ex = instance.exports, { globals, js } = msg.snap;
      for (const name of Object.keys(ex)) if (name.startsWith('__wrg') && !(name in globals))
        throw new Error(`snapshot adopt: global ${name} missing from the SNAP`);
      for (const [name, v] of Object.entries(globals)) {
        const g = ex[name];
        if (!g) throw new Error(`snapshot adopt: no global ${name} here`);
        g.value = v && typeof v === 'object' ? (v.b !== undefined ? BigInt(v.b) : v.z ? -0 : NaN) : v;
      }
      // The globals describe a logical CPU, while custody belongs to this
      // freshly constructed physical Worker. Rebind its restored row to this
      // endpoint; never resurrect the snapshot's transport identity. The init
      // heap mailbox already closes over this instance and this WorkerLink.
      if (ex.writer_cpu_id) {
        writerCpu = ex.writer_cpu_id();
        writerRowIndex = (ex.writer_cpu_row() - ex.writer_session_base()) / 4;
        const row = writerRowIndex;
        if (!writerCpu || !Number.isInteger(row) || row < W.ROW || row >= W.RECORD ||
            (row - W.ROW) % W.ROW_WORDS || Atomics.load(writerView, row) !== writerCpu ||
            Atomics.load(writerView, row + 4) !== workerSlot ||
            ![2, 6].includes(Atomics.load(writerView, row + 3)))
          throw new Error('snapshot adopt: invalid restored CPU row');
        if (logicalWriterRegistry) {
          if (Atomics.load(writerView, row + 1) !== writerCpu)
            throw new Error('snapshot adopt: logical CPU identity mismatch');
        } else Atomics.store(writerView, row + 1, endpointIdentity);
        send({ t: 'writerRegistered', cpu: writerCpu, row, slot: workerSlot,
          identity: logicalWriterRegistry ? writerCpu : endpointIdentity, endpointIdentity,
          transport: IS_WEB_WORKER ? null : require('worker_threads').threadId });
      }
      // Retranslating load: this run's policy (xlatProbe) back over the
      // saved one, then drop every translation this instance holds, exactly
      // as the session does for the main instance.
      if (msg.xlat) {
        if (msg.xlat.length !== ex.xlat_policy_count())
          throw new Error(`snapshot adopt: ${msg.xlat.length} policy values, this build has ${ex.xlat_policy_count()}`);
        msg.xlat.forEach((v, k) => ex.xlat_policy_set(k, v));
        ex.xlat_reset();
      }
      namedWaitTransport?.snapshotAdopt?.(js.rpc);
      terminalTransferEntry = js.terminalTransferEntry >>> 0;
      // Restored diagnostic globals must not retain an old endpoint owner.
      // A SNAP saved with terminal diagnostics off holds no owner: its
      // 13-exports $nt_* globals are the boot zeros a fresh spawn without
      // them keeps (configure here wrote $nt_entry = the start address, so a
      // load differed from a fresh boot in part `workers`). Older SNAPs do
      // not say, and keep the unconditional configure.
      if (ex.configure_terminal_transfer && (terminalTransferDiagnostics || js.terminalTransferDiagnostics !== false))
        ex.configure_terminal_transfer(terminalTransferDiagnostics ? endpointIdentity : 0, terminalTransferEntry);
      guestThreadDlls = js.guestThreadDlls; guestThreadDetached = js.guestThreadDetached;
      mmQuantumBlocks = js.mmQuantumBlocks; mmRateBlocks = mmRateMs = 0; localSleeps = js.localSleeps; localMessageWaits = js.localMessageWaits;
      lastThreadSendFrameToken = js.lastThreadSendFrameToken; waveRegistrationSerial = js.waveRegistrationSerial;
      threadSendFrames.length = 0;
      for (const frame of js.sendFrames || []) threadSendFrames.push(frame);
      threadSendWaits.epoch = js.sendWaits ? js.sendWaits.epoch : 0;
      threadSendWaits.resumes = new Map(js.sendWaits ? js.sendWaits.resumes : []);
      threadSendWaits.rootSend = js.sendWaits && js.sendWaits.rootSend ? { ...js.sendWaits.rootSend } : null;
      waveRegistrations.clear(); midiRegistrations.clear();
      waveAcceptedToken = js.waveAcceptedToken || 0; waveAcceptedSignature = js.waveAcceptedSignature || ''; waveDeliveryFault = !!js.waveDeliveryFault;
      for (const r of js.waves || []) {
        waveRegistrations.set(r.handle, r);
        send({ t: 'waveRegistered', registration: r });
      }
      for (const saved of js.midis || []) {
        // The owner's invocation root and token are instance globals (just
        // restored); the endpoint is this Worker's.
        const r = { ...saved, root: BigInt(saved.root), invocation: BigInt(saved.invocation), endpointIdentity, slot: workerSlot };
        midiRegistrations.set(r.handle, r);
        send({ t: 'midiRegistered', registration: r });
      }
      callbackObservation = js.callbackObservation ? endpointIn(js.callbackObservation) : null;
      if (js.d3d) {
        if (!d3dCommands) throw new Error('snapshot adopt: saved with a render-Worker command stream; this Worker has none');
        const enc = d3dCommands.snapshotOpen ? d3dCommands.snapshotOpen() : d3dCommands;
        await enc.snapshotAdopt(js.d3d.producer, js.d3d.worker);
      }
      synchronousFlipGeneration = js.flipGeneration || synchronousFlipGeneration;
      if (js.flip) {
        const api = IS_WEB_WORKER ? self.RenderWorker : require('./render-worker');
        synchronousFlipProducer = api.SynchronousFlipProducer.fromSnapshot(js.flip, { memory,
          getExports: () => instance.exports, getHandoff: () => commandWriterHandoff });
      }
      if (js.com) {
        if (comInterfaces) throw new Error('snapshot adopt: COM runtime already live');
        // Reclaim the saved desktop session (restored socket-less by the
        // namespace owner), so the restored authority owner is this one.
        // On a private desktop, restore that desktop's namespace into the
        // fresh authority first: it then holds this owner and its rows.
        if (js.com.desktopSerial && process.env.WINE_PROCESS_DESKTOP) comDesktopClaim = js.com.desktopSerial;
        try {
          const runtime = makeComInterfaces();
          if (js.com.namespace) comDesktop.call({ op: 'snapshot-restore-all', state: js.com.namespace });
          if (js.com.ids) require('./com-ids').restore(js.com.ids);
          const saved = { ...js.com }; delete saved.namespace; delete saved.ids; delete saved.desktopSerial;
          runtime.restoreState(js.com.owner && (process.env.WINE_PROCESS_DESKTOP || js.com.namespace) ? saved : { api: js.com.api });
        } finally { comDesktopClaim = 0; }
      }
      callbackObservationSerial = js.callbackObservationSerial || 0;
      send({ t: 'snapshotAdopted', seq: msg.seq });
      return;
    }

    // ---- guest threads (phase 2) -------------------------------------------

    // Become guest thread `tid`. This is spawnPending's body, minus everything
    // that can be computed on the main thread: the stack, the TIB and the TLS
    // block are allocated over there out of the shared heap, and only the calls
    // that touch THIS instance happen here. They have to: set_esp, set_eip and
    // guest_write32 write per-instance state, and writing them into the idle
    // main-thread instance is the mistake that made set_winver silently do
    // nothing in phase 1.
    if (msg.t === 'initGuestThread') {
      const ex = instance.exports;
      ex.init_thread(msg.tid | 0, msg.imageBase | 0, msg.codeStart | 0, msg.codeEnd | 0,
        msg.thunkBase | 0, msg.thunkEnd | 0, msg.numThunks | 0);
      if (!ex.has_shared_dll_registry?.() && msg.dllCount) {
        if (ex.set_dll_count) ex.set_dll_count(msg.dllCount | 0);
        else if (ex.test_set_dll_count) ex.test_set_dll_count(msg.dllCount | 0);
      }
      // The room address is a property of the process, not of one thread — a
      // worker that opens a socket without it sends frames from address 0.
      if (msg.vlanIp && ex.set_vlan_local_ip) ex.set_vlan_local_ip(msg.vlanIp | 0);
      if (msg.vlanNagleMs && ex.set_vlan_nagle_ms) ex.set_vlan_nagle_ms(msg.vlanNagleMs | 0);
      // The process ANSI code page, for the same reason: a thread instance
      // left at the CP1252 default mangles the process's DBCS text.
      if (msg.ansiCodePage && ex.set_ansi_code_page) ex.set_ansi_code_page(msg.ansiCodePage | 0);
      // The stack, TIB and TLS block are allocated HERE rather than on the main
      // thread, even though the heap cursor is shared. In worker mode the
      // main-thread instance never loaded the PE, so its $image_base is 0 — and
      // g2w is image-base relative, so every address it computed would be wrong.
      // This instance has just been told the real one by init_thread.
      // The thread manager sizes this (_threadStackReserve); 1MB is Windows'
      // default reserve if it ever did not.
      const stackSize = (msg.stackSize | 0) || 0x100000;
      // Above the main thread's stack, as Win9x's VirtualAlloc'd thread stacks
      // are: see guest_stack_alloc in 13-exports.wat.
      const stackMapped = ex.guest_stack_alloc ? ex.guest_stack_alloc(stackSize) >>> 0 : 0;
      const stackBase = (stackMapped || ex.guest_alloc(stackSize)) >>> 0;
      const stackTop = (stackBase + stackSize) >>> 0;
      // Allocation ownership must survive a TLS/setup/attach failure and its
      // missing threadReady reply. The host retains this lease until exit.
      send({ t: 'threadStackAllocated', endpointIdentity, stackMapped, stackBase, stackTop });
      // Stacks normally fit in the direct image-relative window, but a process
      // that has nearly filled that low heap legitimately receives a sparse
      // high guest address. Resolve it through the WAT's complete mapper so
      // zero-filling worker 3+ does not index beyond the WASM buffer.
      const g2w = ga => GuestWorkerMemUtils.guestToWasm(
        ga, ex, memory, msg.imageBase >>> 0);
      // Windows zero-fills new stack pages, and code that reads an uninitialised
      // local behaves differently if we do not.
      // A commit can be split across backing extents, so zero page by page.
      for (let off = 0; off < stackSize;) {
        const ga = (stackBase + off) >>> 0;
        const len = Math.min(0x1000 - (ga & 0xFFF), stackSize - off);
        const wa = g2w(ga);
        new Uint8Array(memory.buffer, wa, len).fill(0);
        off += len;
      }
      ex.guest_write32(stackTop - 4, msg.param | 0);   // the thread parameter
      ex.guest_write32(stackTop - 8, 0);               // host-owned return slot
      ex.arm_thread_return?.(stackTop - 8);
      terminalTransferEntry = msg.startAddr >>> 0;
      if (terminalTransferDiagnostics) {
        if (!Number.isInteger(endpointIdentity) || endpointIdentity <= 0 || endpointIdentity > 0xffffffff)
          throw new Error('terminal transfer incarnation exhausted');
        ex.configure_terminal_transfer?.(endpointIdentity, terminalTransferEntry);
      }
      ex.set_esp(stackTop - 8);
      ex.set_eip(msg.startAddr | 0);
      if (ex.set_hwnd_base) ex.set_hwnd_base(msg.hwndBase | 0);
      // Real Win32 gives each thread its own TIB and TLS values while sharing
      // TLS indexes across the process.
      const tib = ex.guest_alloc(0x30) >>> 0;
      const tlsSlots = ex.ensure_tls_slots() >>> 0;
      if (!tlsSlots) throw new Error('Unable to allocate thread TLS vector');
      ex.guest_write32(tib, 0xFFFFFFFF);        // SEH head = -1
      ex.guest_write32(tib + 4, stackTop);      // stack top
      ex.guest_write32(tib + 8, stackBase);     // stack bottom
      ex.guest_write32(tib + 0x18, tib);        // self pointer
      ex.guest_write32(tib + 0x2c, tlsSlots);   // ThreadLocalStoragePointer
      if (ex.set_fs_base) ex.set_fs_base(tib);
      if (msg.tlsNextIndex !== undefined && ex.set_tls_next_index) {
        ex.set_tls_next_index(msg.tlsNextIndex | 0);
      }
      if (ex.thread_clone_exe_tls && !ex.thread_clone_exe_tls(msg.exeTlsRecipe || 0))
        throw new Error('Unable to clone main EXE thread TLS');
      // Runtime/debug/decoder configuration is process state stored in
      // instance-local globals. Consume the exact same ordered setter table as
      // ThreadManager's cooperative spawn path; no backend-specific subset.
      const inheritedWasmCalls = workerImports.inheritedWasmCalls(msg.wasmGlobals);
      workerImports.applyInheritedWasmGlobals(ex, msg.wasmGlobals);
      // The browser's real-Worker backend owns this instance, so loader thread
      // notifications must run here after TIB/TLS setup and before the guest's
      // start routine. Consult shared WAT loader state at call time: a DLL may
      // have disabled notifications from its DLL_PROCESS_ATTACH entry point.
      const L = self.DllLoader || {};
      guestThreadDlls = (msg.loadedDlls || [])
        .filter(dll => dll && dll.dllMain)
        .map(dll => ({ loadAddr: dll.loadAddr | 0, dllMain: dll.dllMain | 0 }));
      guestThreadDetached = false;
      if (!L.notifyDllThreadAsync) throw new Error('DLL notification driver is unavailable');
      await L.notifyDllThreadAsync({ ...workerDllOptions(), onLoadLibraryYield: async () => {
        await self.processBoot.handleLoadLibraryYield(workerDllOptions()); return true;
      } }, 2, guestThreadDlls);
      send({
        t: 'threadReady', seq: msg.seq,
        eip: ex.get_eip ? ex.get_eip() >>> 0 : 0,
        esp: ex.get_esp ? ex.get_esp() >>> 0 : 0,
        stackBase, stackTop, stackMapped, tib, tlsSlots,
        inheritedWasmSetters: inheritedWasmCalls.map(call => call.setter),
      });
      return;
    }

    // A wait this instance parked on has been satisfied. The scheduler on the
    // main thread decides that (it owns the sync table's bookkeeping); the
    // resume itself is three writes to per-instance state plus a return-address
    // recovery that reads linear memory, so it belongs here.
    if (msg.t === 'reserveThreadSendWait' || msg.t === 'cancelThreadSendWait') {
      const result = msg.t === 'reserveThreadSendWait'
        ? threadSendWaits.reserve(msg.waitToken) : threadSendWaits.cancel(msg.waitToken);
      send({ t: 'threadSendWaitReservation', seq: msg.seq, ...result });
      return;
    }
    if (msg.t === 'completeWait') {
      if (msg.namedWaitSequence || namedWaitTransport?.getNamedWaitSequence()) {
        if (threadSendFrames.length || !namedWaitTransport?.consumeNamedWait(msg.namedWaitSequence)) {
          send({ t: 'waitCompleted', seq: msg.seq, ownershipMismatch: true });
          return;
        }
      }
      const apply = kind => {
      if (kind !== 1) throw new Error('Wrong callback wait kind');
      const ex = instance.exports;
      let retAddr = ex.guest_read32(ex.get_esp()) >>> 0;
      const stackRet = retAddr;
      const codeStart = ex.get_code_start ? (ex.get_code_start() >>> 0) : 0;
      const codeEnd = ex.get_code_end ? (ex.get_code_end() >>> 0) : 0;
      // The saved return address is usually just at [ESP]. When it is not — the
      // yield unwound through a thunk — recover it by finding the call
      // instruction that got us here, which is what the cooperative backend's
      // _readWaitReturnAddress does.
      if (codeStart && codeEnd && (retAddr < codeStart || retAddr >= codeEnd) && ex.get_dbg_prev_eip) {
        const prev = ex.get_dbg_prev_eip() >>> 0;
        const imageBase = ex.get_image_base ? (ex.get_image_base() >>> 0) : 0;
        if (prev >= codeStart && prev < codeEnd && imageBase) {
          const mem8 = new Uint8Array(memory.buffer);
          const start = GuestWorkerMemUtils.guestToWasm(
            prev, ex, memory, imageBase);
          for (let off = 0; off < 16 && start + off + 5 < mem8.length; off++) {
            if (mem8[start + off] === 0xFF && mem8[start + off + 1] === 0x15) {
              retAddr = (prev + off + 6) >>> 0; break;
            }
            if (mem8[start + off] === 0xE8) { retAddr = (prev + off + 5) >>> 0; break; }
          }
        }
      }
      ex.clear_yield();
      ex.set_eax(msg.result | 0);
      ex.set_esp(ex.get_esp() + (msg.waitStackBytes | 0));
      ex.set_eip(retAddr);
      // `rewrote` says the heuristic above replaced what was on the stack. That
      // guess is judged against the EXE's code section alone, so a return
      // address into a DLL — which is where every one of Winamp's threads
      // returns to — fails the test through no fault of its own. Reported so
      // that a wrong guess is visible at the moment it is made rather than
      // thousands of instructions later, when the thread returns into nothing.
      return {
        eip: retAddr >>> 0,
        rewrote: retAddr !== stackRet ? { from: stackRet >>> 0, to: retAddr >>> 0 } : null,
      };
      };
      const result = threadSendFrames.length
        ? threadSendWaits.complete(msg.waitToken, [msg.result, msg.waitStackBytes], apply, 1)
        : msg.waitToken ? { ownershipMismatch: true } : apply(1);
      send({ t: 'waitCompleted', seq: msg.seq, ...result });
      return;
    }

    if (msg.t === 'beginProcessSendWait' || msg.t === 'completeProcessSendWait') {
      const result = msg.t === 'beginProcessSendWait'
        ? threadSendWaits.beginRootSend(instance.exports)
        : threadSendWaits.completeRootSend(msg.waitToken, msg.result, instance.exports);
      send({ t: 'processSendWait', seq: msg.seq, ...result });
      return;
    }
    if (msg.t === 'completeThreadSend') {
      if (threadSendFrames.length || threadSendWaits.rootSend) throw new Error('Unowned send completion');
      const ex = instance.exports;
      ex.complete_thread_send(msg.result | 0);
      send({ t: 'threadSendCompleted', seq: msg.seq, result: msg.result | 0 });
      return;
    }

    if (msg.t === 'dispatchThreadSend') {
      const ex = instance.exports;
      // Independent process schedulers cannot safely read the receiver's yield
      // and dispatch in a second command: a normal slice can run between them.
      // Admit these requests inside the receiving Worker, before saving or
      // changing any guest state. The caller retains the request on deferral
      // and retries after the receiver reaches a USER message point.
      if (msg.requireMessagePoint) {
        const y = ex.get_yield_reason() | 0;
        // The scheduler must first capture this ordinary outgoing request.
        // A callback can overwrite its send-argument globals before that.
        if (y === 10 && !threadSendFrames.length && !threadSendWaits.rootSend) {
          send({ t: 'threadSendDispatch', seq: msg.seq, deferred: true });
          return;
        }
        if ((threadSendFrames.length || threadSendWaits.rootSend) && !threadSendWaits.admission(msg.admission, y)) {
          send({ t: 'threadSendDispatch', seq: msg.seq, deferred: true });
          return;
        }
        if (y === 2 || !ex.get_eip()) {
          send({ t: 'threadSendDispatch', seq: msg.seq, unavailable: true });
          return;
        }
        if (y !== 7 && y !== 10 && y !== 15 && y !== 17) {
          ex.set_incoming_send_pending(1);
          send({ t: 'threadSendDispatch', seq: msg.seq, deferred: true });
          return;
        }
      }
      // Tokens are per WorkerLink lifetime, monotonic even across deferrals.
      // Reject duplicates before changing any interpreter state.
      if (!Number.isSafeInteger(msg.frameToken) || msg.frameToken <= lastThreadSendFrameToken) {
        send({ t: 'threadSendDispatch', seq: msg.seq, ownershipMismatch: true });
        return;
      }
      lastThreadSendFrameToken = msg.frameToken;
      const frame = snapshotThreadSend(ex);
      const sendArgs = threadSendArgs(msg);
      threadSendFrames.push({ snapshot: frame, send: sendArgs, frameToken: msg.frameToken });
      if (sendArgs.postKind === 1 && (!sendArgs.wparam || !sendArgs.lparam)) {
        const result = finishThreadSend(ex, 0);
        send({ t: 'threadSendDispatch', seq: msg.seq, frameToken: msg.frameToken, done: true, result });
        return;
      }
      const asyncDispatch = ex.thread_send_begin(
        msg.hwnd | 0, msg.msg | 0, msg.wparam | 0, msg.lparam | 0, ...(msg.win16Identity || [0, 0, 0, 0])) | 0;
      if (!asyncDispatch) {
        const result = finishThreadSend(ex, ex.get_eax ? ex.get_eax() | 0 : 0);
        send({ t: 'threadSendDispatch', seq: msg.seq, frameToken: msg.frameToken, done: true, result });
      } else {
        send(Object.assign({ t: 'threadSendDispatch', seq: msg.seq, frameToken: msg.frameToken }, driveThreadSend(ex)));
      }
      return;
    }

    if (msg.t === 'resumeThreadSendDispatch') {
      const receipt = threadSendWaits.resumeReceipt(msg.frameToken, msg.waitEpoch);
      if (receipt) {
        send({ t: 'threadSendDispatch', seq: msg.seq, ...receipt });
        return;
      }
      if (!ownsThreadSendFrame(msg.frameToken)) {
        const waiting = threadSendFrames.some(f => f.frameToken === msg.frameToken && (f.wait || f.sendWait || f.scope));
        send({ t: 'threadSendDispatch', seq: msg.seq, ownershipMismatch: true, waitPending: waiting });
        return;
      }
      if (!threadSendWaits.beforeResume(msg.frameToken, msg.waitEpoch)) {
        send({ t: 'threadSendDispatch', seq: msg.seq, waitPending: true });
        return;
      }
      const ex = instance.exports;
      if (msg.lastError !== undefined) ex.set_last_error(msg.lastError | 0);
      if (msg.nestedResult !== undefined) ex.complete_thread_send(msg.nestedResult | 0);
      else if (ex.get_yield_reason && (ex.get_yield_reason() | 0) === 9) ex.clear_yield();
      const result = { frameToken: msg.frameToken, ...driveThreadSend(ex) };
      threadSendWaits.saveResume(msg.frameToken, msg.waitEpoch, result);
      send({ t: 'threadSendDispatch', seq: msg.seq, ...result });
      return;
    }
    if (msg.t === 'acknowledgeThreadSendResume') {
      send({ t: 'threadSendResumeAcknowledged', seq: msg.seq,
        ...threadSendWaits.acknowledgeResume(msg.frameToken, msg.waitEpoch) });
      return;
    }

    if (msg.t === 'resumeThreadSendMessageWait') {
      const apply = kind => {
        if (kind !== 7) throw new Error('Wrong callback wait kind');
        return { resumed: resumeMessageWait(instance.exports, !!msg.hostInput) };
      };
      let result;
      if (threadSendFrames.length) {
        result = threadSendWaits.reserve(msg.waitToken, 7);
        if (result.reserved) result = threadSendWaits.complete(msg.waitToken, ['message'], apply, 7);
      } else result = msg.waitToken ? { ownershipMismatch: true } : apply(7);
      send({ t: 'threadSendMessageWaitResumed', seq: msg.seq, ...result });
      return;
    }

    if (msg.t === 'abortThreadSendDispatch') {
      if (!ownsThreadSendFrame(msg.frameToken)) {
        send({ t: 'threadSendDispatchAborted', seq: msg.seq, aborted: false, ownershipMismatch: true });
        return;
      }
      if (!threadSendWaits.canAbort(msg.frameToken)) {
        send({ t: 'threadSendDispatchAborted', seq: msg.seq, aborted: false, waitPending: true });
        return;
      }
      const aborted = abortThreadSend(instance.exports, msg.restore !== false);
      send({ t: 'threadSendDispatchAborted', seq: msg.seq, aborted });
      return;
    }

    // Thunk allocation is per-instance bookkeeping over a shared thunk zone, so
    // a thread that allocated thunks has to tell the others where the zone now
    // ends or they hand out the same addresses.
    if (msg.t === 'syncThunks') {
      const ex = instance.exports;
      if (ex.sync_thunk_state) ex.sync_thunk_state(msg.thunkEnd >>> 0, msg.numThunks >>> 0);
      send({
        t: 'thunksSynced', seq: msg.seq,
        thunkEnd: ex.get_thunk_end ? ex.get_thunk_end() >>> 0 : 0,
        numThunks: ex.get_num_thunks ? ex.get_num_thunks() >>> 0 : 0,
      });
      return;
    }

    if (msg.t === 'loadDlls') {
      // Mapping and guest entry remain owned here. Host resource bookkeeping
      // must acknowledge completion before any initializer can use it.
      const loader = self.DllLoader;
      if (!loader || !loader.loadDllsAsync) throw new Error('async DLL loader did not load in the worker');
      const loaderOpts = Object.assign({}, msg.opts || {}, { advanceGuestTime,
        onBlockingYield: waitForDllCriticalSection,
        onLoadLibraryYield: async () => {
          await self.processBoot.handleLoadLibraryYield(workerDllOptions()); return true;
        },
      });
      if (msg.opts?.resourceId !== undefined) {
        if (!Number.isSafeInteger(msg.opts.resourceId) || msg.opts.resourceId <= 0)
          throw new Error('invalid DLL resource request identity');
        loaderOpts.registerDllResources = (_configs, rows) => registerStartupResources(msg.opts.resourceId, rows);
      }
      const results = await loader.loadDllsAsync(
        instance.exports, memory.buffer, msg.exeBytes, msg.configs,
        message => rawSend({ t: 'dllLoaderLog', message }), loaderOpts);
      send({
        t: 'dllsLoaded', seq: msg.seq,
        // Preserve the loader's module identity and entry point. The CLI
        // needs these for thread notifications and address attribution; an
        // address-only reply silently drops every DLL from setLoadedDlls.
        // Copy only durable data, not transaction-local temporary references.
        results: (results || []).map(r => ({ name: r.name, loadAddr: r.loadAddr,
          dllMain: r.dllMain, origBase: r.origBase, index: r.index, generation: r.generation })),
      });
      return;
    }

    if (msg.t === 'loadWin16Dlls') {
      // Unlike PE DLL loading, the NE loader mutates per-instance selector and
      // module globals as well as shared memory. Run the existing synchronous
      // loader beside the instance and return only its diagnostics/results.
      const loader = self.DllLoader;
      if (!loader || !loader.loadWin16Dlls) {
        throw new Error('Win16 DLL loader did not load in the worker');
      }
      const files = new Map(msg.files || []);
      const lines = [];
      const loaded = loader.loadWin16Dlls(
        instance.exports, memory, msg.exeBytes, '',
        (_dir, name) => files.get(name) || null,
        line => lines.push(String(line)), msg.extraNames || []);
      send({ t: 'win16DllsLoaded', seq: msg.seq, loaded: loaded || [], lines });
      return;
    }

    if (msg.t === 'serviceDllYield') {
      const result = await self.processBoot.handleLoadLibraryYield(workerDllOptions());
      if ((instance.exports.get_yield_reason() >>> 0) === 2) await notifyGuestThreadDetach(instance.exports);
      send({ t: 'dllYieldComplete', seq: msg.seq, loadAddr: result && result.loadAddr || 0,
        terminal: (instance.exports.get_yield_reason() >>> 0) === 2 });
      return;
    }

    if (msg.t === 'loadLibrary' || msg.t === 'comLoadDll') {
      const supplied = new Map((msg.deps || []).map(dep => [String(dep.fileName).toLowerCase(), dep.bytes]));
      supplied.set(String(msg.fileName || '').toLowerCase(), msg.bytes || null);
      const options = workerDllOptions(), mapped = [];
      options.exeBytes = msg.exeBytes;
      options.findDll = (name, fullName) => supplied.has(name.toLowerCase())
        ? supplied.get(name.toLowerCase()) : findDllForWorker(name, fullName);
      const publish = options.onLoaded;
      options.onLoaded = record => { mapped.push(record); publish(record); };
      const result = msg.t === 'comLoadDll'
        ? await self.processBoot.handleComDllYield(options)
        : await self.processBoot.handleLoadLibraryYield(options);
      if ((instance.exports.get_yield_reason() >>> 0) === 2) await notifyGuestThreadDetach(instance.exports);
      send({ t: msg.t === 'comLoadDll' ? 'comDllLoaded' : 'libLoaded', seq: msg.seq,
        loadAddr: result && result.loadAddr || 0,
        terminal: (instance.exports.get_yield_reason() >>> 0) === 2,
        deps: mapped.filter(row => row.result !== result).map(row => ({ fileName: row.fileName,
          loadAddr: row.result.loadAddr, generation: row.result.generation })),
      });
      return;
    }

    if (msg.t === 'scopedThreadSendLoader') {
      if (msg.endpointIdentity !== endpointIdentity || !Number.isSafeInteger(endpointIdentity))
        throw new Error('Scoped loader endpoint identity mismatch');
      send({ t: 'scopedThreadSendLoaderResult', seq: msg.seq,
        ...threadSendWaits.loader(msg.token, instance.exports, memory.buffer, self.processBoot, msg.request, advanceGuestTime) });
      return;
    }
    if (msg.t === 'scopedThreadSendYield') {
      send({ t: 'scopedThreadSendYieldResult', seq: msg.seq,
        ...threadSendWaits.scopedYield(msg.token, instance.exports, msg.finish) });
      return;
    }

    // Explicit setup command; synchronous copy boundaries never send RPCs.
    if (msg.t === 'closeQuake2Writer') {
      if (workerSlot !== 0 || msg.endpointIdentity !== endpointIdentity) throw Error('owning writer endpoint');
      const e = instance.exports, owned = (e.native_store_get(2) >>> 0) === msg.generation;
      if (owned) e.native_store_arm(0, 0, 0, 0, 0);
      send({t:'quake2WriterClosed', seq:msg.seq, owned});
      return;
    }
    if (msg.t === 'armQuake2Writer') {
      if (workerSlot !== 0 || msg.endpointIdentity !== endpointIdentity) throw Error('owning writer endpoint');
      const e = instance.exports;
      if (e.native_store_get(0)) throw Error('native store observer already owned');
      const pointer = e.native_store_share(workerSlot);
      e.native_store_arm(0xa9ce98, 0xa9ce98 + 240, 0xa9cf8c, 0xa9cf8c + 3840, msg.limit | 0);
      send({ t:'quake2WriterArmed', seq:msg.seq, pointer, generation:e.native_store_get(2) >>> 0, endpointIdentity });
      return;
    }

    if (msg.t === 'callExport') {
      if (msg.name === 'observeDeusExFlagOrigin') {
        // Diagnostic setters keep the existing callback reservation fence.
        threadSendWaits.checkExport('set_trace_eip_range');
        const [action,binding] = msg.args || [];
        if (workerSlot !== 0 || scopedRetiring || threadSendFrames.length || threadSendWaits.rootSend)
          throw Error('owning main flag trace required');
        if (action === 'arm' || action === 'arm-cleanup') {
          if (deusexFlagOrigin) throw Error('flag trace is single-use per endpoint');
          if (IS_WEB_WORKER) importScripts(versionedWorkerUrl('deusex-flag-origin.js'));
          const trace = IS_WEB_WORKER ? self.DeusExFlagOrigin : require('./deusex-flag-origin');
          deusexFlagOrigin = trace[action === 'arm' ? 'create' : 'createCleanup'](instance.exports,binding,{slot:workerSlot,endpointIdentity,
            current:()=>instance.exports,retired:()=>scopedRetiring,
            canSettle:()=>!threadSendFrames.length&&!threadSendWaits.fenced()&&!threadSendWaits.rootSend});
        } else if (action === 'close') deusexFlagOrigin?.close('owning-close');
        else if (action !== 'status') throw Error('unknown flag trace action');
        deusexFlagOrigin?.expire();
        send({t:'exportResult',seq:msg.seq,name:msg.name,value:deusexFlagOrigin?.snapshot() || null});
        return;
      }
      if (msg.name === 'readDisciplesCompletionSnapshot') {
        threadSendWaits.checkExport(msg.name);
        if (IS_WEB_WORKER) importScripts(versionedWorkerUrl('disciples-completion.js'));
        const read = IS_WEB_WORKER ? self.readDisciplesCompletionSnapshot
          : require('./disciples-completion.js').readDisciplesCompletionSnapshot;
        const value = read(instance.exports);
        send({ t: 'exportResult', seq: msg.seq, name: msg.name, value });
        return;
      }
      threadSendWaits.checkExport(msg.name);
      const fn = instance && instance.exports[msg.name];
      if (typeof fn !== 'function') {
        send({ t: 'exportResult', seq: msg.seq, name: msg.name, missing: true });
        return;
      }
      const value = fn(...(msg.args || []));
      send({ t: 'exportResult', seq: msg.seq, name: msg.name, value: typeof value === 'number' ? value : null });
      return;
    }

    if (msg.t === 'readExports') {
      const out = {};
      for (const name of msg.names || []) {
        threadSendWaits.checkExport(name);
        const fn = instance && instance.exports[name];
        out[name] = typeof fn === 'function' ? (fn() >>> 0) : null;
      }
      // The parent uses these values to validate a parked physical CPU.
      // Publish only after executeCommand releases its lock and busy bit.
      settledExportsReply = { t: 'exportsRead', seq: msg.seq, values: out };
      return;
    }
  } catch (err) {
    writerInvalid(3);
    drakanBinding?.cancel('worker command error');
    invalidateCallbackObservation('worker command error');
    const details = workerErrorDetails(err);
    if (err?.callbackReservation) details.commandContext = {
      endpointIdentity, slot: workerSlot, seq: msg.seq, command: msg.t,
      exportName: err.callbackReservation.exportName, retiring: scopedRetiring,
    };
    send({ t: 'error', seq: msg.seq, stage: msg.t, message: String(err && err.message || err), details });
  }
};

let commandQueue = Promise.resolve();
let settledExportsReply = null;
async function executeCommand(msg) {
  // Already in the owning queue. Expiry never races an awaited command, and
  // the helper defers its setter while a callback reservation owns this CPU.
  deusexFlagOrigin?.expire();
  const v=writerView;
  if(v && writerCpu)Atomics.or(v,writerRow()+3,4);
  let locked=false;
  try {
    if(msg.t==='writerObservation')return await handleMessage(msg);
    if(writerActive() && !Atomics.load(writerView,2)) {
      await writerLock();locked=true;
      if(!Atomics.load(writerView,11)||Atomics.load(writerView,writerRow()+2)!==writerActive()||
          Atomics.load(writerView,writerRow()+5)!==Atomics.load(writerView,6)||
          (Atomics.load(writerView,writerRow()+3)&~4)!==2)writerInvalid(1);
      const safe=msg.t==='callbackObservation'||msg.t==='waveCallback'||
        msg.t==='slice' && msg.steps===1 && !msg.localSleep && !msg.localMessageWait && !msg.sync ||
        msg.t==='readExports' && (msg.names||[]).every(n=>callbackReadExports.has(n)) ||
        msg.t==='callExport' && (callbackReadExports.has(msg.name)||
          ['guest_write32','native_store_get','writer_cpu_id','writer_session_base',
            'fire_wave_out_callback_bound','fire_midi_out_callback_bound','fire_mm_timer'].includes(msg.name));
      if(!safe)writerInvalid(3);
      if(Atomics.load(writerView,2)) {
        invalidateCallbackObservation('writer session invalid');
        Atomics.store(writerView,3,0);locked=false;
      }
    } else if(writerActive())invalidateCallbackObservation('writer session invalid');
    else if(writerEnrollment)writerLeave();
    return await executeLocalCommand(msg);
  } catch(error) {
    writerInvalid(3);invalidateCallbackObservation('writer command error');throw error;
  } finally {
    deusexFlagOrigin?.expire();
    drainCallbackObservation();
    if(locked)Atomics.store(writerView,3,0);
    // init publishes its registration inside the command, after entry.
    if(writerView && writerCpu)Atomics.and(writerView,writerRow()+3,~4);
    if (settledExportsReply) {
      const reply = settledExportsReply; settledExportsReply = null;
      send(reply);
    }
  }
}
function executeLocalCommand(msg) {
  if (!callbackObservation || callbackObservation.closed) {
    if (!msg.commandWriterHandoff) return handleMessage(msg);
    return executeObservedCommand(msg);
  }
  return executeCallbackObservedCommand(msg);
}
async function executeCallbackObservedCommand(msg) {
  if (callbackObservation && !callbackObservation.closed && msg.t !== 'callbackObservation') {
    // Explicit execution boundaries, never wrappers on every host import.
    // (snapshotSave/snapshotAdopt run no guest code: the save carries the
    // observation, the adopt installs it.)
    const safe = ['slice','waveCallback','snapshotSave','snapshotAdopt'].includes(msg.t) ||
      msg.t === 'readExports' && (msg.names || []).every(n=>callbackReadExports.has(n)) ||
      msg.t === 'callExport' && (callbackReadExports.has(msg.name) ||
        msg.name === 'guest_write32' && writerActive() && !Atomics.load(writerView,2) ||
        ['fire_wave_out_callback_bound','fire_midi_out_callback_bound','fire_mm_timer'].includes(msg.name));
    if (!safe) invalidateCallbackObservation('unsupported command: ' + msg.t + ':' + (msg.name || ''));
  }
  try {
    if (!msg.commandWriterHandoff) return await handleMessage(msg);
    return await executeObservedCommand(msg);
  } finally {
    drainCallbackObservation();
  }
}
async function executeObservedCommand(msg) {
  if (commandWriterHandoff) throw new Error('overlapping guest command handoff');
  try {
    if (msg.commandWriterHandoff) commandWriterHandoff = new CommandWriterHandoff(
      msg.commandWriterHandoff, endpointIdentity, msg.seq);
    return await handleMessage(msg);
  } finally {
    commandWriterHandoff = null;
  }
}
function receiveMessage(msg) {
  if (msg.t === 'retireScopedLoaders') {
    if (msg.endpointIdentity !== endpointIdentity || !Number.isSafeInteger(endpointIdentity)) {
      send({ t: 'error', seq: msg.seq, stage: msg.t, message: 'Scoped loader retirement identity mismatch' });
      return;
    }
    // This control message must bypass the command queue: that queue can be
    // awaiting a notification's nested lookup or critical-section owner.
    writerInvalid(4);
    invalidateCallbackObservation('writer detached');
    deusexFlagOrigin?.invalidate('retirement');
    scopedRetiring = true;
    // Retirement bypasses the queue. Do not touch exports here: an awaited
    // command still owns them. Its queued retirement command performs stop.
    heroes3CommittedReturns?.invalidate('worker-retired');
    heroes3WalkObservation?.dispose();
    drakanBinding?.cancel('worker retired');
    endDrawObservation('teardown-incomplete');
    dllCallbackOwner?.cancel();
    for (const [, pending] of pendingDllLookups) {
      clearTimeout(pending.timer);
      pending.reject(new Error('DLL callback endpoint retired'));
    }
    pendingDllLookups.clear();
    // Join actual nested service/generator unwinds before the existing scoped
    // loader registry is retired and before sending an endpoint receipt.
    return commandQueue.then(() => executeCommand(msg));
  }
  if (msg.t === 'dllLookupResult' || msg.t === 'dllResourcesResult') {
    if (scopedRetiring || msg.endpointIdentity !== endpointIdentity) return;
    const pending = pendingDllLookups.get(msg.lookup);
    if (!pending || pending.reply !== msg.t) return;
    pendingDllLookups.delete(msg.lookup);
    clearTimeout(pending.timer);
    if (msg.error) pending.reject(new Error(msg.error));
    else pending.resolve(msg.bytes || null);
    return;
  }
  commandQueue = commandQueue.then(() => executeCommand(msg));
  commandQueue = commandQueue.catch(error => send({ t: 'error', stage: msg.t,
    seq: msg.seq, message: String(error && error.message || error) }));
  return commandQueue;
}
if (IS_WEB_WORKER) self.onmessage = event => receiveMessage((event && event.data) || {});
else parentPort.on('message', msg => receiveMessage(msg || {}));
