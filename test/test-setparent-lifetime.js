'use strict';

// SetParent lifetime regression: public x86 thunks in the full production module.
// Guest Win98 windows and allocated guest memory only. Retirement is observed
// at actual renderer deletion; no source replacement supplies the outcome.
// Mixed-style ordering is a separate pending Windows-reference diagnostic.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {checkLoadPeEntry} = require('../lib/process-boot');
const {bootRenderHarness} = require('./render-helper');
const {ProcessDesktop} = require('../lib/process-desktop');
const {makeFixture, iat} = require('../tools/kernel32-native-fixture');
const {BASE, REGIONS} = require('../lib/region-map.generated');
const u32 = n => [n,n>>>8,n>>>16,n>>>24].map(v=>v&255);
const hash = b => crypto.createHash('sha256').update(b).digest('hex');

// SetParent and its controls use public guest calls. Only the numeric HWND
// allocator is steered for reuse; generations and retirement come from USER.
function procedure(entries, obs) {
  // Real x86 procedure: retain message counts and parent observed in callbacks.
  return [0x55,0x89,0xe5,0x8b,0x4d,12,0x81,0xe1,255,0,0,0,
    0xff,0x04,0x8d,...u32(obs),0x51,0xff,0x75,8,
    0xb8,...u32(entries.GetParent),0xff,0xd0,0x59,
    0x89,0x04,0x8d,...u32(obs+1024),0xb8,1,0,0,0,0x5d,0xc2,16,0];
}
let passed=0,failed=0;
function check(label,actual,expected){
  if(JSON.stringify(actual)===JSON.stringify(expected))passed++;
  else{failed++;console.error('FAIL '+label+': '+JSON.stringify(actual)+' expected '+JSON.stringify(expected));}
}

async function actor(module, desktop, renderer, ordinal, owner=null) {
  const f=await bootRenderHarness({fonts:'none',prebuiltModule:module,memory:owner?.memory,beforeInstantiate(ctx,host) {
    if(renderer)ctx.renderer=renderer;
    desktop?.attach(ctx,host);
  }});
  const {memory,hostCtx:ctx,host}=f;let e=f.exports;
  assert.equal(memory.buffer.byteLength,512*1024*1024);
  ctx.instance=f.instance;ctx.wasmMemory=memory;
  if(owner){const m=owner.e;e.init_thread(ordinal-1,m.get_image_base(),m.get_code_start(),m.get_code_end(),m.get_thunk_base(),m.get_thunk_end(),m.get_num_thunks(),m.get_rsrc_rva());}
  else{const pe=makeFixture();pe.writeUInt16LE(4,pe.readUInt32LE(0x3c)+0x48);new Uint8Array(memory.buffer).set(pe,e.get_staging());checkLoadPeEntry(e.load_pe(pe.length));}
  e.set_api_log(0);
  // Independent processes may have the same TID; both must be real USER IDs.
  assert(e.get_current_thread_id()>=1&&e.get_current_thread_id()<=16);
  e.set_process_id(owner?.e.get_process_id()??desktop?.processId??(36840+ordinal));
  ctx.processId=e.get_process_id()>>>0;
  e.set_hwnd_base(desktop?.hwndBase??(ordinal*0x10000+1));
  const allocations=[],guards=[],images=[],live=new Set(),classes=[],entries={};let poisoned=false;
  const alloc=n=>{const p=e.guest_alloc(n+32)>>>0;assert(p);allocations.push(p);
    for(const at of [p,p+16+n]) {guards.push(at);for(let i=0;i<16;i++)e.guest_write8(at+i,0xa5);}
    return p+16;};
  // Translate each allocated guest page independently; never assume sparse
  // guest allocations are contiguous in the module's linear memory.
  function spans(p,n,visit) {
    for(let offset=0;offset<n;) {
      const length=Math.min(n-offset,4096-((p+offset)&4095));
      const address=e.guest_to_wasm(p+offset)>>>0;
      assert.equal(e.guest_to_wasm(p+offset+length-1)>>>0,address+length-1);
      visit(new Uint8Array(memory.buffer,address,length),offset);offset+=length;
    }
  }
  const put=(p,b)=>{
    if(p>=0x80000000){b.forEach((v,i)=>e.guest_write8(p+i,v));return;}
    spans(p,b.length,(view,offset)=>view.set(b.slice(offset,offset+view.length)));
  };
  const read=(p,n)=>{
    if(p>=0x80000000)return Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8(p+i)));
    const b=Buffer.alloc(n);spans(p,n,(view,offset)=>b.set(view,offset));return b;
  };
  const wr=(p,v)=>e.guest_write32(p,v>>>0),rd=p=>e.guest_read32(p)>>>0;
  const input=b=>{const p=alloc(b.length);put(p,b);return p;};
  const str=(s,wide=false)=>input(Buffer.from(s+'\0',wide?'utf16le':'latin1'));
  const code=b=>{const p=input(b);images.push([p,Buffer.from(b)]);return p;};
  const continued=alloc(4);wr(continued,0);
  const continuation=code([0xff,0x05,...u32(continued),0xc3]);
  let stackBase=alloc(16384),stack=stackBase+12288;
  const caller=alloc(256);
  function call(entry,...args) {
    const body=[];
    for(const v of [...args].reverse())body.push(0x68,...u32(v));
    body.push(0xba,...u32(entry),0xff,0xd2);
    const returned=caller+body.length;
    body.push(0xba,...u32(continuation),0xff,0xe2);
    assert(body.length<=256);const image=Buffer.alloc(256,0xcc);Buffer.from(body).copy(image);put(caller,image);
    e.invalidate_code_range(caller,256);
    put(stackBase,Buffer.alloc(16384,0xa5));wr(stack,0);
    const frame=read(stack,4096),count=rd(continued);
    const saved={ebx:0x12345678,ebp:0x23456789,esi:0x3456789a,edi:0x456789ab};
    for(const [r,v]of Object.entries(saved))e['set_'+r](v);
    e.set_esp(stack);e.set_eip(caller);e.clear_yield();
    try {for(let n=0;n<128&&e.get_eip()&&!e.get_yield_reason();n++)e.run(2048);
      assert.equal(e.get_eip(),0,'finite guest continuation');assert.equal(e.get_yield_reason(),0);
    }catch(error){poisoned=true;throw error;}
    assert.equal(e.get_esp(),stack+4,'real PUSH/CALL stdcall cleanup and continuation');
    assert.equal(rd(continued),count+1,'one continuation');
    for(const [r,v]of Object.entries(saved))assert.equal(e['get_'+r]()>>>0,v,r);
    assert.deepEqual(read(caller,256),image,'complete guest call code');
    const argumentsFrame=words([returned,...args]);
    if(['SetParent','GetParent','GetWindowLongA','GetWindowLongW'].some(n=>entries[n]===entry))
      assert.deepEqual(read(stack-argumentsFrame.length,argumentsFrame.length),argumentsFrame,'exact public call frame');
    assert.deepEqual(read(stack,4096),frame,'entire original caller frame');
    assert(read(stackBase,4096).every(v=>v===0xa5),'lower stack canary');
    assert(read(stack+4,4092).every(v=>v===0xa5),'upper stack canary');
    assert.equal(e.get_sync_msg_depth(),0);
    return e.get_eax()>>>0;
  }
  const image=call(rd(iat('GetModuleHandleA')),0);
  const user=call(rd(iat('GetModuleHandleA')),str('user32.dll'));
  for(const name of ['RegisterClassA','RegisterClassW','UnregisterClassA','UnregisterClassW',
    'CreateWindowExA','CreateWindowExW','DestroyWindow','SetParent','GetParent',
    'GetWindowLongA','GetWindowThreadProcessId','IsWindow','GetDesktopWindow']) {
    entries[name]=call(rd(iat('GetProcAddress')),user,str(name));assert(entries[name],name);
  }
  const api=(name,...args)=>call(entries[name],...args);
  const obs=alloc(8192);put(obs,Buffer.alloc(8192));
  const proc=code(procedure(entries,obs));
  function register(wide,tag) {
    const name=str('Parent3700'+ordinal+tag,wide),wc=alloc(40);
    const values={'-26':3,'-24':proc,'-20':4,'-18':16,'-16':image,
      '-14':0,'-12':0,'-10':0,'-8':0,0:0};
    put(wc,Buffer.alloc(40));
    for(const [index,off]of [[-26,0],[-24,4],[-20,8],[-18,12],[-16,16],[-14,20],[-12,24],[-10,28],[-8,32]])wr(wc+off,values[index]);
    wr(wc+12,0);wr(wc+36,name);const atom=api('RegisterClass'+(wide?'W':'A'),wc);assert(atom);
    const record={name,wide,wc,atom,values};classes.push(record);return record;
  }
  const ansi=register(false,'A'),unicode=register(true,'W');
  const title=str('Show batch'),titleW=str('Show batch',true);
  function create(cls=ansi,parent=0,visible=false,id=73,exstyle=0x80,owned=false,explicitStyle=null) {
    const h=api('CreateWindowEx'+(cls.wide?'W':'A'),exstyle,cls.name,cls.wide?titleW:title,
      explicitStyle??(parent&&!owned?(visible?0x50000000:0x40000000):(visible?0x90000000:0x80000000)),31,47,80,60,parent,id,image,0);
    assert(h);assert.equal(e.wnd_lookup_live(h),1);live.add(h);
    const tid=api('GetWindowThreadProcessId',h,0);assert(tid>=1&&tid<=16);
    return h;
  }
  function destroy(h){assert.equal(api('DestroyWindow',h),1);live.delete(h);}
  const state=()=>JSON.stringify({regions:['CLASS_RECORDS','CLASS_EXTRA_TABLE','WND_RECORDS','WND_CLASS_SLOT_TABLE',
    'WND_BG_BRUSH_TABLE','WND_CLASS_CURSOR_TABLE','WND_CLASS_ICON_TABLE','WINDOW_EXTRA_TABLE','OWNER_TABLE',
    'SHOW_STATE_TABLE','WND_HINSTANCE_TABLE','WND_THREAD_TABLE','CONTROL_TABLE','WINDOW_UNICODE_TABLE','WND_LOOKUP_RETIRED','WND_LOOKUP_GENERATIONS','TIMER_TABLE','THREAD_MSG_QUEUES','LOCAL_POST_QUEUES','PAINT_FLAGS','NC_FLAGS'].map(n=>hash(Buffer.from(memory.buffer,BASE[n],REGIONS[n].size))),
    windows:Object.values(ctx.renderer.windows).map(w=>[w.hwnd,w.style,w.visible,w.enabled,w.zOrder,w.parentHwnd,w.isChild]),
    focus:e.get_focus_hwnd(),capture:e.get_capture_hwnd(),quit:e.get_quit_flag(),input:ctx.renderer.inputQueue});
  const nestedBase=alloc(16384);let nesting=false;
  function nested(fn){
    assert(!nesting);nesting=true;const regs={};
    for(const r of ['eax','ebx','ecx','edx','ebp','esi','edi','esp','eip'])regs[r]=e['get_'+r]();
    // call() uses the same invocation-owned caller scratch; save it as well.
    const savedCaller=read(caller,256),savedBase=stackBase,savedSP=stack,savedCount=rd(continued);stackBase=nestedBase;stack=stackBase+12288;
    try{return fn();}finally{put(caller,savedCaller);e.invalidate_code_range(caller,256);
      stackBase=savedBase;stack=savedSP;wr(continued,savedCount);
      for(const [r,v]of Object.entries(regs))e['set_'+r](v);nesting=false;}
  }
  function cleanup(){
    for(const [p,b]of images)assert.deepEqual(read(p,b.length),b,'allocated code canary');
    for(const p of guards)assert(read(p,16).every(v=>v===0xa5),'allocated memory boundary canary');
    if(!poisoned){for(const h of [...live].reverse())if(e.wnd_lookup_live(h))destroy(h);
      for(const cls of classes)assert(api('UnregisterClass'+(cls.wide?'W':'A'),cls.name,image));
      for(const p of allocations.reverse())e.guest_free(p);}
    ctx.windowLookupLifetime={exited:true};ctx.stopAudio?.();
  }
  return {...f,nested,renderer:ctx.renderer,e,api,ansi,unicode,create,destroy,cleanup,state,live,str};
}

const words=values=>{const b=Buffer.alloc(values.length*4);values.forEach((v,i)=>b.writeInt32LE(v|0,i*4));return b;};
function lifetime(a){
  for(const cls of [a.ansi,a.unicode,{name:a.str('STATIC'),wide:false},{name:a.str('STATIC',true),wide:true}])
  for(const targetChild of [false,true])for(const retireTarget of [false,true]){
    const root=a.create(),next=a.create(),target=a.create(cls,targetChild?root:0,true),old=a.e.wnd_get_parent(target)>>>0;
    const retired=retireTarget?target:next,generation=a.e.wnd_lookup_generation(retired);
    let gap=0;
    const windows=a.renderer.windows;
    a.renderer.windows=new Proxy(windows,{deleteProperty(object,key){
      const h=Number(key);if(h!==retired)return Reflect.deleteProperty(object,key);
      gap++;assert.equal(a.e.wnd_lookup_retired(h),1);assert(a.renderer.windows[h],'surface still published in retirement gap');
      a.nested(()=>{
        check('retired window is publicly invalid',a.api('IsWindow',retired),0);
        const before=a.state();
        check('retired row public SetParent refuses',a.api('SetParent',target,next),0);
        check('retired relation mutation absent',a.state(),before);
        check('retired attempted reparent retains original parent',a.e.wnd_get_parent(target)>>>0,old);
      });return Reflect.deleteProperty(object,key);
    }});
    try{a.destroy(retired);}finally{a.renderer.windows=windows;}check('actual retirement gap reached',gap,1);
    const surviving=retireTarget?next:target;
    const before=a.state();
    check('fully retired public refusal',a.api('SetParent',retireTarget?retired:target,retireTarget?next:retired),0);
    check('fully retired relation untouched',a.state(),before);
    a.e.set_hwnd_base(retired);const reused=a.create(cls,root,false);
    check('actual numeric HWND reuse',reused,retired);check('actual new generation',a.e.wnd_lookup_generation(reused)!==generation,true);
    const destination=retireTarget?next:reused,subject=retireTarget?reused:target,previous=a.e.wnd_get_parent(subject)>>>0;
    check('reused live relationship admitted',a.api('SetParent',subject,destination),previous);
    check('reused relationship public query',a.api('GetParent',subject),(retireTarget||targetChild)?destination:0);
    a.destroy(subject);if(a.e.wnd_lookup_live(surviving))a.destroy(surviving);
    if(a.e.wnd_lookup_live(reused))a.destroy(reused);a.destroy(root);
  }
  const root=a.create();
  for(const h of [0,0x10000,0x7bad1234]){
    const before=a.state();check('invalid/NULL/desktop target refusal',a.api('SetParent',h,root),0);
    check('invalid target failure atomicity',a.state(),before);
  }
  // Host-initiated retirement leaves a raw USER row. No export marks it dead.
  const dead=a.create(),live=a.create(a.unicode,root,true);a.host.destroy_window(dead);
  for(const [h,p]of [[dead,root],[live,dead]]){
    const before=a.state();check('host-retired row rejected',a.api('SetParent',h,p),0);check('host-retired relation atomic',a.state(),before);
  }
  a.e.wnd_destroy_tree(dead);a.live.delete(dead);
  // An unfixed setter can attach live to dead. Ordinary recursive teardown
  // then removes it; retain that public failure without a cleanup assertion.
  if(a.e.wnd_lookup_live(live))a.destroy(live);else a.live.delete(live);a.destroy(root);
}
async function threadControl(module,a){
  const b=await actor(module,null,a.renderer,2,a);
  try{
    check('real second thread',b.e.get_current_thread_id(),2);check('shared process memory',b.memory===a.memory,true);
    const root=a.create(),next=a.create(),h=a.create(a.ansi,root,true);
    check('same-process thread SetParent',b.api('SetParent',h,next),root);
    check('creator TID survives setter',a.api('GetWindowThreadProcessId',h,0),1);
    check('thread parent relation',a.api('GetParent',h),next);
    a.destroy(h);a.destroy(next);a.destroy(root);
  }finally{b.cleanup();}
}
async function controls(a,b,publish){
  const root=a.create(),next=a.create(a.unicode),h=a.create(a.ansi,root,true);
  for(const [destination,expected]of [[next,next],[0,0],[a.api('GetDesktopWindow'),0],[root,root]]){
    const previous=a.api('GetParent',h),style=a.api('GetWindowLongA',h,-16);
    check('live local/NULL/desktop previous parent',a.api('SetParent',h,destination),previous);
    check('live local/NULL/desktop public parent',a.api('GetParent',h),expected);
    check('live local/NULL/desktop preserves full style',a.api('GetWindowLongA',h,-16),style);
    check('live local/NULL/desktop renderer relation',a.renderer.windows[h].parentHwnd>>>0,expected);
  }
  const descendant=a.create(a.unicode,h),foreign=b.create();publish();
  for(const [target,parent]of [[h,h],[h,descendant],[h,0x6fff1234],[h,foreign],[foreign,root]]){
    const before=a.state(),other=b.state();
    // Foreign refusal is the retained local-only setter policy; no new
    // Windows cross-process permission or error precedence is inferred.
    check('cycle/unknown/foreign refusal policy',a.api('SetParent',target,parent),0);
    check('refusal preserves local state',a.state(),before);
    check('refusal preserves foreign state',b.state(),other);
  }
  b.destroy(foreign);a.destroy(descendant);a.destroy(h);a.destroy(next);a.destroy(root);
}
async function main(module){
  const a=await actor(module,null,null,1);
  try{lifetime(a);await threadControl(module,a);}finally{a.cleanup();}
  // Distinct process memories cover socket publication and shared renderer
  // publication. All TIDs come from the actual initialized USER runtime.
  for(const shared of [false,true]){
    let d,peer,a,b;
    try{
      if(!shared){d=new ProcessDesktop({endpoint:null,observeDirectory:null});peer=new ProcessDesktop({endpoint:d.endpoint,observeDirectory:null});}
      a=await actor(module,d,null,1);b=await actor(module,peer,shared?a.renderer:null,2);
      assert.notEqual(a.memory,b.memory);assert.notEqual(a.e.get_process_id(),b.e.get_process_id());
      await controls(a,b,()=>{d?.publish();peer?.publish();});
    }finally{b?.cleanup();a?.cleanup();await peer?.close();await d?.close();}
  }
}
(async()=>{const bytes=process.env.WINE_TEST_WASM?fs.readFileSync(process.env.WINE_TEST_WASM):require('./compile-src').compileSrcWasm();
  console.log('module SHA256='+hash(bytes));await main(new WebAssembly.Module(bytes));console.log(JSON.stringify({passed,failed}));assert.equal(failed,0,'SetParent lifetime contract');
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
