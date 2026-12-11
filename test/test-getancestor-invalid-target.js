'use strict';

// Win98 emulator guest USER validity compatibility. Full production module,
// loaded PE and public x86 thunks; no real input, Wine or Windows oracle.
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getancestor
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const crypto=require('node:crypto');
const {bootRenderHarness}=require('./render-helper');
const {makeFixture,iat}=require('../tools/kernel32-native-fixture');
const {BASE,REGIONS}=require('../lib/region-map.generated');
const u32=n=>[n,n>>>8,n>>>16,n>>>24].map(b=>b&255);
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const regionNames=['WND_RECORDS','WND_LOOKUP_RETIRED','WND_LOOKUP_GENERATIONS',
  'OWNER_TABLE','SHOW_STATE_TABLE','TIMER_TABLE','THREAD_MSG_QUEUES','LOCAL_POST_QUEUES','CLIENT_RECT','PAINT_FLAGS','NC_FLAGS','UPDATE_RECT','UPDATE_FLAGS'];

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
    if(entry===entries.GetAncestor||entry===entries.GetParent)assert.deepEqual(read(stack,4096),upper,'complete query frame');
    assert(read(stack+8+args.length*4,4096-8-args.length*4).every(b=>b===0xa5),'upper guard');
    assert(read(stackBase,4096).every(b=>b===0xa5),'lower guard');
    calls++;return e.get_eax()>>>0;
  }
  const user=call(rd(iat('GetModuleHandleA')),str('user32.dll'));
  for(const name of ['RegisterClassA','UnregisterClassA','CreateWindowExA','DestroyWindow',
    'IsWindow','GetAncestor','GetParent','GetWindow','GetWindowRect','SetWindowLongA','ShowWindow','SendMessageA','DefWindowProcA']) {
    entries[name]=call(rd(iat('GetProcAddress')),user,str(name));assert(entries[name],name);
  }
  const api=(name,...args)=>call(entries[name],...args);
  const log=alloc(3072),counts=alloc(1024);put(log,Buffer.alloc(3072));put(counts,Buffer.alloc(1024));
  // Every actual WNDPROC message queries all three ancestors on its live HWND.
  const body=[0x55,0x89,0xe5];
  for(const flag of [1,2,3])body.push(0x6a,flag,0xff,0x75,8,0xb8,...u32(entries.GetAncestor),0xff,0xd0,
    0x8b,0x4d,12,0x81,0xe1,255,0,0,0,0x89,0x04,0x8d,...u32(log+(flag-1)*1024));
  body.push(0xff,0x04,0x8d,...u32(counts),0xb8,1,0,0,0,0x5d,0xc2,16,0);
  const proc=code(body);
  const klass=str('Ancestor3304Thread'+e.get_current_thread_id()),native=str('STATIC'),title=str('USER validity');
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
    windows:Object.entries(renderer.windows).map(([h,w])=>[h,w.style,w.visible,w.x,w.y,w.w,w.h,w.parentHwnd,w.ownerHwnd]),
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
 const check=(name,fn)=>{try{fn();results.push({name,pass:true});}catch(error){if(error instanceof WebAssembly.RuntimeError)throw error;results.push({name,pass:false});console.error('FAIL '+name+' '+error.message);}};
 function query(label,h,expected) {
  for(const flag of [1,2,3,99]) {
   a.call(a.rd(iat('SetLastError')),0x12345678);const before=a.state();a.trace.length=0;
   const result=a.api('GetAncestor',h,flag),effects=a.trace.slice(),after=a.state();
   const last=a.call(a.rd(iat('GetLastError')));
   check(label+' flag '+flag+' HWND',()=>assert.equal(result,flag===99?0:expected[flag-1]));
   check(label+' flag '+flag+' no mutation',()=>assert.deepEqual(after,before));
   const authority = h && !a.e.wnd_lookup_live(h) && !a.e.wnd_lookup_retired(h) && flag >= 1 && flag <= 3
    ? [['get_window_info',h|0,15+flag]] : [];
   check(label+' flag '+flag+' read-only authority only',()=>assert.deepEqual(effects,authority));
   check(label+' flag '+flag+' inherited LastError',()=>assert.equal(last,0x12345678));
   console.log('OBS '+JSON.stringify({label,h,flag,result,last}));
  }
 }
 try {
  query('NULL empty',0,[0,0,0]);query('desktop inherited policy',0x10000,[0,0,0]);
  for(const h of [1,0x10001,0x7bad1234,0xffffffff])query('unknown '+h,h,[0,0,0]);
  const root=a.create(),popup=a.create(a.klass,0x90000000,root),popup2=a.create(a.klass,0x90000000,popup);
  const child=a.create(a.klass,0x50000000,popup2),nested=a.create(a.native,0x50000000,child);
  for(const [label,h,expected]of [['custom root',root,[0,root,root]],['owned popup',popup,[0,popup,root]],
   ['owned popup chain',popup2,[0,popup2,root]],['child',child,[popup2,popup2,root]],['nested builtin',nested,[child,popup2,root]]])query(label,h,expected);
  assert.equal(a.api('GetParent',popup2),popup);assert.equal(a.api('GetParent',child),popup2);
  assert.equal(a.api('GetWindow',popup2,4),popup);
  const hidden=a.create(a.klass,0x80000000);query('hidden',hidden,[0,hidden,hidden]);
  const zero=a.create(a.native,0x80000000);a.api('SetWindowLongA',zero,-4,0);query('zero procedure',zero,[0,zero,zero]);
  query('NULL partial',0,[0,0,0]);
  const hostOnly=0x6fff0001;renderer.createWindow(hostOnly,0x90000000,31,47,237,139,'host only',0,a.instance,a.memory);
  query('host only inherited policy',hostOnly,[0,0,0]);a.destroy(hostOnly);
  // Public destruction marks retirement before clearing the retained parent.
  // Reenter at that real publication boundary, without writing any row fields.
  for(const [label,style,parent]of [['top',0x80000000,0],['child',0x50000000,root],['owned',0x80000000,popup]]) {
   const target=a.create(a.klass,style,parent),slot=Array.from({length:256},(_,i)=>i).find(i=>e.wnd_lookup_slot(i)===target);
   const registry=renderer.windows;let seen=0;
   const liveExpected=style&0x40000000?[parent,root,root]:[0,target,parent?root:target];
   query('live before retirement '+label,target,liveExpected);
   // set_window_class(-2) is called after the retire mark, before row clearing.
   a.trace.onCall=(name,args)=>{if(name==='set_window_class'&&args[0]===target&&args[1]===-2){
    seen++;assert.equal(e.wnd_lookup_retired(target),1);assert.equal(e.wnd_lookup_slot(slot),target);
    a.nestedCall(()=>{query('actual retained retired '+label,target,[0,0,0]);query('NULL retirement '+label,0,[0,0,0]);});
   }};
   let published=0;renderer.windows=new Proxy(registry,{deleteProperty(object,key){
    if(Number(key)===target&&!published){published++;assert.equal(e.wnd_lookup_retired(target),1);assert.equal(host.get_window_info(target,4),1);
     a.nestedCall(()=>query('retired still published '+label,target,[0,0,0]));}
    return Reflect.deleteProperty(object,key);
   }});
   try{a.destroy(target);}finally{delete a.trace.onCall;renderer.windows=registry;}
   assert.equal(seen,1);assert.equal(published,1);
   for(const msg of [2,0x82])for(const flag of [1,2,3])check('live destruction '+label+' '+msg+' '+flag,()=>{
    assert(a.rd(a.counts+msg*4)>0);assert.equal(a.rd(a.log+(flag-1)*1024+msg*4),liveExpected[flag-1]);});
   query('actual destroyed '+label,target,[0,0,0]);
   const replacement=a.create(a.native,0x50000000,root);assert.equal(e.wnd_lookup_slot(slot),replacement);
   query('slot replacement '+label,replacement,[root,root,root]);query('retired after reuse '+label,target,[0,0,0]);a.destroy(replacement);
   const generation=e.wnd_lookup_generation(target);e.set_hwnd_base(target);
   let reused;try{reused=a.create(a.klass,0x50000000,popup2);}finally{e.set_hwnd_base(0x20001);}
   assert.equal(reused,target);assert.notEqual(e.wnd_lookup_generation(reused),generation);
   query('same numeric new lifetime '+label,reused,[popup2,popup2,root]);a.destroy(reused);
  }
  // Destroy and replace the same HWND from inside a real SendMessage WNDPROC.
  for(const replace of [false,true]) {
   const target=a.create(a.klass,0x80000000),observed=a.alloc(32);a.put(observed,Buffer.alloc(32));
   const c=[],emit=(...b)=>c.push(...b),invoke=p=>emit(0xb8,...u32(p),0xff,0xd0);
   emit(0x55,0x89,0xe5,0x81,0x7d,12,...u32(0x8002),0x0f,0x85);const branch=c.length;emit(0,0,0,0);
   emit(0x68,...u32(target));invoke(a.entries.DestroyWindow);emit(0xa3,...u32(observed));
   for(const flag of [1,2,3]){emit(0x6a,flag,0x68,...u32(target));invoke(a.entries.GetAncestor);emit(0xa3,...u32(observed+flag*4));}
   if(replace){
    for(const v of [0,0x400000,0,popup2,139,237,47,31,0x50000000,a.title,a.klass,0])emit(0x68,...u32(v));
    invoke(a.entries.CreateWindowExA);emit(0xa3,...u32(observed+16));
    for(const flag of [1,2,3]){emit(0x6a,flag,0x68,...u32(target));invoke(a.entries.GetAncestor);emit(0xa3,...u32(observed+16+flag*4));}
   }
   emit(0x31,0xc0,0x5d,0xc2,16,0);const fallback=c.length;emit(0x5d,0xb8,...u32(a.proc),0xff,0xe0);
   u32(fallback-branch-4).forEach((v,i)=>c[branch+i]=v);assert(a.api('SetWindowLongA',target,-4,a.code(c)));
   const token=e.wnd_lookup_generation(target);if(replace)e.set_hwnd_base(target);
   try{assert.equal(a.api('SendMessageA',target,0x8002,0,0),0);}finally{if(replace)e.set_hwnd_base(0x20001);}
   check('callback destroy query '+replace,()=>assert.deepEqual([0,4,8,12].map(o=>a.rd(observed+o)),[1,0,0,0]));
   if(replace){assert.notEqual(e.wnd_lookup_generation(target),token);check('callback replacement query',()=>assert.deepEqual([16,20,24,28].map(o=>a.rd(observed+o)),[target,popup2,popup2,root]));a.destroy(target);}
  }
  while(Array.from({length:256},(_,i)=>e.wnd_lookup_slot(i)).some(h=>!h))a.create(a.native,0x80000000);
  query('NULL full',0,[0,0,0]);query('unknown full',0x7bad1234,[0,0,0]);
  for(const h of [...a.live].reverse())if(e.wnd_lookup_live(h))a.destroy(h);
  query('NULL emptied',0,[0,0,0]);assert.equal(Object.keys(renderer.windows).length,0);a.cleanup();
  const summary={calls:a.calls(),passed:results.filter(x=>x.pass).length,failed:results.filter(x=>!x.pass).length,cleanup:true};
  console.log(JSON.stringify(summary));assert.equal(summary.failed,0,'GetAncestor invalid target');
 }finally{a.hostCtx.stopAudio?.();}
}
if(require.main===module){
 const file=process.argv.find(a=>a.endsWith('.wasm'))||process.env.WINE_TEST_WASM;
 const bytes=file?fs.readFileSync(file):require('./compile-src').compileSrcWasm();console.log('module SHA256='+hash(bytes));
 main(new WebAssembly.Module(bytes)).catch(error=>{console.error(error.stack||error);process.exitCode=1;});
}
