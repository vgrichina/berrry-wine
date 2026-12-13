'use strict';
// Authored public PE: both GetCharABCWidths APIs, complete ordered ABC output.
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
const selectedAPI = option('api') || 'GetCharABCWidthsW';
const stats = { cases: 0, checks: 0, tids: [], closed: false };
function eq(a, b, label) { stats.checks++; assert.deepEqual(a, b, label + ' ' + JSON.stringify(stats.current)); }
const pe = new MiniPe({ imports: {
  'GDI32.dll': ['GetCharABCWidthsA','GetCharABCWidthsW','CreateCompatibleDC','DeleteDC','GetStockObject','CreateFontW','SelectObject','DeleteObject','SetMapMode','SetWindowExtEx','SetViewportExtEx'],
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
  hostCtx.vfs.files.set('c:\\windows\\fonts\\abc-fixture.ttf', {data:new Uint8Array(originalFont),attrs:0x20});
  const mem = new Uint8Array(memory.buffer);
  mem.set(image, e.get_staging()); checkLoadPeEntry(e.load_pe(image.length));
  e.set_api_log(0); e.set_process_id(pid);
  let terminal = false, heap, shared, memoryDC, oldFont;
  const fonts=[];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const put = (t, p, b) => b.forEach((v, i) => t.guest_write8(p + i, v));
  const read = (t, p, n) => Buffer.from(Array.from({ length: n }, (_, i) => t.guest_read8(p + i)));
  const authorityRead = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => systemOperation(10, p + i, 1, 0, 0).value));
  const direct = alloc(4096), stateProbe = alloc(32), frames = new Map();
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
    if (name.startsWith('GetCharABCWidths')) eq(read(t, stack, 2048), frame, 'whole POINT call stack');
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
  // The authored bitmap.ttf EBLC/EBDT small metrics at 12ppem are
  // bearing=-1, ink=5, advance=9 => C=5. Explicit Fixedsys at 24px
  // has a 16px cell, independently established in test-char-abc-mapping.cjs.
  // ANSI intentionally retains its advance-only backend: (0,advance,0).
  function configure(t,k=0) {
    assert(api(t,'SelectObject',[memoryDC,fonts[k]]),'public font selection');
    api(t,'SetMapMode',[memoryDC,k===3?8:1]);
    api(t,'SetWindowExtEx',[memoryDC,1,1,0]);
    api(t,'SetViewportExtEx',[memoryDC,k===3?2:1,k===3?2:1,0]);
  }
  function oracle(name,k) {
    const advance=[8,9,16,16][k];
    return name.endsWith('A')?[0,advance,0]:k===1?[-1,5,5]:[0,advance,0];
  }
  function setup() {
    memoryDC=api(e,'CreateCompatibleDC',[0]);assert(memoryDC);
    fonts.push(api(e,'GetStockObject',[10]));
    const name=alloc(64);put(e,name,Buffer.from('Fixture Bitmap\0','utf16le'));
    for(const height of [-12,-24]){if(height===-24)put(e,name,Buffer.from('Fixedsys\0','utf16le'));const h=api(e,'CreateFontW',[height,0,0,0,400,0,0,0,0,0,0,0,0,name]);assert(h);fonts.push(h);}
    fonts.push(fonts[0]);oldFont=api(e,'SelectObject',[memoryDC,fonts[0]]);assert(oldFont);
    heap=api(e,'HeapCreate',[0x04000000,4096,0]);assert(heap);
    shared=sa(64);eq(sa(64),shared+64,'independent adjacent shared allocations');
    for(const p of blocks){eq(api(e,'HeapSize',[heap,0,p]),64,'actual size');eq(api(e,'HeapValidate',[heap,0,p]),1,'live allocation');}
    configure(e);prepare(e);
  }
  function sa(n){const p=api(e,'HeapAlloc',[heap,8,n]);assert(p);blocks.push(p);return p;}
  // Nine cuts cover every byte inside A, B and C of the first character.
  const outputs=()=>[direct+31,shared+16,...Array.from({length:11},(_,i)=>shared+63-i)];
  function sequence(p,fields){return Array.from({length:fields},(_,j)=>[
    ...Array.from({length:4},(_,i)=>[10,p+j*4+i,1]),
    ...Array.from({length:4},(_,i)=>[11,p+j*4+i,1])]).flat();}
  function query(t,p,k=1,{base,size=128,count=3,name=selectedAPI,first=65,dc=memoryDC}={}) {
    configure(t,k);const isShared=p>=0x80000000&&p<0x81000000;base??=isShared?shared:direct;
    const seed=Buffer.from(Array.from({length:size},(_,i)=>(97+i*31)&255));put(t,base,seed);
    eq(read(t,base,size),seed,'concrete valid RW every byte');
    const expected=Buffer.from(seed),abc=oracle(name,k);
    for(let j=0;j<count;j++)for(let f=0;f<3;f++)expected.writeInt32LE(abc[f],p-base+j*12+f*4);
    stats.current={pid,tid:t.get_current_thread_id(),p,k,name,count,first};stats.cases++;
    api(t,'SetLastError',[0x76543210]);trace.length=0;let effects;
    try{eq(api(t,name,[dc,first,first+count-1,p]),1,'BOOL');effects=trace.map(r=>r.slice(0,3));}
    catch(error){stats.validRWFailure={before:seed.toString('hex'),after:isShared?authorityRead(base,size).toString('hex'):null,authority:trace.map(r=>r.slice(0,3))};throw error;}
    eq(api(t,'GetLastError'),0x76543210,'LastError unchanged');
    eq(read(t,base,size),expected,'independent ABCs and entire guards');
    if(isShared&&!option('observe'))eq(effects,sequence(p,count*3),'A then B then C then next character');
  }
  function admission(){
    for(const name of ['GetCharABCWidthsA','GetCharABCWidthsW']){
      for(const [first,last,p] of [[65,65,0],[67,65,shared+61],...(name.endsWith('A')?[[0,256,shared+61]]:[[65,65536,shared+61]])]){
        const before=authorityRead(shared,128);trace.length=0;eq(api(e,name,[memoryDC,first,last,p]),0,'NULL/range admission');eq(trace,[],'no output access');eq(authorityRead(shared,128),before,'admission guards');stats.cases++;
      }
      query(e,direct+31,0,{name,count:1,first:name.endsWith('A')?0x141:0x4e46});
      if(name.endsWith('A'))query(e,direct+31,0,{name,count:256,base:direct,size:3200});
      else query(e,direct+31,0,{name,count:1,first:65535});
    }
  }
  function sparse(){
    for(const p of [0x30000000,0x30800000,0x30010000]){eq(api(e,'VirtualAlloc',[p,65536,0x3000,4]),p,'real sparse mapping');maps.push(p);}
    assert.notEqual(e.guest_to_wasm(maps[2]),e.guest_to_wasm(maps[0])+65536,'discontinuous backing');
    const decoy=e.guest_to_wasm(maps[1]),before=Buffer.from(mem.slice(decoy,decoy+65536));
    for(const name of ['GetCharABCWidthsA','GetCharABCWidthsW'])for(let cut=1;cut<=11;cut++)query(e,0x30010000-cut,1,{base:0x3000ffe0,size:96,name});
    eq(Buffer.from(mem.slice(decoy,decoy+65536)),before,'entire physical-neighbor decoy unchanged');
  }
  function fault(field,cut,injected=false,pool=false){
    configure(e,1);const tail=sa(pool?0x81000000-shared-128:64),end=pool?0x81000000:tail+64;
    eq(tail,shared+128,'actual next allocation');
    const p=end-field*4-(injected?4:cut),base=p-8,n=end-base;put(e,base,Buffer.alloc(n,0xa7));
    if(injected){rejectAt=p+field*4+cut;rejectRead=0;}
    const before=authorityRead(base,n),expected=Buffer.from(before),abc=oracle(selectedAPI,1);
    for(let j=0;j<field;j++)expected.writeInt32LE(abc[j%3],8+j*4);
    const t=e;init(t,16);prepare(t);eq(api(t,'GetCurrentThreadId'),16,'fault actual TID');trace.length=0;
    api(t,selectedAPI,[memoryDC,65,65+Math.floor(field/3),p],true);
    eq(authorityRead(base,n),expected,'completed scalars/characters retained, faulting scalar untouched');
    eq(trace.map(r=>r.slice(0,3)),[...sequence(p,field),...Array.from({length:cut+1},(_,i)=>[10,p+field*4+i,1])],'ordered scalar preflight failure');
    stats.fault={field,cut,injected,pool,before:before.toString('hex'),after:authorityRead(base,n).toString('hex')};
  }
  function invalidFont(){
    const dcDead=memoryDC;eq(api(e,'DeleteDC',[memoryDC]),1,'delete DC');memoryDC=0;
    for(const dc of [0,0x7fffffff,dcDead]){
      const p=shared+61,seed=Buffer.alloc(128,0xa7);put(e,shared,seed);
      api(e,'SetLastError',[0x76543210]);trace.length=0;
      eq(api(e,'GetCharABCWidthsW',[dc,65,67,p]),0,'W selected-font admission');
      eq(trace,[],'W no output access');eq(authorityRead(shared,128),seed,'W no output');
      eq(api(e,'GetLastError'),0x76543210,'W admission LastError');
      const expected=Buffer.from(seed);expected.fill(0,61,97);trace.length=0;
      eq(api(e,'GetCharABCWidthsA',[dc,65,67,p]),1,'A retains zero measurement for missing DC');
      eq(trace.map(r=>r.slice(0,3)),sequence(p,9),'A complete ordered zero metrics');
      eq(authorityRead(shared,128),expected,'A all zero ABCs and guards');
      eq(api(e,'GetLastError'),0x76543210,'A admission LastError');stats.cases+=2;
    }
  }
  function cleanup(abandon=false){
    if(!terminal&&!abandon){
      if(memoryDC){api(e,'SelectObject',[memoryDC,oldFont]);eq(api(e,'DeleteDC',[memoryDC]),1,'delete DC');}
      for(const h of fonts.slice(1,3))eq(api(e,'DeleteObject',[h]),1,'delete authored HFONT');
      for(const p of maps.reverse())eq(api(e,'VirtualFree',[p,0,0x8000]),1,'release sparse');
      for(const p of blocks.reverse())eq(api(e,'HeapFree',[heap,0,p]),1,'free shared');
      eq(api(e,'HeapDestroy',[heap]),1,'heap closed');
      for(const p of allocations.reverse())eq(e.guest_free(p),1,'free ordinary');
    }
    contexts.forEach(ctx=>{ctx.stopAudio?.();ctx.vfs?.closeAllDiskHandles();});
  }
  return {e,memory,setup,api,thread,prepare,query,outputs,admission,sparse,fault,cleanup,invalidFont,
    shared:()=>shared,put,authorityRead,configure,oracle,dc:()=>memoryDC};
}
async function main(){
  const file=process.argv.slice(2).find(a=>!a.startsWith('--'))||process.env.WINE_TEST_WASM||'build/wine-assembly.wasm';
  const bytes=fs.readFileSync(file),module=new WebAssembly.Module(bytes);
  Object.assign(stats,{moduleSHA256:sha(bytes),fixtureSHA256:sha(image),testSHA256:sha(fs.readFileSync(__filename))});
  const a=await actor(module,5076);let b,failed=true;
  try{
    a.setup();
    if(option('case')!==undefined){a.query(a.e,a.outputs()[+option('case')],1,{count:+(option('count')||3)});failed=false;return;}
    const kind=option('kind');if(kind){
      if(['fault','inject','pool'].includes(kind))a.fault(+option('field'),+option('cut'),kind==='inject',kind==='pool');
      else if(kind==='sparse')a.sparse();else if(kind==='admission')a.admission();else a.invalidFont();
      failed=false;return;
    }
    b=await actor(module,5077);b.setup();
    eq(a.memory.buffer.byteLength,512*1024*1024,'A512MiB');eq(b.memory.buffer.byteLength,512*1024*1024,'B512MiB');assert.notEqual(a.memory.buffer,b.memory.buffer);stats.processMemories=2;
    for(const c of [a,b]){
      for(const name of ['GetCharABCWidthsA','GetCharABCWidthsW'])for(const p of c.outputs())c.query(c.e,p,1,{name});
      c.query(c.e,c.outputs()[1],1,{first:0x4e46,count:1,name:'GetCharABCWidthsW'});
      c.query(c.e,c.outputs()[1],1,{first:0x141,count:1,name:'GetCharABCWidthsA'});
      for(let tid=1;tid<=16;tid++){
        const t=c.thread(tid);c.prepare(t);eq(c.api(t,'GetCurrentThreadId'),tid,'actual TID');eq(c.api(t,'GetCurrentProcessId'),c.e.get_process_id(),'independent PID');stats.tids.push([c.e.get_process_id(),tid]);
        for(const name of ['GetCharABCWidthsA','GetCharABCWidthsW'])c.query(t,c.outputs()[tid%13],0,{name,count:tid%2?1:3});
      }
      const t=c.thread(16,true);c.prepare(t);c.query(t,c.outputs()[2],0);stats.rejoins=(stats.rejoins||0)+1;
      for(const name of ['GetCharABCWidthsA','GetCharABCWidthsW'])for(const k of [0,2,3])c.query(c.e,c.outputs()[1],k,{name});
    }
    const t=b.thread(16,true);b.prepare(t);b.configure(t,0);const owner=sha(new Uint8Array(a.memory.buffer));
    for(const name of ['GetCharABCWidthsA','GetCharABCWidthsW'])for(const p of a.outputs().slice(2)){
      const seed=Buffer.alloc(128,0x6d);a.put(a.e,a.shared(),seed);const expected=Buffer.from(seed),abc=b.oracle(name,0);
      for(let j=0;j<6;j++)expected.writeInt32LE(abc[j%3],p-a.shared()+j*4);
      eq(b.api(t,name,[b.dc(),65,66,p]),1,'cross-process independently owned shared output');eq(a.authorityRead(a.shared(),128),expected,'owner authority and guards');stats.cases++;
    }
    eq(sha(new Uint8Array(a.memory.buffer)),owner,'no owner linear-memory mirror writes');stats.crossProcess=22;failed=false;
  }finally{b?.cleanup(failed);a.cleanup(failed);stats.closed=true;}
}
async function suite(){
  if(process.argv.some(s=>s==='--whole'||s.startsWith('--case=')||s.startsWith('--kind=')))return main();
  const {spawnSync}=require('node:child_process');const file=process.argv.slice(2).find(a=>!a.startsWith('--'))||process.env.WINE_TEST_WASM||'build/wine-assembly.wasm';
  const modes=[['--whole'],['--kind=sparse'],...['GetCharABCWidthsA','GetCharABCWidthsW'].flatMap(name=>[
    ...Array.from({length:6},(_,field)=>['--kind=fault','--field='+field,'--cut='+(field%3+1)]),
    ...[0,1,2].map(field=>['--kind=inject','--field='+field,'--cut='+(field%3+1)]),
    ...[0,1,2].map(field=>['--kind=pool','--field='+field,'--cut=3']),
  ].map(args=>['--api='+name,...args])),['--kind=admission'],['--kind=font']];
  for(const args of modes){const c=spawnSync(process.execPath,[__filename,file,...args],{stdio:'inherit',timeout:90000});eq(c.error,undefined,'finite fresh process');eq(c.signal,null,'normal process closure');eq(c.status,0,args.join(' '));}
  stats.freshProcesses=modes.length;stats.closed=true;
}
if(require.main===module)suite().then(()=>console.log(JSON.stringify(stats))).catch(error=>{console.error(error.code||'',error.stack||error);console.log(JSON.stringify(stats));process.exitCode=1;});
