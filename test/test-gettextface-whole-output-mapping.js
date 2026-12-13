'use strict';
// Authored public PE: complete GetTextFaceA/W caller output, literal mapper faces.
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
  'GDI32.dll': ['GetTextFaceA','GetTextFaceW','CreateCompatibleDC','DeleteDC','CreateFontA','CreateFontW','GetStockObject','SelectObject','DeleteObject','SaveDC','RestoreDC','GetObjectA'],
  'KERNEL32.dll': ['GetCurrentThreadId', 'GetCurrentProcessId', 'SetLastError', 'GetLastError',
    'HeapCreate', 'HeapAlloc', 'HeapFree', 'HeapDestroy', 'HeapSize', 'HeapValidate',
    'VirtualAlloc', 'VirtualFree', 'VirtualProtect', 'IsBadReadPtr', 'IsBadWritePtr'],
} });
pe.label('entry'); pe.ret(); const image = pe.build('entry');

async function actor(module, pid) {
  let rejectAt = null, rejectOp = 10;
  const trace = [], contexts = [], allocations = [], blocks = [], maps = [];
  function instrument(ctx, host) {
    contexts.push(ctx);
    const original = host.shared_heap;
    host.shared_heap = (...args) => { trace.push(args.map(v => v >>> 0));
      if (rejectAt !== null && args[0] === rejectOp && args[1] >>> 0 === rejectAt) {
        const error = new Error('injected output preflight refusal'); error.code = 'ESHAREDHEAP_ACCESS'; throw error;
      }
      return original(...args);
    };
  }
  const f = await bootRenderHarness({ prebuiltModule: module,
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
    if (name.startsWith('GetTextFace')) eq(read(t, stack, 2048), frame, 'whole text-face call stack');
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

  const fonts=[],dcs=[];
  const specs=[['Arial','Arial'],['Times New Roman','Times New Roman'],['Courier New','Courier New'],['System','System'],['Fixedsys','Fixedsys'],['FONT','Comic Sans MS']];
  const encoded=(s,w)=>Buffer.from(s+'\0',w?'utf16le':'latin1');
  const effects=()=>trace.map(r=>r.slice(0,3));
  // Shared WCHARs are checked then written; A publishes individual bytes.
  const sequence=(p,n,w)=>Array.from({length:n},(_,i)=>w?
    [[10,p+i*2,1],[10,p+i*2+1,1],[11,p+i*2,1],[11,p+i*2+1,1]]:[[11,p+i,1]]).flat();
  function sa(n){const p=api(e,'HeapAlloc',[heap,8,n]);assert(p);blocks.push(p);return p;}
  function setup(){
    heap=api(e,'HeapCreate',[0x04000000,4096,0]);assert(heap);
    shared=sa(64);eq(sa(64),shared+64,'independent adjacent shared allocations');
    for(const p of blocks){eq(api(e,'HeapSize',[heap,0,p]),64,'actual size');eq(api(e,'HeapValidate',[heap,0,p]),1,'live allocation');}
    specs.forEach(([requested],i)=>{
      let h;
      if(i===3||i===4)h=api(e,'GetStockObject',[i===3?13:16]);
      else{const name=alloc(128);put(e,name,encoded(requested,i===1));h=api(e,i===1?'CreateFontW':'CreateFontA',[-16,0,0,0,400,0,0,0,0,0,0,0,i===5?0x40:0,name]);}
      assert(h);fonts.push(h);
    });
    for(let i=0;i<2;i++){const dc=api(e,'CreateCompatibleDC',[0]);assert(dc);dcs.push(dc);api(e,'SelectObject',[dc,fonts[i]]);}
    prepare(e);
  }
  function exercise(t,p,w=false,{base=p>=0x80000000?shared:direct,size=128,count=32,font=0,dc=dcs[0]}={}){
    const seed=Buffer.from(Array.from({length:size},(_,i)=>(97+i*31)&255));put(t,base,seed);
    eq(read(t,base,size),seed,'concrete valid RW all bytes');
    const name=specs[font][1],sizing=!p||!count,n=sizing?name.length+1:Math.min(name.length,count-1);
    const output=sizing?Buffer.alloc(0):encoded(name.slice(0,n),w),expected=Buffer.from(seed);if(!sizing)output.copy(expected,p-base);
    api(t,'SelectObject',[dc,fonts[font]]);
    stats.current={pid,tid:t.get_current_thread_id(),p,w,count,font};stats.cases++;
    api(t,'SetLastError',[0x76543210]);trace.length=0;let seen;
    try{eq(api(t,w?'GetTextFaceW':'GetTextFaceA',[dc,count,p]),n,'return');seen=effects();}
    catch(error){stats.validRWFailure={before:seed.toString('hex'),after:p>=0x80000000?authorityRead(base,size).toString('hex'):null,authority:effects()};throw error;}
    eq(api(t,'GetLastError'),0x76543210,'LastError unchanged');eq(read(t,base,size),expected,'literal output and complete guards');
    if(p>=0x80000000&&!option('observe'))eq(seen,sequence(p,sizing?0:n+1,w),'ordered character preflight/write including terminator');
  }
  function controls(){
    for(let font=0;font<specs.length;font++)for(const w of [false,true]){
      for(const count of [0,1,2,4,specs[font][1].length,specs[font][1].length+1,32])
        exercise(e,direct+17,w,{font,count});
      exercise(e,0,w,{font});exercise(e,shared+16,w,{font});
    }
    for(const w of [false,true]){
      exercise(e,shared+4096,w,{count:0}); // Ignored invalid output in sizing form.
      for(const count of [1,2,4])exercise(e,shared+63,w,{count});
    }
    // Existing FF_SCRIPT/FONT mapping: requested LOGFONT differs from realization.
    api(e,'GetObjectA',[fonts[5],60,direct]);eq(read(e,direct+28,5),Buffer.from('FONT\0'),'requested face retained');
    api(e,'SelectObject',[dcs[0],fonts[0]]);eq(api(e,'SaveDC',[dcs[0]]),1,'SaveDC');
    exercise(e,shared+(option('contained-controls')?16:63),true,{font:1});eq(api(e,'RestoreDC',[dcs[0],-1]),1,'RestoreDC');
    put(e,direct,Buffer.alloc(128,0xa7));eq(api(e,'GetTextFaceW',[dcs[0],32,direct+7]),5,'restored count');eq(read(e,direct+7,12),encoded('Arial',true),'restored selected font');
    exercise(e,direct+17,false,{font:2,dc:dcs[1]});stats.cases++;
  }
  function sparse(){
    for(const p of [0x30000000,0x30800000,0x30010000]){eq(api(e,'VirtualAlloc',[p,65536,0x3000,4]),p,'real sparse mapping');maps.push(p);}
    const physical=maps.map(p=>e.guest_to_wasm(p)>>>0);assert.notEqual(physical[2],physical[0]+65536,'discontinuous backing');
    for(const w of [false,true])for(const cut of w?[1,2,3,10,11]:[1,3,5]){
      const p=0x30010000-cut,before=physical.map(wa=>Buffer.from(mem.slice(wa,wa+65536)));
      exercise(e,p,w,{base:0x3000ffc0,size:128});
      const expected=before.map(b=>Buffer.from(b)),seed=Buffer.from(Array.from({length:128},(_,i)=>(97+i*31)&255));
      for(let i=0;i<128;i++){const g=0x3000ffc0+i,j=g<0x30010000?0:2;expected[j][g-maps[j]]=seed[i];}
      for(const [i,v]of encoded('Arial',w).entries()){const g=p+i,j=g<0x30010000?0:2;expected[j][g-maps[j]]=v;}
      physical.forEach((wa,j)=>eq(Buffer.from(mem.slice(wa,wa+65536)),expected[j],'entire sparse backing including physical decoy'));
    }
  }
  function fault(kind,w,cut){
    const pool=kind==='pool',writeFault=kind==='writefault',injected=kind==='inject'||writeFault,width=w?2:1,output=encoded('Arial',w);
    const tail=sa(pool?0x81000000-shared-128:64),end=pool?0x81000000:tail+64;eq(tail,shared+128,'actual next allocation');
    const p=injected?shared+59:end-cut,base=injected?shared:p-8,size=injected?128:end-base;
    put(e,base,Buffer.alloc(size,0xa7));const before=authorityRead(base,size),expected=Buffer.from(before);
    const t=thread(16);prepare(t);eq(api(t,'GetCurrentThreadId'),16,'fault actual TID');
    if(injected){rejectAt=p+cut;rejectOp=w&&!writeFault?10:11;}
    const completed=w&&!writeFault?Math.floor(cut/2)*2:cut;
    output.copy(expected,p-base,0,Math.min(completed,output.length));
    const sink=Buffer.from(mem.slice(0,256));trace.length=0;
    // Authority failure ends the receiver; inspect only host-owned bytes afterwards.
    const fails=!(pool&&!w);
    eq(api(t,w?'GetTextFaceW':'GetTextFaceA',[dcs[0],32,p],fails),fails?null:5,'terminal fault or ordinary suffix return');
    eq(authorityRead(base,size),expected,'all completed bytes/characters survive later rejection');
    const seen=sequence(p,Math.floor(cut/width),w);
    if(w){
      const start=p+Math.floor(cut/2)*2;
      for(let i=0;i<(writeFault?2:cut%2+1);i++)seen.push([10,start+i,1]);
      if(writeFault)for(let i=0;i<=cut%2;i++)seen.push([11,start+i,1]);
    }
    else if(fails)seen.push([11,p+cut,1]);
    if(!option('observe'))eq(effects(),seen,'exact first fault and ordered prefix');
    eq(Buffer.from(mem.slice(0,256)),sink,'shared-start unit never spills into sentinel');
    stats.fault={kind,w,cut,before:before.toString('hex'),after:authorityRead(base,size).toString('hex'),effects:effects()};stats.cases++;
  }
  function unmapped(w){
    const g=0x30000000;eq(api(e,'VirtualAlloc',[g,65536,0x3000,4]),g,'real sparse allocation');maps.push(g);
    const wa=e.guest_to_wasm(g)>>>0;put(e,g,Buffer.alloc(65536,0xa7));
    const p=g+65536-3,output=encoded('Arial',w),sink=e.guest_to_wasm(0)>>>0,before=Buffer.from(mem.slice(0,256));
    const expected=Buffer.alloc(65536,0xa7);output.copy(expected,65533,0,3);
    // Existing ordinary unmapped sentinel behavior is byte ordered.
    if(w){before[sink]=0;before[sink+1]=0;}else before[sink]=0;
    eq(api(e,w?'GetTextFaceW':'GetTextFaceA',[dcs[0],32,p]),5,'unmapped existing return');
    eq(Buffer.from(mem.slice(wa,wa+65536)),expected,'valid sparse prefix');eq(Buffer.from(mem.slice(0,256)),before,'existing sentinel suffix');stats.cases++;
  }
  function cleanup(abandon=false){
    if(!terminal&&!abandon){
      for(const dc of dcs)eq(api(e,'DeleteDC',[dc]),1,'release DC');
      fonts.forEach((h,i)=>{if(i!==3&&i!==4)eq(api(e,'DeleteObject',[h]),1,'release font');});
      for(const p of maps.reverse())eq(api(e,'VirtualFree',[p,0,0x8000]),1,'release sparse');
      for(const p of blocks.reverse())eq(api(e,'HeapFree',[heap,0,p]),1,'free shared');
      eq(api(e,'HeapDestroy',[heap]),1,'heap closed');for(const p of allocations.reverse())eq(e.guest_free(p),1,'free ordinary');
    }
    contexts.forEach(ctx=>{ctx.stopAudio?.();ctx.vfs?.closeAllDiskHandles();});
  }
  return {e,memory,setup,api,thread,prepare,exercise,controls,sparse,fault,unmapped,cleanup,shared:()=>shared,direct,put,authorityRead,dcs};
}
async function main(){
  const file=process.argv.slice(2).find(a=>!a.startsWith('--'))||process.env.WINE_TEST_WASM||'build/wine-assembly.wasm';
  const bytes=fs.readFileSync(file),module=new WebAssembly.Module(bytes);
  Object.assign(stats,{moduleSHA256:sha(bytes),fixtureSHA256:sha(image),testSHA256:sha(fs.readFileSync(__filename))});
  const a=await actor(module,5132);let b,failed=true;
  try{
    a.setup();const w=option('wide')!=='0',kind=option('kind');
    if(kind){
      if(kind==='shared')a.exercise(a.e,a.shared()+64-Number(option('cut')),w);
      else if(kind==='ordinary')a.exercise(a.e,a.direct+17,w);
      else if(kind==='contained')a.exercise(a.e,a.shared()+16,w);
      else if(kind==='sparse')a.sparse();else if(kind==='controls')a.controls();else if(kind==='unmapped')a.unmapped(w);
      else a.fault(kind,w,+option('cut'));failed=false;return;
    }
    b=await actor(module,5133);b.setup();
    eq(a.memory.buffer.byteLength,512*1024*1024,'A512MiB');eq(b.memory.buffer.byteLength,512*1024*1024,'B512MiB');assert.notEqual(a.memory.buffer,b.memory.buffer);stats.processMemories=2;
    for(const c of [a,b]){
      // One short literal face covers every output byte boundary without a font/count Cartesian product.
      for(const wide of [false,true])for(let cut=1;cut<(wide?12:6);cut++)c.exercise(c.e,c.shared()+64-cut,wide);
      for(const wide of [false,true])for(const cut of wide?[1,11]:[1,5])
        c.exercise(c.e,c.direct+4096-cut,wide,{base:c.direct+4032});
      for(let tid=1;tid<=16;tid++){
        const t=c.thread(tid);c.prepare(t);eq(c.api(t,'GetCurrentThreadId'),tid,'actual TID');eq(c.api(t,'GetCurrentProcessId'),c.e.get_process_id(),'independent PID');stats.tids.push([c.e.get_process_id(),tid]);
        c.exercise(t,c.shared()+64-[1,2,3,10,11][tid%5],!!(tid%2),{font:tid%6});
      }
      const t=c.thread(16,true);c.prepare(t);c.exercise(t,c.shared()+63,true,{font:2});c.exercise(t,c.shared()+59,false,{font:1});stats.rejoins=(stats.rejoins||0)+1;
    }
    const t=b.thread(16,true);b.prepare(t);const owner=sha(new Uint8Array(a.memory.buffer));
    for(const [wide,cut]of [[false,1],[false,5],[true,1],[true,2],[true,3],[true,11]]){
      const p=a.shared()+64-cut,seed=Buffer.alloc(128,0x6d),expected=Buffer.from(seed),output=Buffer.from('Arial\0',wide?'utf16le':'latin1');output.copy(expected,p-a.shared());
      a.put(a.e,a.shared(),seed);b.exercise(t,b.direct+17,wide);
      eq(b.api(t,wide?'GetTextFaceW':'GetTextFaceA',[b.dcs[0],32,p]),5,'cross-process return');
      eq(a.authorityRead(a.shared(),128),expected,'cross-process authoritative output and guards');stats.cases++;
    }
    eq(sha(new Uint8Array(a.memory.buffer)),owner,'owner private linear memory untouched');stats.crossProcess=6;failed=false;
  }finally{b?.cleanup(failed);a.cleanup(failed);stats.closed=true;}
}
async function suite(){
  if(process.argv.some(s=>s==='--whole'||s.startsWith('--kind=')))return main();
  const {spawnSync}=require('node:child_process');const file=process.argv.slice(2).find(a=>!a.startsWith('--'))||process.env.WINE_TEST_WASM||'build/wine-assembly.wasm';
  const modes=[['--whole'],['--kind=sparse'],['--kind=controls'],
    ...[0,1].flatMap(w=>['tail','pool','inject'].flatMap(kind=>(w?[1,3,11]:[1,5]).map(cut=>['--kind='+kind,'--wide='+w,'--cut='+cut]))),
    ...[1,11].map(cut=>['--kind=writefault','--wide=1','--cut='+cut]),
    ...[0,1].map(w=>['--kind=unmapped','--wide='+w])];
  for(const args of modes){const c=spawnSync(process.execPath,[__filename,file,...args],{stdio:'inherit',timeout:90000});eq(c.error,undefined,'finite fresh process');eq(c.signal,null,'normal process closure');eq(c.status,0,args.join(' '));}
  stats.freshProcesses=modes.length;stats.closed=true;
}
if(require.main===module)suite().then(()=>console.log(JSON.stringify(stats))).catch(error=>{console.error(error.code||'',error.stack||error);console.log(JSON.stringify(stats));process.exitCode=1;});

