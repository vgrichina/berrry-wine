'use strict';

// Win98 emulator guest USER validity compatibility. Full production module,
// loaded PE and public x86 thunks; no real input, Wine or Windows oracle.
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-gettopwindow
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const crypto=require('node:crypto');
const {bootRenderHarness}=require('./render-helper');
const {makeFixture,iat}=require('../tools/kernel32-native-fixture');
const {modalImage}=require('./helpers/ne-modal-destroy-image');
const {BASE,REGIONS}=require('../lib/region-map.generated');
const u32=n=>[n,n>>>8,n>>>16,n>>>24].map(b=>b&255);
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const regionNames=['WND_RECORDS','WND_LOOKUP_RETIRED','WND_LOOKUP_GENERATIONS',
  'OWNER_TABLE','WND_Z_ORDER_TABLE','SHOW_STATE_TABLE','TIMER_TABLE','THREAD_MSG_QUEUES','LOCAL_POST_QUEUES','CLIENT_RECT','PAINT_FLAGS','NC_FLAGS','UPDATE_RECT','UPDATE_FLAGS'];

async function guest(module) {
  const trace=[],f=await bootRenderHarness({fonts:'none',prebuiltModule:module,
    beforeInstantiate(ctx,host) {
      for(const [name,fn]of Object.entries(host))if(typeof fn==='function')
        host[name]=(...args)=>{trace.push([name,...args]);const result=fn(...args);trace.onCall?.(name,args);return result;};
    }});
  const {exports:e,memory,hostCtx:ctx}=f;
  ctx.instance=f.instance;ctx.wasmMemory=memory;
  const pe=makeFixture();new Uint8Array(memory.buffer).set(pe,e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length)));e.set_api_log(0);
  return actor(e,memory,ctx.renderer,f.host,trace,f);
}
function actor(e,memory,renderer,host,trace,fixture={}) {
  const allocations=[],images=[],entries={},live=new Set();let calls=0;
  const alloc=n=>{const p=e.guest_alloc(n)>>>0;assert(p);allocations.push(p);return p;};
  const read=(p,n)=>Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8(p+i)));
  const put=(p,b)=>b.forEach((v,i)=>e.guest_write8(p+i,v));
  const wr=(p,v)=>e.guest_write32(p,v>>>0),rd=p=>e.guest_read32(p)>>>0;
  const input=b=>{const p=alloc(b.length);put(p,b);return p;};
  const str=s=>input(Buffer.from(s+'\0'));
  const code=b=>{const p=input(b);images.push([p,Buffer.from(b)]);return p;};
  const continued=alloc(4);wr(continued,0);
  const continuation=code([0xff,0x05,...u32(continued),0xc3]);
  let stackBase=alloc(16384),stack=stackBase+12288;
  const nested=alloc(16384);
  function call(entry,...args) {
    put(stackBase,Buffer.alloc(16384,0xa5));wr(stack,continuation);
    args.forEach((v,i)=>wr(stack+4+i*4,v));wr(stack+4+args.length*4,0);
    const upper=read(stack,4096),previous=rd(continued);
    const saved={ebx:0x12345678,ebp:0x23456789,esi:0x3456789a,edi:0x456789ab};
    for(const [r,v]of Object.entries(saved))e['set_'+r](v);
    e.set_esp(stack);e.set_eip(entry);e.clear_yield();
    for(let i=0;i<128&&e.get_eip()&&!e.get_yield_reason();i++)e.run(2048);
    assert.equal(e.get_eip(),0,'bounded guest return');assert.equal(e.get_yield_reason(),0);
    assert.equal(e.get_esp()>>>0,stack+8+args.length*4,'stdcall ESP + continuation RET');
    assert.equal(rd(continued),previous+1,'continuation once');
    for(const [r,v]of Object.entries(saved))assert.equal(e['get_'+r]()>>>0,v,r);
    assert.equal(e.get_sync_msg_depth(),0);
    if(entry===entries.GetTopWindow)assert.deepEqual(read(stack,4096),upper,'complete query frame');
    assert(read(stack+8+args.length*4,4096-8-args.length*4).every(b=>b===0xa5),'upper guard');
    assert(read(stackBase,4096).every(b=>b===0xa5),'lower guard');
    calls++;return e.get_eax()>>>0;
  }
  const user=call(rd(iat('GetModuleHandleA')),str('user32.dll'));
  for(const name of ['RegisterClassA','UnregisterClassA','CreateWindowExA','DestroyWindow',
    'IsWindow','GetTopWindow','GetParent','GetWindow','GetWindowRect','SetWindowLongA','ShowWindow','SendMessageA','DefWindowProcA','SetWindowPos']) {
    entries[name]=call(rd(iat('GetProcAddress')),user,str(name));assert(entries[name],name);
  }
  const api=(name,...args)=>call(entries[name],...args);
  const log=alloc(3072),counts=alloc(1024);put(log,Buffer.alloc(3072));put(counts,Buffer.alloc(1024));
  // Every actual WNDPROC message queries GetTopWindow on its live HWND.
  const body=[0x55,0x89,0xe5];
  body.push(0xff,0x75,8,0xb8,...u32(entries.GetTopWindow),0xff,0xd0,
    0x8b,0x4d,12,0x81,0xe1,255,0,0,0,0x89,0x04,0x8d,...u32(log));
  body.push(0xff,0x04,0x8d,...u32(counts),0xb8,1,0,0,0,0x5d,0xc2,16,0);
  const proc=code(body);
  const klass=str('TopWindow3332Thread'+e.get_current_thread_id()),native=str('STATIC'),title=str('USER validity');
  const wc=alloc(40);put(wc,Buffer.alloc(40));wr(wc+4,proc);wr(wc+16,0x400000);wr(wc+36,klass);
  assert(api('RegisterClassA',wc));
  function create(cls=klass,style=0x90000000,parent=0) {
    const h=api('CreateWindowExA',0,cls,title,style,31,47,237,139,parent,0,0x400000,0);
    assert(h);assert.equal(e.wnd_lookup_live(h),1);live.add(h);return h;
  }
  function destroy(h){assert.equal(api('DestroyWindow',h),1);live.delete(h);}
  function nestedCall(fn) {
    const saved={};for(const r of ['eax','ebx','ecx','edx','ebp','esi','edi','esp','eip'])saved[r]=e['get_'+r]();
    const old=[stackBase,stack],oldContinued=rd(continued);stackBase=nested;stack=nested+12288;
    try{return fn();}finally{wr(continued,oldContinued);[stackBase,stack]=old;
      for(const [r,v]of Object.entries(saved))e['set_'+r](v);}
  }
  const state=()=>({regions:regionNames.map(n=>[n,hash(Buffer.from(memory.buffer,BASE[n],REGIONS[n].size))]),
    log:hash(read(log,3072)),counts:hash(read(counts,1024)),heap:Array.from({length:8},(_,i)=>e.heap_stat(i).toString()),
    heapPtr:e.get_heap_ptr(),sparsePtr:e.get_heap_sparse_ptr(),main:e.get_main_hwnd(),quit:e.get_quit_flag(),
    focus:e.get_focus_hwnd(),capture:e.get_capture_hwnd(),
    windows:Object.entries(renderer.windows).map(([h,w])=>[h,w.style,w.visible,w.enabled,w.zOrder,w.x,w.y,w.w,w.h,w.parentHwnd,w.ownerHwnd]),
    input:JSON.stringify(renderer.inputQueue),foreground:renderer._foregroundWindow?.hwnd||0});
  function cleanup() {
    for(const h of [...live].reverse())if(e.wnd_lookup_live(h))destroy(h);
    assert(api('UnregisterClassA',klass,0x400000));
    for(const [p,b]of images)assert.deepEqual(read(p,b.length),b,'code canaries');
    for(const p of allocations.reverse())e.guest_free(p);
  }
  return {...fixture,e,memory,renderer,host,trace,alloc,read,put,wr,rd,str,code,call,api,
    entries,create,destroy,nestedCall,state,cleanup,klass,native,title,log,counts,proc,live,calls:()=>calls};
}

async function main(module) {
 const a=await guest(module),{e,renderer,host}=a,results=[];
 const check=(name,fn)=>{try{fn();results.push({name,pass:true});}catch(error){
  if(error instanceof WebAssembly.RuntimeError)throw error;
  results.push({name,pass:false});console.error('FAIL '+name+' '+error.message);}};
 function query(label,h,expected,retired=false) {
  a.call(a.rd(iat('SetLastError')),0x12345678);const before=a.state();a.trace.length=0;
  const result=a.api('GetTopWindow',h),effects=a.trace.slice(),after=a.state();
  check(label+' HWND',()=>assert.equal(result,expected));
  check(label+' const hierarchy/host',()=>assert.deepEqual(after,before));
  check(label+' no mutation imports',()=>assert(effects.every(x=>x[0]==='get_window_related')));
  if(retired)check(label+' no retired host fallback',()=>assert.deepEqual(effects,[]));
  check(label+' existing LastError',()=>assert.equal(a.call(a.rd(iat('GetLastError'))),0x12345678));
  console.log('OBS '+JSON.stringify({label,h,result,expected,effects}));
 }
 // Install a real guest procedure which creates a late child during a live
 // destruction callback, after DestroyWindow's initial child walk. This
 // reaches the production retirement/publication gap without writing rows,
 // retirement flags, parent fields or order tables from the fixture.
 function lateProcedure(target,message,out) {
  const c=[],emit=(...b)=>c.push(...b),invoke=p=>emit(0xb8,...u32(p),0xff,0xd0);
  emit(0x55,0x89,0xe5,0x81,0x7d,12,...u32(message),0x0f,0x85);
  const branch=c.length;emit(0,0,0,0);
  for(const v of [0,0x400000,0,target,23,41,7,5,0x40000000,a.title,a.native,0])emit(0x68,...u32(v));
  invoke(a.entries.CreateWindowExA);emit(0xa3,...u32(out));
  emit(0x68,...u32(target));invoke(a.entries.GetTopWindow);emit(0xa3,...u32(out+4));
  const fallback=c.length;emit(0x5d,0xb8,...u32(a.proc),0xff,0xe0);
  u32(fallback-branch-4).forEach((v,i)=>c[branch+i]=v);
  a.api('SetWindowLongA',target,-4,a.code(c));
 }
 try {
  query('NULL empty',0,0);query('desktop empty',0x10000,0);query('unknown',0xdeadbeef,0);
  const root=a.create(),popup=a.create(a.klass,0x80000000,root);
  query('owned popup is not child',root,0);query('NULL combined order',0,popup);
  const c1=a.create(a.klass,0x50000000,root),c2=a.create(a.native,0x40000000,root);
  const nested=a.create(a.native,0x40000000,c2);
  query('local children retained order',root,c1);query('child parent nested',c2,nested);
  query('no children',nested,0);query('desktop ignores children',0,popup);
  a.api('SetWindowPos',c2,0,0,0,0,0,0x13);query('hidden child raised',root,c2);
  a.api('SetWindowPos',c2,1,0,0,0,0,0x13);query('child bottom',root,c1);
  for(const [label,cls,style,parent,late]of [
   ['normal',a.klass,0x00cf0000,0,2],['hidden',a.klass,0x80000000,0,0x82],
   ['child parent',a.klass,0x40000000,root,2],['owned popup parent',a.klass,0x80000000,root,0x82],
   ['builtin',a.native,0x80000000,0,0],['builtin child',a.native,0x40000000,root,0],
   ['zero WNDPROC',a.native,0x80000000,0,0]]) {
   const target=a.create(cls,style,parent),first=a.create(a.native,0x40000000,target);
   a.create(a.native,0x40000000,target);
   if(label==='zero WNDPROC')a.api('SetWindowLongA',target,-4,0);
   const slot=Array.from({length:256},(_,i)=>i).find(i=>e.wnd_lookup_slot(i)===target);
   const out=a.alloc(8);a.put(out,Buffer.alloc(8));
   if(late)lateProcedure(target,late,out);
   query('live '+label,target,first);
   const registry=renderer.windows;let seen=0,published=0;
   a.trace.onCall=(name,args)=>{if(name==='set_window_class'&&args[0]===target&&args[1]===-2){
    seen++;assert.equal(e.wnd_lookup_retired(target),1);assert.equal(e.wnd_lookup_slot(slot),target);
    a.nestedCall(()=>{query('actual retained retired '+label,target,0,true);
     query('NULL during retirement '+label,0,host.get_window_related(0,5)>>>0);});
   }};
   renderer.windows=new Proxy(registry,{deleteProperty(object,key){
    if(Number(key)===target&&!published){published++;assert.equal(e.wnd_lookup_retired(target),1);
     assert.equal(host.get_window_info(target,4),1);
     a.nestedCall(()=>query('retired still published '+label,target,0,true));}
    return Reflect.deleteProperty(object,key);
   }});
   try{a.destroy(target);}finally{delete a.trace.onCall;renderer.windows=registry;}
   assert.equal(seen,1);assert.equal(published,1);
   if(late) {
    const child=a.rd(out);assert(child,'actual callback CreateWindowEx child');a.live.add(child);
    check('live callback '+label,()=>assert.equal(a.rd(out+4),child));
    for(const msg of [2,0x82])check('live message '+label+' '+msg,()=>{
     assert(a.rd(a.counts+msg*4));assert.equal(a.rd(a.log+msg*4),msg===late||late===2?child:0);});
    // The existing lifecycle leaves this late child row retired. Public
    // DestroyWindow correctly rejects it; use the existing teardown export
    // only for fixture cleanup, after all public-call observations.
    assert.equal(a.api('DestroyWindow',child),0);e.wnd_destroy_tree(child);a.live.delete(child);
   }
   const replacement=a.create(a.native,0x80000000);assert.equal(e.wnd_lookup_slot(slot),replacement);
   query('slot replacement no children '+label,replacement,0);a.destroy(replacement);
   const generation=e.wnd_lookup_generation(target);e.set_hwnd_base(target);
   let reused;try{reused=a.create(a.klass,0x80000000);}finally{e.set_hwnd_base(0x20001);}
   assert.equal(reused,target);assert.notEqual(e.wnd_lookup_generation(reused),generation);
   const child=a.create(a.native,0x40000000,reused);query('same numeric new lifetime '+label,reused,child);a.destroy(reused);
  }
  // Actual guest self-destruction and optional same-HWND replacement inside
  // SendMessage continuation, rather than a host-side modeled callback.
  for(const replace of [false,true]) {
   const target=a.create(),out=a.alloc(12);a.put(out,Buffer.alloc(12));
   const c=[],emit=(...b)=>c.push(...b),invoke=p=>emit(0xb8,...u32(p),0xff,0xd0);
   emit(0x55,0x89,0xe5,0x81,0x7d,12,...u32(0x8002),0x0f,0x85);const branch=c.length;emit(0,0,0,0);
   emit(0x68,...u32(target));invoke(a.entries.DestroyWindow);
   emit(0x68,...u32(target));invoke(a.entries.GetTopWindow);emit(0xa3,...u32(out));
   if(replace) {
    for(const v of [0,0x400000,0,0,23,41,7,5,0x80000000,a.title,a.native,0])emit(0x68,...u32(v));
    invoke(a.entries.CreateWindowExA);emit(0xa3,...u32(out+4));
    for(const v of [0,0x400000,0,target,23,41,7,5,0x40000000,a.title,a.native,0])emit(0x68,...u32(v));
    invoke(a.entries.CreateWindowExA);emit(0xa3,...u32(out+8));
    emit(0x68,...u32(target));invoke(a.entries.GetTopWindow);emit(0xa3,...u32(out));
   }
   emit(0x31,0xc0,0x5d,0xc2,16,0);const fallback=c.length;emit(0x5d,0xb8,...u32(a.proc),0xff,0xe0);
   u32(fallback-branch-4).forEach((v,i)=>c[branch+i]=v);a.api('SetWindowLongA',target,-4,a.code(c));
   if(replace)e.set_hwnd_base(target);
   try{assert.equal(a.api('SendMessageA',target,0x8002,0,0),0);}finally{e.set_hwnd_base(0x20001);}
   if(replace){assert.equal(a.rd(out+4),target);assert(a.rd(out+8));assert.equal(a.rd(out),a.rd(out+8));a.live.add(a.rd(out+8));a.destroy(target);}
   else assert.equal(a.rd(out),0);
  }
  for(const h of [...a.live].reverse())if(e.wnd_lookup_live(h))a.destroy(h);
  assert.equal(Object.keys(renderer.windows).length,0);
  query('NULL emptied',0,0);query('desktop emptied',0x10000,0);
  a.cleanup();
  const summary={calls:a.calls(),passed:results.filter(x=>x.pass).length,failed:results.filter(x=>!x.pass).length,cleanup:true};
  console.log(JSON.stringify(summary));assert.equal(summary.failed,0,'GetTopWindow retired target');
 }finally{a.hostCtx.stopAudio?.();}
}

function win16Image() {
 const {b}=modalImage();b.fill(0,0x200,0x1800);
 const c=[],relocs=[],refs=[],cases=[];
 const emit=(...v)=>c.push(...v),word=v=>emit(v&255,v>>>8&255);
 const push=v=>{emit(0x68);word(v);},save=o=>{emit(0xa3);word(o);};
 const store=(o,v)=>{emit(0xc7,0x06);word(o);word(v);};
 const mempush=o=>{emit(0xff,0x36);word(o);};
 const api=ordinal=>{emit(0x9a);relocs.push({at:c.length,ordinal});word(0xffff);word(0);};
 emit(0x89,0x3e,0,0,0xb8);refs.push(c.length);word(0);save(0x82);emit(0x8c,0xc8);save(0x84);
 emit(0xa1,0,0);save(0x8a);store(0x96,0xc0);emit(0x8c,0xd8);save(0x98);
 emit(0x1e);push(0x80);api(57);save(2);
 const create=(out,style,parent=0)=>{
  emit(0x1e);push(0xc0);push(0);push(0);push(style>>>16);push(style&65535);
  push(0);push(0);push(40);push(30);if(parent)mempush(parent);else push(0);
  push(0);mempush(0);push(0);push(0);api(41);save(out);
 };
 function query(label,target,cmd,expectedOffset=0,ordinal=262){
  const o=0x200+cases.length*32;cases.push({label,o,expectedOffset});store(o+14,0x3939);
  emit(0x8b,0xc4);save(o+2);
  emit(0xbb,0x5a,0x5a,0xbe,0x6b,0x6b,0xbf,0x7c,0x7c,0xbd,0x4d,0x4d);
  if(typeof target==='object')mempush(target.offset);else push(target);api(229);save(o);
  emit(0x8b,0xc4);save(o+4);
  for(const [op,r]of [[0x1e,6],[0x36,8],[0x3e,10],[0x2e,12]]){emit(0x89,op);word(o+r);}
 }
 query('NULL empty',0,0);
 create(4,0);create(6,0x80000000,4);create(8,0x40000000,6);create(10,0x40000000,6);create(12,0x40000000,8);
 query('NULL global popup',0,0,6);query('owner popup not child',{offset:4},0);
 query('mapped popup children',{offset:6},0,8);query('mapped child nested',{offset:8},0,12);
 query('no children',{offset:10},0);
 mempush(12);api(53);query('nested removed',{offset:8},0);
 mempush(8);api(53);save(0x18);
 for(const [from,to]of [[0x60,0x74],[0x62,0x76]]){emit(0xa1);word(from);save(to);}
 query('next actual child',{offset:6},0,10);
 mempush(6);api(53);save(0x1a);
 create(14,0x40000000,4);query('new narrow lifetime root',{offset:4},0,14);
 mempush(14);api(53);mempush(4);api(53);
 query('NULL emptied',0,0);store(0x7e,0x600d);emit(0xeb,0xfe);
 const proc=c.length;
 emit(0x55,0x8b,0xec,0x53,0x56,0x57);
 for(const [msg,o]of [[2,0x60],[0x82,0x62]]) {
  emit(0x81,0x7e,12);word(msg);emit(0x75);const jump=c.length;emit(0);
  emit(0xff,0x76,14);api(46);emit(0x50);api(229);save(o);c[jump]=c.length-jump-1;assert(c[jump]<128);
 }
 emit(0xb8,1,0,0x33,0xd2,0x5f,0x5e,0x5b,0x5d,0xca,10,0);
 refs.forEach(at=>{c[at]=proc&255;c[at+1]=proc>>>8;});assert(c.length<0x1000);
 b.set(c,0x200);b.writeUInt16LE(relocs.length,0x1200);
 relocs.forEach((r,i)=>{const p=0x1202+i*8;b[p]=3;b[p+1]=1;b.writeUInt16LE(r.at,p+2);b.writeUInt16LE(1,p+4);b.writeUInt16LE(r.ordinal,p+6);});
 b.write('WindowQueryBridge\0',0x18c0,'ascii');return {b,cases};
}
async function win16(module) {
 const f=await bootRenderHarness({fonts:'none',prebuiltModule:module}),e=f.exports;
 try {
  const {b,cases}=win16Image();new Uint8Array(f.memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length));
  const data=e.win16_seg_base_of(3),get=o=>e.guest_read8(data+o)|(e.guest_read8(data+o+1)<<8);
  for(let i=0;i<200&&get(0x7e)!==0x600d;i++){e.clear_yield();e.run(500);}
  assert.equal(get(0x7e),0x600d,'actual NE finite completion');
  for(const o of [2,4,6,8,10,12,14,0x18,0x1a])assert(get(o),'public creation/destruction '+o);
  for(const t of cases){assert.equal(get(t.o),t.expectedOffset?get(t.expectedOffset):0,t.label);
   assert.equal(get(t.o+2),get(t.o+4),'Pascal cleanup');
   assert.deepEqual([6,8,10,12].map(i=>get(t.o+i)),[0x5a5a,0x6b6b,0x7c7c,0x4d4d],'nonvolatiles');
   assert.equal(get(t.o+14),0x3939,'output guard');}
  assert.deepEqual([0x74,0x76].map(get),[get(8),get(8)],
   'GetTopWindow(parent) inside actual far child WM_DESTROY and WM_NCDESTROY retains live child');
  assert.equal(Object.keys(f.renderer.windows).length,0);assert.equal(e.get_sync_msg_depth(),0);
  console.log(JSON.stringify({win16:true,cases:cases.length,cleanup:true}));
 }finally{f.hostCtx.stopAudio?.();}
}


if(require.main===module) {
 const file=process.argv.find(a=>a.endsWith('.wasm'))||process.env.WINE_TEST_WASM;
 const bytes=file?fs.readFileSync(file):require('./compile-src').compileSrcWasm();
 console.log('module SHA256='+hash(bytes));
 const module=new WebAssembly.Module(bytes);
 (async()=>{if(process.argv.includes('--win16'))return win16(module);
  await main(module);if(!process.argv.includes('--public-only'))await win16(module);
 })().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
}
module.exports={win16Image};
