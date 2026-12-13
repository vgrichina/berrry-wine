'use strict';
// Authored public PE: LPtoDP/DPtoLP guest POINT input/output scalar mapping.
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
const setter = option('api') || 'LPtoDP';
const stats = { cases: 0, checks: 0, tids: [], closed: false };
function eq(a, b, label) { stats.checks++; assert.deepEqual(a, b, label + ' ' + JSON.stringify(stats.current)); }
const pe = new MiniPe({ imports: {
  'GDI32.dll': ['LPtoDP', 'DPtoLP', 'CreateCompatibleDC', 'DeleteDC', 'SetWindowOrgEx', 'SetViewportOrgEx', 'SetWindowExtEx', 'SetViewportExtEx', 'ScaleWindowExtEx', 'ScaleViewportExtEx', 'GetWindowOrgEx', 'GetViewportOrgEx', 'GetWindowExtEx', 'GetViewportExtEx', 'SaveDC', 'RestoreDC', 'SetMapMode', 'GetMapMode'],
  'USER32.dll': ['RegisterClassA', 'UnregisterClassA', 'CreateWindowExA', 'DestroyWindow',
    'DefWindowProcA', 'GetDC', 'GetWindowDC', 'ReleaseDC', 'MoveWindow'],
  'KERNEL32.dll': ['GetCurrentThreadId', 'GetCurrentProcessId', 'SetLastError', 'GetLastError',
    'HeapCreate', 'HeapAlloc', 'HeapFree', 'HeapDestroy', 'HeapSize', 'HeapValidate',
    'VirtualAlloc', 'VirtualFree', 'VirtualProtect', 'IsBadReadPtr', 'IsBadWritePtr'],
} });
pe.label('wndproc'); pe.jmpImport('DefWindowProcA'); pe.label('entry'); pe.ret(); const image = pe.build('entry');

async function actor(module, pid) {
  let rejectAt = null, rejectRead = 0;
  const trace = [], contexts = [], allocations = [], blocks = [], maps = [];
  function instrument(ctx, host) {
    contexts.push(ctx);
    const original = host.shared_heap;
    host.shared_heap = (...args) => { trace.push(args.map(v => v >>> 0));
      if (rejectAt !== null && args[0] === 10 && args[1] >>> 0 === rejectAt && ++rejectRead === 2) {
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
  let terminal = false, heap, shared, memoryDC;
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const put = (t, p, b) => b.forEach((v, i) => t.guest_write8(p + i, v));
  const read = (t, p, n) => Buffer.from(Array.from({ length: n }, (_, i) => t.guest_read8(p + i)));
  const authorityRead = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => systemOperation(10, p + i, 1, 0, 0).value));
  const direct = alloc(128), stateProbe = alloc(32), frames = new Map();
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
    if (name === 'LPtoDP' || name === 'DPtoLP') eq(read(t, stack, 2048), frame, 'whole POINT call stack');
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
  // Independent transforms; reverse conversion is never used as an oracle.
  const transforms = [
    {w: [37,-91], we: [7,-11], v: [-123,277], ve: [-13,17]},
    {w: [-271,83], we: [-19,23], v: [149,-317], ve: [29,-31]},
    {w: [2147483647,-2147483648], we: [-1,3], v: [-7,11], ve: [2147483647,-5]},
    {w: [0,0], we: [2,-2], v: [13,-17], ve: [1,-1]},
  ];
  function configure(t, dc, k = 0) {
    const c = transforms[k];
    api(t,'SetMapMode',[dc,8]);
    for (const [name, xy] of [['SetWindowOrgEx',c.w],['SetViewportOrgEx',c.v],
      ['SetWindowExtEx',c.we],['SetViewportExtEx',c.ve]]) eq(api(t,name,[dc,...xy,0]),1,name);
    for (const [name, xy] of [['GetWindowOrgEx',c.w],['GetViewportOrgEx',c.v],
      ['GetWindowExtEx',c.we],['GetViewportExtEx',c.ve]]) {
      eq(api(t,name,[dc,stateProbe]),1,'independent state query');
      eq(read(t,stateProbe,8),Buffer.from(xy.flatMap(word)),'configured signed transform');
    }
    return c;
  }
  function oracle(value, axis, c, name) {
    const [so,se,dest,de] = name === 'LPtoDP' ? [c.w,c.we,c.v,c.ve] : [c.v,c.ve,c.w,c.we];
    let n=BigInt((value-so[axis])|0)*BigInt(de[axis]), d=BigInt(se[axis]);
    if(d<0n){n=-n;d=-d;}
    // Nearest integer, ties toward positive infinity, using remainder rather
    // than the production helper's doubled numerator/floor implementation.
    let q=n/d, r=n%d;
    if(r>0n && r*2n>=d)q++;
    if(r<0n && -r*2n>d)q--;
    return Number(BigInt.asIntN(32,q+BigInt(dest[axis])));
  }
  function setup() {
    memoryDC=api(e,'CreateCompatibleDC',[0]); assert(memoryDC);
    heap=api(e,'HeapCreate',[0x04000000,4096,0]); assert(heap);
    shared=sa(64); eq(sa(64),shared+64,'independent adjacent shared allocations');
    for(const p of blocks) {
      eq(api(e,'HeapSize',[heap,0,p]),64,'actual size');
      eq(api(e,'HeapValidate',[heap,0,p]),1,'actual live allocation');
    }
    configure(e,memoryDC); prepare(e);
  }
  function sa(n) {const p=api(e,'HeapAlloc',[heap,8,n]);assert(p);blocks.push(p);return p;}
  const outputs=()=>[direct+31,shared+16,...Array.from({length:7},(_,i)=>shared+63-i)];
  function sequence(p, fields, stop) {
    const a=[];
    for(let j=0;j<fields;j++) {
      const s=p+j*4;
      a.push(...Array.from({length:4},(_,i)=>[10,s+i,1]));
      a.push(...Array.from({length:4},(_,i)=>[10,s+i,1]));
      a.push(...Array.from({length:4},(_,i)=>[11,s+i,1]));
    }
    if(stop) a.push(...Array.from({length:stop.bytes},(_,i)=>[10,p+fields*4+i,1]));
    return a;
  }
  function query(t,p,k=0,{base,size=128,points=[[351,-217],[-98,503],[2147483647,-2147483648]],name=setter,dc=memoryDC}={}) {
    const c=configure(t,dc,k), isShared=p>=0x80000000 && p<0x81000000;
    base ??= isShared ? shared : direct;
    const seed=Buffer.from(Array.from({length:size},(_,i)=>(97+i*31)&255));
    points.flat().forEach((v,i)=>seed.writeInt32LE(v,p-base+i*4));
    put(t,base,seed); eq(read(t,base,size),seed,'positive RW each byte');
    const expected=Buffer.from(seed);
    points.forEach((xy,j)=>xy.forEach((v,i)=>expected.writeInt32LE(oracle(v,i,c,name),p-base+j*8+i*4)));
    stats.current={pid,tid:t.get_current_thread_id(),p,k,name,count:points.length};stats.cases++;
    api(t,'SetLastError',[0x76543210]); trace.length=0;
    let effects;
    try {eq(api(t,name,[dc,p,points.length]),1,'exact BOOL');effects=trace.map(r=>r.slice(0,3));}
    catch(error) {
      stats.validRWFailure={before:seed.toString('hex'),after:isShared?authorityRead(base,size).toString('hex'):null,
        authority:trace.map(r=>r.slice(0,3))};throw error;
    }
    eq(api(t,'GetLastError'),0x76543210,'LastError unchanged');
    eq(read(t,base,size),expected,'independent arithmetic and all POINT/array guards');
    if(isShared && !option('observe')) eq(effects,sequence(p,points.length*2),'X read/store before Y read/store, per-point order');
    return expected;
  }
  function admission() {
    configure(e,memoryDC);
    for(const name of ['LPtoDP','DPtoLP']) for(const [p,n,result] of [[0,0,0],[0,1,0],[shared+128,-1,0],
      [shared+128,0,1],[0xfffffffd,0,1]]) {
      api(e,'SetLastError',[0x76543210]); trace.length=0;
      eq(api(e,name,[memoryDC,p,n]),result,'NULL/negative/zero count admission');eq(trace,[],'no authority contact');
      eq(api(e,'GetLastError'),0x76543210,'admission LastError');stats.cases++;
    }
    // Public setters cannot create a zero denominator. Prove refusal and the
    // previous transform still works, for each axis and both extent providers.
    for(const name of ['SetWindowExtEx','SetViewportExtEx']) for(const xy of [[0,7],[-9,0]]) {
      eq(api(e,name,[memoryDC,...xy,0]),0,'zero extent refused');
      for(const mapping of ['LPtoDP','DPtoLP']) query(e,direct+31,0,{name:mapping});
    }
    for(const name of ['ScaleWindowExtEx','ScaleViewportExtEx'])
      eq(api(e,name,[memoryDC,0,1,1,1,0]),0,'zero scaled denominator state refused');
    for(const dc of [0,0x7fffffff,0xffffffff]) {
      const p=direct+31,seed=Buffer.from([351,-217].flatMap(word));put(e,p,seed);
      eq(api(e,setter,[dc,p,1]),1,'existing missing DC default identity');eq(read(e,p,8),seed,'default fields');
    }
  }
  function denominator() {
    configure(e,memoryDC);
    const seed=Buffer.alloc(128,0xa7);put(e,shared,seed);
    for(const count of [0,1,3]) {
      api(e,'SetLastError',[0x76543210]);trace.length=0;
      eq(api(e,setter,[memoryDC,shared+61,count]),0,'zero captured denominator rejects before points');
      eq(trace,[],'denominator rejection never reads or writes POINTs');
      eq(authorityRead(shared,128),seed,'all input/output guards preserved');
      eq(api(e,'GetLastError'),0x76543210,'denominator LastError');stats.cases++;
    }
    stats.denominator={api:setter,axis:+option('field'),fixture:'one captured extent forced to zero; public DC records untouched'};
  }
  function sparse() {
    for(const p of [0x30000000,0x30800000,0x30010000]) {
      eq(api(e,'VirtualAlloc',[p,65536,0x3000,4]),p,'real sparse mapping');maps.push(p);
    }
    assert.notEqual(e.guest_to_wasm(maps[2]),e.guest_to_wasm(maps[0])+65536,'discontinuous physical backing');
    const decoy=e.guest_to_wasm(maps[1]),before=Buffer.from(mem.slice(decoy,decoy+65536));
    for(const name of ['LPtoDP','DPtoLP']) for(let cut=1;cut<=7;cut++)
      query(e,0x30010000-cut,cut%2,{base:0x3000ffe0,size:96,name});
    eq(Buffer.from(mem.slice(decoy,decoy+65536)),before,'entire physically adjacent unrelated allocation unchanged');
  }
  function fault(kind,field,cut,output=false) {
    const c=configure(e,memoryDC,1), pool=kind==='pool';
    const deny=+(option('deny')||2);
    const tail=sa(pool?0x81000000-shared-128:64),end=tail+(pool?0x81000000-tail:64);
    eq(tail,shared+128,'actual next allocation');
    const p=end-field*4-cut,base=p-8,n=end-base,seed=Buffer.alloc(n,0xa7);
    const values=[351,-217,-98,503];
    // Include a completed point before the second-point failure when field>=2.
    for(let j=0;j<field;j++)seed.writeInt32LE(values[j],8+j*4);
    put(e,base,seed);
    if(output) { // Reach a valid scalar read, then refuse its write preflight.
      assert(!pool); put(e,end-4,Buffer.from(word(values[field])));
      rejectAt=p+field*4+deny;rejectRead=0;
    }
    const before=authorityRead(base,n),expected=Buffer.from(before);
    for(let j=0;j<field;j++)expected.writeInt32LE(oracle(values[j],j%2,c,setter),8+j*4);
    const t=thread(16);prepare(t);eq(api(t,'GetCurrentThreadId'),16,'fault actual TID');trace.length=0;
    api(t,setter,[memoryDC,p,Math.floor(field/2)+1],true);
    eq(authorityRead(base,n),expected,'completed prefix and no partial faulting LONG');
    const suffix=output?[...Array.from({length:4},(_,i)=>[10,p+field*4+i,1]),
      ...Array.from({length:deny+1},(_,i)=>[10,p+field*4+i,1])]:
      Array.from({length:cut+1},(_,i)=>[10,p+field*4+i,1]);
    eq(trace.map(r=>r.slice(0,3)),[...sequence(p,field),...suffix],'precise read/preflight failure order');
    stats.fault={kind,field,cut,output,deny:output?deny:null,before:before.toString('hex'),after:authorityRead(base,n).toString('hex')};
  }
  function storage(kind) {
    const c=configure(e,memoryDC),p=0x30400000;
    eq(api(e,'VirtualAlloc',[p,4096,0x3000,4]),p,'actual mapping');maps.push(p);
    put(e,p,Buffer.alloc(4096,0xa7));put(e,p+31,Buffer.from([351,-217].flatMap(word)));
    const physical=e.guest_to_wasm(p),before=Buffer.from(mem.slice(physical,physical+4096));
    if(kind==='readonly') {
      eq(api(e,'VirtualProtect',[p,4096,2,direct]),1,'actual readonly metadata');
      eq(api(e,'IsBadReadPtr',[p+31,8]),0,'readable');eq(api(e,'IsBadWritePtr',[p+31,8]),1,'unwritable');
      [351,-217].forEach((v,i)=>before.writeInt32LE(oracle(v,i,c,setter),31+i*4));
    }else{
      eq(api(e,'VirtualFree',[p,0,0x8000]),1,'release ownership');maps.pop();
      eq(api(e,'IsBadReadPtr',[p+31,8]),1,'unowned');
    }
    eq(api(e,setter,[memoryDC,p+31,1]),1,'preserved ordinary invalid storage policy');
    eq(Buffer.from(mem.slice(physical,physical+4096)),before,'ordinary backing effects');
    stats.storage={kind,validRW:false,windowsParityClaim:false};
  }
  function poolValid() {
    eq(sa(0x81000000-shared-128),shared+128,'real allocation through pool end');
    query(e,0x81000000-24,1,{base:0x81000000-32,size:32});
  }
  function poolBoundary() {
    eq(sa(0x81000000-shared-128),shared+128,'real allocation through pool end');
    const c=configure(e,memoryDC),p=0x81000000-4;put(e,p,Buffer.from(word(351)));
    const sink=e.guest_to_wasm(0),v=new DataView(memory.buffer),y=v.getInt32(sink,true);
    eq(api(e,setter,[memoryDC,p,1]),1,'Y starts outside shared pool: ordinary policy');
    eq(authorityRead(p,4),Buffer.from(word(oracle(351,0,c,setter))),'completed shared X');
    eq(v.getInt32(sink,true),oracle(y,1,c,setter),'independently selected ordinary Y authority');
  }
  function sparseTail(cut) {
    const first=0x30000000,decoy=0x30800000,limit=first+65536,p=limit-cut;
    for(const address of [first,decoy]) {
      eq(api(e,'VirtualAlloc',[address,65536,0x3000,4]),address,'actual sparse allocation');maps.push(address);
    }
    const c=configure(e,memoryDC),physical=e.guest_to_wasm(first),other=e.guest_to_wasm(decoy),sink=e.guest_to_wasm(0);
    eq(other,physical+65536,'unrelated physically adjacent decoy');
    put(e,limit-16,Buffer.alloc(16,0x6d));put(e,decoy,Buffer.alloc(65536,0xa7));
    const before=Buffer.from(mem.slice(other,other+65536));
    const expectedTail=Buffer.from(mem.slice(physical+65520,physical+65536));
    const expectedSink=Buffer.from(mem.slice(sink,sink+4));
    // Independent ordinary-policy model: every missing translation clears
    // the four-byte sink. A scalar starting on the missing page uses that
    // sink, while a page-crossing scalar translates and writes each byte.
    const getByte=address=>address<limit?expectedTail[address-limit+16]:0;
    for(let axis=0;axis<2;axis++) {
      const address=p+axis*4,valid=address<limit;
      const input=valid?Buffer.from(Array.from({length:4},(_,i)=>getByte(address+i))).readInt32LE():0;
      const output=Buffer.from(word(oracle(input,axis,c,setter)));
      if(!valid)output.copy(expectedSink);
      else for(let i=0;i<4;i++) {
        if(address+i<limit)expectedTail[address+i-limit+16]=output[i];
        else {expectedSink.fill(0);expectedSink[0]=output[i];}
      }
    }
    eq(api(e,'IsBadReadPtr',[p,8]),1,'missing suffix is distinct from valid RW');
    eq(api(e,setter,[memoryDC,p,1]),1,'existing ordinary missing-byte policy');
    eq(Buffer.from(mem.slice(physical+65520,physical+65536)),expectedTail,'ordered ordinary prefix');
    eq(Buffer.from(mem.slice(sink,sink+4)),expectedSink,'ordered ordinary scalar sink');
    eq(Buffer.from(mem.slice(other,other+65536)),before,'missing suffix never borrows physical decoy');
    stats.sparseTail={cut,validRW:false,windowsParityClaim:false};
  }
  function cleanup(abandon=false) {
    if(!terminal&&!abandon) {
      eq(api(e,'DeleteDC',[memoryDC]),1,'delete DC');
      for(const p of maps.reverse())eq(api(e,'VirtualFree',[p,0,0x8000]),1,'release sparse');
      for(const p of blocks.reverse())eq(api(e,'HeapFree',[heap,0,p]),1,'free shared');
      eq(api(e,'HeapDestroy',[heap]),1,'heap closed');
      for(const p of allocations.reverse())eq(e.guest_free(p),1,'free ordinary');
    }
    contexts.forEach(ctx=>{ctx.stopAudio?.();ctx.vfs?.closeAllDiskHandles();});
  }
  return {e,memory,setup,api,thread,prepare,query,outputs,admission,denominator,sparse,sparseTail,fault,storage,poolValid,poolBoundary,cleanup,
    shared:()=>shared,put,authorityRead,configure,oracle,dc:()=>memoryDC};
}
async function main() {
  const file=process.argv.slice(2).find(a=>!a.startsWith('--'))||process.env.WINE_TEST_WASM||'build/wine-assembly.wasm';
  // Public extent setters cannot author a zero denominator. For these four
  // isolated guard controls only, compile a fixture that substitutes one
  // captured extent local, then call the same public PE thunk. No private
  // state record, mapping provider or global memory helper is changed.
  const bytes=option('kind')==='denominator'?require('./compile-src').compileSrcWasm((part,source)=>{
    if(part!=='09a4-handlers-gdi.wat')return source;
    const a=source.indexOf('  (func $handle_'+setter+' '),b=source.indexOf('\n  )',a)+5;
    const field=(setter==='LPtoDP'?'we':'ve')+(+option('field')?'y':'x');
    const pattern=new RegExp('\\(local.set \\$'+field+' \\(call \\$gdi_dc_get_field[^\\n]+');
    const body=source.slice(a,b);assert(pattern.test(body),'exact captured denominator fixture anchor');
    return source.slice(0,a)+body.replace(pattern,'(local.set $'+field+' (i32.const 0))')+source.slice(b);
  }):fs.readFileSync(file),module=new WebAssembly.Module(bytes);
  if(option('kind')==='denominator' && process.env.WINE_TEST_ARTIFACT_DIR)
    fs.writeFileSync(require('node:path').join(process.env.WINE_TEST_ARTIFACT_DIR,
      setter+'-zero-denominator-'+option('field')+'.wasm'),bytes);
  Object.assign(stats,{api:setter,moduleSHA256:sha(bytes),fixtureSHA256:sha(image),testSHA256:sha(fs.readFileSync(__filename))});
  const a=await actor(module,5064);let b,failed=true;
  try{
    a.setup();
    if(option('case')!==undefined){a.query(a.e,a.outputs()[+option('case')],1);failed=false;return;}
    const kind=option('kind');
    if(kind){
      if(['tail','pool','output'].includes(kind))a.fault(kind==='output'?'tail':kind,+option('field'),+option('cut'),kind==='output');
      else if(kind==='sparse')a.sparse();else if(kind==='admission')a.admission();
      else if(kind==='denominator')a.denominator();
      else if(kind==='sparse-tail')a.sparseTail(+option('cut'));
      else if(kind==='pool-valid')a.poolValid();else if(kind==='pool-boundary')a.poolBoundary();else a.storage(kind);
      failed=false;return;
    }
    b=await actor(module,5065);b.setup();
    eq(a.memory.buffer.byteLength,512*1024*1024,'A512MiB');eq(b.memory.buffer.byteLength,512*1024*1024,'B512MiB');
    assert.notEqual(a.memory.buffer,b.memory.buffer);stats.processMemories=2;
    for(const c of [a,b]) {
      for(let tid=1;tid<=16;tid++) {
        const t=c.thread(tid);c.prepare(t);eq(c.api(t,'GetCurrentThreadId'),tid,'actual TID');
        eq(c.api(t,'GetCurrentProcessId'),c.e.get_process_id(),'actual independent PID');stats.tids.push([c.e.get_process_id(),tid]);
        for(const name of ['LPtoDP','DPtoLP'])c.query(t,c.outputs()[tid%9],tid%3,{name});
      }
      const t=c.thread(16,true);c.prepare(t);c.query(t,c.outputs()[2],1);stats.rejoins=(stats.rejoins||0)+1;
      for(const p of c.outputs())for(const k of [0,1])c.query(c.e,p,k);
      for(const name of ['LPtoDP','DPtoLP']) {
        c.query(c.e,c.outputs()[0],2,{name,points:[[2147483647,-2147483648],[-2147483648,2147483647],[36,-90]]});
        // Literal half-way cases distinguish ties toward +infinity, negative
        // extents and truncation of the public scaling setters.
        c.query(c.e,c.outputs()[1],1,{name,points:[[-271,83],[-270,82],[149,-317]]});
        c.query(c.e,c.outputs()[1],3,{name,points:[[1,1],[-1,-1],[3,-3]]});
      }
    }
    const t=b.thread(16,true);b.prepare(t);const owner=sha(new Uint8Array(a.memory.buffer));
    const cfg=b.configure(t,b.dc(),1);
    for(const name of ['LPtoDP','DPtoLP'])for(const p of a.outputs().slice(2)) {
      const seed=Buffer.alloc(128,0x6d),values=[351,-217,-98,503];values.forEach((v,i)=>seed.writeInt32LE(v,p-a.shared()+i*4));
      a.put(a.e,a.shared(),seed);const expected=Buffer.from(seed);
      values.forEach((v,i)=>expected.writeInt32LE(b.oracle(v,i%2,cfg,name),p-a.shared()+i*4));
      eq(b.api(t,name,[b.dc(),p,2]),1,'cross-process independently owned shared input/output');
      eq(a.authorityRead(a.shared(),128),expected,'cross-process authority and guards');stats.cases++;
    }
    eq(sha(new Uint8Array(a.memory.buffer)),owner,'no owner linear-memory mirror writes');stats.crossProcess=14;failed=false;
  }finally{b?.cleanup(failed);a.cleanup(failed);stats.closed=true;}
}
async function suite() {
  if(process.argv.some(s=>s==='--whole'||s.startsWith('--case=')||s.startsWith('--kind=')))return main();
  const {spawnSync}=require('node:child_process');
  const file=process.argv.slice(2).find(a=>!a.startsWith('--'))||process.env.WINE_TEST_WASM||'build/wine-assembly.wasm';
  const modes=[['--whole'],...['LPtoDP','DPtoLP'].flatMap(name=>[
    ...[0,1,2,3].map((field)=>['--kind=tail','--field='+field,'--cut='+(field%3+1)]),
    ...[0,1].map(field=>['--kind=pool','--field='+field,'--cut=3']),
    ...[0,1,2,3].map(field=>['--kind=output','--field='+field,'--cut=4','--deny='+(field%3+1)]),
    ...[1,5,7].map(cut=>['--kind=sparse-tail','--cut='+cut]),
    ...[0,1].map(field=>['--kind=denominator','--field='+field]),
    ...['sparse','admission','readonly','unowned','pool-valid','pool-boundary'].map(kind=>['--kind='+kind])
  ].map(args=>['--api='+name,...args]))];
  for(const args of modes){
    const c=spawnSync(process.execPath,[__filename,file,...args],{stdio:'inherit',timeout:90000});
    eq(c.error,undefined,'finite fresh process');eq(c.signal,null,'normal process closure');eq(c.status,0,args.join(' '));
  }
  stats.freshProcesses=modes.length;stats.closed=true;
}
if(require.main===module)suite().then(()=>console.log(JSON.stringify(stats))).catch(error=>{
  console.error(error.code||'',error.stack||error);console.log(JSON.stringify(stats));process.exitCode=1;
});
