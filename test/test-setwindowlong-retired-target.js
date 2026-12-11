'use strict';

// Win98 emulator guest USER validity compatibility. Full production module,
// loaded PE and public x86 thunks; no real input, Wine or Windows oracle.
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setwindowlonga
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
  'WINDOW_EXTRA_TABLE','DIALOG_STATE_TABLE','WINDOW_UNICODE_TABLE','WND_HINSTANCE_TABLE','WND_CLASS_SLOT_TABLE',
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
    if(entry===entries.GetWindowLongA||entry===entries.GetWindowLongW)assert.deepEqual(read(stack,4096),upper,'complete query frame');
    assert(read(stack+8+args.length*4,4096-8-args.length*4).every(b=>b===0xa5),'upper guard');
    assert(read(stackBase,4096).every(b=>b===0xa5),'lower guard');
    calls++;return e.get_eax()>>>0;
  }
  const user=call(rd(iat('GetModuleHandleA')),str('user32.dll'));
  for(const name of ['RegisterClassA','RegisterClassW','UnregisterClassW','UnregisterClassA','CreateWindowExW','CreateWindowExA','DestroyWindow',
    'IsWindow','GetParent','GetWindowLongA','GetWindowLongW','SetWindowLongW','GetDlgItem','GetDlgCtrlID','GetWindow','GetWindowRect','SetWindowLongA','CallWindowProcA','CallWindowProcW','ShowWindow','SendMessageA','DefWindowProcA']) {
    entries[name]=call(rd(iat('GetProcAddress')),user,str(name));assert(entries[name],name);
  }
  const api=(name,...args)=>call(entries[name],...args);
  const queryLog=alloc(24576),callbackValues=alloc(48),callbackChanges=alloc(48);put(queryLog,Buffer.alloc(24576));put(callbackValues,Buffer.alloc(48));
  const log=alloc(24576),counts=alloc(1024);put(log,Buffer.alloc(24576));put(counts,Buffer.alloc(1024));
  const notifications=alloc(12);put(notifications,Buffer.alloc(12));
  // Live destruction callbacks change, query and restore supported metadata
  // through actual x86 A/W entrypoints, including registered extra LONGs.
  const indices=[-16,-20,-12,-21,-4,0,4,8,12,24,-6,-8];
  const body=[0x55,0x89,0xe5,0x83,0x7d,12,2,0x74,18,0x81,0x7d,12,0x82,0,0,0,0x74,9,0xb8,1,0,0,0,0x5d,0xc2,16,0];
  for(const [suffix,base]of [['A',0],['W',12288]])for(const [i,index]of indices.entries()){
    body.push(0xff,0x35,...u32(callbackChanges+i*4),0x68,...u32(index),0xff,0x75,8,0xb8,...u32(entries['SetWindowLong'+suffix]),0xff,0xd0,
      0x8b,0x4d,12,0x81,0xe1,255,0,0,0,0x6b,0xc9,48,0x89,0x81,...u32(log+base+i*4),
      0x68,...u32(index),0xff,0x75,8,0xb8,...u32(entries['GetWindowLong'+suffix]),0xff,0xd0,
      0x8b,0x4d,12,0x81,0xe1,255,0,0,0,0x6b,0xc9,48,0x89,0x81,...u32(queryLog+base+i*4),
      0xff,0x35,...u32(callbackValues+i*4),0x68,...u32(index),0xff,0x75,8,0xb8,...u32(entries['SetWindowLong'+suffix]),0xff,0xd0);
  }
  body.push(0x8b,0x4d,12,0x81,0xe1,255,0,0,0,0xff,0x04,0x8d,...u32(counts),
    0xb8,1,0,0,0,0x5d,0xc2,16,0);
  const proc=code(body);
  const klass=str('SetWindowLong3380Thread'+e.get_current_thread_id()),native=str('STATIC'),title=str('USER validity');
  const wideTitle=input(Buffer.from('USER validity\0','utf16le'));
  const wc=alloc(40);put(wc,Buffer.alloc(40));wr(wc+4,proc);wr(wc+12,28);wr(wc+16,0x400000);wr(wc+36,klass);
  assert(api('RegisterClassA',wc));
  function create(cls=klass,style=0x90000000,parent=0,id=0,exstyle=0,wide=false) {
    const h=api(wide?'CreateWindowExW':'CreateWindowExA',exstyle,cls,wide?wideTitle:title,style,31,47,237,139,parent,id,0x400000,0);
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
    log:hash(read(log,24576)),counts:hash(read(counts,1024)),notifications:hash(read(notifications,12)),heap:Array.from({length:8},(_,i)=>e.heap_stat(i).toString()),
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
    entries,create,destroy,nestedCall,state,cleanup,klass,native,title,log,queryLog,callbackValues,callbackChanges,counts,notifications,proc,live,indices,wc,input,calls:()=>calls};
}

async function main(module) {
 const a=await guest(module),{e,renderer,host}=a,results=[];
 const check=(name,fn)=>{try{fn();results.push({name,pass:true});}catch(error){
  if(error instanceof WebAssembly.RuntimeError)throw error;
  results.push({name,pass:false});console.error('FAIL '+name+' '+error.message.split('\n')[0]);}};
 const alternate=a.code([0xb8,...u32(0x456789ab),0xc2,16,0]);
 const supported=i=>i!==-6&&i!==-8;
 const values=(proc=a.proc,parent=0,id=0,style=0x40000000,ex=0x80)=>new Map([
  [-16,style],[-20,ex],[-12,id],[-21,0x89abcdef],[-4,proc],
  [0,0x10203040],[4,0x89abcdef],[8,0xfedc0123],[12,0x76543210],[24,0x87654321],[-6,0x400000],[-8,parent]]);
 function seed(h,v){for(const [i,n]of v)if(supported(i))a.api('SetWindowLongA',h,i,n);}
 const change=(i,n)=>!supported(i)?n:i===-4?alternate:(n^0x00400000)>>>0;
 function callbacks(v){for(const [i,index]of a.indices.entries()){a.wr(a.callbackValues+i*4,v.get(index));a.wr(a.callbackChanges+i*4,change(index,v.get(index)));}}
 function live(label,h,v,extra=true,trackbar=false){
  for(const suffix of ['A','W'])for(const [i,old]of v){
   if(!extra&&i>=0)continue;
   const writable=supported(i)&&(i<0||extra)&&!(trackbar&&i===-4);
   const changed=writable?(i===-4?alternate:i===-16?0x40000000:i===-20?0x40:0x1234abcd):old;
   const previous=a.api('SetWindowLong'+suffix,h,i,changed);
   check(label+' '+suffix+' previous '+i,()=>assert.equal(previous,(supported(i)?old:0)>>>0));
   check(label+' '+suffix+' query changed '+i,()=>assert.equal(a.api('GetWindowLongA',h,i),changed>>>0));
   const restored=a.api('SetWindowLong'+suffix,h,i,old);
   check(label+' '+suffix+' restore previous '+i,()=>assert.equal(restored,(supported(i)?changed:0)>>>0));
   check(label+' '+suffix+' restored '+i,()=>assert.equal(a.api('GetWindowLongW',h,i),old>>>0));
  }
 }
 function rejected(label,h,extra=true){
  for(const suffix of ['A','W'])for(const index of a.indices){
   if(!extra&&index>=0)continue;
   a.call(a.rd(iat('SetLastError')),0x12345678);
   const before=a.state();a.trace.length=0;
   const changed=index===-4?alternate:0x1234abcd;
   const value=a.api('SetWindowLong'+suffix,h,index,changed),effects=a.trace.slice(),after=a.state();
   const last=a.call(a.rd(iat('GetLastError')));
   check(label+' '+suffix+' rejected '+index,()=>assert.equal(value,0));
   check(label+' '+suffix+' unchanged '+index,()=>assert.deepEqual(after,before));
   check(label+' '+suffix+' no host '+index,()=>assert.deepEqual(effects,[]));
   check(label+' '+suffix+' inherited error '+index,()=>assert.equal(last,0x12345678));
   // A second normal setter independently exposes mutation via previous value.
   const second=a.api('SetWindowLong'+suffix,h,index,changed);
   check(label+' '+suffix+' repeated reject '+index,()=>assert.equal(second,0));
   console.log('OBS '+JSON.stringify({label,h,index,suffix,value,second,last,effects}));
  }
 }
 const slotOf=h=>Array.from({length:256},(_,i)=>i).find(i=>e.wnd_lookup_slot(i)===h);
 function lifetime(label,h,v,hasCallbacks=true,extra=true){
  callbacks(v);a.put(a.log,Buffer.alloc(24576));a.put(a.queryLog,Buffer.alloc(24576));a.put(a.counts,Buffer.alloc(1024));
  live('live '+label,h,v,extra);
  const slot=slotOf(h),registry=renderer.windows;let retained=0,published=0;
  a.trace.onCall=(name,args)=>{if(name==='set_window_class'&&args[0]===h&&args[1]===-2){
   retained++;assert.equal(e.wnd_lookup_retired(h),1);assert.equal(e.wnd_lookup_slot(slot),h);
   a.nestedCall(()=>rejected('retained '+label,h,extra));
  }};
  renderer.windows=new Proxy(registry,{deleteProperty(object,key){
   if(Number(key)===h&&!published){published++;assert.equal(e.wnd_lookup_retired(h),1);assert.equal(host.get_window_info(h,4),1);
    a.nestedCall(()=>rejected('published '+label,h,extra));
   }return Reflect.deleteProperty(object,key);
  }});
  try{a.destroy(h);}finally{delete a.trace.onCall;renderer.windows=registry;}
  assert.equal(retained,1);assert.equal(published,1);
  if(hasCallbacks)for(const msg of [2,0x82]){
   check('callback delivered '+label+' '+msg,()=>assert(a.rd(a.counts+msg*4)>0));
   for(const [suffix,base]of [['A',0],['W',12288]])for(const [i,index]of a.indices.entries()){
    check('live callback setter '+label+' '+suffix+' '+msg+' '+index,()=>assert.equal(a.rd(a.log+base+msg*48+i*4),(supported(index)?v.get(index):0)>>>0));
    check('live callback query '+label+' '+suffix+' '+msg+' '+index,()=>assert.equal(a.rd(a.queryLog+base+msg*48+i*4),change(index,v.get(index))>>>0));
   }
  }
  // Unlinked handles keep existing unknown-handle behavior; test only idempotent
  // supported queries here, as WNDPROC unknown insertion is existing policy.
  for(const suffix of ['A','W'])for(const i of [-16,-20,-12,-21,0,4,24])
   check('unlinked query '+label+' '+suffix+' '+i,()=>assert.equal(a.api('GetWindowLong'+suffix,h,i),0));
  return slot;
 }
 const registered=[];
 try{
  const root=a.create(a.klass,0);const h=a.create(a.klass,0x40000000,root,0x8123abcd,0x80),v=values(a.proc,root,0x8123abcd);seed(h,v);
  const slot=lifetime('hidden custom',h,v);
  const replacement=a.create(a.klass,0x40000000,root,0x76543210,0x80),r=values(a.proc,root,0x76543210);seed(replacement,r);
  assert.equal(e.wnd_lookup_slot(slot),replacement);live('reused row',replacement,r);a.destroy(replacement);
  const generation=e.wnd_lookup_generation(h);e.set_hwnd_base(h);
  let same;try{same=a.create(a.klass,0x40000000,root,77,0x80);}finally{e.set_hwnd_base(0x30001+slot*0x1000);}
  assert.equal(same,h);assert.notEqual(e.wnd_lookup_generation(h),generation);const sv=values(a.proc,root,77);seed(same,sv);live('numeric HWND new lifetime',same,sv);a.destroy(same);
  const popup=a.create(a.klass,0x80000000,root,0,0x80),pv=values(a.proc,root,0,0x80000000);seed(popup,pv);live('popup owner',popup,pv);a.destroy(popup);
  for(const name of ['STATIC','BUTTON']){
   const b=a.create(a.str(name),0x40000000,root,78,0x80),p=a.api('GetWindowLongA',b,-4),bv=values(p,root,78);
   for(const i of [0,4,8,12,24])bv.set(i,0);
   seed(b,new Map([...bv].filter(([i])=>i<0)));lifetime('builtin '+name,b,bv,false,false);
  }
  const zero=a.create(a.klass,0x40000000,root,79,0x80),zv=values(0,root,79);seed(zero,zv);lifetime('zero WNDPROC',zero,zv,false);
  // Actual live subclass forwards through the retained valid guest procedure.
  const sub=a.create(a.klass,0x40000000,root),old=a.api('GetWindowLongA',sub,-4);
  const chain=a.code([0x55,0x89,0xe5,0xff,0x75,20,0xff,0x75,16,0xff,0x75,12,0xff,0x75,8,0x68,...u32(old),0xb8,...u32(a.entries.CallWindowProcW),0xff,0xd0,0x5d,0xc2,16,0]);
  callbacks(values(a.proc,root,0));
  check('W subclass previous',()=>assert.equal(a.api('SetWindowLongW',sub,-4,chain),old));
  check('live CallWindowProc chain',()=>assert.equal(a.api('SendMessageA',sub,0x401,0,0),1));
  check('A remove subclass',()=>assert.equal(a.api('SetWindowLongA',sub,-4,old),chain));a.destroy(sub);
  const track=a.create(a.str('msctls_trackbar32'),0x40000000,root,80,0x80),tp=a.api('GetWindowLongA',track,-4);
  check('trackbar keeps native previous',()=>assert.equal(a.api('SetWindowLongW',track,-4,alternate),tp));
  check('trackbar keeps native installed',()=>assert.equal(a.api('GetWindowLongA',track,-4),tp));a.destroy(track);
  for(const [label,wide,zeroProc]of [['Unicode',true,false],['zero class procedure',false,true]]){
   const cls=a.input(Buffer.from('SetWindowLong3380_'+(wide?'\u03a9':'Zero')+'\0',wide?'utf16le':'ascii'));
   const wc=a.alloc(40);a.put(wc,a.read(a.wc,40));a.wr(wc+36,cls);a.wr(wc+4,zeroProc?0:a.proc);
   assert(a.api(wide?'RegisterClassW':'RegisterClassA',wc));registered.push([wide,cls]);
   const w=a.create(cls,0x40000000,root,81,0x80,wide),wv=values(zeroProc?0:a.proc,root,81);seed(w,wv);lifetime(label,w,wv,!zeroProc);
  }
  // Unknown, NULL, desktop and host-only paths preserve their current policy:
  // idempotent writes observe it without installing procedures on unknown HWNDs.
  const hostOnly=host.create_window(0x81234567,0x80cf0000,4,8,90,70,0,0,0);
  for(const target of [0,0x10000,0x7bad1234,hostOnly])for(const suffix of ['A','W'])for(const i of [-16,-20,-12,-21,-6,-8]){
   const old=a.api('GetWindowLongA',target,i),previous=a.api('SetWindowLong'+suffix,target,i,old);
   check('existing absent policy '+target+' '+suffix+' '+i,()=>assert.equal(previous,(supported(i)&&!(target===hostOnly&&i===-16)?old:0)>>>0));
  }
  host.destroy_window(hostOnly);callbacks(values(a.proc,0,0,0,0));a.destroy(root);
  for(const [wide,cls]of registered)assert(a.api(wide?'UnregisterClassW':'UnregisterClassA',cls,0x400000));
  a.cleanup();assert.equal(Object.keys(renderer.windows).length,0);
  const summary={calls:a.calls(),passed:results.filter(x=>x.pass).length,failed:results.filter(x=>!x.pass).length,cleanup:true};
  console.log(JSON.stringify(summary));assert.equal(summary.failed,0,'SetWindowLong retired target');
 }finally{a.hostCtx.stopAudio?.();}
}

function win16Image() {
 const {b}=require('./helpers/ne-modal-destroy-image').modalImage();b.fill(0,0x200,0x1800);
 const c=[],relocs=[],refs=[],cases=[];
 const emit=(...v)=>c.push(...v),word=v=>emit(v&255,v>>>8&255);
 const push=v=>{emit(0x68);word(v);},save=o=>{emit(0xa3);word(o);};
 const longsave=o=>{save(o);emit(0x89,0x16);word(o+2);};
 const store=(o,v)=>{emit(0xc7,0x06);word(o);word(v);};
 const mempush=o=>{emit(0xff,0x36);word(o);};
 const api=ordinal=>{emit(0x9a);relocs.push({at:c.length,ordinal});word(0xffff);word(0);};
 // Public RegisterClass with a relocated far WNDPROC and 28 extra bytes.
 emit(0x89,0x3e,0,0,0xb8);refs.push(c.length);word(0);save(0x82);emit(0x8c,0xc8);save(0x84);
 emit(0xa1,0,0);save(0x8a);store(0x88,28);store(0x96,0xc0);emit(0x8c,0xd8);save(0x98);
 emit(0x1e);push(0x80);api(57);save(2);
 const create=(out,style,parent=0,id=0)=>{
  emit(0x1e);push(0xc0);push(0);push(0);push(style>>>16);push(style&65535);
  push(0);push(0);push(40);push(30);if(parent)mempush(parent);else push(0);
  push(id);mempush(0);push(0);push(0);api(41);save(out);
 };
 const set=(h,index,value)=>{mempush(h);push(index);push(value>>>16);push(value&65535);api(136);};
 function query(label,h,index,expected,value){
  const o=0x200+cases.length*32;cases.push({label,o,expected});store(o+16,0x3939);
  emit(0x8b,0xc4);save(o+4);
  emit(0xbb,0x5a,0x5a,0xbe,0x6b,0x6b,0xbf,0x7c,0x7c,0xbd,0x4d,0x4d);
  mempush(h);push(index);if(value!==undefined){push(value>>>16);push(value&65535);api(136);}else api(135);longsave(o);
  emit(0x8b,0xc4);save(o+6);
  for(const [op,r]of [[0x1e,8],[0x36,10],[0x3e,12],[0x2e,14]]){emit(0x89,op);word(o+r);}
 }
 create(4,0);create(6,0x40000000,4,0xabcd);create(8,0x80000000,4);
 set(6,-21,0x89abcdef);set(6,4,0xfedc0123);set(6,8,0x87654321);
 for(const [i,v]of [[-16,0x40000000],[-12,0xabcd],[-21,0x89abcdef],[4,0xfedc0123],[8,0x87654321]])
  query('live LONG '+i,6,i,{value:v});
 query('mapped child parent',6,-8,{offset:4});query('mapped popup owner',8,-8,{offset:4});
 query('far procedure',6,-4,{far:true});
 query('setter previous full LONG',6,-21,{value:0x89abcdef},0xfedcba98);
 query('setter restored full LONG',6,-21,{value:0xfedcba98},0x89abcdef);
 query('extra setter previous',6,4,{value:0xfedc0123},0x1234abcd);
 query('extra setter restore',6,4,{value:0x1234abcd},0xfedc0123);
 mempush(6);api(53);save(0x18);
 for(const i of [-16,-21,4]){
  query('post destruction '+i,6,i,{value:0});
 }
 mempush(8);api(53);mempush(4);api(53);store(0x7e,0x600d);emit(0xeb,0xfe);
 const proc=c.length;emit(0x55,0x8b,0xec,0x53,0x56,0x57);
 emit(0x8b,0x46,14,0x3b,0x06,6,0,0x0f,0x85);const skip=c.length;word(0);
 for(const [msg,base]of [[2,0x100],[0x82,0x120]]){
  emit(0x81,0x7e,12);word(msg);emit(0x0f,0x85);const jump=c.length;word(0);
  for(const [i,index]of [-16,-21,4].entries()){
   const v=[0x40000000,0x89abcdef,0xfedc0123][i],changed=(v^0x00400000)>>>0;
   emit(0xff,0x76,14);push(index);push(changed>>>16);push(changed&65535);api(136);longsave(base+i*4);
   emit(0xff,0x76,14);push(index);api(135);longsave(base+12+i*4);
   emit(0xff,0x76,14);push(index);push(v>>>16);push(v&65535);api(136);
  }
  const displacement=c.length-jump-2;c[jump]=displacement&255;c[jump+1]=displacement>>>8;
 }
 const delta=c.length-skip-2;c[skip]=delta&255;c[skip+1]=delta>>>8;
 emit(0xb8,1,0,0x33,0xd2,0x5f,0x5e,0x5b,0x5d,0xca,10,0);
 refs.forEach(at=>{c[at]=proc&255;c[at+1]=proc>>>8;});assert(c.length<0x1000);
 b.set(c,0x200);b.writeUInt16LE(relocs.length,0x1200);
 relocs.forEach((r,i)=>{const p=0x1202+i*8;b[p]=3;b[p+1]=1;b.writeUInt16LE(r.at,p+2);b.writeUInt16LE(1,p+4);b.writeUInt16LE(r.ordinal,p+6);});
 b.write('WindowLongBridge\0',0x18c0,'ascii');return {b,cases,proc};
}
async function win16(module) {
 const f=await bootRenderHarness({fonts:'none',prebuiltModule:module}),e=f.exports;
 try{
  const {b,cases,proc}=win16Image();new Uint8Array(f.memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length));
  const data=e.win16_seg_base_of(3),get=o=>e.guest_read8(data+o)|(e.guest_read8(data+o+1)<<8);
  const long=o=>(get(o)|(get(o+2)<<16))>>>0;
  for(let i=0;i<200&&get(0x7e)!==0x600d;i++){e.clear_yield();e.run(500);}
  assert.equal(get(0x7e),0x600d,'actual NE finite completion');
  for(const o of [2,4,6,8,0x18])assert(get(o),'public lifecycle '+o);
  for(const t of cases){const expected=t.expected.far?((get(0x84)<<16)|proc)>>>0:
    t.expected.offset?get(t.expected.offset):t.expected.value;
   assert.equal(long(t.o),expected,t.label+' DX:AX');
   assert.equal(get(t.o+4),get(t.o+6),'Pascal cleanup');
   assert.deepEqual([8,10,12,14].map(i=>get(t.o+i)),[0x5a5a,0x6b6b,0x7c7c,0x4d4d],'nonvolatiles');
   assert.equal(get(t.o+16),0x3939,'output guard');
  }
  for(const base of [0x100,0x120]){
   assert.deepEqual([0,4,8].map(i=>long(base+i)),[0x40000000,0x89abcdef,0xfedc0123],'live far destruction LONG setters');
   assert.deepEqual([0,4,8].map(i=>long(base+12+i)),[0x40000000,0x89abcdef,0xfedc0123].map(v=>(v^0x00400000)>>>0),'live far destruction changed LONG queries');
  }
  assert.equal(Object.keys(f.renderer.windows).length,0);assert.equal(e.get_sync_msg_depth(),0);
  console.log(JSON.stringify({win16:true,cases:cases.length,cleanup:true}));
 }finally{f.hostCtx.stopAudio?.();}
}

if(require.main===module){
 const file=process.argv.find(a=>a.endsWith('.wasm'))||process.env.WINE_TEST_WASM;
 const bytes=file?fs.readFileSync(file):require('./compile-src').compileSrcWasm();
 console.log('module SHA256='+hash(bytes));
 const module=new WebAssembly.Module(bytes);
 (async()=>{if(process.argv.includes('--win16'))return win16(module);
  await main(module);if(!process.argv.includes('--public-only'))await win16(module);
 })().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
}
