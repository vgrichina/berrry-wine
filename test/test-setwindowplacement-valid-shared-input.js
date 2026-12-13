'use strict';
// Win98 emulator compatibility: authored guest windows and caller WINDOWPLACEMENT input.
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
    'CreateWindowExA', 'CreateWindowExW', 'DestroyWindow', 'GetWindowPlacement', 'SetWindowPlacement', 'SetWindowPos', 'GetDesktopWindow', 'GetClassInfoA', 'DefWindowProcA', 'ShowWindow', 'IsIconic', 'IsZoomed'],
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
    for (const name of ['get_window_rect', 'set_window_class', 'shared_heap', 'get_window_client_size', 'set_window_pos', 'show_window']) {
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
    catch (err) { terminal = true; error = err; }
    if(error) { if(!expectedError) throw error; eq(error.code,'ESHAREDHEAP_ACCESS','terminal authority error'); stats.terminal=true; return null; }
    if(expectedError) {terminal=true;stats.terminal=true;assert.fail('expected terminal shared authority error; guest returned');}
    eq(read(t, pc, 256), code, 'whole caller code');
    // Create/Destroy callbacks legitimately use the caller's lower stack.
    if (name === 'GetWindowPlacement' || expectedError) eq(read(t, stack, 2048), frame, 'whole query stack');
    eq(read(t, stack, 512), frame.subarray(0,512), 'lower caller stack guard');
    eq(read(t, stack+1540,508),frame.subarray(1540),'upper caller stack guard');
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
  const consumed=[0,2,7,8,9,10];
  const inputWords=(show=1,length=44)=>[length,0x76543210,show,131,197,-233,307,-53,267,411,473];
  function state(h) {
    const w=renderer.windows[h];
    return JSON.stringify(w&&[w.x,w.y,w.w,w.h,w.style,w.visible,w.minimized,w.maximized]);
  }
  function query(t,h) {
    put(t,direct,Buffer.from(word(44).concat(Array(40).fill(0))));
    const ok=api(t,'GetWindowPlacement',[h,direct]);
    return ok?Array.from({length:11},(_,i)=>t.guest_read32(direct+4*i)>>>0):null;
  }
  function invoke(t,h,p=direct+63,{base=direct,size=256,show=1,length=44,expected=1,sharedInput=false}={}) {
    stats.current={pid,tid:t.get_current_thread_id(),h,p,show,length,expected};stats.cases++;
    const data=Buffer.from(Array.from({length:size},(_,i)=>(i*31+97)&255));
    const values=inputWords(show,length);values.forEach((v,i)=>data.writeUInt32LE(v>>>0,p-base+i*4));
    put(t,base,data);eq(read(t,base,size),data,'independent per-byte positive READ/WRITE authority all 44 bytes');
    stats.positiveRW=(stats.positiveRW||0)+1;
    const before=state(h),callbacks=e.guest_read32(callbackCount);
    api(t,'SetLastError',[0x76543210]);trace.length=0;
    eq(api(t,'SetWindowPlacement',[h,p]),expected,'BOOL');
    const effects=trace.slice(),count=e.guest_read32(callbackCount);
    eq(api(t,'GetLastError'),length!==44||expected?0x76543210:1400,'existing LastError');
    eq(read(t,base,size),data,'entire input and both allocation guards unchanged');
    if(sharedInput)eq(effects.filter(r=>r[0]==='shared_heap').map(r=>[r[1],r[2]>>>0,r[3]]),
      (length===44?consumed:[0]).flatMap(j=>Array.from({length:4},(_,i)=>[10,p+j*4+i,1])),
      'only consumed fields read, length/show/rectangle order before effects');
    if(!expected) {eq(state(h),before,'rejected target or length no geometry/show effect');eq(count,callbacks,'no rejected callbacks');}
    else {
      assert(count>callbacks,'real position/show callbacks');stats.callbackCases=(stats.callbackCases||0)+1;
      const q=query(t,h);assert(q);eq(q[1],0,'ignored flags');eq(q.slice(3,7),[0,0,0xffffffff,0xffffffff],'ignored points');
      eq(q[2],show===2?2:show===3?3:1,'show state');
      if(show!==2&&show!==3)eq(q.slice(7),[0xffffffcb,267,411,473],'literal all four geometry values');
    }
  }
  function fault(t,h,index,cut) {
    const tail=api(e,'HeapAlloc',[heap,8,64]);assert(tail);blocks.push(tail);
    const field=consumed[index],p=tail+64-field*4-cut;
    const bytes=Buffer.alloc(64,0xa7);put(e,tail,bytes);
    for(let j=0;j<index;j++)word(inputWords()[consumed[j]]).forEach((v,i)=>{const a=p+consumed[j]*4+i;e.guest_write8(a,v);bytes[a-tail]=v;});
    const before=state(h),callbackPhysical=e.guest_to_wasm(callbackCount)>>>0,callbacks=Buffer.from(mem.slice(callbackPhysical,callbackPhysical+4));api(t,'SetLastError',[0x76543210]);trace.length=0;
    api(t,'SetWindowPlacement',[h,p],true);
    // This scope is terminal. External shared authority and renderer only.
    eq(Buffer.from(mem.slice(callbackPhysical,callbackPhysical+4)),callbacks,'no callback before input complete');eq(authorityRead(tail,64),bytes,'fault input unchanged');eq(state(h),before,'no effects before consumed input complete');
    eq(trace.filter(r=>r[0]==='shared_heap').map(r=>[r[1],r[2]>>>0,r[3]]),
      [...consumed.slice(0,index).flatMap(j=>Array.from({length:4},(_,i)=>[10,p+j*4+i,1])),
       ...Array.from({length:cut+1},(_,i)=>[10,p+field*4+i,1])],'first genuinely missing byte stops exact read prefix');
    stats.fault={field,cut};
  }
  function ignored(h) {
    const first=api(e,'HeapAlloc',[heap,8,16]),hole=api(e,'HeapAlloc',[heap,8,16]),last=api(e,'HeapAlloc',[heap,8,16]);
    blocks.push(first,last);eq(hole,first+16,'ignored middle adjacent');eq(last,hole+16,'rectangle adjacent');
    const p=first+4;inputWords().forEach((v,j)=>word(v).forEach((b,i)=>e.guest_write8(p+j*4+i,b)));
    eq(api(e,'HeapFree',[heap,0,hole]),1,'ignored point fields genuinely unowned');
    trace.length=0;eq(api(e,'SetWindowPlacement',[h,p]),1,'ignored unowned points never read');
    eq(trace.filter(r=>r[0]==='shared_heap').map(r=>r[2]>>>0),flags.has('--scalar-trace')?consumed.map(j=>p+j*4):consumed.flatMap(j=>Array.from({length:4},(_,i)=>p+j*4+i)),'no eager whole structure gather');
    stats.ignoredHole=true;
  }
  function storageControl(h,kind) {
    const p=0x30400000;eq(api(e,'VirtualAlloc',[p,4096,0x3000,4]),p,'RW sparse map');
    inputWords().forEach((v,i)=>e.guest_write32(p+31+i*4,v));
    if(kind==='readonly') {eq(api(e,'VirtualProtect',[p,4096,2,direct]),1,'readonly sparse metadata');eq(api(e,'IsBadReadPtr',[p+31,44]),0,'readable');eq(api(e,'IsBadWritePtr',[p+31,44]),1,'not RW positive');}
    else {eq(api(e,'VirtualFree',[p,0,0x8000]),1,'unowned sparse');eq(api(e,'IsBadReadPtr',[p+31,44]),1,'unreadable');}
    eq(api(e,'SetWindowPlacement',[h,p+31]),kind==='readonly'?1:0,'retained sparse source policy');
    terminal=true;stats.storageControl={kind,positiveRW:false};
  }
  function pool(t,h,end,cut) {
    const tail=api(e,'HeapAlloc',[heap,8,0x81000000-end]);eq(tail,end,'owned shared allocation ends at pool boundary');blocks.push(tail);
    const p=0x81000000-40-cut,bytes=Buffer.from(inputWords().flatMap(word)).subarray(0,40+cut);put(e,p,bytes);eq(read(e,p,bytes.length),bytes,'all preceding bytes positively owned');
    const before=state(h),callbackPhysical=e.guest_to_wasm(callbackCount)>>>0,callbacks=Buffer.from(mem.slice(callbackPhysical,callbackPhysical+4));trace.length=0;
    api(t,'SetWindowPlacement',[h,p],true);
    eq(authorityRead(p,bytes.length),bytes,'pool-edge caller prefix unchanged');eq(state(h),before,'pool-edge no effects');eq(Buffer.from(mem.slice(callbackPhysical,callbackPhysical+4)),callbacks,'pool-edge no callbacks');
    const expected=flags.has('--scalar-trace')?consumed.map(j=>[10,p+j*4,4]):[...consumed.slice(0,5).flatMap(j=>Array.from({length:4},(_,i)=>[10,p+j*4+i,1])),...Array.from({length:cut+1},(_,i)=>[10,p+40+i,1])];
    eq(trace.filter(r=>r[0]==='shared_heap').map(r=>[r[1],r[2]>>>0,r[3]]),expected,'pool-edge authority owns failing byte');stats.poolEdge={cut};
  }
  return {pool,end:()=>rounded+160,e,memory,renderer,trace,hooks,api,thread,init,setup,invoke,fault,ignored,storageControl,cleanup,create,destroy,custom,extended,query,
    splits:()=>['adjacent','rounded'].flatMap(kind=>consumed.flatMap((field,index)=>Array.from({length:3},(_,i)=>({kind,field,index,cut:i+1,p:(kind==='adjacent'?shared+96:rounded+64)-field*4-i-1,base:kind==='adjacent'?shared:rounded,size:kind==='adjacent'?192:160})))),shared:()=>shared,hash:()=>sha(mem)};
}
async function main() {
  const file=process.argv.slice(2).find(a=>!a.startsWith('--'))||process.env.WINE_TEST_WASM||'build/wine-assembly.wasm';
  const bytes=fs.readFileSync(file);Object.assign(stats,{moduleSHA256:sha(bytes),fixtureSHA256:sha(image),testSHA256:sha(fs.readFileSync(__filename))});
  const module=new WebAssembly.Module(bytes),a=await actor(module,4852);let b;
  try {
    b=await actor(module,4853,a.renderer);eq(a.memory.buffer.byteLength,512*1024*1024,'A512');eq(b.memory.buffer.byteLength,512*1024*1024,'B512');assert.notEqual(a.memory.buffer,b.memory.buffer);
    const domains=[];
    for(const owner of [a,b]) {const h=owner.create();domains.push({owner,h,label:'ordinary'});domains.push({owner,h:owner.create(owner.custom,0x40000000,h,[-17,29]),label:'child'});}
    const desktop=a.api(a.e,'GetDesktopWindow');
    for(const caller of [a,b]) {for(const d of domains)caller.invoke(caller.e,d.h,undefined,{expected:d.owner===caller?1:0});caller.invoke(caller.e,desktop,undefined,{expected:0});}
    stats.ordinaryBaseline=stats.cases;if(flags.has('--ordinary'))return;
    a.setup();b.setup();const local=domains[0];
    if(flags.has('--pool')) {const cut=Number(process.argv.find(s=>s.startsWith('--cut='))?.slice(6)||3);a.pool(a.thread(16),local.h,b.end(),cut);return;}
    if(flags.has('--storage')) {a.storageControl(local.h,process.argv.find(s=>s.startsWith('--kind='))?.slice(7)||'readonly');return;}
    if(flags.has('--fault')) {const [index,cut]=process.argv.find(s=>s.startsWith('--role=')).slice(7).split('-').map(Number);const t=a.thread(16);eq(a.api(t,'GetCurrentThreadId'),16,'actual fault TID');a.fault(t,local.h,index,cut);return;}
    if(flags.has('--ignored')) {a.ignored(local.h);return;}
    if(flags.has('--split')) {const index=Number(process.argv.find(s=>s.startsWith('--field='))?.slice(8)||0),split=a.splits().find(s=>s.index===index);a.invoke(a.e,local.h,split.p,{...split,sharedInput:true});return;}
    for(const caller of [a,b]) {
      const localDomains=domains.filter(d=>d.owner===caller),foreign=domains.find(d=>d.owner!==caller);let n=0;
      for(const split of caller.splits()) {
        const tid=n++%16+1,t=caller.thread(tid);eq(caller.api(t,'GetCurrentThreadId'),tid,'actual TID');eq(caller.api(t,'GetCurrentProcessId'),caller.e.get_process_id(),'actual PID');stats.tids.push([caller.e.get_process_id(),tid]);
        const d=n%5===0?{h:desktop}:n%5===1?foreign:localDomains[n%2],expected=localDomains.includes(d)?1:0;
        caller.invoke(t,d.h,split.p,{...split,expected,sharedInput:true,show:[0,1,2,3,9][n%5]});
        const joined=caller.thread(tid===1?16:tid,true);eq(caller.api(joined,'GetCurrentThreadId'),tid===1?16:tid,'actual rejoined TID');caller.invoke(joined,d.h,split.p,{...split,expected,sharedInput:true});stats.splitCases=(stats.splitCases||0)+2;
      }
      for(const h of [0,0x7bad1234,0xffffffff,desktop,foreign.h])caller.invoke(caller.e,h,caller.splits()[0].p,{...caller.splits()[0],expected:0,sharedInput:true});
      for(const length of [0,43,45])for(const split of [caller.splits()[0],caller.splits()[18],caller.splits()[35]])caller.invoke(caller.e,localDomains[0].h,split.p,{...split,length,expected:0,sharedInput:true});
      eq(caller.api(caller.e,'SetWindowPlacement',[localDomains[0].h,0]),0,'NULL sink length rejection');
      if(caller===a)caller.ignored(localDomains[0].h);
    }
    for(const owner of [a,b]) {const caller=owner===a?b:a,target=domains.find(d=>d.owner===caller),t=caller.thread(16),immutable=owner.hash();
      for(const split of owner.splits().filter(s=>s.kind==='adjacent')){caller.invoke(t,target.h,split.p,{...split,sharedInput:true});stats.crossProcessSplitCases=(stats.crossProcessSplitCases||0)+1;}eq(owner.hash(),immutable,'other process linear memory unchanged by shared input');}
    const h=b.create(),observer=b.thread(16);let retired=0;
    b.hooks.call=(name,args)=>{if(name==='set_window_class'&&args[0]===h&&args[1]===-2){retired++;a.invoke(a.e,h,undefined,{expected:0});b.invoke(observer,h,undefined,{expected:0});}};
    b.destroy(h);delete b.hooks.call;eq(retired,1,'real retirement');for(const caller of [a,b])caller.invoke(caller.e,h,undefined,{expected:0});
    const gen=b.e.wnd_lookup_generation(h);b.e.set_hwnd_base(h);eq(b.create(b.extended),h,'numeric reuse');assert.notEqual(b.e.wnd_lookup_generation(h),gen);b.invoke(b.e,h);a.invoke(a.e,h,undefined,{expected:0});stats.retirement=true;
  } finally {b?.cleanup(stats.terminal||!!stats.storageControl);a.cleanup(stats.terminal||!!stats.storageControl);stats.closed=true;}
}
async function suite() {
  if(['--whole','--ordinary','--split','--fault','--storage','--ignored','--pool'].some(f=>flags.has(f)))return main();
  const {spawnSync}=require('node:child_process'),file=process.argv.slice(2).find(a=>!a.startsWith('--'))||process.env.WINE_TEST_WASM||'build/wine-assembly.wasm';
  const roles=['0-1','0-2','0-3',...Array.from({length:5},(_,i)=>(i+1)+'-3')];
  for(const mode of [['--whole'],...roles.map(r=>['--fault','--role='+r]),...[1,2,3].map(c=>['--pool','--cut='+c]),['--storage','--kind=readonly'],['--storage','--kind=unowned']]) {
    const c=spawnSync(process.execPath,[__filename,file,...mode],{stdio:'inherit',timeout:90000});assert.equal(c.error,undefined);assert.equal(c.signal,null);assert.equal(c.status,0,mode.join(' '));}
  stats.freshProcesses=roles.length+6;stats.closed=true;
}
if(require.main===module)suite().then(()=>{console.log(JSON.stringify(stats));assert.equal(stats.failures.length,0);}).catch(err=>{console.error(err.stack||err);console.log(JSON.stringify(stats));process.exitCode=1;});
