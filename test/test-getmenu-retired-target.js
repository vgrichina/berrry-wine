'use strict';

// Win98 emulator guest USER validity compatibility. Full production module,
// loaded PE and public x86 thunks; no real input, Wine or Windows oracle.
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getmenu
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
  'MENU_DATA_TABLE','OWNER_TABLE','SHOW_STATE_TABLE','TIMER_TABLE','THREAD_MSG_QUEUES','LOCAL_POST_QUEUES','CLIENT_RECT','PAINT_FLAGS','NC_FLAGS','UPDATE_RECT','UPDATE_FLAGS'];

async function guest(module) {
  const trace=[],f=await bootRenderHarness({fonts:'none',prebuiltModule:module,
    beforeInstantiate(ctx,host) {
      for(const [name,fn]of Object.entries(host))if(typeof fn==='function')
        host[name]=(...args)=>{trace.push([name,...args]);const result=fn(...args);trace.onCall?.(name,args);return result;};
    }});
  const {exports:e,memory,hostCtx:ctx}=f;
  ctx.instance=f.instance;ctx.wasmMemory=memory;
  const pe=menuFixture();new Uint8Array(memory.buffer).set(pe,e.get_staging());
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
    if(entry===entries.GetMenu)assert.deepEqual(read(stack,4096),upper,'complete query frame');
    assert(read(stack+8+args.length*4,4096-8-args.length*4).every(b=>b===0xa5),'upper guard');
    assert(read(stackBase,4096).every(b=>b===0xa5),'lower guard');
    calls++;return e.get_eax()>>>0;
  }
  const user=call(rd(iat('GetModuleHandleA')),str('user32.dll'));
  for(const name of ['RegisterClassA','UnregisterClassA','CreateWindowExA','DestroyWindow',
    'IsWindow','GetMenu','SetMenu','CreateMenu','CreatePopupMenu','AppendMenuA','DestroyMenu','GetSubMenu','GetMenuItemCount','GetMenuItemID','LoadMenuA','GetParent','SetWindowLongA','ShowWindow','SendMessageA','DefWindowProcA']) {
    entries[name]=call(rd(iat('GetProcAddress')),user,str(name));assert(entries[name],name);
  }
  const api=(name,...args)=>call(entries[name],...args);
  const log=alloc(3072),counts=alloc(1024);put(log,Buffer.alloc(3072));put(counts,Buffer.alloc(1024));
  // Every actual WNDPROC message queries GetMenu on its live HWND.
  const body=[0x55,0x89,0xe5];
  body.push(0xff,0x75,8,0xb8,...u32(entries.GetMenu),0xff,0xd0,
    0x8b,0x4d,12,0x81,0xe1,255,0,0,0,0x89,0x04,0x8d,...u32(log));
  body.push(0xff,0x04,0x8d,...u32(counts),0xb8,1,0,0,0,0x5d,0xc2,16,0);
  const proc=code(body);
  const klass=str('Menu3336Thread'+e.get_current_thread_id()),native=str('STATIC'),title=str('USER validity');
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
    menus:Array.from({length:256},(_,i)=>e.wnd_lookup_slot(i)).filter(Boolean).map(h=>{
      const p=e.get_menu_bar_blob_guest(h);if(!p)return [h,0];
      const n=rd(p-4);assert(n<1048576,'bounded menu blob');return [h,hash(read(p-8,n+8))];}),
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

function menuFixture() {
  const b = makeFixture(), raw = rva => rva - 0x1000 + 0x200;
  const w = (rva, n) => b.writeUInt32LE(n >>> 0, raw(rva));
  // RT_MENU -> two resource IDs -> language -> data entries.
  b.writeUInt32LE(0x2200, 0x80 + 24 + 112);
  b.writeUInt32LE(0x400, 0x80 + 24 + 116);
  b.writeUInt16LE(1, raw(0x220e)); w(0x2210, 4); w(0x2214, 0x80000020);
  b.writeUInt16LE(1, raw(0x222c)); b.writeUInt16LE(1, raw(0x222e));
  b.writeUInt16LE(9, raw(0x22b0));
  for(const [i,c]of Array.from('NamedMenu').entries())b.writeUInt16LE(c.charCodeAt(0),raw(0x22b2+i*2));
  for (let i = 0; i < 2; i++) {
    w(0x2230 + i * 8, i===0?0x800000b0:302); w(0x2234 + i * 8, 0x80000040 + i * 24);
    const lang = 0x2240 + i * 24;
    b.writeUInt16LE(1, raw(lang + 14)); w(lang + 16, 1033); w(lang + 20, 0x80 + i * 16);
    let p = 0x2400 + i * 0x100;
    const start = p;
    const u16 = n => { b.writeUInt16LE(n, raw(p)); p += 2; };
    const str = s => { for (const c of s) u16(c.charCodeAt(0)); u16(0); };
    u16(0); u16(0); u16(0x90); str('File');
    u16(0); u16(600); str('Target');
    u16(0x10); str('Branch');
    u16(0x80); u16(601); str('Leaf');
    u16(0x80); u16(602); str('Last');
    w(0x2280 + i * 16, start); w(0x2284 + i * 16, p - start);
  }
  return b;
}

async function main(module) {
 const a=await guest(module),{e,renderer,host}=a,results=[];
 const check=(name,fn)=>{try{fn();results.push({name,pass:true});}catch(error){
  if(error instanceof WebAssembly.RuntimeError)throw error;
  results.push({name,pass:false,error:error.message});console.error('FAIL '+name+' '+error.message);}};
 function query(label,h,expected) {
  a.call(a.rd(iat('SetLastError')),0x12345678);const before=a.state();a.trace.length=0;
  const result=a.api('GetMenu',h),effects=a.trace.slice(),after=a.state();
  check(label+' HMENU',()=>assert.equal(result,expected));
  check(label+' const window/menu state',()=>assert.deepEqual(after,before));
  check(label+' no host effects',()=>assert.deepEqual(effects,[]));
  check(label+' existing LastError',()=>assert.equal(a.call(a.rd(iat('GetLastError'))),0x12345678));
  console.log('OBS '+JSON.stringify({label,h,result,expected}));
 }
 const menu=()=>{const m=a.api('CreateMenu'),sub=a.api('CreatePopupMenu');assert(m&&sub);
  assert.equal(a.api('AppendMenuA',sub,0,731,a.str('Command')),1);
  assert.equal(a.api('AppendMenuA',m,0x10,sub,a.str('Dynamic')),1);return m;};
 const attach=(h,m)=>assert.equal(a.api('SetMenu',h,m),1);
 const named=a.str('NamedMenu');
 try {
  query('NULL empty',0,0);query('unknown',0xdeadbeef,0);query('desktop',0x10000,0);
  const keep=a.create(),keepMenu=menu();attach(keep,keepMenu);
  query('unrelated live',keep,keepMenu);
  for(const [label,cls,style]of [['normal',a.klass,0x00cf0000],['hidden',a.klass,0x80000000],
    ['builtin',a.native,0x80000000],['zero WNDPROC',a.native,0x80000000]]) {
   const target=a.create(cls,style),m=menu();attach(target,m);
   if(label==='zero WNDPROC')a.api('SetWindowLongA',target,-4,0);
   query('live '+label,target,m);attach(target,0);query('detach '+label,target,0);
   attach(target,m);query('reattach '+label,target,m);
   const slot=Array.from({length:256},(_,i)=>i).find(i=>e.wnd_lookup_slot(i)===target);
   let retired=0,published=0;
   // Observe the existing export lookup after the host retires the window,
   // before it clears the menu. Return the original export without delay or
   // replacement; the real host still performs every teardown operation.
   const observedExports={...e};Object.defineProperty(observedExports,'menu_clear',{get(){
    if(retired)return e.menu_clear;
    retired++;assert.equal(e.wnd_lookup_retired(target),1);assert.equal(e.wnd_lookup_slot(slot),target);
    // Both the actual retired row and its retained canonical menu exist here.
    assert.equal(e.menu_bar_count(target),1);
    a.nestedCall(()=>{query('actual retired before menu cleanup '+label,target,0);query('unrelated during retirement '+label,keep,keepMenu);});
    return e.menu_clear;
   }});a.hostCtx.exports=observedExports;
   const registry=renderer.windows;
   renderer.windows=new Proxy(registry,{deleteProperty(object,key){
    if(Number(key)===target&&!published){published++;a.nestedCall(()=>query('retired publication deletion '+label,target,0));}
    return Reflect.deleteProperty(object,key);
   }});
   try{a.destroy(target);}finally{a.hostCtx.exports=e;renderer.windows=registry;}
   assert.equal(retired,1);assert.equal(published,1);
   if(cls===a.klass)for(const msg of [2,0x82])check('live message '+label+' '+msg,()=>{
    assert(a.rd(a.counts+msg*4));assert.equal(a.rd(a.log+msg*4),m);});
   query('destroyed '+label,target,0);
   const replacement=a.create(a.native,0x80000000);assert.equal(e.wnd_lookup_slot(slot),replacement);
   const fresh=menu();attach(replacement,fresh);query('slot replacement '+label,replacement,fresh);
   query('old handle after slot reuse '+label,target,0);a.destroy(replacement);
   const generation=e.wnd_lookup_generation(target);e.set_hwnd_base(target);
   let reused;try{reused=a.create(a.klass,0x80000000);}finally{e.set_hwnd_base(0x20001);}
   assert.equal(reused,target);assert.notEqual(e.wnd_lookup_generation(reused),generation);
   const latest=menu();attach(reused,latest);query('numeric HWND new lifetime '+label,reused,latest);a.destroy(reused);
  }
  for(const source of [302,named]) {
   const wc=a.alloc(40);a.put(wc,Buffer.alloc(40));const cls=a.str('ClassMenu3336_'+source);
   a.wr(wc+4,a.proc);a.wr(wc+16,0x400000);a.wr(wc+32,source);a.wr(wc+36,cls);
   assert(a.api('RegisterClassA',wc));const h=a.create(cls,0x80000000);
   query('class resource identity '+source,h,source);assert.equal(e.menu_bar_count(h),1);
   attach(h,0);query('class detach '+source,h,0);attach(h,source);query('class reattach '+source,h,source);
   const popup=a.api('GetSubMenu',source,0);assert(popup);assert.equal(a.api('GetMenuItemID',popup,0),600);
   let observed=0;const observedExports={...e};Object.defineProperty(observedExports,'menu_clear',{get(){
    if(!observed){observed++;assert.equal(e.wnd_lookup_retired(h),1);assert.equal(e.menu_bar_count(h),1);
     a.nestedCall(()=>query('retired resource identity '+source,h,0));}return e.menu_clear;}});
   a.hostCtx.exports=observedExports;try{a.destroy(h);}finally{a.hostCtx.exports=e;}
   assert.equal(observed,1);assert(a.api('UnregisterClassA',cls,0x400000));
  }
  // Legacy host menu blobs deliberately lack a source key. This is a
  // compatibility control of an existing export, not the public fault proof.
  const legacy=a.create(a.native,0x80000000),blob=a.alloc(20);a.put(blob,Buffer.alloc(20));a.wr(blob,1);
  e.menu_set(legacy,e.guest_to_wasm(blob),20);query('current legacy fake fallback',legacy,0x80001);
  let observed=0;const observedExports={...e};Object.defineProperty(observedExports,'menu_clear',{get(){
   if(observed)return e.menu_clear;
   observed++;assert.equal(e.wnd_lookup_retired(legacy),1);a.nestedCall(()=>query('retired legacy fallback',legacy,0));return e.menu_clear;}});
  a.hostCtx.exports=observedExports;
  try{a.destroy(legacy);}finally{a.hostCtx.exports=e;}assert.equal(observed,1);
  query('NULL populated',0,0);query('unknown populated',0xdeadbeef,0);query('desktop populated',0x10000,0);
  // Existing renderer-only policy has no canonical menu row. Absence of a
  // local row alone is not a new GetMenu rejection rule.
  const hostOnly=0x6bad1234;renderer.createWindow(hostOnly,0x80000000,0,0,40,30,'Host only',0);
  assert.equal(e.wnd_lookup_generation(hostOnly),0n);query('current host-only policy',hostOnly,0);
  assert.equal(a.api('DestroyWindow',hostOnly),1);
  // Guest self-destruction followed by optional same-HWND replacement, all
  // inside the original SendMessage continuation.
  for(const replace of [false,true]) {
   const target=a.create(),m=menu(),out=a.alloc(12);a.put(out,Buffer.alloc(12));attach(target,m);
   const c=[],emit=(...b)=>c.push(...b),invoke=p=>emit(0xb8,...u32(p),0xff,0xd0);
   emit(0x55,0x89,0xe5,0x81,0x7d,12,...u32(0x8002),0x0f,0x85);const branch=c.length;emit(0,0,0,0);
   emit(0x68,...u32(target));invoke(a.entries.DestroyWindow);
   emit(0x68,...u32(target));invoke(a.entries.GetMenu);emit(0xa3,...u32(out));
   if(replace) {
    for(const v of [0,0x400000,0,0,30,40,0,0,0x80000000,a.title,a.native,0])emit(0x68,...u32(v));
    invoke(a.entries.CreateWindowExA);emit(0xa3,...u32(out+4));
    emit(0x68,...u32(m),0x68,...u32(target));invoke(a.entries.SetMenu);
    emit(0x68,...u32(target));invoke(a.entries.GetMenu);emit(0xa3,...u32(out+8));
   }
   emit(0x31,0xc0,0x5d,0xc2,16,0);const fallback=c.length;emit(0x5d,0xb8,...u32(a.proc),0xff,0xe0);
   u32(fallback-branch-4).forEach((v,i)=>c[branch+i]=v);a.api('SetWindowLongA',target,-4,a.code(c));
   if(replace)e.set_hwnd_base(target);
   try{assert.equal(a.api('SendMessageA',target,0x8002,0,0),0);}finally{e.set_hwnd_base(0x20001);}
   assert.equal(a.rd(out),0);
   if(replace){assert.equal(a.rd(out+4),target);assert.equal(a.rd(out+8),m);a.destroy(target);}
  }
  a.destroy(keep);query('NULL emptied',0,0);
 } catch(error) {console.error('PUBLIC SCOPE ERROR '+error.stack);throw error;
 } finally {delete a.trace.onCall;try{a.cleanup();}finally{a.hostCtx.stopAudio?.();}}
 console.log(JSON.stringify({results,calls:a.calls(),passed:results.filter(x=>x.pass).length,failed:results.filter(x=>!x.pass).length,cleanup:true}));
 assert(results.every(x=>x.pass),'GetMenu public lifetime compatibility');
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
 function query(label,target,expectedOffset=0){
  const o=0x200+cases.length*32;cases.push({label,o,expectedOffset});store(o+14,0x3939);
  emit(0x8b,0xc4);save(o+2);
  emit(0xbb,0x5a,0x5a,0xbe,0x6b,0x6b,0xbf,0x7c,0x7c,0xbd,0x4d,0x4d);
  if(typeof target==='object')mempush(target.offset);else push(target);api(157);save(o);
  emit(0x8b,0xc4);save(o+4);
  for(const [op,r]of [[0x1e,6],[0x36,8],[0x3e,10],[0x2e,12]]){emit(0x89,op);word(o+r);}
 }
 query('NULL empty',0);query('unknown low WORD',0x42);query('FFFF',0xffff);
 create(4,0);api(151);save(0x30);
 mempush(0x30);push(0);push(731);emit(0x1e);push(0xe0);api(411);
 mempush(4);mempush(0x30);api(158);save(0x18);
 query('dynamic mapped menu',{offset:4},0x30);
 mempush(4);push(0);api(158);query('detach',{offset:4});
 mempush(4);mempush(0x30);api(158);query('reattach',{offset:4},0x30);
 query('NULL populated',0);
 mempush(4);api(53);save(0x1a);
 for(const [from,to]of [[0x60,0x70],[0x62,0x72]]){emit(0xa1);word(from);save(to);}
 query('destroyed narrow HWND',{offset:4});
 create(6,0);api(151);save(0x32);
 mempush(0x32);push(0);push(732);emit(0x1e);push(0xe0);api(411);mempush(6);mempush(0x32);api(158);
 query('new mapped lifetime',{offset:6},0x32);
 mempush(6);api(53);mempush(0x30);api(152);mempush(0x32);api(152);
 query('NULL emptied',0);store(0x7e,0x600d);emit(0xeb,0xfe);
 const proc=c.length;
 emit(0x55,0x8b,0xec,0x53,0x56,0x57);
 for(const [msg,o]of [[2,0x60],[0x82,0x62]]) {
  emit(0x81,0x7e,12);word(msg);emit(0x75);const jump=c.length;emit(0);
  emit(0xff,0x76,14);api(157);save(o);c[jump]=c.length-jump-1;assert(c[jump]<128);
 }
 emit(0xb8,1,0,0x33,0xd2,0x5f,0x5e,0x5b,0x5d,0xca,10,0);
 refs.forEach(at=>{c[at]=proc&255;c[at+1]=proc>>>8;});assert(c.length<0x1000);
 b.set(c,0x200);b.writeUInt16LE(relocs.length,0x1200);
 relocs.forEach((r,i)=>{const p=0x1202+i*8;b[p]=3;b[p+1]=1;b.writeUInt16LE(r.at,p+2);b.writeUInt16LE(1,p+4);b.writeUInt16LE(r.ordinal,p+6);});
 b.write('MenuQueryBridge\0',0x18c0,'ascii');b.write('Command\0',0x18e0,'ascii');return {b,cases};
}
async function win16(module) {
 const f=await bootRenderHarness({fonts:'none',prebuiltModule:module}),e=f.exports;
 try {
  const {b,cases}=win16Image();new Uint8Array(f.memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length));
  const data=e.win16_seg_base_of(3),get=o=>e.guest_read8(data+o)|(e.guest_read8(data+o+1)<<8);
  for(let i=0;i<200&&get(0x7e)!==0x600d;i++){e.clear_yield();e.run(500);}
  assert.equal(get(0x7e),0x600d,'actual NE finite completion');
  for(const o of [2,4,6,0x18,0x1a,0x30,0x32])assert(get(o),'public creation/destruction '+o);
  for(const t of cases){assert.equal(get(t.o),t.expectedOffset?get(t.expectedOffset):0,t.label);
   assert.equal(get(t.o+2),get(t.o+4),'Pascal cleanup');
   assert.deepEqual([6,8,10,12].map(i=>get(t.o+i)),[0x5a5a,0x6b6b,0x7c7c,0x4d4d],'nonvolatiles');
   assert.equal(get(t.o+14),0x3939,'output guard');}
  assert.deepEqual([0x70,0x72].map(get),[get(0x30),get(0x30)],
   'GetMenu inside actual far WM_DESTROY and WM_NCDESTROY retains mapped menu');
  assert.equal(Object.keys(f.renderer.windows).length,0);assert.equal(e.get_sync_msg_depth(),0);
  console.log(JSON.stringify({win16:true,cases:cases.length,cleanup:true}));
 }finally{f.hostCtx.stopAudio?.();}
}

if(require.main===module){
 const file=process.argv.find(a=>a.endsWith('.wasm'))||process.env.WINE_TEST_WASM;
 const bytes=file?fs.readFileSync(file):require('./compile-src').compileSrcWasm();console.log('module SHA256='+hash(bytes));
 const module=new WebAssembly.Module(bytes);
 (async()=>{if(process.argv.includes('--win16'))return win16(module);await main(module);
  if(!process.argv.includes('--public-only'))await win16(module);})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
}
