'use strict';
// Authored public PE: Escape query DWORD and all three implemented POINT outputs.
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
function eq(a, b, label) { stats.checks++; const message=label+' '+JSON.stringify(stats.current);
  if(Buffer.isBuffer(a)&&Buffer.isBuffer(b)&&Math.max(a.length,b.length)>4096)assert.equal(a.equals(b),true,message+' buffer SHA256 '+sha(a)+' / '+sha(b));
  else assert.deepEqual(a,b,message); }
const pe = new MiniPe({ imports: {
  'GDI32.dll': ['Escape'],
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
    if (name === 'Escape') eq(read(t, stack, 2048), frame, 'whole Escape call stack');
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

  // Literal current emulator metrics; these tests make no Windows parity claim.
  const metrics={12:Buffer.from('f6090000e40c0000','hex'),13:Buffer.from('4b0000004b000000','hex'),14:Buffer.alloc(8)};
  const scalar=p=>[10,11].flatMap(op=>Array.from({length:4},(_,i)=>[op,p+i,1]));
  const input=p=>Array.from({length:4},(_,i)=>[10,p+i,1]);
  const sequence=(p,mode)=>mode===8?input(p):[...scalar(p),...scalar(p+4)];
  const effects=()=>trace.map(r=>r.slice(0,3));
  function sa(n){const p=api(e,'HeapAlloc',[heap,8,n]);assert(p);blocks.push(p);return p;}
  function setup(){
    heap=api(e,'HeapCreate',[0x04000000,4096,0]);assert(heap);
    shared=sa(64);eq(sa(64),shared+64,'independent adjacent shared allocations');
    for(const p of blocks){eq(api(e,'HeapSize',[heap,0,p]),64,'actual size');eq(api(e,'HeapValidate',[heap,0,p]),1,'live allocation');}
    prepare(e);
  }
  const cuts=[1,2,3,4,5,6,7];
  const outputs=()=>[direct+31,shared+16,...cuts.map(c=>shared+64-c)];
  function exercise(t,p,mode=12,{base=p>=0x80000000?shared:direct,size=128,q=12,hdc=0,count=4}={}){
    const seed=Buffer.from(Array.from({length:size},(_,i)=>(97+i*31)&255));
    if(mode===8)Buffer.from(word(q)).copy(seed,p-base);
    put(t,base,seed);eq(read(t,base,size),seed,'concrete valid RW every byte');
    const expected=Buffer.from(seed);if(mode!==8)metrics[mode].copy(expected,p-base);
    stats.current={pid,tid:t.get_current_thread_id(),p,mode,q,hdc,count};stats.cases++;
    api(t,'SetLastError',[0x76543210]);trace.length=0;let seen;
    // Ignored pointer names an unowned shared address: touching it must fail.
    try{eq(api(t,'Escape',[hdc,mode,count,mode===8?p:shared+4096,mode===8?shared+4096:p]),mode===8?Number([12,13,14].includes(q)):1,'return');seen=effects();}
    catch(error){stats.validRWFailure={before:seed.toString('hex'),after:p>=0x80000000?authorityRead(base,size).toString('hex'):null,authority:effects()};throw error;}
    eq(api(t,'GetLastError'),0x76543210,'LastError unchanged');
    eq(read(t,base,size),expected,'whole POINT or input and sentinels');
    if(p>=0x80000000&&!option('observe'))eq(seen,sequence(p,mode),'query gather or X preflight/store then Y');
  }
  function controls(){
    for(const q of [12,13,14,0,8,11,15,0x1234000c,0xffffffff])
      exercise(e,shared+(option('contained-controls')?16:63),8,{q});
    // Current cbInput is ignored, including zero, too small, negative and large.
    for(const [mode,count,hdc] of [[8,0,0],[8,1,0xdeadbeef],[8,-1,1],[8,0x7fffffff,0],
      [12,0,0xdeadbeef],[13,-1,1],[14,0x7fffffff,0]])exercise(e,shared+(option('contained-controls')?16:62),mode,{count,hdc});
    for(const mode of [8,12,13,14,0,11,15,0x80000000]){
      const before=authorityRead(shared,128),sink=Buffer.from(mem.slice(0,256));
      api(e,'SetLastError',[0x76543210]);trace.length=0;
      // Query NULL input; supported output NULL; unsupported ignores both.
      const unused=shared+4096;
      eq(api(e,'Escape',[0xdeadbeef,mode,-1,mode===8?0:unused,[12,13,14].includes(mode)?0:unused]),Number([12,13,14].includes(mode)),'NULL/unsupported return');
      eq(trace,[],'NULL and unsupported never touch ignored pointers');
      eq(authorityRead(shared,128),before,'NULL/unsupported authority unchanged');eq(Buffer.from(mem.slice(0,256)),sink,'NULL/unsupported sink unchanged');
      eq(api(e,'GetLastError'),0x76543210,'NULL/unsupported LastError');stats.cases++;
    }
  }
  function sparse(){
    for(const p of [0x30000000,0x30800000,0x30010000]){eq(api(e,'VirtualAlloc',[p,65536,0x3000,4]),p,'real sparse mapping');maps.push(p);}
    assert.notEqual(e.guest_to_wasm(maps[2]),e.guest_to_wasm(maps[0])+65536,'discontinuous backing');
    const physical=maps.map(p=>e.guest_to_wasm(p)>>>0);
    for(const mode of [8,12,13,14])for(const cut of mode===8?[1,2,3]:cuts){
      const p=0x30010000-cut,before=physical.map(wa=>Buffer.from(mem.slice(wa,wa+65536)));
      exercise(e,p,mode,{base:0x3000ffc0,size:128,q:14});
      const expected=before.map(b=>Buffer.from(b)),seed=Buffer.from(Array.from({length:128},(_,i)=>(97+i*31)&255));
      if(mode===8)Buffer.from(word(14)).copy(seed,p-0x3000ffc0);
      for(let i=0;i<128;i++){const g=0x3000ffc0+i,j=g<0x30010000?0:2;expected[j][g-maps[j]]=seed[i];}
      if(mode!==8)for(let i=0;i<8;i++){const g=p+i,j=g<0x30010000?0:2;expected[j][g-maps[j]]=metrics[mode][i];}
      physical.forEach((wa,j)=>eq(Buffer.from(mem.slice(wa,wa+65536)),expected[j],'entire sparse backing including physical decoy'));
    }
  }
  function fault(kind,mode,cut,field=0){
    const injected=kind==='inject',pool=kind==='pool';
    const tail=sa(pool?0x81000000-shared-128:64),end=pool?0x81000000:tail+64;
    eq(tail,shared+128,'actual next allocation');
    const p=injected?shared+61:end-cut,base=injected?shared:p-8,n=injected?128:end-base;
    put(e,base,Buffer.alloc(n,0xa7));if(mode===8&&pool&&cut===4)put(e,p,word(12));const before=authorityRead(base,n),expected=Buffer.from(before);
    const t=thread(16);prepare(t);eq(api(t,'GetCurrentThreadId'),16,'fault actual TID');
    const sink=Buffer.from(mem.slice(0,256)),sinkPointer=e.guest_to_wasm(0)>>>0;
    const fails=!(pool&&cut===4);
    if(injected)rejectAt=p+field*4+cut;
    // Only completed fields survive. The faulting shared DWORD is atomic.
    if(mode!==8&&(injected?field===1:cut>=4))metrics[mode].copy(expected,p-base,0,4);
    trace.length=0;
    if(fails)api(t,'Escape',[0,mode,0,mode===8?p:0,mode===8?0:p],true);
    else eq(api(t,'Escape',[0,mode,0,mode===8?p:0,mode===8?0:p]),1,'complete shared scalar then next scalar selects ordinary authority');
    eq(authorityRead(base,n),expected,'ordered completed field only; faulting scalar untouched');
    const first=mode===8?input(p):scalar(p);
    const seen=!fails?(mode===8?input(p):scalar(p)):injected?[...(field?first:[]),...Array.from({length:cut+1},(_,i)=>[10,p+field*4+i,1])]:
      mode===8?input(p).slice(0,cut+1):cut<4?input(p).slice(0,cut+1):[...first,...input(p+4).slice(0,cut-3)];
    if(!option('observe'))eq(effects(),seen,'exact authority boundary and first fault');
    if(!fails&&mode!==8)metrics[mode].subarray(4).copy(sink,sinkPointer);
    eq(Buffer.from(mem.slice(0,256)),sink,'scalar-start authority retained through final byte; next scalar reclassifies');
    stats.fault={kind,mode,cut,field,before:before.toString('hex'),after:authorityRead(base,n).toString('hex'),effects:effects(),validRW:injected};
  }
  function storage(kind,mode){
    const g=0x30000000;let p,wa;
    if(!['wrap','outside'].includes(kind)){
      eq(api(e,'VirtualAlloc',[g,65536,0x3000,4]),g,'real control allocation');maps.push(g);
      wa=e.guest_to_wasm(g)>>>0;put(e,g,Buffer.alloc(65536,0xa7));p=kind==='missing'?g+65536-(mode===8?3:5):g+31;
      if(mode===8)put(e,p,word(12));
      if(kind==='readonly')eq(api(e,'VirtualProtect',[g,65536,2,direct]),1,'read-only metadata');
      if(kind==='unowned'){eq(api(e,'VirtualFree',[g,0,0x8000]),1,'unowned');maps.pop();}
      eq(api(e,'IsBadWritePtr',[p,8]),1,'invalid output separated from valid RW');
      if(mode===8&&kind!=='readonly')eq(api(e,'IsBadReadPtr',[p,4]),1,'invalid query storage separated from valid RW');
    }else p=kind==='outside'?0x81000000:0xfffffffd;
    const sink=e.guest_to_wasm(0)>>>0,expected=Buffer.from(mem.slice(0,256));
    let ret=mode===8?Number(kind==='readonly'||kind==='missing'):1;
    if(mode!==8){
      if(kind==='outside')metrics[mode].subarray(4).copy(expected,sink);
      if(kind==='unowned')metrics[mode].subarray(4).copy(expected,sink);
      if(kind==='missing')expected[sink]=metrics[mode][7];
      if(kind==='wrap'){expected[sink]=metrics[mode][3];metrics[mode].subarray(4).copy(expected,sink);}
    }
    eq(api(e,'Escape',[0,mode,0,mode===8?p:0,mode===8?0:p]),ret,'existing storage return');
    eq(Buffer.from(mem.slice(0,256)),expected,'existing sentinel effects');
    if(!['wrap','outside'].includes(kind)){
      const b=Buffer.alloc(65536,0xa7);
      if(mode===8&&kind!=='unowned')Buffer.from(word(12)).copy(b,p-g);
      if(mode===8&&kind==='unowned')Buffer.from(word(12)).copy(b,31);
      if(mode!==8&&kind==='readonly')metrics[mode].copy(b,31);
      if(mode!==8&&kind==='missing')metrics[mode].copy(b,65531,0,5);
      eq(Buffer.from(mem.slice(wa,wa+65536)),b,'entire former/current sparse backing');
    }
    stats.storageControl={kind,mode,windowsParityClaim:false};stats.cases++;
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
  return {e,memory,setup,api,thread,prepare,exercise,outputs,controls,sparse,fault,storage,cleanup,shared:()=>shared,put,authorityRead,metrics};
}
async function main(){
  const file=process.argv.slice(2).find(a=>!a.startsWith('--'))||process.env.WINE_TEST_WASM||'build/wine-assembly.wasm';
  const bytes=fs.readFileSync(file),module=new WebAssembly.Module(bytes);
  Object.assign(stats,{moduleSHA256:sha(bytes),fixtureSHA256:sha(image),testSHA256:sha(fs.readFileSync(__filename))});
  const a=await actor(module,5120);let b,failed=true;
  try{
    a.setup();
    if(option('case')!==undefined){a.exercise(a.e,a.outputs()[+option('case')],+(option('mode')||12));failed=false;return;}
    const kind=option('kind'),mode=+(option('mode')||12);
    if(kind){
      if(['tail','pool','inject'].includes(kind))a.fault(kind,mode,+option('cut'),+(option('field')||0));
      else if(kind==='sparse')a.sparse();else if(kind==='controls')a.controls();else a.storage(kind,mode);
      failed=false;return;
    }
    b=await actor(module,5121);b.setup();
    eq(a.memory.buffer.byteLength,512*1024*1024,'A512MiB');eq(b.memory.buffer.byteLength,512*1024*1024,'B512MiB');assert.notEqual(a.memory.buffer,b.memory.buffer);stats.processMemories=2;
    for(const c of [a,b]){
      for(const mode of [8,12,13,14]){
        for(const p of c.outputs().slice(0,mode===8?5:9))c.exercise(c.e,p,mode);
        for(const cut of mode===8?[1,2,3]:[1,2,3,4,5,6,7])
          c.exercise(c.e,c.outputs()[0]-31+4096-cut,mode,{base:c.outputs()[0]-31+4032,size:128});
      }
      for(let tid=1;tid<=16;tid++){
        const t=c.thread(tid);c.prepare(t);eq(c.api(t,'GetCurrentThreadId'),tid,'actual TID');eq(c.api(t,'GetCurrentProcessId'),c.e.get_process_id(),'independent PID');stats.tids.push([c.e.get_process_id(),tid]);
        c.exercise(t,c.outputs()[2+tid%7],[8,12,13,14][tid%4]);
      }
      const t=c.thread(16,true);c.prepare(t);c.exercise(t,c.outputs()[2],8);c.exercise(t,c.outputs()[6],13);stats.rejoins=(stats.rejoins||0)+1;
    }
    const t=b.thread(16,true);b.prepare(t);const owner=sha(new Uint8Array(a.memory.buffer));
    for(const [mode,cut]of [[8,1],[8,2],[8,3],[12,1],[13,5],[14,3]]){
      const p=a.shared()+64-cut,seed=Buffer.alloc(128,0x6d);if(mode===8)Buffer.from(word(14)).copy(seed,p-a.shared());
      a.put(a.e,a.shared(),seed);const expected=Buffer.from(seed);if(mode!==8)a.metrics[mode].copy(expected,p-a.shared());
      eq(b.api(t,'Escape',[0,mode,0,mode===8?p:0,mode===8?0:p]),1,'independent process shared authority');eq(a.authorityRead(a.shared(),128),expected,'owner authority and guards');stats.cases++;
    }
    eq(sha(new Uint8Array(a.memory.buffer)),owner,'no owner linear-memory mirror writes');stats.crossProcess=6;failed=false;
  }finally{b?.cleanup(failed);a.cleanup(failed);stats.closed=true;}
}
async function suite(){
  if(process.argv.some(s=>s==='--whole'||s.startsWith('--case=')||s.startsWith('--kind=')))return main();
  const {spawnSync}=require('node:child_process');const file=process.argv.slice(2).find(a=>!a.startsWith('--'))||process.env.WINE_TEST_WASM||'build/wine-assembly.wasm';
  const modes=[['--whole'],['--kind=sparse'],['--kind=controls'],
    ...[8,12,13,14].flatMap(mode=>[1,3].map(cut=>['--kind=tail','--mode='+mode,'--cut='+cut])),
    ...[12,13,14].flatMap(mode=>[4,5,7].map(cut=>['--kind=tail','--mode='+mode,'--cut='+cut])),
    ...[[8,1],[8,3],[8,4],[12,3],[12,4],[13,4],[13,5],[14,4],[14,7]].map(([mode,cut])=>['--kind=pool','--mode='+mode,'--cut='+cut]),
    ...[[12,0,1],[12,1,3],[13,0,3],[13,1,1],[14,0,1],[14,1,3]].map(([mode,field,cut])=>['--kind=inject','--mode='+mode,'--field='+field,'--cut='+cut]),
    ...['readonly','unowned','missing','wrap','outside'].flatMap(kind=>[8,12].map(mode=>['--kind='+kind,'--mode='+mode]))];
  for(const args of modes){const c=spawnSync(process.execPath,[__filename,file,...args],{stdio:'inherit',timeout:90000});eq(c.error,undefined,'finite fresh process');eq(c.signal,null,'normal process closure');eq(c.status,0,args.join(' '));}
  stats.freshProcesses=modes.length;stats.closed=true;
}
if(require.main===module)suite().then(()=>console.log(JSON.stringify(stats))).catch(error=>{console.error(error.code||'',error.stack||error);console.log(JSON.stringify(stats));process.exitCode=1;});
