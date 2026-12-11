'use strict';

// Win98 emulator guest USER validity compatibility. Full production module,
// loaded PE and public x86 thunks; no real input, Wine or Windows oracle.
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getdlgitem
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
  'CONTROL_TABLE','OWNER_TABLE','SHOW_STATE_TABLE','TIMER_TABLE','THREAD_MSG_QUEUES','LOCAL_POST_QUEUES','CLIENT_RECT','PAINT_FLAGS','NC_FLAGS','UPDATE_RECT','UPDATE_FLAGS'];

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
    if(entry===entries.GetDlgItem)assert.deepEqual(read(stack,4096),upper,'complete query frame');
    assert(read(stack+8+args.length*4,4096-8-args.length*4).every(b=>b===0xa5),'upper guard');
    assert(read(stackBase,4096).every(b=>b===0xa5),'lower guard');
    calls++;return e.get_eax()>>>0;
  }
  const user=call(rd(iat('GetModuleHandleA')),str('user32.dll'));
  for(const name of ['RegisterClassA','UnregisterClassA','CreateWindowExA','DestroyWindow',
    'IsWindow','GetParent','GetWindowLongA','GetWindowLongW','SetWindowLongW','GetDlgItem','GetDlgCtrlID','GetWindow','GetWindowRect','SetWindowLongA','ShowWindow','SendMessageA','DefWindowProcA']) {
    entries[name]=call(rd(iat('GetProcAddress')),user,str(name));assert(entries[name],name);
  }
  const api=(name,...args)=>call(entries[name],...args);
  const log=alloc(3072),counts=alloc(1024);put(log,Buffer.alloc(3072));put(counts,Buffer.alloc(1024));
  const notifications=alloc(12);put(notifications,Buffer.alloc(12));
  // Every actual WNDPROC queries its parent's current GetDlgItem result.
  const body=[0x55,0x89,0xe5];
  body.push(0xff,0x75,8,0xb8,...u32(entries.GetDlgCtrlID),0xff,0xd0,0x50,
    0xff,0x75,8,0xb8,...u32(entries.GetParent),0xff,0xd0,0x50,
    0xb8,...u32(entries.GetDlgItem),0xff,0xd0,
    0x8b,0x4d,12,0x81,0xe1,255,0,0,0,0x89,0x04,0x8d,...u32(log));
  body.push(0xff,0x04,0x8d,...u32(counts));
  // Capture WM_COMMAND's full WPARAM, sender and count independently of ID queries.
  body.push(0x81,0x7d,12,0x11,1,0,0,0x75,22,
    0x8b,0x45,16,0xa3,...u32(notifications),0x8b,0x45,20,0xa3,...u32(notifications+4),
    0xff,0x05,...u32(notifications+8),0xb8,1,0,0,0,0x5d,0xc2,16,0);
  const proc=code(body);
  const klass=str('DlgItem3360Thread'+e.get_current_thread_id()),native=str('STATIC'),title=str('USER validity');
  const wc=alloc(40);put(wc,Buffer.alloc(40));wr(wc+4,proc);wr(wc+16,0x400000);wr(wc+36,klass);
  assert(api('RegisterClassA',wc));
  function create(cls=klass,style=0x90000000,parent=0,id=0) {
    const h=api('CreateWindowExA',0,cls,title,style,31,47,237,139,parent,id,0x400000,0);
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
    log:hash(read(log,3072)),counts:hash(read(counts,1024)),notifications:hash(read(notifications,12)),heap:Array.from({length:8},(_,i)=>e.heap_stat(i).toString()),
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
    entries,create,destroy,nestedCall,state,cleanup,klass,native,title,log,counts,notifications,proc,live,calls:()=>calls};
}

async function main(module) {
 const a=await guest(module),{e,renderer,host,memory}=a,results=[];
 const check=(name,fn)=>{try{fn();results.push({name,pass:true});}catch(error){
  if(error instanceof WebAssembly.RuntimeError)throw error;
  results.push({name,pass:false});console.error('FAIL '+name+' '+error.message);}};
 const slotOf=h=>Array.from({length:256},(_,i)=>i).find(i=>e.wnd_lookup_slot(i)===h);
 const rawID=h=>new DataView(memory.buffer).getUint32(BASE.CONTROL_TABLE+slotOf(h)*16+4,true);
 function query(label,parent,id,expected) {
   a.call(a.rd(iat('SetLastError')),0x12345678);const before=a.state();a.trace.length=0;
   const result=a.api('GetDlgItem',parent,id),effects=a.trace.slice(),after=a.state();
   const last=a.call(a.rd(iat('GetLastError')));
   check(label+' HWND',()=>assert.equal(result,expected>>>0));
   check(label+' no mutation',()=>assert.deepEqual(after,before));
   check(label+' read-only foreign query only',()=>assert.deepEqual(effects,
     parent && !e.wnd_lookup_live(parent) && !e.wnd_lookup_retired(parent)
       ? [['get_dialog_item',parent|0,id|0]] : []));
   check(label+' inherited LastError',()=>assert.equal(last,0x12345678));
   console.log('OBS '+JSON.stringify({label,parent,id,result,last}));
 }
 function live(label,h,id,parent) {
   assert.equal(a.api('IsWindow',h),1);
   assert.equal(a.api('GetDlgCtrlID',h),id>>>0);
   for(const suffix of ['A','W'])assert.equal(a.api('GetWindowLong'+suffix,h,-12),id>>>0);
   query(label,parent,id,h);
 }
 try {
  for(const p of [0,0x10000,1,0x10001,0x7bad1234,0xffffffff])query('empty parent '+p,p,0,0);
  const root=a.create(a.klass,0x00cf0000);
  for(const cls of [a.klass,a.native,a.str('BUTTON')])for(const id of [0,1,0xffff,0xffffffff,0x80000001,0x1234abcd]) {
   const h=a.create(cls,0x40000000,root,id);live('hidden custom/builtin '+cls+' '+id,h,id,root);
   const changed=(id^0x76543210)>>>0;
   assert.equal(a.api('SetWindowLongA',h,-12,changed),id>>>0);
   live('current A ID '+id,h,changed,root);query('opposite old ID '+id,root,id,0);
   assert.equal(a.api('SetWindowLongW',h,-12,id),changed);live('current W ID '+id,h,id,root);
   a.destroy(h);query('destroyed child '+id,root,id,0);
  }
  const zero=a.create(a.native,0x40000000,root,0xfedcba98);
  a.api('SetWindowLongA',zero,-4,0);live('zero WNDPROC',zero,0xfedcba98,root);
  const owned=a.create(a.klass,0x80000000,root,0x12345678);
  query('owned hidden existing lookup',root,0x12345678,0);
  const first=a.create(a.native,0x40000000,root,0x12345678);
  const button=a.create(a.str('BUTTON'),0x50000000,root,0x12345678);
  query('current duplicate ID first slot',root,0x12345678,first);
  a.api('SetWindowLongA',first,-12,0x87654321);
  live('duplicate ID moved',button,0x12345678,root);
  for(const id of [0,0x8123abcd,0xffffffff,0x12345678]) {
   a.api('SetWindowLongA',button,-12,id);live('notification current ID '+id,button,id,root);
   const count=a.rd(a.notifications+8);a.api('SendMessageA',button,0xf5,0,0);
   check('BN_CLICKED uses current ID '+id,()=>assert.deepEqual([0,4,8].map(o=>a.rd(a.notifications+o)),[id&65535,button,count+1]));
  }
  a.destroy(button);a.destroy(first);a.destroy(owned);a.destroy(zero);
  for(const p of [0,0x10000,0x7bad1234])query('partial parent '+p,p,0,0);
  const hostOnly=0x6fff0001;renderer.createWindow(hostOnly,0x90000000,31,47,237,139,'host only',0,a.instance,a.memory);
  query('host only inherited lookup',hostOnly,0,0);a.destroy(hostOnly);
  {
   const first=a.create(a.native,0x40000000,root,77),second=a.create(a.native,0x40000000,root,77);
   query('duplicate live first match',root,77,first);let seen=0;
   a.trace.onCall=(name,args)=>{if(name==='set_window_class'&&args[0]===first&&args[1]===-2){
    seen++;a.nestedCall(()=>query('retired first duplicate cannot escape or skip',root,77,0));
   }};
   try{a.destroy(first);}finally{delete a.trace.onCall;}
   assert.equal(seen,1);query('duplicate after unlink',root,77,second);a.destroy(second);
  }
  // Public destruction reaches retirement before CONTROL_TABLE unlinking.
  // Run nested public queries at both class teardown and renderer publication.
  let nextBase=0x30001;
  for(const parentTarget of [false,true])for(const [label,cls,id]of [
   ['custom',a.klass,0x8123abcd],['STATIC',a.native,0x12345678],['BUTTON',a.str('BUTTON'),0xffff]]) {
   const p=parentTarget?a.create(a.klass,0x00cf0000):root;
   const child=a.create(cls,0x50000000,p,id),target=parentTarget?p:child;
   const slot=slotOf(target),childSlot=slotOf(child),registry=renderer.windows;
   let seen=0,published=0;
   live('live before retirement '+label+' '+parentTarget,child,id,p);
   const retiredQuery=phase=>a.nestedCall(()=>{
    query(phase+' '+label+' parent='+parentTarget,p,id,0);
    query('NULL during '+phase,0,id,0);
    if(!parentTarget)for(const suffix of ['A','W'])assert.equal(a.api('GetWindowLong'+suffix,child,-12),0,'known retired GWL_ID query fails');
   });
   a.trace.onCall=(name,args)=>{if(name==='set_window_class'&&args[0]===target&&args[1]===-2){
    seen++;assert.equal(e.wnd_lookup_retired(target),1);assert.equal(e.wnd_lookup_slot(slot),target);
    if(!parentTarget){assert.equal(e.wnd_lookup_slot(childSlot),child);assert.equal(rawID(child),id);}
    retiredQuery('actual retained retired');
   }};
   renderer.windows=new Proxy(registry,{deleteProperty(object,key){
    if(Number(key)===target&&!published){published++;assert.equal(e.wnd_lookup_retired(target),1);
     assert.equal(host.get_window_info(target,4),1);retiredQuery('retired still published');}
    return Reflect.deleteProperty(object,key);
   }});
   try{a.destroy(target);}finally{delete a.trace.onCall;renderer.windows=registry;}
   assert.equal(seen,1);assert.equal(published,1);
   if(cls===a.klass)for(const msg of [2,0x82])check('live destruction query '+parentTarget+' '+msg,()=>{
    assert(a.rd(a.counts+msg*4)>0);assert.equal(a.rd(a.log+msg*4),parentTarget?0:child);});
   query('actual destroyed '+label+' '+parentTarget,p,id,0);
   const replacement=a.create(a.native,parentTarget?0x00cf0000:0x50000000,parentTarget?0:root,0x76543210);
   assert.equal(e.wnd_lookup_slot(slot),replacement);
   if(parentTarget){const rc=a.create(a.native,0x40000000,replacement,id);live('parent slot replacement',rc,id,replacement);a.destroy(rc);}
   else live('child slot replacement',replacement,0x76543210,root);
   query('old lookup after different HWND reuse',p,id,0);a.destroy(replacement);
   const generation=e.wnd_lookup_generation(target);e.set_hwnd_base(target);
   let reused;try{reused=a.create(a.klass,parentTarget?0x00cf0000:0x50000000,parentTarget?0:root,0x87654321);}finally{e.set_hwnd_base(nextBase);nextBase+=0x1000;}
   assert.equal(reused,target);assert.notEqual(e.wnd_lookup_generation(reused),generation);
   if(parentTarget){const rc=a.create(a.native,0x40000000,reused,0x87654321);live('same numeric parent new lifetime',rc,0x87654321,reused);a.destroy(rc);}
   else live('same numeric child new lifetime',reused,0x87654321,root);
   query('opposite ID after same HWND reuse',parentTarget?reused:root,id,0);a.destroy(reused);
  }
  // Query, destroy, and optionally replace the same HWND inside an actual
  // x86 callback. Full-width IDs distinguish current from opposite identity.
  for(const replace of [false,true]) {
   const id=0x87654321,newID=0x1234abcd,target=a.create(a.klass,0x40000000,root,id);
   const observed=a.alloc(20);a.put(observed,Buffer.alloc(20));
   const c=[],emit=(...b)=>c.push(...b),invoke=p=>emit(0xb8,...u32(p),0xff,0xd0);
   const q=(o,n=id)=>{emit(0x68,...u32(n),0x68,...u32(root));invoke(a.entries.GetDlgItem);emit(0xa3,...u32(observed+o));};
   emit(0x55,0x89,0xe5,0x81,0x7d,12,...u32(0x8002),0x0f,0x85);const branch=c.length;emit(0,0,0,0);
   q(0);emit(0x68,...u32(target));invoke(a.entries.DestroyWindow);q(4);
   if(replace){
    for(const v of [0,0x400000,newID,root,139,237,47,31,0x40000000,a.title,a.klass,0])emit(0x68,...u32(v));
    invoke(a.entries.CreateWindowExA);emit(0xa3,...u32(observed+8));q(12,newID);q(16);
   }
   emit(0x31,0xc0,0x5d,0xc2,16,0);const fallback=c.length;emit(0x5d,0xb8,...u32(a.proc),0xff,0xe0);
   u32(fallback-branch-4).forEach((v,i)=>c[branch+i]=v);a.api('SetWindowLongA',target,-4,a.code(c));
   const token=e.wnd_lookup_generation(target);if(replace)e.set_hwnd_base(target);
   try{assert.equal(a.api('SendMessageA',target,0x8002,0,0),0);}finally{if(replace){e.set_hwnd_base(nextBase);nextBase+=0x1000;}}
   check('callback live then destroy '+replace,()=>assert.deepEqual([0,4].map(o=>a.rd(observed+o)),[target,0]));
   if(replace){assert.notEqual(e.wnd_lookup_generation(target),token);
    check('callback same HWND new and opposite IDs',()=>assert.deepEqual([8,12,16].map(o=>a.rd(observed+o)),[target,target,0]));a.destroy(target);}
  }
  // The actual parent WNDPROC creates a new child in WM_DESTROY, after the
  // recursive child sweep. Host teardown retires the parent before touching
  // that newly-created child. Observe that ordinary publication boundary.
  {
   const p=a.create(a.klass,0x00cf0000),out=a.alloc(4),id=0x456789ab;
   a.wr(out,0);const c=[],emit=(...b)=>c.push(...b);
   emit(0x55,0x89,0xe5,0x81,0x7d,12,...u32(2),0x0f,0x85);const branch=c.length;emit(0,0,0,0);
   for(const v of [0,0x400000,id,p,139,237,47,31,0x40000000,a.title,a.native,0])emit(0x68,...u32(v));
   emit(0xb8,...u32(a.entries.CreateWindowExA),0xff,0xd0,0xa3,...u32(out));
   const fallback=c.length;emit(0x5d,0xb8,...u32(a.proc),0xff,0xe0);
   u32(fallback-branch-4).forEach((v,i)=>c[branch+i]=v);
   a.api('SetWindowLongA',p,-4,a.code(c));
   const registry=renderer.windows;let parentSeen=0,childSeen=0;
   renderer.windows=new Proxy(registry,{
    get(object,key,receiver){
     const child=a.rd(out);
     if(Number(key)===p&&child&&e.wnd_lookup_retired(p)&&e.wnd_lookup_live(child)&&!parentSeen){
      parentSeen++;a.nestedCall(()=>query('retired parent with still-live late child',p,id,0));
     }
     return Reflect.get(object,key,receiver);
    },
    deleteProperty(object,key){
     const child=a.rd(out);
     if(Number(key)===child&&child&&!childSeen){childSeen++;
      assert.equal(e.wnd_lookup_retired(p),1);assert.equal(e.wnd_lookup_retired(child),1);
      a.nestedCall(()=>query('retired parent and retained late child',p,id,0));
     }
     return Reflect.deleteProperty(object,key);
    }
   });
   try{a.destroy(p);}finally{renderer.windows=registry;}
   assert.equal(parentSeen,1);assert.equal(childSeen,1);
   // Existing recursive destruction leaves the late child's retired row,
   // which public DestroyWindow already refuses. Teardown only: remove it
   // through the production tree export after every public observation.
   const child=a.rd(out);assert(child);assert.equal(e.wnd_lookup_retired(child),1);
   const retiredSlot=slotOf(child);e.wnd_destroy_tree(child);assert.equal(e.wnd_lookup_slot(retiredSlot),0);
   query('late child parent destroyed',p,id,0);
  }
  while(Array.from({length:256},(_,i)=>e.wnd_lookup_slot(i)).some(h=>!h))a.create(a.native,0x80000000);
  query('NULL full',0,0,0);query('unknown full',0x7bad1234,0,0);
  for(const h of [...a.live].reverse())if(e.wnd_lookup_live(h))a.destroy(h);
  query('NULL emptied',0,0,0);assert.equal(Object.keys(renderer.windows).length,0);a.cleanup();
  const summary={calls:a.calls(),passed:results.filter(x=>x.pass).length,failed:results.filter(x=>!x.pass).length,cleanup:true};
  console.log(JSON.stringify(summary));assert.equal(summary.failed,0,'GetDlgItem retired lookup');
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
 const create=(out,style,parent=0,id=0)=>{
  emit(0x1e);push(0xc0);push(0);push(0);push(style>>>16);push(style&65535);
  push(0);push(0);push(40);push(30);if(parent)mempush(parent);else push(0);
  push(id);mempush(0);push(0);push(0);api(41);save(out);
 };
 function query(label,target,id=0,expectedOffset=0){
  const o=0x200+cases.length*32;cases.push({label,o,expectedOffset});store(o+14,0x3939);
  emit(0x8b,0xc4);save(o+2);
  emit(0xbb,0x5a,0x5a,0xbe,0x6b,0x6b,0xbf,0x7c,0x7c,0xbd,0x4d,0x4d);
  if(typeof target==='object')mempush(target.offset);else push(target);push(id);api(91);save(o);
  emit(0x8b,0xc4);save(o+4);
  for(const [op,r]of [[0x1e,6],[0x36,8],[0x3e,10],[0x2e,12]]){emit(0x89,op);word(o+r);}
 }
 query('NULL empty',0);query('unknown low WORD',0x42);query('FFFF',0xffff);
 create(4,0);create(6,0x40000000,4,0xabcd);create(8,0x40000000,4,0xffff);create(10,0x40000000,4,0);
 query('custom WORD ID',{offset:4},0xabcd,6);query('FFFF unsigned bridge ID',{offset:4},0xffff,8);
 query('valid zero ID',{offset:4},0,10);query('missing WORD ID',{offset:4},0x8001);query('NULL partial',0);
 mempush(6);api(53);save(0x18);query('destroyed child',{offset:4},0xabcd);
 for(const [from,to]of [[0x60,0x70],[0x62,0x72]]){emit(0xa1);word(from);save(to);}
 mempush(8);api(53);save(0x1a);query('destroyed FFFF ID',{offset:4},0xffff);
 for(const [from,to]of [[0x60,0x74],[0x62,0x76]]){emit(0xa1);word(from);save(to);}
 create(12,0x40000000,4,0x8001);query('new narrow lifetime child',{offset:4},0x8001,12);
 mempush(12);api(53);mempush(10);api(53);mempush(4);api(53);
 query('NULL emptied',0);query('destroyed parent',{offset:4},0xabcd);store(0x7e,0x600d);emit(0xeb,0xfe);
 const proc=c.length;
 emit(0x55,0x8b,0xec,0x53,0x56,0x57);
 for(const [msg,o]of [[2,0x60],[0x82,0x62]]) {
  emit(0x81,0x7e,12);word(msg);emit(0x75);const jump=c.length;emit(0);
  emit(0xff,0x76,14);api(46);emit(0x50,0xff,0x76,14);api(277);emit(0x50);api(91);save(o);c[jump]=c.length-jump-1;assert(c[jump]<128);
 }
 emit(0xb8,1,0,0x33,0xd2,0x5f,0x5e,0x5b,0x5d,0xca,10,0);
 refs.forEach(at=>{c[at]=proc&255;c[at+1]=proc>>>8;});assert(c.length<0x1000);
 b.set(c,0x200);b.writeUInt16LE(relocs.length,0x1200);
 relocs.forEach((r,i)=>{const p=0x1202+i*8;b[p]=3;b[p+1]=1;b.writeUInt16LE(r.at,p+2);b.writeUInt16LE(1,p+4);b.writeUInt16LE(r.ordinal,p+6);});
 b.write('DlgItemQueryBridge\0',0x18c0,'ascii');return {b,cases};
}
async function win16(module) {
 const f=await bootRenderHarness({fonts:'none',prebuiltModule:module}),e=f.exports;
 try {
  const {b,cases}=win16Image();new Uint8Array(f.memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length));
  const data=e.win16_seg_base_of(3),get=o=>e.guest_read8(data+o)|(e.guest_read8(data+o+1)<<8);
  for(let i=0;i<200&&get(0x7e)!==0x600d;i++){e.clear_yield();e.run(500);}
  assert.equal(get(0x7e),0x600d,'actual NE finite completion');
  for(const o of [2,4,6,8,10,12,0x18,0x1a])assert(get(o),'public creation/destruction '+o);
  for(const t of cases){assert.equal(get(t.o),t.expectedOffset?get(t.expectedOffset):0,t.label);
   assert.equal(get(t.o+2),get(t.o+4),'Pascal cleanup');
   assert.deepEqual([6,8,10,12].map(i=>get(t.o+i)),[0x5a5a,0x6b6b,0x7c7c,0x4d4d],'nonvolatiles');
   assert.equal(get(t.o+14),0x3939,'output guard');}
  assert.deepEqual([0x70,0x72,0x74,0x76].map(get),[get(6),get(6),get(8),get(8)],
   'GetDlgItem inside actual far WM_DESTROY and WM_NCDESTROY retains live child');
  assert.equal(Object.keys(f.renderer.windows).length,0);assert.equal(e.get_sync_msg_depth(),0);
  console.log(JSON.stringify({win16:true,cases:cases.length,cleanup:true}));
 }finally{f.hostCtx.stopAudio?.();}
}


if(require.main===module){
 const file=process.argv.find(a=>a.endsWith('.wasm'))||process.env.WINE_TEST_WASM;
 const bytes=file?fs.readFileSync(file):require('./compile-src').compileSrcWasm();console.log('module SHA256='+hash(bytes));
 const module=new WebAssembly.Module(bytes);
 (async()=>{
  if(process.argv.includes('--win16'))return win16(module);
  await main(module);
  if(!process.argv.includes('--public-only'))await win16(module);
 })().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
}
