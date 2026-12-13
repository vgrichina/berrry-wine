'use strict';
// Win98 emulator compatibility: authored guest windows and caller RECT output.
// Canonical module, public PE imports, independent memories and actual renderer
// registry. Literal geometry and positive RW controls; no fabricated HWND rows.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { MiniPe } = require('./helpers/mini-pe');
const { bootRenderHarness } = require('./render-helper');
const { createHostImports } = require('../lib/host-imports');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { systemOperation } = require('../lib/shared-heap');
const { BASE, SIZE } = require('../lib/region-map.generated');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const word = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24];
const flags = new Set(process.argv.slice(2).filter(s => s.startsWith('--')));
const stats = { cases: 0, checks: 0, failures: [], tids: [], domains: [], closed: false };
function eq(a, b, label) { stats.checks++; assert.deepEqual(a, b, label + ' ' + JSON.stringify(stats.current)); }
const pe = new MiniPe({ imports: {
  'USER32.dll': ['RegisterClassA', 'RegisterClassW', 'UnregisterClassA', 'UnregisterClassW',
    'CreateWindowExA', 'CreateWindowExW', 'DestroyWindow', 'GetClientRect', 'SetWindowPos', 'GetDesktopWindow', 'GetClassInfoA', 'DefWindowProcA'],
  'KERNEL32.dll': ['GetCurrentThreadId', 'GetCurrentProcessId', 'SetLastError', 'GetLastError',
    'HeapCreate', 'HeapAlloc', 'HeapFree', 'HeapDestroy', 'VirtualAlloc', 'VirtualFree'],
  'GDI32.dll': ['CreateDIBSection', 'DeleteObject'],
} });
pe.label('entry'); pe.ret(); const image = pe.build('entry');

async function actor(module, pid, renderer) {
  const trace = [], contexts = [], allocations = [], registrations = [], live = new Set();
  const hooks = {};
  const f = await bootRenderHarness({ fonts: 'none', prebuiltModule: module,
    beforeInstantiate(ctx, host) { if (renderer) ctx.renderer = renderer; ctx.sharedHeapOperation = systemOperation; instrument(ctx, host); } });
  const { memory, exports: e, hostCtx } = f;
  renderer = hostCtx.renderer; hostCtx.instance = f.instance; hostCtx.wasmMemory = memory; hostCtx.processId = pid;
  const mem = new Uint8Array(memory.buffer);
  mem.set(image, e.get_staging()); assert(checkLoadPeEntry(e.load_pe(image.length)));
  e.set_api_log(0); e.set_process_id(pid); e.set_hwnd_base(pid * 0x10000 + 1);
  let terminal = false, heap, shared, rounded, dib, bits, ptes, prior;
  const maps = [], blocks = [], guards = [];
  function instrument(ctx, host) {
    contexts.push(ctx);
    for (const name of ['get_window_rect', 'set_window_class', 'shared_heap', 'get_window_client_size']) {
      const original = host[name];
      host[name] = (...args) => { trace.push([name, ...args]); const value = original(...args); hooks.call?.(name, args); return value; };
    }
  }
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const put = (t, p, b) => b.forEach((v, i) => t.guest_write8(p + i, v));
  const read = (t, p, n) => Buffer.from(Array.from({ length: n }, (_, i) => t.guest_read8(p + i)));
  const input = b => { const p = alloc(b.length); put(e, p, b); return p; };
  const text = (s, wide = false) => input(Buffer.from(s + '\0', wide ? 'utf16le' : 'latin1'));
  const pc0 = alloc(256), stack0 = alloc(2048), frames = new Map(), direct = alloc(256), callbackCount = alloc(4);
  put(e, callbackCount, Buffer.alloc(4));
  // Every callback increments this counter. GetClientRect never invokes a WNDPROC.
  const proc = input([0xff, 0x05, ...word(callbackCount), 0xb8, 1, 0, 0, 0, 0xc2, 16, 0]);
  function api(t, name, args = [], expectedError = false) {
    assert(!terminal, 'no calls after terminal authority error');
    if(!frames.has(t))frames.set(t,t===e?[pc0,stack0]:[alloc(256),alloc(2048)]);
    const [pc,stack]=frames.get(t);
    const body = []; for (const arg of [...args].reverse()) body.push(0x68, ...word(arg));
    body.push(0xff, 0x15, ...word(pe.iat.get(name)), 0xc3);
    const code = Buffer.alloc(256, 0xcc); Buffer.from(body).copy(code); put(t, pc, code); t.invalidate_code_range(pc, 256);
    const frame = Buffer.alloc(2048, 0x6d); frame.writeUInt32LE(0, 1536); put(t, stack, frame);
    args.forEach((v, i) => frame.writeUInt32LE(v >>> 0, 1536 - args.length * 4 + i * 4));
    frame.writeUInt32LE(pc + body.length - 1, 1532 - args.length * 4);
    const saved = { ebx: 0x12345678, ebp: 0x3456789a, esi: 0x456789ab, edi: 0x56789abc };
    for (const [r, value] of Object.entries(saved)) t['set_' + r](value);
    t.clear_yield(); t.set_eax(0x81234567); t.set_esp(stack + 1536); t.set_eip(pc);
    let error;
    try { for (let n = 0; n < 128 && t.get_eip() && !t.get_yield_reason(); n++) t.run(256); }
    catch (err) { terminal = true; error = err; }
    eq(read(t, pc, 256), code, 'whole caller code');
    // Create/Destroy callbacks legitimately use the caller's lower stack.
    if (['GetClientRect'].includes(name) || expectedError) eq(read(t, stack, 2048), frame, 'whole query stack');
    for (const [r, value] of Object.entries(saved)) eq(t['get_' + r]() >>> 0, value, 'nonvolatile ' + r);
    stats.calls = (stats.calls || 0) + 1;
    if (error) {
      eq(t.get_eax() >>> 0, 0x81234567, 'terminal return unpublished');
      eq(t.get_esp() >>> 0, stack + 1532 - args.length * 4, 'terminal leaves original API frame');
      if (!expectedError) throw error;
      eq(error.code, 'ESHAREDHEAP_ACCESS', 'existing terminal authority policy'); return null;
    }
    assert(!expectedError, 'expected terminal authority error');
    eq(t.get_eip(), 0, 'finite actual guest return'); eq(t.get_yield_reason(), 0, 'synchronous call');
    eq(t.get_esp() >>> 0, stack + 1540, 'exact stdcall cleanup and guest RET');
    eq(t.guest_span_cursor_bytes(), 0, 'no pending spans'); eq(t.guest_span_overflow_count(), 0, 'no overflow');
    return t.get_eax() >>> 0;
  }
  function init(t, tid) {
    t.init_thread(tid - 1, e.get_image_base(), e.get_code_start(), e.get_code_end(),
      e.get_thunk_base(), e.get_thunk_end(), e.get_num_thunks(), e.get_rsrc_rva()); t.set_api_log(0);
  }
  function thread(tid, brokered = false) {
    if (tid === 1) return e;
    const ctx = { getMemory: () => memory.buffer, renderer, processId: pid, wasmMemory: memory, sharedHeapOperation: systemOperation };
    const imports = createHostImports(ctx); imports.host.memory = memory; instrument(ctx, imports.host);
    if(brokered) {
      const RPC=require('../lib/guest-rpc'),sigs={getclientrect_foreign:require('../lib/host-import-sigs.generated.json').sigs.getclientrect_foreign};
      const broker=RPC.createMainBroker(memory,{getclientrect_foreign:imports.host.getclientrect_foreign},sigs);
      const worker=RPC.createWorkerImports(memory,sigs,message=>{eq(message.t,'rpc','actual boundary RPC request');stats.brokerCalls=(stats.brokerCalls||0)+1;broker.serveRpc(message.slot);},{slot:16});
      imports.host.getclientrect_foreign=worker.imports.host.getclientrect_foreign;
    }
    const instance = new WebAssembly.Instance(module, imports), t = instance.exports;
    ctx.exports = t; ctx.instance = instance; init(t, tid); return t;
  }
  function register(name, wide = false, superclass = false, defaultProc = false) {
    const p = text(name, wide), wc = alloc(40); put(e, wc, Buffer.alloc(40));
    if (superclass) eq(api(e, 'GetClassInfoA', [0, text('STATIC'), wc]), 1, 'real stock superclass');
    else e.guest_write32(wc + 4, defaultProc ? input([0xff,0x05,...word(callbackCount),0xff,0x25,...word(pe.iat.get('DefWindowProcA'))]) : proc);
    e.guest_write32(wc + 16, 0x400000); e.guest_write32(wc + 36, p);
    const atom = api(e, 'RegisterClass' + (wide ? 'W' : 'A'), [wc]); assert(atom);
    registrations.push([p, wide]); return { p, atom, wide, name };
  }
  const framed = register('DefProcClass'+pid,false,false,true);
  const custom = register('AuthoredClass' + pid), wide = register('WideClass' + pid, true);
  const extended = register('Caf\u00e9Class' + pid), superclass = register('SuperStatic' + pid, false, true);
  function create(cls = custom, style = 0x80000000, parent = 0, xy = [31,47], t = e, wh = [180,160]) {
    const h = api(t, 'CreateWindowEx' + (cls.wide ? 'W' : 'A'), [0, cls.p,
      text('Caption differs from class', cls.wide), style, ...xy, ...wh, parent, 0, 0x400000, 0]);
    assert(h); eq(e.wnd_lookup_live(h), 1, 'actual USER publication'); live.add(h); return h;
  }
  function destroy(h, t = e) { eq(api(t, 'DestroyWindow', [h]), 1, 'actual DestroyWindow'); live.delete(h); }
  const authorityRead = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => systemOperation(10, p + i, 1, 0, 0).value));
  function guard(g, n, sharedAuthority = false) {
    const locations = sharedAuthority ? null : Array.from({ length: n }, (_, i) => e.guest_to_wasm(g + i) >>> 0);
    const seed = Buffer.from(Array.from({ length: n }, (_, i) => (0xa7 + i * 17 + guards.length * 31) & 255));
    const v = { g, n, locations, seed, read: () => sharedAuthority ? authorityRead(g, n)
      : Buffer.from(locations.map(p => mem[p])), fill: b => sharedAuthority ? put(e, g, b) : locations.forEach((p, i) => { mem[p] = b[i]; }) };
    guards.push(v); return v;
  }
  guard(direct, 256);
  function setup() {
    const bmi = alloc(40), bitsOut = alloc(4), header = Buffer.alloc(40);
    header.writeUInt32LE(40); header.writeInt32LE(16, 4); header.writeInt32LE(-16, 8);
    header.writeUInt16LE(1, 12); header.writeUInt16LE(32, 14); put(e, bmi, header);
    dib = api(e, 'CreateDIBSection', [0, bmi, 0, bitsOut, 0, 0]); assert(dib);
    bits = e.guest_read32(bitsOut) >>> 0; assert(bits >= 0x50000000 && bits < 0x54000000);
    guard(bits, 1024);
    heap = api(e, 'HeapCreate', [0x04000000, 4096, 0]); assert(heap);
    const sa = n => { const p = api(e, 'HeapAlloc', [heap, 8, n]); assert(p); blocks.push(p); return p; };
    shared = sa(64); eq(sa(64), shared + 64, 'adjacent actual shared allocations'); guard(shared, 128, true);
    rounded = sa(1); for (let i = 1; i < 16; i++) eq(sa(1), rounded + i * 8, 'actual rounded allocation extent'); guard(rounded, 128, true);
    for (const p of [0x30000000, 0x30800000, 0x30010000, 0x30200000]) {
      eq(api(e, 'VirtualAlloc', [p, 65536, 0x3000, 4]), p, 'owned sparse allocation'); maps.push(p);
    }
    assert.notEqual(e.guest_to_wasm(0x30010000), e.guest_to_wasm(0x30000000) + 65536, 'nonaffine split');
    eq(e.guest_to_wasm(0x30801000), e.guest_to_wasm(0x30800000) + 4096, 'ordinary affine sparse boundary');
    guard(0x3000f000, 8192); guard(0x30800000, 65536); guard(0x30000000, 4096);
    // Fixture-owned mappings only. Generated BASE, no foreign/host PTE writes.
    ptes = new Uint32Array(memory.buffer, BASE.GUEST_PAGE_TABLE, SIZE.GUEST_PAGE_TABLE / 4);
    prior = [Atomics.load(ptes, 0x30200), Atomics.load(ptes, 0x30201)];
    for (let i = 0; i < 2; i++) Atomics.store(ptes, 0x30200 + i, Atomics.load(ptes, 0x30000));
    eq(e.guest_to_wasm(0x30200000), e.guest_to_wasm(0x30000000), 'physical alias translation');
    put(e, 0x30000020, [0x19, 0xa7]); eq(read(e, 0x30200020, 2), Buffer.from([0x19, 0xa7]), 'independent positive alias READ');
    put(e, 0x30200021, [0x5c]); eq(read(e, 0x30000020, 2), Buffer.from([0x19, 0x5c]), 'independent positive alias WRITE');
    eq(read(e, 0x30201020, 2), Buffer.from([0x19, 0x5c]), 'second alias page rejoins same physical page');
  }
  function cleanup() {
    delete hooks.call;
    if (!terminal) {
      for (const h of [...live].reverse()) if (e.wnd_lookup_live(h)) destroy(h);
      for (const [p, wide] of registrations.reverse()) eq(api(e, 'UnregisterClass' + (wide ? 'W' : 'A'), [p, 0x400000]), 1, 'unregister own class');
      if (ptes) prior.forEach((v, i) => Atomics.store(ptes, 0x30200 + i, v));
      for (const p of blocks.reverse()) eq(api(e, 'HeapFree', [heap, 0, p]), 1, 'free shared block');
      if (heap) eq(api(e, 'HeapDestroy', [heap]), 1, 'destroy heap');
      if (dib) eq(api(e, 'DeleteObject', [dib]), 1, 'delete DIB');
      for (const p of maps.reverse()) eq(api(e, 'VirtualFree', [p, 0, 0x8000]), 1, 'free map');
      for (const p of allocations.reverse()) eq(e.guest_free(p), 1, 'free fixture allocation');
    }
    contexts.forEach(ctx => { ctx.stopAudio?.(); ctx.vfs?.closeAllDiskHandles(); });
  }
  const key = g => g >= 0x80000000 && g < 0x81000000 ? 's' + g : e.guest_to_wasm(g) >>> 0;

  function query(t, hwnd, dimensions, p = direct + 31) {
    stats.current = {pid,tid:t.get_current_thread_id(),hwnd,dimensions,p}; stats.cases++;
    // Independent byte stores/loads prove authority before exercising the API.
    if(dimensions) {
      const bytes=Buffer.from(Array.from({length:16},(_,i)=>(i*31+97)&255));
      put(t,p,bytes);eq(read(t,p,16),bytes,'positive per-byte output RW authority');
      stats.positiveRW=(stats.positiveRW||0)+1;
    }
    const model = new Map();
    guards.forEach(v=>{v.fill(v.seed);for(let i=0;i<v.n;i++)model.set(key(v.g+i),v.seed[i]);});
    if(dimensions) {
      // Independent literals, serialized stores in the existing public order.
      // Model physical identity to check aliases and every guard byte.
      [0,0,...dimensions].forEach((value,j)=>{
        const bytes=Buffer.alloc(4);bytes.writeUInt32LE(value>>>0);
        for(let i=0;i<4;i++){const k=key(p+j*4+i);assert(model.has(k),'guarded RECT byte');model.set(k,bytes[i]);}
      });
    }
    api(t,'SetLastError',[0x76543210]);const callbacks=e.guest_read32(callbackCount);trace.length=0;
    const result=api(t,'GetClientRect',[hwnd,p]);
    const verify=fn=>{try{fn();}catch(err){stats.failures.push({...stats.current,error:err.message});}};
    verify(()=>eq(result,dimensions?1:0,'exact BOOL'));
    verify(()=>eq(api(t,'GetLastError'),0x76543210,'existing LastError unchanged'));
    verify(()=>eq(e.guest_read32(callbackCount),callbacks,'no WNDPROC'));
    guards.forEach((v,j)=>verify(()=>eq(v.read(),Buffer.from(Array.from({length:v.n},(_,i)=>model.get(key(v.g+i)))),'all RECT/decoy bytes '+j)));
    if(p>=0x80000000&&p<0x81000000) {
      const writes=trace.filter(r=>r[0]==='shared_heap'&&(r[1]===10||r[1]===11));
      verify(()=>eq(writes.map(r=>[r[1],r[2]>>>0,r[3]]),dimensions?[0,4,8,12].flatMap(o=>[10,11].flatMap(op=>Array.from({length:4},(_,i)=>[op,p+o+i,1]))):[],'left top right bottom admitted byte stores'));
    }
    if(!dimensions)verify(()=>eq(trace.filter(r=>r[0]==='get_window_client_size'),[],'invalid skips size work'));
  }
  function nullQuery(t,hwnd,height) {
    const sink=e.guest_to_wasm(0),expected=Buffer.from(mem.slice(0,256));
    expected.writeUInt32LE(height>>>0,sink);
    api(t,'SetLastError',[0x76543210]);eq(api(t,'GetClientRect',[hwnd,0]),1,'existing NULL RECT BOOL');
    eq(api(t,'GetLastError'),0x76543210,'NULL LastError');eq(Buffer.from(mem.slice(0,256)),expected,'NULL final bottom quiet sink/full guards');
  }
  function fault(t,hwnd,role) {
    const [kind,axis,cutText='3']=role.split('-'),index=['left','top','right','bottom'].indexOf(axis),cut=Number(cutText);assert(index>=0&&cut>=1&&cut<=3);
    // Only missing bytes are faults. Rounded extents and allocation boundaries
    // with fully writable bytes belong to positive whole-RECT coverage.
    const tail=api(e,'HeapAlloc',[heap,8,64]);assert(tail);blocks.push(tail);let n=64;
    if(kind==='rounded'){const q=api(e,'HeapAlloc',[heap,8,1]);eq(q,tail+64,'actual terminal rounded allocation');blocks.push(q);n+=8;}
    else assert.equal(kind,'tail');
    const p=tail+n-(index*4+cut);
    put(e,tail,Buffer.alloc(n,0xa7));api(t,'SetLastError',[0x76543210]);trace.length=0;
    api(t,'GetClientRect',[hwnd,p],true);
    const expected=Buffer.alloc(n,0xa7),values=[0,0,180,160];
    for(let i=0;i<index;i++)expected.writeUInt32LE(values[i],p-tail+i*4);
    eq(authorityRead(tail,n),expected,'per-DWORD atomicity/completed prefix');
    eq(t.test_get_last_error()>>>0,0x76543210,'terminal LastError');eq(t.guest_span_cursor_bytes(),0,'no pending span');
    const accesses=trace.filter(r=>r[0]==='shared_heap'&&(r[1]===10||r[1]===11));
    eq(accesses.map(r=>[r[1],r[2]>>>0,r[3]]),[...Array.from({length:index},(_,j)=>[10,11].flatMap(op=>Array.from({length:4},(_,i)=>[op,p+j*4+i,1]))).flat(),...Array.from({length:cut+1},(_,i)=>[10,p+index*4+i,1])],'terminal left top right bottom order; all admitted bytes before first write');
    stats.terminalRole=role;stats.terminalSpanCursor=0;
  }
  return {e,memory,renderer,trace,hooks,custom,framed,wide,extended,superclass,create,destroy,api,thread,init,setup,query,nullQuery,
    text,read,put,authorityRead,direct,cleanup,fault,key,hash:()=>sha(mem),token:()=>shared+16,
    splits:()=>['adjacent','rounded'].flatMap(kind=>Array.from({length:4},(_,field)=>Array.from({length:3},(_,i)=>({kind,field,cut:i+1,p:(kind==='adjacent'?shared+64:rounded+8)-field*4-i-1}))).flat()),
    outputs:()=>[direct+31,shared+16,shared+52,shared+56,shared+60,shared+64,rounded,rounded+4,rounded+8,
      bits+31,0x30800fff,0x30200ff4,0x30200ffc,...Array.from({length:15},(_,i)=>0x30010000-i-1)],
    state:()=>['WND_RECORDS','WND_LOOKUP_RETIRED','WND_LOOKUP_GENERATIONS','CONTROL_TABLE','CLIENT_RECT'].map(n=>[n,sha(Buffer.from(memory.buffer,BASE[n],SIZE[n]))])};
}
async function main() {
  const bytes=fs.readFileSync(process.argv.slice(2).find(a=>!a.startsWith('--'))||process.env.WINE_TEST_WASM||'build/wine-assembly.wasm');
  Object.assign(stats,{moduleSHA256:sha(bytes),fixtureSHA256:sha(image),testSHA256:sha(fs.readFileSync(__filename))});
  const module=new WebAssembly.Module(bytes),a=await actor(module,4796);let b;
  try {
    b=await actor(module,4797,a.renderer);
    eq(a.memory.buffer.byteLength,512*1024*1024,'A canonical memory');eq(b.memory.buffer.byteLength,512*1024*1024,'B canonical memory');assert.notEqual(a.memory.buffer,b.memory.buffer);
    const domains=[];
    for(const owner of [a,b]) {
      const add=(label,style,parent,xy,wh,dimensions,cls=owner.custom)=>{
        const h=owner.create(cls,style,parent,xy,owner.e,wh),d={owner,h,label,dimensions};domains.push(d);
        owner.query(owner.e,h,dimensions);return d;
      };
      const root=add('popup',0x80000000,0,[31,47],[181,163],[181,163]);
      const child=add('child',0x40000000,root.h,[73,-27],[73,41],[73,41]);
      add('grandchild',0x40000000,child.h,[-17,29],[37,23],[37,23]);
      add('superclass',0x80000000,0,[41,59],[180,160],[0,0],owner.superclass);
      add('owned popup',0x80000000,root.h,[119,53],[97,61],[97,61]);
      const caption=add('caption',0x80c00000,0,[211,89],[200,120],[194,93],owner.framed);
      eq([owner.e.get_client_rect_l(caption.h),owner.e.get_client_rect_t(caption.h),owner.e.get_client_rect_r(caption.h),owner.e.get_client_rect_b(caption.h)],[3,23,197,116],'qualified current nonclient metrics');
      add('native STATIC',0x80c00000,0,[271,109],[200,120],[200,120],{p:owner.text('STATIC')});
      add('caption child',0x40000000,caption.h,[-5,13],[53,29],[53,29]);
      add('child with caption',0x40c00000,root.h,[13,17],[100,80],[94,53],owner.framed);
      add('tiny framed child',0x40c00000,root.h,[17,19],[2,3],[2,3],owner.framed);
      add('tiny native child',0x40c00000,root.h,[23,29],[2,3],[2,3],{p:owner.text('STATIC')});
      add('native packed signed height',0x80c00000,0,[37,41],[50,32769],[50,32769],{p:owner.text('STATIC')});
    }
    stats.domains=domains.map(d=>({pid:d.owner.e.get_process_id(),h:d.h,label:d.label,dimensions:d.dimensions}));
    stats.ordinaryBaseline=stats.cases;
    if(flags.has('--ordinary'))return;
    if(flags.has('--fault')) {
      a.setup();b.setup();const t=a.thread(16);eq(a.api(t,'GetCurrentThreadId'),16,'fault real TID');
      const h=b.create();a.fault(t,h,process.argv.find(s=>s.startsWith('--role='))?.slice(7)||'tail-left');return;
    }
    const desktop=a.api(a.e,'GetDesktopWindow');eq(desktop,0x10000,'public desktop');
    for(const caller of [a,b]) {
      for(const d of domains)caller.query(caller.e,d.h,d.dimensions);
      caller.query(caller.e,desktop,[640,480]);
      for(const h of [0,0x7bad1234,0xffffffff])caller.query(caller.e,h,null);
      caller.nullQuery(caller.e,domains[0].h,163);
      caller.api(caller.e,'SetLastError',[0x76543210]);eq(caller.api(caller.e,'GetClientRect',[0,0x80ffffff]),0,'invalid skips unavailable output');
      eq(caller.api(caller.e,'GetLastError'),0x76543210,'invalid error unchanged');
    }
    stats.foreignBaseline=stats.cases;
    if(flags.has('--dimensions'))return;
    if(flags.has('--split')) {
      a.setup();b.setup();const field=process.argv.find(s=>s.startsWith('--field='))?.slice(8)||'left';
      const index=['left','top','right','bottom'].indexOf(field);assert(index>=0);
      const p=a.token()+47-index*4;
      a.query(a.e,domains.find(d=>d.owner===b).h,[181,163],p);return;
    }
    a.setup();b.setup();const metadata=[a.state(),b.state()];
    for(const caller of [a,b]) {
      const other=domains.find(d=>d.owner!==caller&&d.label==='caption');
      for(let tid=1;tid<=16;tid++) {
        const t=caller.thread(tid);eq(caller.api(t,'GetCurrentThreadId'),tid,'real TID');eq(caller.api(t,'GetCurrentProcessId'),caller.e.get_process_id(),'real PID');stats.tids.push([caller.e.get_process_id(),tid]);
        caller.query(t,other.h,other.dimensions,caller.outputs()[tid%caller.outputs().length]);
        if(tid===16){caller.init(t,16);caller.query(t,other.h,other.dimensions,caller.outputs()[4]);}
      }
      for(const p of caller.outputs())for(const d of [other,domains.find(d=>d.owner===caller&&d.label==='child')])caller.query(caller.e,d.h,d.dimensions,p);
      for(const d of domains.filter(d=>d.owner!==caller&&['native STATIC','superclass','tiny native child'].includes(d.label)))for(const p of caller.outputs().slice(0,9))caller.query(caller.e,d.h,d.dimensions,p);
      // Compact covering matrix: every field and byte cut in both actual
      // allocation layouts, both caller memories, real thread ids and rejoin.
      let splitIndex=0;
      for(const split of caller.splits()) {
        const tid=splitIndex++%16+1,t=caller.thread(tid);eq(caller.api(t,'GetCurrentThreadId'),tid,'split real TID');
        stats.split={pid:caller.e.get_process_id(),tid,...split};
        caller.query(t,other.h,other.dimensions,split.p);
        caller.init(t,tid);caller.query(t,other.h,other.dimensions,split.p);
        stats.splitCases=(stats.splitCases||0)+2;
      }
      delete stats.split;
      for(const h of [0,0x7bad1234])caller.query(caller.e,h,null,caller.outputs()[4]);
    }
    for(const caller of [a,b]) {
      const t=caller.thread(16,true);eq(caller.api(t,'GetCurrentThreadId'),16,'brokered real TID');
      for(const d of domains.filter(d=>d.owner!==caller&&['native packed signed height','superclass','native STATIC'].includes(d.label)))caller.query(t,d.h,d.dimensions);
      caller.query(t,0x7bad1234,null);
    }
    eq([a.state(),b.state()],metadata,'queries preserve window metadata');
    eq(a.direct,b.direct,'same ordinary VA in distinct memories');
    const foreign=domains.find(d=>d.owner===b&&d.label==='caption'),beforeB=b.hash();
    a.query(a.e,foreign.h,foreign.dimensions);eq(b.hash(),beforeB,'foreign linear memory immutable');
    const beforeA=a.hash();b.query(b.e,domains[0].h,[181,163]);eq(a.hash(),beforeA,'opposite foreign memory immutable');
    const shared=a.token(),buf=Buffer.alloc(40,0x6d);a.put(a.e,shared,buf);const ownerHash=a.hash();
    eq(b.api(b.e,'GetClientRect',[domains[0].h,shared+8]),1,'cross-process shared output BOOL');
    const expected=Buffer.from(buf);[0,0,181,163].forEach((v,i)=>expected.writeInt32LE(v,8+i*4));
    eq(a.authorityRead(shared,40),expected,'cross-process whole RECT authority');eq(a.hash(),ownerHash,'owner linear memory untouched');
    for(const owner of [a,b]) {
      const caller=owner===a?b:a,target=domains.find(d=>d.owner===owner&&d.label==='caption');
      const immutable=owner.hash(),t=caller.thread(16);
      for(const split of owner.splits()) {
        const p=split.p,bytes=Buffer.from(Array.from({length:24},(_,i)=>(i*19+71)&255));
        owner.put(t,p-4,bytes);eq(owner.read(t,p-4,24),bytes,'other-process split per-byte RW authority');
        const expected=Buffer.from(bytes);[0,0,...target.dimensions].forEach((v,i)=>expected.writeUInt32LE(v,4+i*4));
        caller.api(t,'SetLastError',[0x76543210]);
        eq(caller.api(t,'GetClientRect',[target.h,p]),1,'other-process split whole BOOL');
        eq(caller.api(t,'GetLastError'),0x76543210,'other-process split LastError');
        eq(owner.authorityRead(p-4,24),expected,'other-process full RECT and both guards');
        caller.init(t,16);stats.crossProcessSplitCases=(stats.crossProcessSplitCases||0)+1;
      }
      eq(owner.hash(),immutable,'other-process split leaves allocation owner linear memory immutable');
    }
    for(const owner of [a,b]) {
      const local=domains.filter(d=>d.owner===owner),root=local[0];
      eq(owner.api(owner.e,'SetWindowPos',[root.h,0,103,307,211,137,0x14]),1,'public resize');root.dimensions=[211,137];
      for(const d of local.filter(d=>['popup','child','grandchild'].includes(d.label)))for(const c of [a,b])c.query(c.e,d.h,d.dimensions);
      const caption=local.find(d=>d.label==='caption');
      eq(owner.api(owner.e,'SetWindowPos',[caption.h,0,311,189,257,149,0x14]),1,'public caption resize');caption.dimensions=[251,122];
      for(const c of [a,b])c.query(c.e,caption.h,[251,122]);
      const t=owner.thread(16),h=owner.create(owner.custom,0x80000000,0,[313,71],t);
      for(const [w,hgt,dims] of [[65537,2,[1,2]],[2,65539,[2,3]],[32769,1,[32769,1]],[0,49,[0,49]],[67,0,[67,0]],[0,0,[0,0]],[-1,3,[0,3]],[3,-1,[3,0]]]) {
        eq(owner.api(t,'SetWindowPos',[h,0,70001,-80002,w,hgt,0x14]),1,'public signed/packed resize');
        for(const c of [a,b])c.query(c.e,h,dims);
      }
      owner.destroy(h,t);
      // Literal tiny caption pins existing signed NC packing (no new clamp).
      const tiny=owner.create(owner.framed,0x80c00000,0,[17,19],owner.e,[2,3]);
      for(const c of [a,b])c.query(c.e,tiny,[65532,65512]);owner.destroy(tiny);
    }
    for(const [cls,style,dims] of [[b.custom,0x80000000,[180,160]],[b.framed,0x80c00000,[174,133]],[{p:b.text('STATIC')},0x80c00000,[180,160]],[b.superclass,0x80000000,[0,0]]]) {
      const h=b.create(cls,style,0,[61,79]);for(const c of [a,b])c.query(c.e,h,dims);let retained=0,deleting=0;
      const localObserver=b.thread(16);eq(b.api(localObserver,'GetCurrentThreadId'),16,'separate local observer frame');
      b.hooks.call=(name,args)=>{if(name==='set_window_class'&&args[0]===h&&args[1]===-2){retained++;eq(b.e.wnd_lookup_retired(h),1,'owner retired at removal');a.query(a.e,h,null);b.query(localObserver,h,null);}};
      const registry=a.renderer.windows;a.renderer.windows=new Proxy(registry,{deleteProperty(o,k){if(Number(k)===h){deleting++;eq(b.e.wnd_lookup_retired(h),1,'owner retired before renderer deletion');a.query(a.e,h,null);b.query(localObserver,h,null);}return Reflect.deleteProperty(o,k);}});
      try{b.destroy(h);}finally{a.renderer.windows=registry;delete b.hooks.call;}
      eq(retained,1,'real removal boundary');eq(deleting,1,'real deletion boundary');for(const c of [a,b])c.query(c.e,h,null);
      const generation=b.e.wnd_lookup_generation(h);b.e.set_hwnd_base(h);const reused=b.create(b.extended,0x80000000,0,[211,137],b.e,[97,61]);b.e.set_hwnd_base(4797*65536+0x1000);
      eq(reused,h,'public numeric HWND reuse');assert.notEqual(b.e.wnd_lookup_generation(h),generation);for(const c of [a,b])c.query(c.e,h,[97,61]);b.destroy(h);
    }
    // Two actual live local/foreign lifetimes with equal HWND numbers. Local
    // USER authority wins, even while the renderer publication belongs to B.
    const collision=a.create(a.custom,0x80000000,0,[11,13],a.e,[83,47]);
    b.e.set_hwnd_base(collision);eq(b.create(b.custom,0x80000000,0,[23,29],b.e,[101,67]),collision,'real cross-process numeric collision');b.e.set_hwnd_base(4797*65536+0x2000);
    a.query(a.e,collision,[83,47]);b.query(b.e,collision,[101,67]);
    b.destroy(collision);a.query(a.e,collision,[83,47]);a.destroy(collision);a.query(a.e,collision,null);b.query(b.e,collision,null);
    // After actual removal there is no local row: a new foreign generation
    // with this numeric handle is current, rather than a stale local lifetime.
    b.e.set_hwnd_base(collision);eq(b.create(b.custom,0x80000000,0,[41,43],b.e,[109,71]),collision,'new foreign generation over local retired number');b.e.set_hwnd_base(4797*65536+0x3000);
    eq(a.e.wnd_lookup_retired(collision),0,'removed local retirement row');a.query(a.e,collision,[109,71]);b.query(b.e,collision,[109,71]);b.destroy(collision);
    stats.retirement=true;stats.authorityRejoin=true;
  }finally{b?.cleanup();a.cleanup();stats.closed=true;}
}
async function suite() {
  if(['--whole','--ordinary','--dimensions','--split','--fault'].some(f=>flags.has(f)))return main();
  const {spawnSync}=require('node:child_process'),file=process.argv.slice(2).find(a=>!a.startsWith('--'))||process.env.WINE_TEST_WASM||'build/wine-assembly.wasm';
  const roles=['tail','rounded'].flatMap(kind=>['left','top','right','bottom'].flatMap(axis=>[1,2,3].map(cut=>kind+'-'+axis+'-'+cut)));
  for(const mode of [['--whole'],...roles.map(role=>['--fault','--role='+role])]) {
    const c=spawnSync(process.execPath,[__filename,file,...mode],{stdio:'inherit',timeout:90000});assert.equal(c.error,undefined);assert.equal(c.signal,null);assert.equal(c.status,0,mode.join(' '));
  }stats.freshProcesses=25;stats.closed=true;
}
if(require.main===module)suite().then(()=>{console.log(JSON.stringify(stats));assert.equal(stats.failures.length,0,'whole GetClientRect contract');}).catch(err=>{console.error(err.stack||err);console.log(JSON.stringify(stats));process.exitCode=1;});
