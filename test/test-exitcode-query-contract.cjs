'use strict';
// Authored process/thread query DWORD transport controls; no original media.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { MiniPe } = require('./helpers/mini-pe');
const { bootRenderHarness } = require('./render-helper');
const { createHostImports } = require('../lib/host-imports');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { systemOperation } = require('../lib/shared-heap');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const word = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24];
const option = name => process.argv.find(s => s.startsWith('--' + name + '='))?.split('=')[1];
const stats = { cases: 0, checks: 0, tids: [], closed: false };
function eq(a, b, label) { stats.checks++; assert.deepEqual(a, b, label + ' ' + JSON.stringify(stats.current)); }
const pe = new MiniPe({ imports: { 'KERNEL32.dll': [
  'GetExitCodeProcess','GetExitCodeThread','GetCurrentThreadId','GetCurrentProcessId','OpenProcess',
  'SetLastError','GetLastError','HeapCreate','HeapAlloc','HeapFree','HeapDestroy','HeapSize','HeapValidate',
  'VirtualAlloc','VirtualFree'] } });
pe.label('entry'); pe.ret(); const image = pe.build('entry');

async function actor(module, pid) {
  const trace = [], contexts = [], allocations = [], blocks = [], maps = [];
  function instrument(ctx, host) {
    contexts.push(ctx);
    const original = host.shared_heap;
    host.shared_heap = (...args) => { trace.push(args.map(v => v >>> 0)); return original(...args); };
  }
  const f = await bootRenderHarness({ fonts: 'none', prebuiltModule: module,
    beforeInstantiate(ctx, host) { ctx.sharedHeapOperation = systemOperation; instrument(ctx, host); } });
  const { memory, exports: e, hostCtx, renderer } = f;
  Object.assign(hostCtx, { instance: f.instance, wasmMemory: memory, processId: pid });
  const mem = new Uint8Array(memory.buffer);
  mem.set(image, e.get_staging()); assert(checkLoadPeEntry(e.load_pe(image.length)));
  e.set_api_log(0); e.set_process_id(pid);
  let terminal = false, heap, shared, selfHandle;
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const put = (t, p, b) => b.forEach((v, i) => t.guest_write8(p + i, v));
  const read = (t, p, n) => Buffer.from(Array.from({ length: n }, (_, i) => t.guest_read8(p + i)));
  const authorityRead = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => systemOperation(10, p + i, 1, 0, 0).value));
  const direct = alloc(128), clip = alloc(16), frames = new Map();
  function api(t, name, args = [], expectedError = false) {
    assert(!terminal, 'terminal scopes are never recontacted');
    if (!frames.has(t)) frames.set(t, [alloc(128), alloc(2048)]);
    const [pc, stack] = frames.get(t), body = [];
    for (const arg of [...args].reverse()) body.push(0x68, ...word(arg));
    body.push(0xff, 0x15, ...word(pe.iat.get(name)), 0xc3);
    const code = Buffer.alloc(128, 0xcc); Buffer.from(body).copy(code); put(t, pc, code); t.invalidate_code_range(pc, 128);
    const frame = Buffer.alloc(2048, 0x6d); frame.writeUInt32LE(0, 1536); put(t, stack, frame);
    args.forEach((v, i) => frame.writeUInt32LE(v >>> 0, 1536 - args.length * 4 + i * 4));
    frame.writeUInt32LE(pc + body.length - 1, 1532 - args.length * 4);
    const saved = { ebx: 0x12345678, ebp: 0x3456789a, esi: 0x456789ab, edi: 0x56789abc };
    for (const [r, value] of Object.entries(saved)) t['set_' + r](value);
    t.clear_yield(); t.set_eax(0x81234567); t.set_esp(stack + 1536); t.set_eip(pc);
    let error;
    try { for (let n = 0; n < 128 && t.get_eip() && !t.get_yield_reason(); n++) t.run(256); }
    catch (err) { terminal = true; stats.terminal = true; error = err; }
    if (error || expectedError) {
      // Capture raw memory only, without invoking any terminal receiver export.
      terminal = true;
      eq(Buffer.from(mem.slice(eCode(pc), eCode(pc) + 128)), code, 'terminal code intact');
      eq(Buffer.from(mem.slice(eCode(stack), eCode(stack) + 2048)), frame, 'terminal frame intact');
      if (!expectedError) throw error;
      assert(error, 'expected existing terminal authority fault');
      eq(error.code, 'ESHAREDHEAP_ACCESS', 'shared authority fault'); return null;
    }
    eq(read(t, pc, 128), code, 'whole code unchanged');
    if (name === 'GetExitCodeProcess' || name === 'GetExitCodeThread') eq(read(t, stack, 2048), frame, 'whole POINT call stack');
    for (const [r, value] of Object.entries(saved)) eq(t['get_' + r]() >>> 0, value, 'nonvolatile ' + r);
    eq(t.get_eip(), 0, 'bounded guest RET'); eq(t.get_yield_reason(), 0, 'synchronous return');
    eq(t.get_esp() >>> 0, stack + 1540, 'exact stdcall cleanup');
    eq(t.guest_span_cursor_bytes(), 0, 'no pending spans');
    return t.get_eax() >>> 0;
  }
  // Physical addresses are captured before an API can close its receiver.
  const physical = new Map();
  function eCode(p) { assert(physical.has(p)); return physical.get(p); }
  function init(t, tid) {
    t.init_thread(tid - 1, e.get_image_base(), e.get_code_start(), e.get_code_end(),
      e.get_thunk_base(), e.get_thunk_end(), e.get_num_thunks(), e.get_rsrc_rva()); t.set_api_log(0);
  }
  function thread(tid, fresh = false) {
    if (tid === 1 && !fresh) return e;
    const ctx = { getMemory: () => memory.buffer, renderer, processId: pid, wasmMemory: memory, sharedHeapOperation: systemOperation };
    const imports = createHostImports(ctx); imports.host.memory = memory; instrument(ctx, imports.host);
    const instance = new WebAssembly.Instance(module, imports), t = instance.exports;
    Object.assign(ctx, { exports: t, instance }); init(t, tid); return t;
  }
  function prepare(t) {
    api(t, 'GetCurrentThreadId');
    for (const p of frames.get(t)) physical.set(p, e.guest_to_wasm(p) >>> 0);
  }
  function setup() {
    selfHandle = api(e, 'OpenProcess', [0x400, 0, pid]); assert(selfHandle);
    heap = api(e, 'HeapCreate', [0x04000000, 4096, 0]); assert(heap);
    shared = sa(64); eq(sa(64), shared + 64, 'independently live adjacent allocations');
    for (const p of blocks) {
      eq(api(e, 'HeapValidate', [heap, 0, p]), 1, 'real allocation live');
      eq(api(e, 'HeapSize', [heap, 0, p]), 64, 'real allocation size');
    }
    prepare(e);
  }
  function sa(n) { const p = api(e, 'HeapAlloc', [heap, 8, n]); assert(p); blocks.push(p); return p; }
  const outputs = () => [direct + 31, shared + 16, ...Array.from({ length: 7 }, (_, i) => shared + 63 - i)];
  function query(t, p, storage) {
    stats.current = { pid, tid:t.get_current_thread_id(), p }; stats.cases++;
    const isShared=p>=0x80000000 && p<0x81000000;
    const base=storage?.base??(isShared?shared:direct),size=storage?.size??128;
    for(const [name,handle] of [['GetExitCodeProcess',selfHandle],['GetExitCodeThread',0xfffffffe]]) {
      const seed=Buffer.from(Array.from({length:size},(_,i)=>(97+i*31)&255));
      put(t,base,seed); eq(read(t,base,size),seed,'positive per-byte RW');
      const expected=Buffer.from(seed); expected.writeUInt32LE(259,p-base);
      api(t,'SetLastError',[0x76543210]); trace.length=0;
      eq(api(t,name,[handle,p]),1,'exact BOOL '+name);
      const effects=trace.map(r=>r.slice(0,3));
      eq(api(t,'GetLastError'),0x76543210,'success LastError preserved');
      eq(read(t,base,size),expected,'DWORD and whole output canaries '+name);
      if(isShared) {
        const bytewise=[10,11].flatMap(op=>Array.from({length:4},(_,i)=>[op,p+i,1]));
        eq(effects, JSON.stringify(effects)===JSON.stringify([[11,p,4]])?[[11,p,4]]:bytewise,'complete DWORD admission before writes');
      }
    }
  }
  function fault(t, cut, kind, name) {
    const end=shared+128,extent=kind==='pool'?0x81000000-end:64;
    const tail=sa(extent); eq(tail,end,'real next allocation');
    const limit=tail+extent,p=limit-cut,start=p-8,n=limit-start,before=Buffer.alloc(n,0xa7);
    put(e,start,before); eq(authorityRead(start,n),before,'authorized prefix');
    assert.throws(()=>systemOperation(10,limit,1,0,0),{code:'ESHAREDHEAP_ACCESS'});
    prepare(t);trace.length=0;
    api(t,name,[name==='GetExitCodeProcess'?selfHandle:0xfffffffe,p],true);
    eq(authorityRead(start,n),before,'denied DWORD writes no partial prefix');
    const actual=trace.map(r=>r.slice(0,3)),bytewise=Array.from({length:cut+1},(_,i)=>[10,p+i,1]);
    eq(actual,JSON.stringify(actual)===JSON.stringify([[11,p,4]])?[[11,p,4]]:bytewise,'same authority and first denied byte');
    stats.fault={kind,cut,name};
  }
  function cleanup(abandon = false) {
    if (!terminal && !abandon) {
      for (const p of maps.reverse()) eq(api(e, 'VirtualFree', [p, 0, 0x8000]), 1, 'release mapping');
      for (const p of blocks.reverse()) eq(api(e, 'HeapFree', [heap, 0, p]), 1, 'free shared allocation');
      if (heap) eq(api(e, 'HeapDestroy', [heap]), 1, 'heap closure');
      for (const p of allocations.reverse()) eq(e.guest_free(p), 1, 'free fixture memory');
    }
    contexts.forEach(ctx => { ctx.stopAudio?.(); ctx.vfs?.closeAllDiskHandles(); });
  }
  return {e,memory,renderer,setup,api,thread,prepare,query,outputs,cleanup,fault,
    shared:()=>shared,selfHandle:()=>selfHandle,put,authorityRead,terminal:()=>terminal};
}
async function main() {
  const file=process.env.WINE_TEST_WASM||'build/wine-assembly.wasm',bytes=fs.readFileSync(file),module=new WebAssembly.Module(bytes);
  Object.assign(stats,{moduleSHA256:sha(bytes),fixtureSHA256:sha(image),testSHA256:sha(fs.readFileSync(__filename))});
  const a=await actor(module,4888);let b,failed=true;
  try {
    b=await actor(module,4889);a.setup();b.setup();
    eq(a.memory.buffer.byteLength,512*1024*1024,'A512');eq(b.memory.buffer.byteLength,512*1024*1024,'B512');
    assert.notEqual(a.memory.buffer,b.memory.buffer);
    if(option('kind')) {
      b.cleanup();b=null;const t=a.thread(16);a.prepare(t);eq(a.api(t,'GetCurrentThreadId'),16,'fault actual TID');
      a.fault(t,+option('cut'),option('kind'),option('api'));failed=false;return;
    }
    for(const c of [a,b]) {
      for(let tid=1;tid<=16;tid++) {
        const t=c.thread(tid);c.prepare(t);eq(c.api(t,'GetCurrentThreadId'),tid,'actual TID');
        eq(c.api(t,'GetCurrentProcessId'),c.e.get_process_id(),'actual PID');stats.tids.push([c.e.get_process_id(),tid]);
        c.query(t,c.outputs()[tid%9]);
        if(tid===16){const rejoin=c.thread(16,true);c.prepare(rejoin);c.query(rejoin,c.outputs()[2]);}
      }
      for(const p of c.outputs()) c.query(c.e,p);
      for(const p of [0x30000000,0x30800000,0x30010000])eq(c.api(c.e,'VirtualAlloc',[p,65536,0x3000,4]),p,'sparse mapping');
      assert.notEqual(c.e.guest_to_wasm(0x30010000),c.e.guest_to_wasm(0x30000000)+65536);
      for(const cut of [1,2,3])c.query(c.e,0x30010000-cut,{base:0x3000fff0,size:32});
      for(const p of [0x30010000,0x30800000,0x30000000])eq(c.api(c.e,'VirtualFree',[p,0,0x8000]),1,'release sparse');
    }
    const t=b.thread(16,true);b.prepare(t);const ownerMemory=sha(new Uint8Array(a.memory.buffer));
    for(const p of a.outputs().slice(2)) {
      const before=Buffer.alloc(128,0x6d),expected=Buffer.from(before);expected.writeUInt32LE(259,p-a.shared());
      for(const [name,h] of [['GetExitCodeProcess',b.selfHandle()],['GetExitCodeThread',0xfffffffe]]) {
        a.put(a.e,a.shared(),before);eq(b.api(t,name,[h,p]),1,'cross-authority query');
        eq(a.authorityRead(a.shared(),128),expected,'shared authority output and guards');stats.cases++;
      }
    }
    eq(sha(new Uint8Array(a.memory.buffer)),ownerMemory,'owner memory unchanged');failed=false;
  } finally {b?.cleanup(failed||a.terminal());a.cleanup(failed);stats.closed=true;}
}

main().then(()=>console.log(JSON.stringify({...stats,passed:true}))).catch(error=>{console.error(error.stack);console.error(JSON.stringify({...stats,passed:false}));process.exitCode=1;});

