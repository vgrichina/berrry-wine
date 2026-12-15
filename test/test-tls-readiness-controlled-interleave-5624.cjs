'use strict';
// Authored guest compatibility test. The public code-write trace callback is
// synchronous inside gs32, after INC's gl32/compute and before its real store.
// Only the test's actor barriers use Atomics; the readiness value is guest x86.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
const fixture = require('./helpers/startup-dll-tls-5548.cjs');
const { createHostImports } = require('../lib/host-imports');
const snapshot = require('../lib/snapshot/wasm-state');
const hash = b => require('node:crypto').createHash('sha256').update(b).digest('hex');
function imports(memory) {
  const ctx = { getMemory: () => memory.buffer, resourceJson: {menus:{},dialogs:{},strings:{},bitmaps:{}} };
  const i = createHostImports(ctx); i.host.memory = memory; i.host.log_i32 = value => hook(value);
  return { i, ctx };
}
function producer(spec) {
  if (spec.readiness) return {pc:spec.readiness.producer,operand:spec.readiness.slots[0],hex:'c7430c01000000',slots:spec.readiness.slots,gate:spec.gate};
  const op = Buffer.alloc(6); op.set([0xff, 5]); op.writeUInt32LE(spec.started, 2);
  const at = spec.bytes.indexOf(op); assert(at >= 512); assert.equal(spec.bytes.indexOf(op, at + 1), -1);
  return { pc: 0x401000 + at - 512, operand: spec.started, hex: op.toString('hex') };
}
async function actor() {
  const { module, memory, barrier, id, metadata, spec, globals, savedGlobals } = workerData;
  const { i, ctx } = imports(memory), instance = await WebAssembly.instantiate(module, i), e = instance.exports;
  ctx.exports = e;
  snapshot.restoreGlobals([e], globals, savedGlobals);
  e.init_thread(id + 1, ...metadata); assert.equal(e.get_current_thread_id(), id + 2);
  // Decode a harmless test-only self-branch in unused row0. This marks the
  // counter's existing page through ordinary guest execution, not bitmap edits.
  e.set_eip(spec.rows); e.run(1);
  if(spec.slots) e.set_ebx(spec.slots[id]-12);
  const operand=spec.slots ? spec.slots[id] : spec.operand;
  const length=spec.slots ? 7 : 6;
  e.set_eip(spec.pc); e.set_code_write_trace(2);
  const ctl = new Int32Array(barrier); let packet = [], before;
  hook = value => {
    const v = value >>> 0;
    if (!packet.length && ![0xcac0de01,0xcac0de02,0xcac0de03].includes(v)) return;
    packet.push(v);
    const n = packet[0] === 0xcac0de03 ? 4 : 5;
    if (packet.length !== n) return;
    const trace = packet; packet = [];
    if (trace[0] === 0xcac0de02 || trace[1] !== operand) return;
    assert.equal(before, undefined, 'exactly one producer write');
    before = { id, tid:e.get_current_thread_id(), pc:e.get_eip(), operand:trace[1], width:trace[2], old:e.guest_read32(operand), trace,
      bytes:Buffer.from(memory.buffer,e.guest_to_wasm(spec.pc),length).toString('hex') };
    parentPort.postMessage({type:'read-before-write', ...before});
    const wait = Atomics.wait(ctl,id,0,10000);
    assert(['ok','not-equal'].includes(wait),'finite explicit actor release');
    assert.equal(Atomics.load(ctl,id),1);
  };
  // The host import trampoline was installed before instantiation.
  e.run(1);
  assert(before, 'public pre-store trace boundary reached');
  assert.equal(e.get_eip(),spec.pc+length+13,'producer and first gate-test block returned');
  parentPort.postMessage({type:'completed',id,tid:e.get_current_thread_id(),counter:e.guest_read32(operand),pc:e.get_eip()});
  parentPort.on('message', message => { if(message === 'close') parentPort.close(); });
}
let hook = () => {};
// A stable imported trampoline lets the test arm only after warmup.
// See actor construction below for the same trampoline on the real import.
async function main() {
  assert.equal(process.versions.node.split('.')[0], '24');
  if(process.env.EVIDENCE_DIR)fs.mkdirSync(process.env.EVIDENCE_DIR,{recursive:true});
  const spec = fixture({modules:2,exeTls:true}), p = producer(spec);
  const bytes = fs.readFileSync(process.env.QUERY_WASM || 'build/wine-assembly.wasm');
  const twin = snapshot.prepareModuleBytes(bytes), globals = snapshot.mutableGlobals(twin);
  const module = await WebAssembly.compile(twin), memory = new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
  const {i,ctx} = imports(memory), instance = await WebAssembly.instantiate(module,i), e = instance.exports; ctx.exports=e;
  new Uint8Array(memory.buffer,e.get_staging(),spec.bytes.length).set(spec.bytes); require('../lib/process-boot').checkLoadPeEntry(e.load_pe(spec.bytes.length));
  // Row0 is unused by 5548 (public TIDs are 1..16); this authored setup only
  // enables the public trace. Original producer bytes/operand stay identical.
  e.guest_write32(spec.rows,0x0000feeb);
  const savedGlobals = snapshot.saveGlobals([e],globals);
  const metadata=[e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva()];
  const barrier = new SharedArrayBuffer(8), ctl = new Int32Array(barrier), events=[], workers=[], joins=[];
  const waiters=[];
  const waitFor = predicate => new Promise((resolve,reject) => {
    const timer=setTimeout(()=>reject(Error('bounded actor event deadline')),12000);
    const check=()=>{if(predicate()){clearTimeout(timer);resolve();return true;}return false;};
    if(!check())waiters.push(check);
  });
  try {
    for(let id=0;id<2;id++) {
      const w=new Worker(__filename,{workerData:{module,memory,barrier,id,metadata,globals,savedGlobals,spec:{rows:spec.rows,...p}}});workers.push(w);
      joins.push(new Promise((resolve,reject)=>{w.once('error',reject);w.once('exit',code=>{events.push({type:'exit',id,code});resolve(code);});}));
      w.on('message',event=>{events.push(event);for(let n=waiters.length-1;n>=0;n--)if(waiters[n]())waiters.splice(n,1);});
    }
    await waitFor(()=>events.filter(e=>e.type==='read-before-write').length===2);
    const reads=events.filter(e=>e.type==='read-before-write');
    assert.deepEqual(reads.map(e=>e.old),[0,0]);assert.equal(e.guest_read32(p.operand),0);
    for(const read of reads){assert.equal(read.pc,p.pc);assert.equal(read.bytes,p.hex);assert.equal(read.width,4);}
    for(let id=0;id<2;id++) {
      Atomics.store(ctl,id,1);Atomics.notify(ctl,id);
      await waitFor(()=>events.some(e=>e.type==='completed'&&e.id===id));
      assert.equal(e.guest_read32(p.slots?p.slots[id]:p.operand),1);
    }
    assert.equal(events.filter(e=>e.type==='completed').length,2);
    const contributions = p.slots ? p.slots.slice(0,2).filter(a=>e.guest_read32(a)===1).length : e.guest_read32(p.operand);
    assert.equal(contributions,2,'two distinct actual guest contributions must survive forced interleaving');
    predicateControls(e,spec,globals,savedGlobals);
    console.log('PASS distinct guest readiness flags, forced interleaving and fail-closed predicates; historical timeout UNRESOLVED');
  } finally {
    for(const w of workers)w.postMessage('close');
    const terminations=await Promise.all(workers.map(async(w,id)=>({id,code:await w.terminate()})));
    await Promise.all(joins);
    events.push(...terminations.map(t=>({type:'terminate-Promise-joined',...t})));
    if(process.env.EVIDENCE_DIR){fs.mkdirSync(process.env.EVIDENCE_DIR,{recursive:true});fs.writeFileSync(process.env.EVIDENCE_DIR+'/controlled.json',JSON.stringify({moduleSHA256:hash(bytes),snapshotTwinSHA256:hash(twin),originalExeSHA256:hash(spec.bytes),producer:p,events,finalCounter:e.guest_read32(p.operand),slotValues:p.slots?.map(a=>e.guest_read32(a))},null,2));}
  }
}
function predicateControls(e,spec,globals,savedGlobals) {
  assert(spec.readiness);
  const sentinel=new Error('public pre-gate store control'), controls=[];
  for(const name of ['missing-one','false-ready','duplicate-contribution','no-contributions','complete']) {
    snapshot.restoreGlobals([e],globals,savedGlobals);
    for(const a of spec.readiness.slots)e.guest_write32(a,name==='no-contributions'?0:1);
    if(name==='missing-one'||name==='duplicate-contribution')e.guest_write32(spec.readiness.slots.at(-1),0);
    if(name==='false-ready')e.guest_write32(spec.readiness.slots.at(-1),2);
    if(name==='duplicate-contribution')for(let i=0;i<2;i++)e.guest_write32(spec.readiness.slots[0],1);
    e.guest_write32(spec.started,0);e.guest_write32(spec.gate,0);
    e.set_eip(spec.readiness.wait);e.clear_yield();e.set_code_write_trace(2);
    let packet=[],released=false,slept=false;
    hook=value=>{const v=value>>>0;if(!packet.length&&![0xcac0de01,0xcac0de02,0xcac0de03].includes(v))return;packet.push(v);const n=packet[0]===0xcac0de03?4:5;if(packet.length!==n)return;const t=packet;packet=[];if(t[0]!==0xcac0de02&&t[1]===spec.gate){released=true;throw sentinel;}};
    try{for(let n=0;n<100&&!slept;n++){e.run(1);slept=!!e.get_sleep_yielded();}}catch(error){assert.equal(error,sentinel);}
    hook=()=>{};
    assert.equal(released,name==='complete',name);
    assert.equal(e.guest_read32(spec.started),released?spec.count:0,name+' exact readiness summary');
    assert.equal(e.guest_read32(spec.gate),0,'public barrier stopped before gate store');
    if(!released)assert(slept,name+' parks instead of false-ready');
    controls.push({name,released,started:e.guest_read32(spec.started)});
  }
  if(process.env.EVIDENCE_DIR)fs.writeFileSync(process.env.EVIDENCE_DIR+'/predicate-controls.json',JSON.stringify(controls,null,2));
}
// All contexts install the trampoline before their WebAssembly.Instance exists.
if(isMainThread) main().catch(e=>{console.error(e);process.exitCode=1;});
else actor().catch(e=>{console.error(e);process.exitCode=1;parentPort?.close();});
