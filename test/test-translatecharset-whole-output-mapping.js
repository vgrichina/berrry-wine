'use strict';
// Authored public PE: complete TranslateCharsetInfo output and ordered effects.
// No real input, original game, fabricated allocator records or private state.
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
const pe = new MiniPe({ imports: {
  'GDI32.dll': ['TranslateCharsetInfo'],
  'KERNEL32.dll': ['GetCurrentThreadId', 'GetCurrentProcessId', 'SetLastError', 'GetLastError',
    'HeapCreate', 'HeapAlloc', 'HeapFree', 'HeapDestroy', 'HeapSize', 'HeapValidate',
    'VirtualAlloc', 'VirtualFree', 'VirtualProtect', 'IsBadReadPtr', 'IsBadWritePtr'],
} });
pe.label('entry'); pe.ret(); const image = pe.build('entry');

async function actor(module, pid) {
  let rejectAt = null;
  const trace = [], contexts = [], allocations = [], blocks = [], maps = [];
  function instrument(ctx, host) {
    contexts.push(ctx);
    const original = host.shared_heap;
    host.shared_heap = (...args) => { trace.push(args.map(v => v >>> 0));
      if (rejectAt !== null && args[0] === 10 && args[1] >>> 0 === rejectAt) {
        const error = new Error('injected output preflight refusal'); error.code = 'ESHAREDHEAP_ACCESS'; throw error;
      }
      return original(...args);
    };
  }
  const f = await bootRenderHarness({ fonts: 'none', prebuiltModule: module,
    beforeInstantiate(ctx, host) { ctx.sharedHeapOperation = systemOperation; instrument(ctx, host); } });
  const { memory, exports: e, hostCtx, renderer } = f;
  Object.assign(hostCtx, { instance: f.instance, wasmMemory: memory, processId: pid });
  const mem = new Uint8Array(memory.buffer);
  mem.set(image, e.get_staging()); checkLoadPeEntry(e.load_pe(image.length));
  e.set_api_log(0); e.set_process_id(pid);
  let terminal = false, heap, shared;
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const put = (t, p, b) => b.forEach((v, i) => t.guest_write8(p + i, v));
  const read = (t, p, n) => Buffer.from(Array.from({ length: n }, (_, i) => t.guest_read8(p + i)));
  const authorityRead = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => systemOperation(10, p + i, 1, 0, 0).value));
  const direct = alloc(8192), frames = new Map();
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
    if (name === 'TranslateCharsetInfo') eq(read(t, stack, 2048), frame, 'whole CHARSETINFO call stack');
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

  // Literal current Western-provider oracle, including all 24 signature bytes.
  // Other flags/source values are emulator compatibility controls, not Windows parity.
  const info=Buffer.from('00000000e4040000000000000000000000000000000000000000000000000000','hex');
  assert.equal(info.length,32);
  function sa(n){const p=api(e,'HeapAlloc',[heap,8,n]);assert(p);blocks.push(p);return p;}
  function setup(){
    heap=api(e,'HeapCreate',[0x04000000,4096,0]);assert(heap);
    shared=sa(64);eq(sa(64),shared+64,'independent adjacent shared allocations');
    for(const p of blocks){eq(api(e,'HeapSize',[heap,0,p]),64,'actual size');eq(api(e,'HeapValidate',[heap,0,p]),1,'live allocation');}
    prepare(e);
  }
  // Cuts 1..7 cover both scalars and their boundary; 8, 9, 17, 31
  // cover entry to and positions inside the byte-zeroed FONTSIGNATURE.
  const cuts=[1,2,3,4,5,6,7,8,9,17,31];
  const outputs=()=>[direct+31,shared+16,...cuts.map(c=>shared+64-c)];
  const zeros=(p,n=32)=>Array.from({length:n},(_,i)=>[11,p+i,1]);
  const scalar=(p)=>[10,11].flatMap(op=>Array.from({length:4},(_,i)=>[op,p+i,1]));
  const sequence=p=>[...zeros(p),...scalar(p),...scalar(p+4)];
  function query(t,p,{base=p>=0x80000000?shared:direct,size=128,src=0,flags=1}={}){
    const seed=Buffer.from(Array.from({length:size},(_,i)=>(97+i*31)&255));put(t,base,seed);
    eq(read(t,base,size),seed,'concrete valid RW every byte');
    const expected=Buffer.from(seed);info.copy(expected,p-base);
    stats.current={pid,tid:t.get_current_thread_id(),p,src,flags};stats.cases++;
    api(t,'SetLastError',[0x76543210]);trace.length=0;let effects;
    try{eq(api(t,'TranslateCharsetInfo',[src,p,flags]),1,'BOOL');effects=trace.map(r=>r.slice(0,3));}
    catch(error){stats.validRWFailure={before:seed.toString('hex'),after:p>=0x80000000?authorityRead(base,size).toString('hex'):null,authority:trace.map(r=>r.slice(0,3))};throw error;}
    eq(api(t,'GetLastError'),0x76543210,'LastError unchanged');
    eq(read(t,base,size),expected,'entire 32-byte structure and sentinels');
    if(p>=0x80000000&&!option('observe'))eq(effects,sequence(p),'byte zeroing then ciCharset then ciACP');
  }
  function controls(){
    const source=sa(32),bytes=Buffer.from('a5112233e4040000445566778899aabbccddeeff102030405060708090a0b0c0','hex');assert.equal(bytes.length,32);put(e,source,bytes);
    for(const [src,flags]of [[0,1],[1252,2],[255,1],[932,2],[direct,3],[source,3],[0,3],[0xdeadbeef,0],[0xdeadbeef,0xffffffff]]){
      query(e,shared+16,{src,flags});eq(read(e,source,32),bytes,'source never dereferenced or changed');
      const before=authorityRead(shared,128),sink=Buffer.from(mem.slice(0,256));
      api(e,'SetLastError',[0x76543210]);trace.length=0;
      eq(api(e,'TranslateCharsetInfo',[src,0,flags]),1,'NULL current success');eq(trace,[],'NULL no authority access');
      eq(authorityRead(shared,128),before,'NULL shared untouched');eq(Buffer.from(mem.slice(0,256)),sink,'NULL sink untouched');
      eq(api(e,'GetLastError'),0x76543210,'NULL LastError');stats.cases++;
    }
  }
  function sparse(){
    for(const p of [0x30000000,0x30800000,0x30010000]){eq(api(e,'VirtualAlloc',[p,65536,0x3000,4]),p,'real sparse mapping');maps.push(p);}
    assert.notEqual(e.guest_to_wasm(maps[2]),e.guest_to_wasm(maps[0])+65536,'discontinuous backing');
    const physical=maps.map(p=>e.guest_to_wasm(p)>>>0);
    for(const cut of cuts){
      const p=0x30010000-cut;
      // Watch all bytes of all three real mappings, including the physically
      // adjacent guest-unrelated decoy. Author the expected output per mapping.
      const before=physical.map(wa=>Buffer.from(mem.slice(wa,wa+65536)));
      query(e,p,{base:0x3000ffc0,size:128});
      // query seeds its 128-byte guard, so overlay those literal bytes first.
      const expected=before.map(b=>Buffer.from(b));
      for(let i=0;i<128;i++){
        const g=0x3000ffc0+i,j=g<0x30010000?0:2;
        expected[j][g-maps[j]]=(97+i*31)&255;
      }
      for(let i=0;i<32;i++){const g=p+i,j=g<0x30010000?0:2;expected[j][g-maps[j]]=info[i];}
      physical.forEach((wa,j)=>eq(Buffer.from(mem.slice(wa,wa+65536)),expected[j],'entire sparse backing including physical decoy'));
    }
  }
  function fault(kind,field,cut){
    const tail=sa(kind==='pool'?0x81000000-shared-128:64),end=kind==='pool'?0x81000000:tail+64;
    eq(tail,shared+128,'actual next allocation');
    const injected=kind==='inject',p=injected?shared+61:end-cut,base=injected?shared:p-8,n=injected?128:end-base;
    put(e,base,Buffer.alloc(n,0xa7));const before=authorityRead(base,n),expected=Buffer.from(before);
    const t=thread(16);prepare(t);eq(api(t,'GetCurrentThreadId'),16,'fault actual TID');
    const sink=Buffer.from(mem.slice(0,256)),sinkPointer=e.guest_to_wasm(0)>>>0;
    if(injected){rejectAt=p+field*4+cut;expected.fill(0,p-base,p-base+32);}
    else expected.fill(0,p-base);
    const pool=kind==='pool',fails=!pool||cut<8;
    if(pool&&cut>=8)info.copy(expected,p-base,0,cut);
    trace.length=0;
    if(fails)api(t,'TranslateCharsetInfo',[0,p,1],true);
    else eq(api(t,'TranslateCharsetInfo',[0,p,1]),1,'existing pool signature suffix sink policy');
    eq(authorityRead(base,n),expected,injected?'completed byte zeroing and scalar prefix retained; faulting scalar has no writes':'completed byte prefix retained before scalar processing');
    const effects=pool?[...zeros(p,cut),...(cut>=4?scalar(p):[]),...(cut>=8?scalar(p+4):Array.from({length:cut>=4?cut-3:cut+1},(_,i)=>[10,p+(cut>=4?4:0)+i,1]))]:
      injected?[...zeros(p),...(field?scalar(p):[]),...Array.from({length:cut+1},(_,i)=>[10,p+field*4+i,1])]:zeros(p,cut+1);
    if(!pool||!option('observe'))eq(trace.map(r=>r.slice(0,3)),effects,'exact first fault and ordered effects');
    if(pool)sink[sinkPointer]=0;
    eq(Buffer.from(mem.slice(0,256)),sink,'preserved zero-loop sentinel effects');
    stats.fault={kind,field,cut,before:before.toString('hex'),after:authorityRead(base,n).toString('hex'),effects:trace.map(r=>r.slice(0,3)),validRW:kind==='inject'};
  }
  function storage(kind){
    const g=0x30000000;let p,wa;
    if(['readonly','unowned','missing'].includes(kind)){
      eq(api(e,'VirtualAlloc',[g,65536,0x3000,4]),g,'real control allocation');maps.push(g);
      wa=e.guest_to_wasm(g)>>>0;put(e,g,Buffer.alloc(65536,0xa7));
      if(kind==='readonly')eq(api(e,'VirtualProtect',[g,65536,2,direct]),1,'read-only metadata');
      if(kind==='unowned'){eq(api(e,'VirtualFree',[g,0,0x8000]),1,'unowned');maps.pop();}
      p=kind==='missing'?g+65536-5:g+31;
      eq(api(e,'IsBadWritePtr',[p,32]),1,'invalid storage separated from valid RW');
    }else if(kind==='pool-boundary'){
      const tail=sa(0x81000000-shared-128);eq(tail,shared+128,'real pool tail');p=0x81000000-5;put(e,p,Buffer.alloc(5,0xa7));
    }else p=0xfffffffd;
    const sink=e.guest_to_wasm(0)>>>0,expected=Buffer.from(mem.slice(0,256));
    // Existing ordinary gs8/gs32 policy is intentionally permissive. For the
    // wrapped first DWORD all byte translations name the sentinel; ciACP
    // starts at guest 1 and uses the existing same-page scalar sink.
    if(kind==='pool-boundary'){
      expected[sink]=0;trace.length=0;
      api(e,'TranslateCharsetInfo',[0,p,1],true);
      if(!option('observe'))eq(trace.map(r=>r.slice(0,3)),[...zeros(p,5),...scalar(p),[10,p+4,1],[10,p+5,1]],'zero loop crosses pool before scalar preflight refuses suffix');
    }else{
      if(kind==='missing')expected[sink]=0;
      else if(kind!=='readonly')expected.writeUInt32LE(1252,sink);
      eq(api(e,'TranslateCharsetInfo',[0,p,1]),1,'existing invalid-storage return');
    }
    eq(Buffer.from(mem.slice(0,256)),expected,'existing sentinel effects');
    if(kind==='readonly'){
      const b=Buffer.alloc(65536,0xa7);info.copy(b,31);eq(Buffer.from(mem.slice(wa,wa+65536)),b,'existing read-only output policy');
    }else if(kind==='unowned')eq(Buffer.from(mem.slice(wa,wa+65536)),Buffer.alloc(65536,0xa7),'unowned former backing untouched');
    else if(kind==='missing'){
      const b=Buffer.alloc(65536,0xa7);b.fill(0,65531);b[65535]=0xe4;eq(Buffer.from(mem.slice(wa,wa+65536)),b,'missing suffix retains authorized byte prefix');
    }else if(kind==='pool-boundary')eq(authorityRead(p,5),Buffer.alloc(5),'pool scalar failure retains earlier byte zeros and completed charset');
    stats.storageControl={kind,windowsParityClaim:false};stats.cases++;
  }
  function cleanup(abandon=false){
    if(!terminal&&!abandon){
      for(const p of maps.reverse())eq(api(e,'VirtualFree',[p,0,0x8000]),1,'release sparse');
      for(const p of blocks.reverse())eq(api(e,'HeapFree',[heap,0,p]),1,'free shared');
      eq(api(e,'HeapDestroy',[heap]),1,'heap closed');
      for(const p of allocations.reverse())eq(e.guest_free(p),1,'free ordinary');
    }
    contexts.forEach(ctx=>{ctx.stopAudio?.();ctx.vfs?.closeAllDiskHandles();});
  }
  return {e,memory,setup,api,thread,prepare,query,outputs,controls,sparse,fault,storage,cleanup,shared:()=>shared,put,authorityRead,info};
}
async function main(){
  const file=process.argv.slice(2).find(a=>!a.startsWith('--'))||process.env.WINE_TEST_WASM||'build/wine-assembly.wasm';
  const bytes=fs.readFileSync(file),module=new WebAssembly.Module(bytes);
  Object.assign(stats,{moduleSHA256:sha(bytes),fixtureSHA256:sha(image),testSHA256:sha(fs.readFileSync(__filename))});
  const a=await actor(module,5108);let b,failed=true;
  try{
    a.setup();
    if(option('case')!==undefined){a.query(a.e,a.outputs()[+option('case')]);failed=false;return;}
    const kind=option('kind');if(kind){
      if(['tail','pool','inject'].includes(kind))a.fault(kind,+(option('field')||0),+option('cut'));
      else if(kind==='sparse')a.sparse();else if(kind==='controls')a.controls();else a.storage(kind);
      failed=false;return;
    }
    b=await actor(module,5109);b.setup();
    eq(a.memory.buffer.byteLength,512*1024*1024,'A512MiB');eq(b.memory.buffer.byteLength,512*1024*1024,'B512MiB');assert.notEqual(a.memory.buffer,b.memory.buffer);stats.processMemories=2;
    for(const c of [a,b]){
      for(const p of c.outputs())c.query(c.e,p);
      // Ordinary contiguous page seams use the same cuts as the shared and
      // discontinuous sparse cases, within one live 8 KiB guest allocation.
      for(const cut of [1,2,3,4,5,6,7,8,9,17,31])
        c.query(c.e,c.outputs()[0]-31+4096-cut,{base:c.outputs()[0]-31+4032,size:128});
      for(let tid=1;tid<=16;tid++){
        const t=c.thread(tid);c.prepare(t);eq(c.api(t,'GetCurrentThreadId'),tid,'actual TID');eq(c.api(t,'GetCurrentProcessId'),c.e.get_process_id(),'independent PID');stats.tids.push([c.e.get_process_id(),tid]);
        c.query(t,c.outputs()[tid%13]);
      }
      const t=c.thread(16,true);c.prepare(t);c.query(t,c.outputs()[2]);stats.rejoins=(stats.rejoins||0)+1;
    }
    const t=b.thread(16,true);b.prepare(t);const owner=sha(new Uint8Array(a.memory.buffer));
    for(const p of a.outputs().slice(2)){
      const seed=Buffer.alloc(128,0x6d);a.put(a.e,a.shared(),seed);const expected=Buffer.from(seed);a.info.copy(expected,p-a.shared());
      eq(b.api(t,'TranslateCharsetInfo',[0,p,1]),1,'cross-process independently owned shared output');eq(a.authorityRead(a.shared(),128),expected,'owner authority and guards');stats.cases++;
    }
    eq(sha(new Uint8Array(a.memory.buffer)),owner,'no owner linear-memory mirror writes');stats.crossProcess=11;failed=false;
  }finally{b?.cleanup(failed);a.cleanup(failed);stats.closed=true;}
}
async function suite(){
  if(process.argv.some(s=>s==='--whole'||s.startsWith('--case=')||s.startsWith('--kind=')))return main();
  const {spawnSync}=require('node:child_process');const file=process.argv.slice(2).find(a=>!a.startsWith('--'))||process.env.WINE_TEST_WASM||'build/wine-assembly.wasm';
  const modes=[['--whole'],['--kind=sparse'],['--kind=controls'],
    ...['tail','pool'].flatMap(kind=>[1,5,17,31].map(cut=>['--kind='+kind,'--cut='+cut])),
    ...[0,1].flatMap(field=>[1,3].map(cut=>['--kind=inject','--field='+field,'--cut='+cut])),
    ...['readonly','unowned','missing','pool-boundary','wrap'].map(kind=>['--kind='+kind])];
  for(const args of modes){const c=spawnSync(process.execPath,[__filename,file,...args],{stdio:'inherit',timeout:90000});eq(c.error,undefined,'finite fresh process');eq(c.signal,null,'normal process closure');eq(c.status,0,args.join(' '));}
  stats.freshProcesses=modes.length;stats.closed=true;
}
if(require.main===module)suite().then(()=>console.log(JSON.stringify(stats))).catch(error=>{console.error(error.code||'',error.stack||error);console.log(JSON.stringify(stats));process.exitCode=1;});
