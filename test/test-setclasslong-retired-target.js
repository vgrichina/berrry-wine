'use strict';

// Win98 emulator guest USER validity compatibility. Full production module,
// loaded PE and public x86 thunks; no real input, Wine or Windows oracle.
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setclasslonga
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
  'CLASS_RECORDS','CLASS_EXTRA_TABLE','WND_CLASS_SLOT_TABLE','WND_CLASS_CURSOR_TABLE','WND_CLASS_ICON_TABLE','WND_BG_BRUSH_TABLE','OWNER_TABLE','SHOW_STATE_TABLE','TIMER_TABLE','THREAD_MSG_QUEUES','LOCAL_POST_QUEUES','CLIENT_RECT','PAINT_FLAGS','NC_FLAGS','UPDATE_RECT','UPDATE_FLAGS'];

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
    if(['GetClassLongA','GetClassLongW','SetClassLongA','SetClassLongW'].some(n=>entry===entries[n]))assert.deepEqual(read(stack,4096),upper,'complete metadata API frame');
    assert(read(stack+8+args.length*4,4096-8-args.length*4).every(b=>b===0xa5),'upper guard');
    assert(read(stackBase,4096).every(b=>b===0xa5),'lower guard');
    calls++;return e.get_eax()>>>0;
  }
  const user=call(rd(iat('GetModuleHandleA')),str('user32.dll'));
  for(const name of ['RegisterClassA','RegisterClassW','UnregisterClassW','UnregisterClassA','CreateWindowExW','CreateWindowExA','DestroyWindow',
    'IsWindow','GetParent','GetClassLongA','GetClassLongW','SetWindowLongW','GetDlgItem','GetDlgCtrlID','GetWindow','GetWindowRect','SetWindowLongA','ShowWindow','SendMessageA','DefWindowProcA','SetClassLongA','SetClassLongW','LoadCursorA','LoadIconA']) {
    entries[name]=call(rd(iat('GetProcAddress')),user,str(name));assert(entries[name],name);
  }
  const api=(name,...args)=>call(entries[name],...args);
  const log=alloc(24576),counts=alloc(1024);put(log,Buffer.alloc(24576));put(counts,Buffer.alloc(1024));
  const notifications=alloc(12);put(notifications,Buffer.alloc(12));
  const queryLog=alloc(24576);put(queryLog,Buffer.alloc(24576));
  // Real x86 destruction callbacks perform idempotent public setters.
  // Valid values live in allocated guest storage; calls occur only while live.
  const indices=[-26,-24,-20,-18,-16,-14,-12,-10,-8,0,4,-34];
  const callbackValues=alloc(indices.length*4);put(callbackValues,Buffer.alloc(indices.length*4));
  const body=[0x55,0x89,0xe5,0x83,0x7d,12,2,0x74,13,0x81,0x7d,12,0x82,0,0,0,0x0f,0x85];
  const skip=body.length;body.push(0,0,0,0);
  for(const [suffix,base]of [['A',0],['W',12288]])for(const [i,index]of indices.entries()){
    body.push(0xff,0x35,...u32(callbackValues+i*4),0x68,...u32(index),0xff,0x75,8,
      0xb8,...u32(entries['SetClassLong'+suffix]),0xff,0xd0,
      0x8b,0x4d,12,0x81,0xe1,255,0,0,0,0x6b,0xc9,48,0x89,0x81,...u32(log+base+i*4),
      0x68,...u32(index),0xff,0x75,8,0xb8,...u32(entries['GetClassLong'+suffix]),0xff,0xd0,
      0x8b,0x4d,12,0x81,0xe1,255,0,0,0,0x6b,0xc9,48,0x89,0x81,...u32(queryLog+base+i*4));
  }
  body.push(0x8b,0x4d,12,0x81,0xe1,255,0,0,0,0xff,0x04,0x8d,...u32(counts));
  body.splice(skip,4,...u32(body.length-skip-4));
  body.push(0xb8,1,0,0,0,0x5d,0xc2,16,0);
  const proc=code(body);
  const klass=str('SetClassLong3376Thread'+e.get_current_thread_id()),native=str('STATIC'),title=str('USER validity');
  const wideTitle=input(Buffer.from('USER validity\0','utf16le'));
  const wc=alloc(40);put(wc,Buffer.alloc(40));wr(wc+4,proc);wr(wc+8,4);wr(wc+12,28);wr(wc+16,0x400000);wr(wc+36,klass);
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
    queryLog:hash(read(queryLog,24576)),log:hash(read(log,24576)),counts:hash(read(counts,1024)),notifications:hash(read(notifications,12)),heap:Array.from({length:8},(_,i)=>e.heap_stat(i).toString()),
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
    entries,create,destroy,nestedCall,state,cleanup,klass,native,title,log,counts,notifications,proc,live,indices,callbackValues,queryLog,wc,input,calls:()=>calls};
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
 emit(0xa1,0,0);save(0x8a);store(0x86,4);store(0x88,28);store(0x96,0xc0);emit(0x8c,0xd8);save(0x98);
 emit(0x1e);push(0x80);api(57);save(2);
 const create=(out,style,parent=0,id=0)=>{
  emit(0x1e);push(0xc0);push(0);push(0);push(style>>>16);push(style&65535);
  push(0);push(0);push(40);push(30);if(parent)mempush(parent);else push(0);
  push(id);mempush(0);push(0);push(0);api(41);save(out);
 };
 const set=(h,index,value)=>{mempush(h);push(index);push(value>>>16);push(value&65535);api(132);};
 function query(label,h,index,expected,value){
  const o=0x200+cases.length*32;cases.push({label,o,expected});store(o+16,0x3939);
  emit(0x8b,0xc4);save(o+4);
  emit(0xbb,0x5a,0x5a,0xbe,0x6b,0x6b,0xbf,0x7c,0x7c,0xbd,0x4d,0x4d);
  mempush(h);push(index);if(value!==undefined){push(value>>>16);push(value&65535);}api(value===undefined?131:132);longsave(o);
  emit(0x8b,0xc4);save(o+6);
  for(const [op,r]of [[0x1e,8],[0x36,10],[0x3e,12],[0x2e,14]]){emit(0x89,op);word(o+r);}
 }
 create(4,0);create(6,0x40000000,4,0xabcd);create(8,0x80000000,4);
 set(6,-26,3);set(6,0,0x89abcdef);
 query('live style previous',6,-26,{value:3},5);query('style shared after setter',8,-26,{value:5});query('style restore',8,-26,{value:5},3);
 query('live extra previous',6,0,{value:0x89abcdef},0x76543210);query('extra shared after setter',8,0,{value:0x76543210});query('extra restore',8,0,{value:0x76543210},0x89abcdef);
 query('live class style',6,-26,{value:3});query('class extra LONG',6,0,{value:0x89abcdef});
 query('class shared by sibling',8,0,{value:0x89abcdef});query('far class procedure',6,-24,{far:true});
 mempush(6);api(53);save(0x18);
 // Independent Win16 class implementation retains its mapped extra-byte policy.
 query('existing independent Win16 retired setter policy',6,0,{value:0x89abcdef},0x76543210);
 query('independent Win16 sibling sees setter',8,0,{value:0x76543210});
 query('independent Win16 sibling restore',8,0,{value:0x76543210},0x89abcdef);
 query('live sibling after destroy',8,0,{value:0x89abcdef});
 mempush(8);api(53);mempush(4);api(53);store(0x7e,0x600d);emit(0xeb,0xfe);
 const proc=c.length;emit(0x55,0x8b,0xec,0x53,0x56,0x57);
 emit(0x8b,0x46,14,0x3b,0x06,6,0,0x0f,0x85);const skip=c.length;word(0);
 for(const [msg,base]of [[2,0x100],[0x82,0x120]]){
  emit(0x81,0x7e,12);word(msg);emit(0x0f,0x85);const jump=c.length;word(0);
  for(const [i,index]of [-26,0,-24].entries()){
   emit(0xff,0x76,14);push(index);api(131);longsave(base+i*4);
   emit(0xff,0x76,14);push(index);
   if(index===-24){mempush(0x84);mempush(0x82);}else {const v=index===0?0x89abcdef:3;push(v>>>16);push(v&65535);}
   api(132);longsave(base+12+i*4);
  }
  const span=c.length-jump-2;c[jump]=span&255;c[jump+1]=span>>>8;
 }
 const delta=c.length-skip-2;c[skip]=delta&255;c[skip+1]=delta>>>8;
 emit(0xb8,1,0,0x33,0xd2,0x5f,0x5e,0x5b,0x5d,0xca,10,0);
 refs.forEach(at=>{c[at]=proc&255;c[at+1]=proc>>>8;});assert(c.length<0x1000);
 b.set(c,0x200);b.writeUInt16LE(relocs.length,0x1200);
 relocs.forEach((r,i)=>{const p=0x1202+i*8;b[p]=3;b[p+1]=1;b.writeUInt16LE(r.at,p+2);b.writeUInt16LE(1,p+4);b.writeUInt16LE(r.ordinal,p+6);});
 b.write('SetClassLongBridge\0',0x18c0,'ascii');return {b,cases,proc};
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
  for(const base of [0x100,0x120])for(const offset of [0,12])assert.deepEqual([0,4,8].map(i=>long(base+offset+i)),
   [3,0x89abcdef,((get(0x84)<<16)|proc)>>>0],'live far destruction LONG queries and setters');
  assert.equal(Object.keys(f.renderer.windows).length,0);assert.equal(e.get_sync_msg_depth(),0);
  console.log(JSON.stringify({win16:true,cases:cases.length,cleanup:true}));
 }finally{f.hostCtx.stopAudio?.();}
}


async function main(module) {
  const a=await guest(module),{e,renderer,host}=a,results=[];
  const check=(name,fn)=>{try{fn();results.push({name,pass:true});}catch(error){
    if(error instanceof WebAssembly.RuntimeError)throw error;
    results.push({name,pass:false});console.error('FAIL '+name+' '+error.message.split('\n')[0]);}};
  const icon=a.api('LoadIconA',0,32512),cursor=a.api('LoadCursorA',0,32512);
  assert(icon);assert(cursor);
  const menu=a.str('SetClassLong3376Menu'),menu2=a.str('SetClassLong3376OtherMenu');
  const alternate=a.code([0xb8,...u32(0x456789ab),0xc2,16,0]);
  const values=new Map([[-26,3],[-24,a.proc],[-20,4],[-18,28],[-16,0x400000],
    [-14,icon],[-12,cursor],[-10,6],[-8,menu],[0,0x89abcdef],[4,0],[-34,0]]);
  const other=new Map([[-26,1],[-24,alternate],[-20,8],[-18,24],[-16,0x400000],
    [-14,0],[-12,0],[-10,7],[-8,menu2],[0,0x76543210],[4,0],[-34,0]]);
  const supported=i=>i!==4&&i!==-34;
  function seed(h,v=values) {
    for(const [i,n]of v)if(supported(i))a.api('SetClassLongA',h,i,n);
  }
  function callbacks(v){for(const [i,index]of a.indices.entries())a.wr(a.callbackValues+i*4,v.get(index));}
  function live(label,h,sibling,v=values,hasClass=true) {
    for(const suffix of ['A','W'])for(const [index,old]of v) {
      const changed=hasClass&&supported(index)?other.get(index):0;
      const previous=a.api('SetClassLong'+suffix,h,index,changed);
      check(label+' '+suffix+' previous '+index,()=>assert.equal(previous,old>>>0));
      check(label+' '+suffix+' shared '+index,()=>assert.equal(a.api('GetClassLongA',sibling,index),changed>>>0));
      const restored=a.api('SetClassLong'+suffix,sibling,index,old);
      check(label+' '+suffix+' restore previous '+index,()=>assert.equal(restored,changed>>>0));
      check(label+' '+suffix+' restored '+index,()=>assert.equal(a.api('GetClassLongW',h,index),old>>>0));
    }
  }
  function rejected(label,h,sibling,v=values) {
    for(const suffix of ['A','W'])for(const [index,old]of v) {
      a.call(a.rd(iat('SetLastError')),0x12345678);
      const before=a.state();a.trace.length=0;
      const value=a.api('SetClassLong'+suffix,h,index,other.get(index));
      const effects=a.trace.slice(),after=a.state();
      const last=a.call(a.rd(iat('GetLastError')));
      const peer=a.api('GetClassLongA',sibling,index);
      check(label+' '+suffix+' reject '+index,()=>assert.equal(value,0));
      check(label+' '+suffix+' sibling unchanged '+index,()=>assert.equal(peer,old>>>0));
      check(label+' '+suffix+' state unchanged '+index,()=>assert.deepEqual(after,before));
      check(label+' '+suffix+' no host '+index,()=>assert.deepEqual(effects,[]));
      // Preserve current emulator behavior; no Windows 98 LastError oracle.
      check(label+' '+suffix+' inherited error '+index,()=>assert.equal(last,0x12345678));
      console.log('OBS '+JSON.stringify({label,h,sibling,index,suffix,value,peer,expected:old,last}));
      // Keep later cases independent on the intentionally failing baseline.
      if(supported(index))a.api('SetClassLongA',sibling,index,old);
    }
  }
  const slotOf=h=>Array.from({length:256},(_,i)=>i).find(i=>e.wnd_lookup_slot(i)===h);
  function lifetime(label,h,sibling,v=values,hasCallbacks=true,hasClass=true) {
    callbacks(v);a.put(a.log,Buffer.alloc(24576));a.put(a.counts,Buffer.alloc(1024));
    live('live '+label,h,sibling,v,hasClass);
    const slot=slotOf(h),registry=renderer.windows;let retained=0,published=0;
    a.trace.onCall=(name,args)=>{if(name==='set_window_class'&&args[0]===h&&args[1]===-2){
      retained++;assert.equal(e.wnd_lookup_retired(h),1);assert.equal(e.wnd_lookup_slot(slot),h);
      a.nestedCall(()=>rejected('retained '+label,h,sibling,v));
    }};
    renderer.windows=new Proxy(registry,{deleteProperty(object,key){
      if(Number(key)===h&&!published){published++;assert.equal(e.wnd_lookup_retired(h),1);
        assert.equal(host.get_window_info(h,4),1);
        a.nestedCall(()=>rejected('published '+label,h,sibling,v));
      }return Reflect.deleteProperty(object,key);
    }});
    try{a.destroy(h);}finally{delete a.trace.onCall;renderer.windows=registry;}
    assert.equal(retained,1);assert.equal(published,1);
    if(hasCallbacks)for(const msg of [2,0x82]) {
      check('callback delivered '+label+' '+msg,()=>assert(a.rd(a.counts+msg*4)>0));
      for(const [suffix,base]of [['A',0],['W',12288]])for(const [i,index]of a.indices.entries()) {
        check('live callback setter '+label+' '+suffix+' '+msg+' '+index,
          ()=>assert.equal(a.rd(a.log+base+msg*48+i*4),v.get(index)>>>0));
        check('live callback query '+label+' '+suffix+' '+msg+' '+index,
          ()=>assert.equal(a.rd(a.queryLog+base+msg*48+i*4),v.get(index)>>>0));
      }
    }
    rejected('unlinked '+label,h,sibling,v);return slot;
  }
  const registered=[];
  try {
    const root=a.create(a.klass,0);seed(root);callbacks(values);
    const peer=a.create(a.klass,0x40000000,root);
    live('two live custom windows',peer,root);
    // Class procedure changes preserve existing per-window subclass dispatch.
    a.api('SetClassLongW',peer,-24,alternate);
    check('existing window retains procedure',()=>assert.equal(a.api('SendMessageA',peer,0x400,0,0),1));
    const newer=a.create(a.klass,0x40000000,root);
    check('new window uses class procedure',()=>assert.equal(a.api('SendMessageA',newer,0x400,0,0),0x456789ab));
    a.api('SetClassLongA',root,-24,a.proc);a.destroy(newer);
    const windowProc=a.code([0xb8,...u32(0x12345678),0xc2,16,0]);
    const oldWindow=a.api('SetWindowLongA',peer,-4,windowProc);
    a.api('SetClassLongA',root,-24,alternate);
    check('subclass survives class procedure mutation',()=>assert.equal(a.api('SendMessageA',peer,0x400,0,0),0x12345678));
    a.api('SetClassLongA',root,-24,a.proc);a.api('SetWindowLongA',peer,-4,oldWindow);
    const slot=lifetime('hidden custom',peer,root);
    const replacement=a.create(a.klass,0x40000000,root);
    assert.equal(e.wnd_lookup_slot(slot),replacement);live('reused row',replacement,root);
    rejected('old HWND with reused row',peer,root);a.destroy(replacement);
    const generation=e.wnd_lookup_generation(peer);e.set_hwnd_base(peer);
    let same;try{same=a.create(a.klass,0x40000000,root);}finally{e.set_hwnd_base(0x30001+slot*0x1000);}
    assert.equal(same,peer);assert.notEqual(e.wnd_lookup_generation(same),generation);
    live('numeric HWND new lifetime',same,root);a.destroy(same);
    const z=a.create(a.klass,0x40000000,root);a.api('SetWindowLongA',z,-4,0);
    lifetime('zero window procedure',z,root,values,false);
    for(const name of ['STATIC','BUTTON']) {
      const cls=a.str(name),b=a.create(cls,0x40000000,root),s=a.create(cls,0x40000000,root);
      const zero=new Map(a.indices.map(i=>[i,0]));
      lifetime('builtin '+name,b,s,zero,false,false);a.destroy(s);
    }
    for(const [label,wide,zeroProc]of [['Unicode',true,false],['zero class procedure',false,true]]) {
      const cls=a.input(Buffer.from('SetClassLong3376_'+(wide?'\u03a9':'Zero')+'\0',wide?'utf16le':'ascii'));
      const wc=a.alloc(40);a.put(wc,a.read(a.wc,40));a.wr(wc+36,cls);a.wr(wc+4,zeroProc?0:a.proc);
      assert(a.api(wide?'RegisterClassW':'RegisterClassA',wc));registered.push([wide,cls]);
      const s=a.create(cls,0x40000000,root,0,0,wide),h=a.create(cls,0x40000000,root,0,0,wide);
      const v=new Map(values);if(zeroProc)v.set(-24,0);seed(s,v);
      lifetime(label,h,s,v,!zeroProc);a.destroy(s);
    }
    const hostOnly=host.create_window(0x81234567,0x80cf0000,4,8,90,70,0,0,0);
    assert(hostOnly);assert.equal(e.wnd_lookup_live(hostOnly),0);assert.equal(e.wnd_lookup_retired(hostOnly),0);
    for(const [label,h]of [['host only',hostOnly],['desktop',0x10000],['unknown',0x7bad1234]])
      rejected(label,h,root);
    host.destroy_window(hostOnly);
    // NULL retains the existing empty-row class mapping policy.
    // Use an idempotent write to preserve this policy without extending it.
    for(const suffix of ['A','W'])for(const [index]of values) {
      const current=a.api('GetClassLongA',0,index);
      check('NULL current policy '+suffix+' '+index,()=>assert.equal(a.api('SetClassLong'+suffix,0,index,current),current));
    }
    callbacks(values);a.destroy(root);
    for(const [wide,cls]of registered)assert(a.api(wide?'UnregisterClassW':'UnregisterClassA',cls,0x400000));
    a.cleanup();assert.equal(Object.keys(renderer.windows).length,0);
    const summary={calls:a.calls(),passed:results.filter(x=>x.pass).length,failed:results.filter(x=>!x.pass).length,cleanup:true};
    console.log(JSON.stringify(summary));assert.equal(summary.failed,0,'SetClassLong retired HWND');
  }finally{a.hostCtx.stopAudio?.();}
}

if(require.main===module) {
  const file=process.argv.find(a=>a.endsWith('.wasm'))||process.env.WINE_TEST_WASM;
  const bytes=file?fs.readFileSync(file):require('./compile-src').compileSrcWasm();
  console.log('module SHA256='+hash(bytes));
  (async()=>{const module=new WebAssembly.Module(bytes);if(process.argv.includes('--win16'))return win16(module);
    await main(module);if(!process.argv.includes('--public-only'))await win16(module);})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
}
