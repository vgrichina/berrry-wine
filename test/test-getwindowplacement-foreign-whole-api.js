'use strict';
// Win98 emulator compatibility: authored guest windows and caller WINDOWPLACEMENT output.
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
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const word = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24];
const flags = new Set(process.argv.slice(2).filter(s => s.startsWith('--')));
const stats = { cases: 0, checks: 0, failures: [], tids: [], domains: [], closed: false };
function eq(a, b, label) { stats.checks++; assert.deepEqual(a, b, label + ' ' + JSON.stringify(stats.current)); }
const pe = new MiniPe({ imports: {
  'USER32.dll': ['RegisterClassA', 'RegisterClassW', 'UnregisterClassA', 'UnregisterClassW',
    'CreateWindowExA', 'CreateWindowExW', 'DestroyWindow', 'GetWindowPlacement', 'SetWindowPos', 'GetDesktopWindow', 'GetClassInfoA', 'DefWindowProcA', 'ShowWindow', 'IsIconic', 'IsZoomed'],
  'KERNEL32.dll': ['GetCurrentThreadId', 'GetCurrentProcessId', 'SetLastError', 'GetLastError',
    'HeapCreate', 'HeapAlloc', 'HeapFree', 'HeapDestroy', 'VirtualAlloc', 'VirtualFree',
    'VirtualProtect', 'IsBadReadPtr', 'IsBadWritePtr'],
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
  let terminal = false, heap, shared, rounded;
  const blocks = [];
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
  // Every callback increments this counter. GetWindowPlacement never invokes a WNDPROC.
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
    catch (err) { terminal = true; stats.terminal = true; error = err; }
    if(error) { if(!expectedError) throw error; eq(error.code,'ESHAREDHEAP_ACCESS','terminal authority error'); stats.terminal=true; return null; }
    if(expectedError) {terminal=true;stats.terminal=true;assert.fail('expected terminal shared authority error; guest returned');}
    eq(read(t, pc, 256), code, 'whole caller code');
    // Create/Destroy callbacks legitimately use the caller's lower stack.
    if (['GetWindowPlacement'].includes(name) || expectedError) eq(read(t, stack, 2048), frame, 'whole query stack');
    for (const [r, value] of Object.entries(saved)) eq(t['get_' + r]() >>> 0, value, 'nonvolatile ' + r);
    stats.calls = (stats.calls || 0) + 1;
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
  function thread(tid, fresh = false) {
    if (tid === 1 && !fresh) return e;
    const ctx = { getMemory: () => memory.buffer, renderer, processId: pid, wasmMemory: memory, sharedHeapOperation: systemOperation };
    const imports = createHostImports(ctx); imports.host.memory = memory; instrument(ctx, imports.host);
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
  const authorityRead = (p,n) => Buffer.from(Array.from({length:n},(_,i)=>systemOperation(10,p+i,1,0,0).value));
  function setup() {
    heap=api(e,'HeapCreate',[0x04000000,4096,0]);assert(heap);
    const sa=n=>{const p=api(e,'HeapAlloc',[heap,8,n]);assert(p);blocks.push(p);return p;};
    shared=sa(96);eq(sa(96),shared+96,'adjacent independently live allocations');
    rounded=sa(1);for(let i=1;i<20;i++)eq(sa(1),rounded+i*8,'rounded independently live allocations');
  }
  function cleanup(abandon = false) {
    delete hooks.call;
    if(!terminal && !abandon) {
      for(const h of [...live].reverse())if(e.wnd_lookup_live(h))destroy(h);
      for(const [p,wide] of registrations.reverse())eq(api(e,'UnregisterClass'+(wide?'W':'A'),[p,0x400000]),1,'unregister');
      for(const p of blocks.reverse())eq(api(e,'HeapFree',[heap,0,p]),1,'free shared block');
      if(heap)eq(api(e,'HeapDestroy',[heap]),1,'destroy heap');
      for(const p of allocations.reverse())eq(e.guest_free(p),1,'free caller allocation');
    }
    contexts.forEach(ctx=>{ctx.stopAudio?.();ctx.vfs?.closeAllDiskHandles();});
  }
  function query(t,h,fields,p=direct+31,length=44,storage=null) {
    stats.current={pid,tid:t.get_current_thread_id(),h,p,length};stats.cases++;
    const sharedOutput=p>=0x80000000&&p<0x81000000;
    const base=storage?.base??(sharedOutput?(p<rounded?shared:rounded):direct);
    const size=storage?.size??(sharedOutput?(base===shared?192:160):256);
    const bytes=Buffer.from(Array.from({length:size},(_,i)=>(i*31+97)&255));
    const offset=p-base;assert(offset>=0&&offset+44<=size);
    bytes.writeUInt32LE(length,offset);put(t,base,bytes);
    eq(read(t,base,size),bytes,'positive per-byte READ/WRITE authority including all 44 caller bytes');
    stats.positiveRW=(stats.positiveRW||0)+1;
    const expected=Buffer.from(bytes);
    if(fields&&length===44)fields.forEach((v,i)=>expected.writeUInt32LE(v>>>0,offset+i*4));
    api(t,'SetLastError',[0x76543210]);const callbacks=e.guest_read32(callbackCount);trace.length=0;
    eq(api(t,'GetWindowPlacement',[h,p]),fields&&length===44?1:0,'BOOL');
    const effects=trace.slice();
    eq(api(t,'GetLastError'),0x76543210,'LastError unchanged');
    eq(e.guest_read32(callbackCount),callbacks,'no WNDPROC');
    eq(read(t,base,size),expected,'all fields and complete allocation guards');
    if(!fields)eq(effects.filter(r=>r[0]==='shared_heap'),[],'invalid HWND before length or stores');
    if(fields&&length!==44)eq(effects.filter(r=>r[0]==='get_window_rect'),[],'length before geometry');
    // Every successful shared DWORD is fully admitted before its first byte
    // store. The separate input length read precedes all output fields.
    if(sharedOutput&&fields&&length===44)eq(
      effects.filter(r=>r[0]==='shared_heap'&&(r[1]===10||r[1]===11)).map(r=>[r[1],r[2]>>>0,r[3]]),
      [...Array.from({length:4},(_,i)=>[10,p+i,1]),
       ...Array.from({length:11},(_,j)=>[10,11].flatMap(op=>Array.from({length:4},(_,i)=>[op,p+j*4+i,1]))).flat()],
      'input length then all eleven DWORDs in field order');
  }
  function fault(t,h,index,cut,kind) {
    const tail=api(e,'HeapAlloc',[heap,8,64]);assert(tail);blocks.push(tail);
    let extent=64;
    if(kind==='rounded'){const q=api(e,'HeapAlloc',[heap,8,1]);eq(q,tail+64,'rounded tail');blocks.push(q);extent+=8;}
    const p=tail+extent-index*4-cut;
    const before=Buffer.alloc(extent,0xa7);put(e,tail,before);
    // For field zero the input length itself is missing. Other cases have
    // a valid complete input length and fail only at the selected output.
    if(index)word(44).forEach((v,i)=>{e.guest_write8(p+i,v);before[p-tail+i]=v;});
    api(t,'SetLastError',[0x76543210]);trace.length=0;
    api(t,'GetWindowPlacement',[h,p],true);
    // Never call a terminal receiver again: inspect the external authority.
    const expected=Buffer.from(before),values=[44,0,1,0,0,-1,-1,31,47,211,207];
    for(let i=0;i<index;i++)expected.writeUInt32LE(values[i]>>>0,p-tail+i*4);
    eq(authorityRead(tail,extent),expected,'fault DWORD atomicity and earlier completed field prefix');
    const expectedTrace=index?[
      ...Array.from({length:4},(_,i)=>[10,p+i,1]),
      ...Array.from({length:index},(_,j)=>[10,11].flatMap(op=>Array.from({length:4},(_,i)=>[op,p+j*4+i,1]))).flat(),
      ...Array.from({length:cut+1},(_,i)=>[10,p+index*4+i,1])
    ]:Array.from({length:cut+1},(_,i)=>[10,p+i,1]);
    eq(trace.filter(r=>r[0]==='shared_heap').map(r=>[r[1],r[2]>>>0,r[3]]),expectedTrace,'real missing byte stops in exact field order');
    stats.fault={index,cut,kind};
  }
  function storageControl(h,kind) {
    const p=0x30400000;
    eq(api(e,'VirtualAlloc',[p,4096,0x3000,4]),p,'owned RW control map');
    const backing=e.guest_to_wasm(p)>>>0,before=Buffer.alloc(4096,0xa7);
    before.writeUInt32LE(44,31);put(e,p,before);
    if(kind==='readonly') {
      eq(api(e,'VirtualProtect',[p,4096,2,direct]),1,'PAGE_READONLY control');
      eq(api(e,'IsBadReadPtr',[p+31,44]),0,'readonly readable');
      eq(api(e,'IsBadWritePtr',[p+31,44]),1,'readonly has no write authority');
    } else {
      eq(kind,'unowned','known invalid-storage role');
      eq(api(e,'VirtualFree',[p,0,0x8000]),1,'release control map');
      eq(api(e,'IsBadReadPtr',[p+31,44]),1,'unowned unreadable');
      eq(api(e,'IsBadWritePtr',[p+31,44]),1,'unowned unwritable');
    }
    const old=Buffer.from(mem.slice(backing,backing+4096));
    api(e,'SetLastError',[0x76543210]);
    eq(api(e,'GetWindowPlacement',[h,p+31]),kind==='readonly'?1:0,'retained scalar pointer policy');
    // Close this receiver after the invalid-storage observation. Inspect raw
    // backing only; no further guest calls, even if the hot scalar path did
    // not enforce the read-only metadata. This is explicitly NOT a positive
    // RW-storage case or a new Windows parity assertion.
    terminal=true;
    const expected=Buffer.from(old);
    if(kind==='readonly')fields(31,47,180,160).forEach((v,i)=>expected.writeUInt32LE(v>>>0,31+i*4));
    eq(Buffer.from(mem.slice(backing,backing+4096)),expected,'retained invalid-storage backing effects');
    stats.storageControl={kind,writeAuthority:false,apiEnforcesReadonly:false};
  }
  function inputBoundary(t,h,end,kind,cut,length,scalar) {
    const limit=0x81000000;
    const tail=api(e,'HeapAlloc',[heap,8,kind==='pool'?limit-end:64]);
    eq(tail,end,'actual next shared allocation');blocks.push(tail);
    const p=(kind==='pool'?limit:tail+64)-cut;
    const bytes=Buffer.from(word(length)).subarray(0,cut);put(e,p,bytes);
    eq(authorityRead(p,cut),bytes,'actual owned final bytes');
    assert.throws(()=>systemOperation(10,p+cut,1,0,0),{code:'ESHAREDHEAP_ACCESS'},'first missing byte has no authority');
    assert.throws(()=>systemOperation(10,p,4,0,0),{code:'ESHAREDHEAP_ACCESS'},'ordinary shared DWORD baseline refuses incomplete input');
    // Outside the pool is an ordinary unmapped source, independently of
    // the authority carried by a DWORD which STARTS in the shared pool.
    eq(api(t,'GetWindowPlacement',[h,limit]),0,'ordinary pool-exterior sink length rejection');
    eq(api(t,'GetWindowPlacement',[h,0]),0,'ordinary NULL sink length rejection');
    for(const invalid of [0,0x7bad1234,0xffffffff]) {
      trace.length=0;eq(api(t,'GetWindowPlacement',[invalid,p]),0,'invalid window before incomplete length');
      eq(trace.filter(r=>r[0]==='shared_heap'),[],'invalid window never probes caller');
    }
    api(t,'SetLastError',[0x76543210]);
    const state=()=>Object.entries(renderer.windows).map(([id,w])=>
      [id,w.x,w.y,w.w,w.h,w.style,w.visible,w.minimized,w.maximized]);
    const before=state(),physical=e.guest_to_wasm(callbackCount)>>>0;
    const callbacks=Buffer.from(mem.slice(physical,physical+4));trace.length=0;
    stats.inputBoundary={kind,cut,length,p,scalar};
    if(scalar) {
      // The public ordinary guest scalar reader uses gl32. End this fresh
      // receiver at the observation, exactly as with a failing API call.
      terminal=true;stats.terminal=true;
      assert.throws(()=>t.guest_read32(p),{code:'ESHAREDHEAP_ACCESS'});
      eq(trace.filter(r=>r[0]==='shared_heap').map(r=>[r[1],r[2]>>>0,r[3]]),[[10,p,4]],'actual gl32 baseline authority');
    } else {
      api(t,'GetWindowPlacement',[h,p],true);
      eq(trace.filter(r=>r[0]==='shared_heap').map(r=>[r[1],r[2]>>>0,r[3]]),
        Array.from({length:cut+1},(_,i)=>[10,p+i,1]),'shared authority retained through first unavailable byte');
    }
    // External authority, raw retained memory and renderer only after fault.
    eq(authorityRead(p,cut),bytes,'incomplete length prefix unchanged');
    eq(Buffer.from(mem.slice(physical,physical+4)),callbacks,'no callback');
    eq(state(),before,'no window effects');
    eq(trace.filter(r=>r[0]==='get_window_rect'),[],'input fault before geometry/output');
  }
  return {e,memory,renderer,trace,hooks,api,thread,init,setup,query,fault,cleanup,create,destroy,
    custom,framed,extended,text,put,read,authorityRead,direct,storageControl,inputBoundary,end:()=>rounded+160,hash:()=>sha(mem),
    splits:()=>['adjacent','rounded'].flatMap(kind=>Array.from({length:11},(_,field)=>
      Array.from({length:3},(_,i)=>({kind,field,cut:i+1,p:(kind==='adjacent'?shared+96:rounded+64)-field*4-i-1}))).flat()),
    shared:()=>shared};
}
const fields=(x,y,w,h,flags=0,show=1)=>[44,flags,show,0,0,-1,-1,x,y,x+w,y+h];
async function main() {
  const file=process.argv.slice(2).find(a=>!a.startsWith('--'))||process.env.WINE_TEST_WASM||'build/wine-assembly.wasm';
  const bytes=fs.readFileSync(file);
  Object.assign(stats,{moduleSHA256:sha(bytes),fixtureSHA256:sha(image),testSHA256:sha(fs.readFileSync(__filename))});
  const module=new WebAssembly.Module(bytes),a=await actor(module,4836);let b;
  try {
    b=await actor(module,4837,a.renderer);
    eq(a.memory.buffer.byteLength,512*1024*1024,'A canonical memory');
    eq(b.memory.buffer.byteLength,512*1024*1024,'B canonical memory');assert.notEqual(a.memory.buffer,b.memory.buffer);
    const domains=[];
    for(const owner of [a,b]) {
      const add=(label,style,parent,xy,wh,expected)=>{
        const h=owner.create(owner.custom,style,parent,xy,owner.e,wh);
        const d={owner,h,label,fields:expected};domains.push(d);return d;
      };
      const root=add('ordinary',0x80000000,0,[31,47],[180,160],fields(31,47,180,160));
      add('child',0x40000000,root.h,[-17,29],[73,41],fields(-17,29,73,41));
      add('owned popup',0x80000000,root.h,[113,97],[91,53],fields(113,97,91,53));
    }
    for(const caller of [a,b])for(const d of domains)caller.query(caller.e,d.h,d.fields);
    const desktop=a.api(a.e,'GetDesktopWindow');
    for(const caller of [a,b])caller.query(caller.e,desktop,fields(0,0,640,480));
    // Shared inputs cannot wrap at 2^32: their fixed pool ends at 0x81000000.
    // These are ordinary pointers and must retain gl32's sink/wrap policy.
    for(const p of [0xfffffffd,0xfffffffe,0xffffffff]) {
      a.trace.length=0;eq(a.api(a.e,'GetWindowPlacement',[desktop,p]),0,'ordinary wraparound source length rejection');
      eq(a.trace.filter(r=>r[0]==='shared_heap'),[],'ordinary wraparound never borrows shared authority');
    }
    stats.ordinaryBaseline=stats.cases;
    if(flags.has('--ordinary'))return;
    a.setup();b.setup();
    const foreign=domains.find(d=>d.owner===b&&d.label==='ordinary');
    if(flags.has('--input-boundary')) {
      const option=(name,fallback)=>process.argv.find(s=>s.startsWith('--'+name+'='))?.split('=')[1]??fallback;
      const t=a.thread(16);eq(a.api(t,'GetCurrentThreadId'),16,'input authority actual TID');
      a.inputBoundary(t,foreign.h,b.end(),option('kind','pool'),+option('cut',3),+option('length',44),flags.has('--scalar'));return;
    }
    if(flags.has('--storage')) {
      a.storageControl(foreign.h,process.argv.find(s=>s.startsWith('--kind='))?.slice(7)||'readonly');return;
    }
    if(flags.has('--fault')) {
      const role=process.argv.find(s=>s.startsWith('--role='))?.slice(7)||'0-1-tail';
      const [index,cut,kind]=role.split('-');const t=a.thread(16);
      eq(a.api(t,'GetCurrentThreadId'),16,'fault actual TID');a.fault(t,foreign.h,+index,+cut,kind);return;
    }
    if(flags.has('--split')) {
      const index=Number(process.argv.find(s=>s.startsWith('--field='))?.slice(8)||0);
      a.query(a.e,foreign.h,foreign.fields,a.splits().find(s=>s.field===index).p);return;
    }
    for(const caller of [a,b]) {
      const other=domains.find(d=>d.owner!==caller&&d.label==='ordinary');
      const localChild=domains.find(d=>d.owner===caller&&d.label==='child');
      const splits=caller.splits();let n=0;
      for(const split of splits) {
        const tid=n++%16+1,t=caller.thread(tid);
        eq(caller.api(t,'GetCurrentThreadId'),tid,'actual split TID');
        eq(caller.api(t,'GetCurrentProcessId'),caller.e.get_process_id(),'actual split PID');
        stats.tids.push([caller.e.get_process_id(),tid]);stats.split=split;
        const d=n%3===0?{h:desktop,fields:fields(0,0,640,480)}:n%3===1?other:localChild;
        caller.query(t,d.h,d.fields,split.p);
        // A fresh instance joins the same process memory and real numeric TID.
        // Keep the loaded main instance as process owner. A fresh worker
        // receiver rejoins its real TID (16 for the main-caller case).
        const joined=caller.thread(tid===1?16:tid,true);
        eq(caller.api(joined,'GetCurrentThreadId'),tid===1?16:tid,'actual rejoined TID');
        caller.query(joined,d.h,d.fields,split.p);
        stats.splitCases=(stats.splitCases||0)+2;
      }
      delete stats.split;
      for(const h of [0,0x7bad1234,0xffffffff])caller.query(caller.e,h,null,splits[0].p);
      for(const length of [0,43,45])for(const split of [splits[0],splits[33],splits[65]])
        caller.query(caller.e,other.h,other.fields,split.p,length);
      // NULL and an unavailable shared address are never read for an invalid
      // HWND; a live NULL buffer retains the current sink-length rejection.
      eq(caller.api(caller.e,'GetWindowPlacement',[0,0x80ffffff]),0,'invalid skips unavailable caller');
      eq(caller.api(caller.e,'GetWindowPlacement',[other.h,0]),0,'existing NULL length rejection');
    }
    // Real process B accesses allocations made by A, and the reverse. All
    // eleven fields and byte cuts are covered once without another Cartesian.
    for(const owner of [a,b]) {
      const caller=owner===a?b:a,target=domains.find(d=>d.owner===owner&&d.label==='ordinary');
      const immutable=owner.hash(),t=caller.thread(16);
      for(const split of owner.splits().filter(s=>s.kind==='adjacent')) {
        const p=split.p,base=owner.shared(),size=192;
        caller.query(t,target.h,target.fields,p,44,{base,size});
        stats.crossProcessSplitCases=(stats.crossProcessSplitCases||0)+1;
      }
      eq(owner.hash(),immutable,'other process linear memory immutable');
    }
    // Public show-state changes provide nonconstant flags and showCmd.
    const target=domains[0];
    for(const [command,flagsValue,show] of [[3,0,3],[2,2,2],[9,0,3],[1,0,1]]) {
      a.api(a.e,'ShowWindow',[target.h,command]);
      const xywh=command===1?[31,47,180,160]:[0,0,640,480];
      for(const caller of [a,b])caller.query(caller.e,target.h,fields(...xywh,flagsValue,show));
    }
    // Removal boundary: retained renderer records must not revive retired
    // local or foreign lifetimes. Numeric reuse must use the new geometry.
    const h=b.create(),observer=b.thread(16);let retired=0;
    b.hooks.call=(name,args)=>{if(name==='set_window_class'&&args[0]===h&&args[1]===-2){
      retired++;a.query(a.e,h,null);b.query(observer,h,null);
    }};
    b.destroy(h);delete b.hooks.call;eq(retired,1,'real retirement boundary');
    for(const caller of [a,b])caller.query(caller.e,h,null);
    const generation=b.e.wnd_lookup_generation(h);b.e.set_hwnd_base(h);
    eq(b.create(b.extended,0x80000000,0,[211,137],b.e,[97,61]),h,'numeric HWND reuse');
    assert.notEqual(b.e.wnd_lookup_generation(h),generation);
    for(const caller of [a,b])caller.query(caller.e,h,fields(211,137,97,61));
    stats.retirement=true;
  } finally {b?.cleanup(stats.terminal);a.cleanup(stats.terminal);stats.closed=true;}
}
async function suite() {
  if(['--whole','--ordinary','--split','--fault','--storage','--input-boundary'].some(f=>flags.has(f)))return main();
  const {spawnSync}=require('node:child_process');
  const file=process.argv.slice(2).find(a=>!a.startsWith('--'))||process.env.WINE_TEST_WASM||'build/wine-assembly.wasm';
  // Three cuts for the input length, then one missing-high-byte case at
  // every output field; rounded terminal extent supplies a second layout.
  const roles=['0-1-tail','0-2-tail','0-3-tail',
    ...Array.from({length:10},(_,i)=>(i+1)+'-3-tail'),'10-2-rounded'];
  for(const mode of [['--whole'],...roles.map(r=>['--fault','--role='+r]),
    ...['pool','tail'].flatMap(kind=>[1,2,3].flatMap(cut=>[44,0,43].map(length=>
      ['--input-boundary','--kind='+kind,'--cut='+cut,'--length='+length]))),
    ['--input-boundary','--kind=pool','--scalar'],
    ['--storage','--kind=readonly'],['--storage','--kind=unowned']]) {
    const c=spawnSync(process.execPath,[__filename,file,...mode],{stdio:'inherit',timeout:90000});
    assert.equal(c.error,undefined);assert.equal(c.signal,null);assert.equal(c.status,0,mode.join(' '));
  }
  stats.freshProcesses=roles.length+22;stats.closed=true;
}
if(require.main===module)suite().then(()=>{console.log(JSON.stringify(stats));assert.equal(stats.failures.length,0);})
  .catch(err=>{console.error(err.stack||err);console.log(JSON.stringify(stats));process.exitCode=1;});

