'use strict';
// Win98 emulator compatibility: authored guest windows and caller POINT arrays.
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
    'CreateWindowExA', 'CreateWindowExW', 'DestroyWindow', 'MapWindowPoints', 'ClientToScreen', 'ScreenToClient', 'SetWindowPos', 'GetDesktopWindow', 'GetClassInfoA'],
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
    for (const name of ['get_window_rect', 'set_window_class']) {
      const original = host[name];
      host[name] = (...args) => { trace.push([name, ...args]); const value = original(...args); hooks.call?.(name, args); return value; };
    }
  }
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const put = (t, p, b) => b.forEach((v, i) => t.guest_write8(p + i, v));
  const read = (t, p, n) => Buffer.from(Array.from({ length: n }, (_, i) => t.guest_read8(p + i)));
  const input = b => { const p = alloc(b.length); put(e, p, b); return p; };
  const text = (s, wide = false) => input(Buffer.from(s + '\0', wide ? 'utf16le' : 'latin1'));
  const pc = alloc(256), stack = alloc(2048), direct = alloc(256), callbackCount = alloc(4);
  put(e, callbackCount, Buffer.alloc(4));
  // Every callback increments this counter. Mapping never invokes a WNDPROC.
  const proc = input([0xff, 0x05, ...word(callbackCount), 0xb8, 1, 0, 0, 0, 0xc2, 16, 0]);
  function api(t, name, args = [], expectedError = false) {
    assert(!terminal, 'no calls after terminal authority error');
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
    if (['MapWindowPoints','ClientToScreen','ScreenToClient'].includes(name) || expectedError) eq(read(t, stack, 2048), frame, 'whole query stack');
    for (const [r, value] of Object.entries(saved)) eq(t['get_' + r]() >>> 0, value, 'nonvolatile ' + r);
    stats.calls = (stats.calls || 0) + 1;
    if (error) {
      eq(t.get_eax() >>> 0, 0x81234567, 'terminal return unpublished');
      eq(t.get_esp() >>> 0, stack + 1516, 'terminal map leaves original API frame');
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
  function thread(tid) {
    if (tid === 1) return e;
    const ctx = { getMemory: () => memory.buffer, renderer, processId: pid, wasmMemory: memory, sharedHeapOperation: systemOperation };
    const imports = createHostImports(ctx); imports.host.memory = memory; instrument(ctx, imports.host);
    const instance = new WebAssembly.Instance(module, imports), t = instance.exports;
    ctx.exports = t; ctx.instance = instance; init(t, tid); return t;
  }
  function register(name, wide = false, superclass = false) {
    const p = text(name, wide), wc = alloc(40); put(e, wc, Buffer.alloc(40));
    if (superclass) eq(api(e, 'GetClassInfoA', [0, text('STATIC'), wc]), 1, 'real stock superclass');
    else e.guest_write32(wc + 4, proc);
    e.guest_write32(wc + 16, 0x400000); e.guest_write32(wc + 36, p);
    const atom = api(e, 'RegisterClass' + (wide ? 'W' : 'A'), [wc]); assert(atom);
    registrations.push([p, wide]); return { p, atom, wide, name };
  }
  const custom = register('AuthoredClass' + pid), wide = register('WideClass' + pid, true);
  const extended = register('Caf\u00e9Class' + pid), superclass = register('SuperStatic' + pid, false, true);
  function create(cls = custom, style = 0x80000000, parent = 0, xy = [31,47], t = e) {
    const h = api(t, 'CreateWindowEx' + (cls.wide ? 'W' : 'A'), [0, cls.p,
      text('Caption differs from class', cls.wide), style, ...xy, 180, 160, parent, 0, 0x400000, 0]);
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
    guard(bits, 256);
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
  function map(t, from, to, delta, p = direct + 31, count = 3) {
    stats.current = {pid, tid: t.get_current_thread_id(), from, to, delta, p, count}; stats.cases++;
    const model = new Map();
    guards.forEach(v => { v.fill(v.seed); for (let i=0;i<v.n;i++) model.set(key(v.g+i),v.seed[i]); });
    const set = (g,b) => { for(let i=0;i<b.length;i++) { assert(model.has(key(g+i)), 'guarded caller byte'); model.set(key(g+i),b[i]); } };
    const get = g => { const b=Buffer.alloc(8); for(let i=0;i<8;i++) b[i]=model.get(key(g+i)); return b; };
    // Independent values include LONG overflow in both directions. The alias
    // oracle retains the existing point-by-point gather/write order, qualified
    // on baseline, rather than assuming an atomic snapshot of the whole array.
    const points = [[7,-11],[-123,456],[2147483647,-2147483648],[999,-777],[-2147483648,2147483647]];
    for(let i=0;i<count;i++) { const b=Buffer.alloc(8); points[i%points.length].forEach((v,j)=>b.writeInt32LE(v,j*4)); put(e,p+i*8,b); set(p+i*8,b); }
    for(let i=0;i<count;i++) { const b=get(p+i*8); b.writeInt32LE((b.readInt32LE(0)+delta[0])|0,0); b.writeInt32LE((b.readInt32LE(4)+delta[1])|0,4); set(p+i*8,b); }
    api(t,'SetLastError',[0x76543210]); const callbacks=e.guest_read32(callbackCount); trace.length=0;
    const value=api(t,'MapWindowPoints',[from,to,p,count]);
    const packed=((delta[0]&65535)|((delta[1]&65535)<<16))>>>0;
    const verify = fn => {try{fn();}catch(err){stats.failures.push({...stats.current,error:err.message});}};
    verify(()=>eq(value,packed,'signed packed dx/dy'));
    verify(()=>eq(api(t,'GetLastError'),0x76543210,'existing LastError unchanged'));
    verify(()=>eq(e.guest_read32(callbackCount),callbacks,'no WNDPROC call'));
    guards.forEach((v,j)=>verify(()=>eq(v.read(),Buffer.from(Array.from({length:v.n},(_,i)=>model.get(key(v.g+i)))),'whole caller/physical decoy guard '+j)));
  }
  function crosscheck(h, origin) {
    put(e,direct,Buffer.alloc(8)); eq(api(e,'ClientToScreen',[h,direct]),1,'supporting ClientToScreen');
    eq([e.guest_read32(direct)|0,e.guest_read32(direct+4)|0],origin,'literal client origin');
    eq(api(e,'ScreenToClient',[h,direct]),1,'supporting ScreenToClient'); eq(read(e,direct,8),Buffer.alloc(8),'supporting inverse');
  }
  function fault(t, from, to, role) {
    const tail=api(e,'HeapAlloc',[heap,8,64]); assert(tail); blocks.push(tail);
    // Gather fails in X, Y, or a later POINT. No API reentry after the error.
    const available={x:3,y:7,point:11}[role],p=tail+64-available;
    put(e,tail,Buffer.alloc(64,0xa7)); api(t,'SetLastError',[0x76543210]);
    api(t,'MapWindowPoints',[from,to,p,3],true);
    const expected=Buffer.alloc(64,0xa7);
    if(role==='point') { expected.writeInt32LE((0xa7a7a7a7+31)|0,64-available); expected.writeInt32LE((0xa7a7a7a7+47)|0,68-available); }
    eq(authorityRead(tail,64),expected,'baseline point-gather partial-error order');
    eq(t.test_get_last_error()>>>0,0x76543210,'terminal LastError');
    eq(t.guest_span_cursor_bytes(),8,'existing terminal gather retains its stopped-process span');
    stats.terminalRole=role; stats.terminalSpanCursor=8;
  }
  return {e,memory,renderer,trace,hooks,custom,wide,extended,superclass,create,destroy,api,thread,init,setup,map,crosscheck,
    text,read,put,authorityRead,direct,cleanup,fault,key,hash:()=>sha(mem),
    token:()=>shared+16, outputs:()=>[direct+31,shared+63,rounded+7,0x3000ffff,0x3000fffc,0x3000fff8,0x30200ffc,bits+31,0x30800fff,
      ...Array.from({length:15},(_,i)=>0x30010000-i-1),
      ...Array.from({length:7},(_,i)=>shared+64-i-1),
      ...Array.from({length:8},(_,i)=>rounded+i)],
    state:()=>['WND_RECORDS','WND_LOOKUP_RETIRED','WND_LOOKUP_GENERATIONS','CONTROL_TABLE','CLIENT_RECT'].map(n=>[n,sha(Buffer.from(memory.buffer,BASE[n],SIZE[n]))])};
}
async function main() {
  const bytes=fs.readFileSync(process.argv.slice(2).find(a=>!a.startsWith('--'))||'build/wine-assembly.wasm');
  Object.assign(stats,{moduleSHA256:sha(bytes),fixtureSHA256:sha(image),testSHA256:sha(fs.readFileSync(__filename))});
  const module=new WebAssembly.Module(bytes),a=await actor(module,4768); let b;
  try {
    b=await actor(module,4769,a.renderer);
    eq(a.memory.buffer.byteLength,512*1024*1024,'A canonical memory');eq(b.memory.buffer.byteLength,512*1024*1024,'B canonical memory'); assert.notEqual(a.memory.buffer,b.memory.buffer);
    const domains=[];
    for(const owner of [a,b]) {
      const add=(label,style,parent,xy,origin,cls=owner.custom)=>{const h=owner.create(cls,style,parent,xy); const d={owner,h,origin,label};domains.push(d);owner.crosscheck(h,origin);return d;};
      const root=add('popup',0x80000000,0,[31,47],[31,47]);
      const child=add('child',0x40000000,root.h,[73,-27],[104,20]);
      add('grandchild',0x40000000,child.h,[-17,29],[87,49]);
      add('owned popup',0x80000000,root.h,[119,53],[119,53]);
      // Existing standard DefWindowProc metrics: thin border 3, caption 20.
      // Qualified locally before any foreign assertion. Custom procedure's
      // handled NCCALCSIZE leaves a whole-surface client; stock STATIC uses
      // the actual standard nonclient contract.
      const caption=add('caption',0x80c00000,0,[211,89],[214,112],{p:owner.text('STATIC')});
      add('caption child',0x40000000,caption.h,[-5,13],[209,125]);
      add('child with caption',0x40c00000,root.h,[13,17],[47,87],{p:owner.text('STATIC')});
    }
    stats.domains=domains.map(d=>({pid:d.owner.e.get_process_id(),h:d.h,label:d.label,origin:d.origin}));
    const origin=(d)=>d?.origin||[0,0], delta=(x,y)=>origin(x).map((v,i)=>(v-origin(y)[i])|0);
    for(const caller of [a,b]) {
      const local=domains.filter(d=>d.owner===caller);
      for(const x of [null,...local]) for(const y of [null,...local]) for(const count of [0,1,2,3,5]) caller.map(caller.e,x?.h||0,y?.h||0,delta(x,y),undefined,count);
    }
    stats.ordinaryBaseline=stats.cases;
    if(flags.has('--ordinary'))return;
    // NULL array/count-zero behavior is pinned without assigning new Windows
    // semantics to invalid buffers. Count zero also probes inaccessible shared
    // authority with an otherwise valid nonzero translation.
    for(const caller of [a,b]) {
      const head=Buffer.from(new Uint8Array(caller.memory.buffer,0,8));
      eq(caller.api(caller.e,'MapWindowPoints',[0,0,0,1]),0,'existing NULL identity POINT');
      eq(Buffer.from(new Uint8Array(caller.memory.buffer,0,8)),head,'NULL identity leaves physical zero unchanged');
      eq(caller.api(caller.e,'MapWindowPoints',[domains[0].h,0,0x80ffffff,0]),0x002f001f,'zero count does not access unavailable shared array');
    }
    if(flags.has('--fault')) {a.setup();b.setup();const t=a.thread(16);eq(a.api(t,'GetCurrentThreadId'),16,'fault real TID');a.fault(t,domains[0].h,0,process.argv.find(s=>s.startsWith('--role='))?.slice(7)||'x');return;}
    const desktop=a.api(a.e,'GetDesktopWindow');eq(desktop,0x10000,'public desktop');
    for(const caller of [a,b]) {
      for(const x of [null,...domains]) for(const y of [null,...domains]) caller.map(caller.e,x?.h||0,y?.h||0,delta(x,y));
      caller.map(caller.e,desktop,domains[0].h,[-31,-47]);
      caller.map(caller.e,domains[0].h,desktop,[31,47]);
      for(const h of [0,desktop,0x7bad1234]) {caller.map(caller.e,h,0,[0,0],0,0);caller.map(caller.e,0,h,[0,0]);}
    }
    stats.foreignBaseline=stats.cases;
    if(flags.has('--origins'))return;
    a.setup();b.setup();
    const foreign=domains.find(d=>d.owner===b&&d.label==='caption');
    const metadata=[a.state(),b.state()];
    for(const caller of [a,b]) {
      const other=domains.find(d=>d.owner!==caller&&d.label==='caption');
      for(let tid=1;tid<=16;tid++) {
        const t=caller.thread(tid);eq(caller.api(t,'GetCurrentThreadId'),tid,'real TID');stats.tids.push([caller.e.get_process_id(),tid]);
        caller.map(t,other.h,0,other.origin,undefined,tid%5);
        caller.map(t,0,other.h,other.origin.map(v=>-v),caller.outputs()[tid%9],3);
        if(tid===16){caller.init(t,16);caller.map(t,other.h,0,other.origin,caller.outputs()[2],2);}
      }
      for(const p of caller.outputs()) caller.map(caller.e,other.h,0,other.origin,p,3);
      for(const p of caller.outputs().slice(0,4)) for(const count of [0,1,2,5]) caller.map(caller.e,0,other.h,other.origin.map(v=>-v),p,count);
      // More than one physical page, with both virtual pages backed by one
      // owned physical page. Independently positive RW oracle lives in setup.
      caller.map(caller.e,other.h,0,other.origin,0x30200000,514);
    }
    eq([a.state(),b.state()],metadata,'mapping never edits window metadata');
    eq(a.direct,b.direct,'same ordinary caller VAs in distinct memories');
    const beforeB=b.hash();a.map(a.e,foreign.h,0,foreign.origin);eq(b.hash(),beforeB,'foreign linear memory immutable');
    const beforeA=a.hash();b.map(b.e,domains[0].h,0,[31,47]);eq(a.hash(),beforeA,'opposite foreign linear memory immutable');
    // Actual allocation owned by A, accessed as caller B through shared authority.
    const shared=a.token(),buf=Buffer.alloc(40,0x6d);buf.writeInt32LE(7,8);buf.writeInt32LE(-11,12);a.put(a.e,shared,buf);
    const ownerHash=a.hash();eq(b.api(b.e,'MapWindowPoints',[domains[0].h,0,shared+8,1]),0x002f001f,'cross-process shared return');
    const expected=Buffer.from(buf);expected.writeInt32LE(38,8);expected.writeInt32LE(36,12);eq(a.authorityRead(shared,40),expected,'cross-process shared POINT authority');eq(a.hash(),ownerHash,'owner linear memory untouched');
    // Public move of roots propagates through local and foreign parent chains.
    for(const owner of [a,b]) {
      const local=domains.filter(d=>d.owner===owner),root=local[0];
      eq(owner.api(owner.e,'SetWindowPos',[root.h,0,103,307,180,160,0x14]),1,'public SetWindowPos');
      for(const d of local.filter(d=>['popup','child','grandchild'].includes(d.label))) {
        d.origin=[d.origin[0]+72,d.origin[1]+260];owner.crosscheck(d.h,d.origin);
        a.map(a.e,d.h,0,d.origin);b.map(b.e,0,d.h,d.origin.map(v=>-v));
      }
      const caption=local.find(d=>d.label==='caption');
      eq(owner.api(owner.e,'SetWindowPos',[caption.h,0,311,189,180,160,0x14]),1,'move actual nonclient owner');
      for(const d of local.filter(d=>['caption','caption child'].includes(d.label))) {
        d.origin=d.origin.map(v=>v+100);owner.crosscheck(d.h,d.origin);a.map(a.e,d.h,0,d.origin);b.map(b.e,0,d.h,d.origin.map(v=>-v));
      }
      const t=owner.thread(16),h=owner.create(owner.custom,0x80000000,0,[313,71],t);
      a.map(a.e,h,0,[313,71]);b.map(b.e,0,h,[-313,-71]);
      eq(owner.api(t,'SetWindowPos',[h,0,70001,-80002,180,160,0x14]),1,'public full-width LONG origin');
      owner.crosscheck(h,[70001,-80002]);a.map(a.e,h,0,[70001,-80002]);b.map(b.e,0,h,[-70001,80002]);owner.destroy(h,t);
    }
    // Actual renderer deletion precedes the WND removal notification here.
    // Baseline pins geometry at deletion, then zero at that later notification.
    for(const [cls,style] of [[b.custom,0x80000000],[{p:b.text('STATIC')},0x80c00000],[b.superclass,0x80000000]]) {
      const h=b.create(cls,style,0,[61,79]);
      a.map(a.e,h,0,style===0x80c00000?[64,102]:[61,79]);let retained=0,deleting=0;
      b.hooks.call=(name,args)=>{if(name==='set_window_class'&&args[0]===h&&args[1]===-2){retained++;assert(!a.renderer.windows[h],'baseline removal notification after renderer deletion');a.map(a.e,h,0,[0,0]);}};
      const registry=a.renderer.windows;a.renderer.windows=new Proxy(registry,{deleteProperty(o,k){if(Number(k)===h){deleting++;a.map(a.e,h,0,[61,79]);}return Reflect.deleteProperty(o,k);}});
      try{b.destroy(h);}finally{a.renderer.windows=registry;delete b.hooks.call;}
      eq(retained,1,'actual retained boundary');eq(deleting,1,'actual deletion boundary');a.map(a.e,h,0,[0,0]);b.map(b.e,h,0,[0,0]);
      const generation=b.e.wnd_lookup_generation(h);b.e.set_hwnd_base(h);const reused=b.create(b.extended,0x80000000,0,[211,137]);b.e.set_hwnd_base(4769*65536+0x1000);
      eq(reused,h,'actual public numeric HWND reuse');assert.notEqual(b.e.wnd_lookup_generation(h),generation);a.map(a.e,h,0,[211,137]);b.destroy(h);
    }
    stats.retirement=true;stats.authorityRejoin=true;
  }finally{b?.cleanup();a.cleanup();stats.closed=true;}
}
async function suite(){
  if(['--whole','--ordinary','--origins','--fault'].some(f=>flags.has(f)))return main();
  const {spawnSync}=require('node:child_process'),file=process.argv.slice(2).find(a=>!a.startsWith('--'))||'build/wine-assembly.wasm';
  for(const mode of [['--whole'],...['x','y','point'].map(r=>['--fault','--role='+r])]){
    const c=spawnSync(process.execPath,[__filename,file,...mode],{stdio:'inherit',timeout:90000});assert.equal(c.error,undefined);assert.equal(c.signal,null);assert.equal(c.status,0,mode.join(' '));
  }stats.freshProcesses=4;stats.closed=true;
}
if(require.main===module)suite().then(()=>{console.log(JSON.stringify(stats));assert.equal(stats.failures.length,0,'whole MapWindowPoints contract');}).catch(err=>{console.error(err.stack||err);console.log(JSON.stringify(stats));process.exitCode=1;});
