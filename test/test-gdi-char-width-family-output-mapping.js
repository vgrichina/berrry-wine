'use strict';
// Authored public PE: GetCharWidth32A/W and legacy GetCharWidthA/W INT arrays.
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
const originalFont = fs.readFileSync(require('node:path').join(__dirname,'fixtures/ttc-ebdt/bitmap.ttf'));
assert.equal(sha(originalFont),'d3592211c34594d3bb37e72c987dd05cd01f2c47210f508639ad43d4f1ebc81d');
const word = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24];
const option = name => process.argv.find(s => s.startsWith('--' + name + '='))?.split('=')[1];
const names = ['GetCharWidth32A','GetCharWidth32W','GetCharWidthA','GetCharWidthW'];
const selectedAPI = option('api') || names[1];
const stats = { cases: 0, checks: 0, tids: [], closed: false };
function eq(a, b, label) { stats.checks++; assert.deepEqual(a, b, label + ' ' + JSON.stringify(stats.current)); }
const pe = new MiniPe({ imports: {
  'GDI32.dll': [...names,'CreateCompatibleDC','DeleteDC','GetStockObject','CreateFontW','SelectObject','DeleteObject','SetMapMode','SetWindowExtEx','SetViewportExtEx'],
  'KERNEL32.dll': ['GetCurrentThreadId', 'GetCurrentProcessId', 'SetLastError', 'GetLastError',
    'HeapCreate', 'HeapAlloc', 'HeapFree', 'HeapDestroy', 'HeapSize', 'HeapValidate',
    'VirtualAlloc', 'VirtualFree', 'VirtualProtect', 'IsBadReadPtr', 'IsBadWritePtr'],
} });
pe.label('entry'); pe.ret(); const image = pe.build('entry');

async function actor(module, pid) {
  let rejectAt = null, rejectRead = 0;
  const trace = [], contexts = [], allocations = [], blocks = [], maps = [];
  function instrument(ctx, host) {
    contexts.push(ctx);
    const original = host.shared_heap;
    host.shared_heap = (...args) => { trace.push(args.map(v => v >>> 0));
      if (rejectAt !== null && args[0] === 10 && args[1] >>> 0 === rejectAt && ++rejectRead === 1) {
        const error = new Error('injected output preflight refusal'); error.code = 'ESHAREDHEAP_ACCESS'; throw error;
      }
      return original(...args);
    };
  }
  const f = await bootRenderHarness({ fonts: 'bitmap', prebuiltModule: module,
    beforeInstantiate(ctx, host) { ctx.sharedHeapOperation = systemOperation; instrument(ctx, host); } });
  const { memory, exports: e, hostCtx, renderer } = f;
  Object.assign(hostCtx, { instance: f.instance, wasmMemory: memory, processId: pid });
  hostCtx.vfs.files.set('c:\\windows\\fonts\\width-fixture.ttf', {data:new Uint8Array(originalFont),attrs:0x20});
  const mem = new Uint8Array(memory.buffer);
  mem.set(image, e.get_staging()); checkLoadPeEntry(e.load_pe(image.length));
  e.set_api_log(0); e.set_process_id(pid);
  let terminal = false, heap, shared, memoryDC, oldFont;
  const fonts=[];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const put = (t, p, b) => b.forEach((v, i) => t.guest_write8(p + i, v));
  const read = (t, p, n) => Buffer.from(Array.from({ length: n }, (_, i) => t.guest_read8(p + i)));
  const authorityRead = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => systemOperation(10, p + i, 1, 0, 0).value));
  const direct = alloc(65536*4+32), stateProbe = alloc(32), frames = new Map();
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
    if (names.includes(name)) eq(read(t, stack, 2048), frame, 'whole width call stack');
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
  // CC0 bitmap.ttf at 12ppem: space=4, A..E/G=9; F has no
  // embedded bitmap and uses its authored 7px outline advance. This
  // deliberately varied oracle comes from the asset, never a width query.
  // Terminal=8 and explicit Fixedsys at 24px=16 are established stock cells.
  function oracle(name,k,ch) {
    if(k!==1)return [8,0,16,16][k];
    if(name.endsWith('A'))ch&=255;
    if(ch===32)return 4;
    if(ch===0x4e46 || ch>=65&&ch<=71&&ch!==70)return 9;
    return 7;
  }
  function configure(t,k=0) {
    assert(api(t,'SelectObject',[memoryDC,fonts[k]]),'public font selection');
    api(t,'SetMapMode',[memoryDC,k===3?8:1]);
    api(t,'SetWindowExtEx',[memoryDC,1,1,0]);
    api(t,'SetViewportExtEx',[memoryDC,k===3?2:1,k===3?2:1,0]);
  }
  function sa(n){const p=api(e,'HeapAlloc',[heap,8,n]);assert(p);blocks.push(p);return p;}
  function setup() {
    memoryDC=api(e,'CreateCompatibleDC',[0]);assert(memoryDC);
    fonts.push(api(e,'GetStockObject',[10]));
    const name=alloc(64);put(e,name,Buffer.from('Fixture Bitmap\0','utf16le'));
    for(const height of [-12,-24]){
      if(height===-24)put(e,name,Buffer.from('Fixedsys\0','utf16le'));
      const h=api(e,'CreateFontW',[height,0,0,0,400,0,0,0,0,0,0,0,0,name]);assert(h);fonts.push(h);
    }
    fonts.push(fonts[0]);oldFont=api(e,'SelectObject',[memoryDC,fonts[0]]);assert(oldFont);
    heap=api(e,'HeapCreate',[0x04000000,4096,0]);assert(heap);
    shared=sa(64);eq(sa(64),shared+64,'independent adjacent shared allocations');
    for(const p of blocks){eq(api(e,'HeapSize',[heap,0,p]),64,'actual size');eq(api(e,'HeapValidate',[heap,0,p]),1,'live allocation');}
    configure(e);prepare(e);
  }
  // Each scalar cut, plus an aligned cut between two array elements.
  const outputs=()=>[direct+31,shared+16,shared+63,shared+62,shared+61,shared+60];
  function sequence(p,fields){return Array.from({length:fields},(_,j)=>[
    ...Array.from({length:4},(_,i)=>[10,p+j*4+i,1]),
    ...Array.from({length:4},(_,i)=>[11,p+j*4+i,1])]).flat();}
  function query(t,p,k=1,{base,size=128,count=7,name=selectedAPI,first=65}={}) {
    configure(t,k);const isShared=p>=0x80000000&&p<0x81000000;base??=isShared?shared:direct;
    const seed=Buffer.from(Array.from({length:size},(_,i)=>(97+i*31)&255));put(t,base,seed);
    eq(read(t,base,size),seed,'concrete valid RW every byte');
    const expected=Buffer.from(seed);
    for(let j=0;j<count;j++)expected.writeInt32LE(oracle(name,k,first+j),p-base+j*4);
    stats.current={pid,tid:t.get_current_thread_id(),p,k,name,count,first};stats.cases++;
    api(t,'SetLastError',[0x76543210]);trace.length=0;let effects;
    try{eq(api(t,name,[memoryDC,first,first+count-1,p]),1,'BOOL');effects=trace.map(r=>r.slice(0,3));}
    catch(error){stats.validRWFailure={before:seed.toString('hex'),after:isShared?authorityRead(base,size).toString('hex'):null,authority:trace.map(r=>r.slice(0,3))};throw error;}
    eq(api(t,'GetLastError'),0x76543210,'LastError unchanged');
    eq(read(t,base,size),expected,'independent ordered widths and entire guards');
    if(isShared&&!option('observe'))eq(effects,sequence(p,count),'one complete INT then next character');
  }
  function admission(){
    for(const name of names){
      for(const [first,last,p] of [[65,65,0],[67,65,shared+61],[0,65536,shared+61],[0xffffffff,0,shared+61],[0,65535,0]]){
        const before=authorityRead(shared,128);trace.length=0;
        eq(api(e,name,[memoryDC,first,last,p]),0,'NULL/range admission');eq(trace,[],'no output access');eq(authorityRead(shared,128),before,'admission guards');stats.cases++;
      }
      query(e,direct+31,1,{name,count:1,first:name.endsWith('A')?0x141:0x4e46});
      query(e,direct+31,1,{name,count:1,first:32});
      // The helper admits a span of 65535, without a separate codepoint cap.
      query(e,direct+31,0,{name,count:1,first:0x10000});
      query(e,direct+31,0,{name,count:65536,base:direct,size:65536*4+32});
    }
  }
  function sparse(){
    for(const p of [0x30000000,0x30800000,0x30010000]){eq(api(e,'VirtualAlloc',[p,65536,0x3000,4]),p,'real sparse mapping');maps.push(p);}
    assert.notEqual(e.guest_to_wasm(maps[2]),e.guest_to_wasm(maps[0])+65536,'discontinuous backing');
    const decoy=e.guest_to_wasm(maps[1]),before=Buffer.from(mem.slice(decoy,decoy+65536));
    for(const name of names)for(const cut of [1,2,3,4,7])query(e,0x30010000-cut,1,{base:0x3000ffe0,size:96,name});
    eq(Buffer.from(mem.slice(decoy,decoy+65536)),before,'entire physical-neighbor decoy unchanged');
  }
  function fault(field,cut,injected=false,pool=false){
    configure(e,1);const tail=sa(pool?0x81000000-shared-128:64),end=pool?0x81000000:tail+64;
    eq(tail,shared+128,'actual next allocation');
    const p=end-field*4-(injected?4:cut),base=p-8,n=end-base;put(e,base,Buffer.alloc(n,0xa7));
    if(injected){rejectAt=p+field*4+cut;rejectRead=0;}
    const before=authorityRead(base,n),expected=Buffer.from(before);
    for(let j=0;j<field;j++)expected.writeInt32LE(oracle(selectedAPI,1,65+j),8+j*4);
    const t=e;init(t,16);prepare(t);eq(api(t,'GetCurrentThreadId'),16,'fault actual TID');trace.length=0;
    api(t,selectedAPI,[memoryDC,65,65+field,p],true);
    eq(authorityRead(base,n),expected,'completed characters retained, faulting scalar untouched');
    eq(trace.map(r=>r.slice(0,3)),[...sequence(p,field),...Array.from({length:cut+1},(_,i)=>[10,p+field*4+i,1])],'ordered scalar preflight failure');
    stats.fault={field,cut,injected,pool,before:before.toString('hex'),after:authorityRead(base,n).toString('hex')};
  }
  function storage(kind){
    const p=0x30400000;eq(api(e,'VirtualAlloc',[p,4096,0x3000,4]),p,'actual mapping');maps.push(p);
    put(e,p,Buffer.alloc(4096,0xa7));const physical=e.guest_to_wasm(p),before=Buffer.from(mem.slice(physical,physical+4096));
    if(kind==='readonly'){
      eq(api(e,'VirtualProtect',[p,4096,2,stateProbe]),1,'actual readonly metadata');
      eq(api(e,'IsBadReadPtr',[p+31,28]),0,'readable');eq(api(e,'IsBadWritePtr',[p+31,28]),1,'unwritable');
      for(let j=0;j<7;j++)before.writeInt32LE(oracle(selectedAPI,1,65+j),31+j*4);
    }else{
      eq(api(e,'VirtualFree',[p,0,0x8000]),1,'release ownership');maps.pop();
      eq(api(e,'IsBadReadPtr',[p+31,28]),1,'unowned');
    }
    configure(e,1);eq(api(e,selectedAPI,[memoryDC,65,71,p+31]),1,'preserved ordinary storage policy');
    eq(Buffer.from(mem.slice(physical,physical+4096)),before,'ordinary backing effects');
    stats.storage={kind,validRW:false,windowsParityClaim:false};
  }
  function poolBoundary(){
    eq(sa(0x81000000-shared-128),shared+128,'live backing through pool end');
    query(e,0x81000000-28,1,{base:0x81000000-32,size:32});
    configure(e,1);const p=0x81000000-4,sink=e.guest_to_wasm(0),v=new DataView(memory.buffer);
    const sentinel=Buffer.from(mem.slice(sink,sink+32));
    eq(api(e,selectedAPI,[memoryDC,69,70,p]),1,'each INT starting address selects authority');
    eq(authorityRead(p,4),Buffer.from(word(9)),'completed last shared INT');
    sentinel.writeInt32LE(7,0);eq(Buffer.from(mem.slice(sink,sink+32)),sentinel,'next INT retains ordinary sink policy');
    eq(v.getInt32(sink,true),7,'ordinary next scalar');stats.poolBoundary=true;
  }
  function invalidFont(){
    const dead=memoryDC;eq(api(e,'DeleteDC',[memoryDC]),1,'delete DC');memoryDC=0;
    for(const dc of [0,0x7fffffff,dead])for(const name of names){
      const p=shared+61,seed=Buffer.alloc(128,0xa7),expected=Buffer.from(seed);put(e,shared,seed);expected.fill(0,61,73);
      api(e,'SetLastError',[0x76543210]);trace.length=0;
      eq(api(e,name,[dc,65,67,p]),1,'retained missing DC zero measurement');
      eq(trace.map(r=>r.slice(0,3)),sequence(p,3),'ordered zero widths');
      eq(authorityRead(shared,128),expected,'zero widths and guards');eq(api(e,'GetLastError'),0x76543210,'missing DC LastError');stats.cases++;
    }
  }
  function cleanup(abandon=false){
    if(!terminal&&!abandon){
      if(memoryDC){api(e,'SelectObject',[memoryDC,oldFont]);eq(api(e,'DeleteDC',[memoryDC]),1,'delete DC');}
      for(const h of fonts.slice(1,3))eq(api(e,'DeleteObject',[h]),1,'delete HFONT');
      for(const p of maps.reverse())eq(api(e,'VirtualFree',[p,0,0x8000]),1,'release sparse');
      for(const p of blocks.reverse())eq(api(e,'HeapFree',[heap,0,p]),1,'free shared');
      eq(api(e,'HeapDestroy',[heap]),1,'heap closed');
      for(const p of allocations.reverse())eq(e.guest_free(p),1,'free ordinary');
    }
    contexts.forEach(ctx=>{ctx.stopAudio?.();ctx.vfs?.closeAllDiskHandles();});
  }
  return {e,memory,setup,api,thread,prepare,query,outputs,admission,sparse,fault,cleanup,invalidFont,storage,poolBoundary,
    shared:()=>shared,put,authorityRead,configure,oracle,dc:()=>memoryDC};
}
async function main(){
  const file=process.argv.slice(2).find(a=>!a.startsWith('--'))||process.env.WINE_TEST_WASM||'build/wine-assembly.wasm';
  const bytes=fs.readFileSync(file),module=new WebAssembly.Module(bytes);
  Object.assign(stats,{moduleSHA256:sha(bytes),fixtureSHA256:sha(image),testSHA256:sha(fs.readFileSync(__filename))});
  const a=await actor(module,5088);let b,failed=true;
  try{
    a.setup();
    if(option('case')!==undefined){a.query(a.e,a.outputs()[+option('case')],1,{count:+(option('count')||7)});failed=false;return;}
    const kind=option('kind');if(kind){
      if(['fault','inject','pool'].includes(kind))a.fault(+option('field'),+option('cut'),kind==='inject',kind==='pool');
      else if(kind==='sparse')a.sparse();else if(kind==='admission')a.admission();
      else if(['readonly','unowned'].includes(kind))a.storage(kind);
      else if(kind==='pool-boundary')a.poolBoundary();else a.invalidFont();
      failed=false;return;
    }
    // Stock cells are used on newly joined instances: fixture-face caches
    // remain in their owning instance, as in the existing ABC family test.
    b=await actor(module,5089);b.setup();
    eq(a.memory.buffer.byteLength,512*1024*1024,'A512MiB');eq(b.memory.buffer.byteLength,512*1024*1024,'B512MiB');assert.notEqual(a.memory.buffer,b.memory.buffer);stats.processMemories=2;
    for(const c of [a,b]){
      for(const name of names)for(const p of c.outputs())c.query(c.e,p,1,{name});
      for(let tid=1;tid<=16;tid++){
        const t=c.thread(tid);c.prepare(t);eq(c.api(t,'GetCurrentThreadId'),tid,'actual TID');eq(c.api(t,'GetCurrentProcessId'),c.e.get_process_id(),'independent PID');stats.tids.push([c.e.get_process_id(),tid]);
        c.query(t,c.outputs()[2+tid%3],0,{name:names[(tid-1)%4],count:tid%2?1:7});
      }
      const t=c.thread(16,true);c.prepare(t);c.query(t,c.outputs()[2],0);stats.rejoins=(stats.rejoins||0)+1;
      for(const name of names)for(const k of [0,2,3])c.query(c.e,c.outputs()[1],k,{name});
    }
    const t=b.thread(16,true);b.prepare(t);b.configure(t,0);const owner=sha(new Uint8Array(a.memory.buffer));
    for(const name of names)for(const p of a.outputs().slice(2,5)){
      const seed=Buffer.alloc(128,0x6d),expected=Buffer.from(seed);a.put(a.e,a.shared(),seed);
      for(let j=0;j<7;j++)expected.writeInt32LE(8,p-a.shared()+j*4);
      eq(b.api(t,name,[b.dc(),65,71,p]),1,'cross-process independently owned shared output');eq(a.authorityRead(a.shared(),128),expected,'owner authority and guards');stats.cases++;
    }
    eq(sha(new Uint8Array(a.memory.buffer)),owner,'no owner linear-memory mirror writes');stats.crossProcess=12;failed=false;
  }finally{b?.cleanup(failed);a.cleanup(failed);stats.closed=true;}
}
async function suite(){
  if(process.argv.some(s=>s==='--whole'||s.startsWith('--case=')||s.startsWith('--kind=')))return main();
  const {spawnSync}=require('node:child_process');const file=process.argv.slice(2).find(a=>!a.startsWith('--'))||process.env.WINE_TEST_WASM||'build/wine-assembly.wasm';
  // Bounded representative matrix, not a Cartesian product of TIDs/processes.
  const modes=[['--whole'],['--kind=sparse'],['--kind=admission'],['--kind=font'],
    ['--kind=readonly'],['--kind=unowned'],['--kind=pool-boundary'],
    ...names.flatMap((name,i)=>[
      ['--kind=fault','--field='+i,'--cut='+(i%3+1)],
      ['--kind=inject','--field='+i,'--cut='+(i%3+1)],
      ['--kind=pool','--field='+i,'--cut=3'],
    ].map(args=>['--api='+name,...args]))];
  for(const args of modes){const c=spawnSync(process.execPath,[__filename,file,...args],{stdio:'inherit',timeout:90000});eq(c.error,undefined,'finite fresh process');eq(c.signal,null,'normal process closure');eq(c.status,0,args.join(' '));}
  stats.freshProcesses=modes.length;stats.closed=true;
}
if(require.main===module)suite().then(()=>console.log(JSON.stringify(stats))).catch(error=>{console.error(error.code||'',error.stack||error);console.log(JSON.stringify(stats));process.exitCode=1;});
