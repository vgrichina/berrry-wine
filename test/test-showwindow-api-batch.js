'use strict';

// Emulated Win98 guest APIs only: real public PE thunks, two independent
// process memories, a socket desktop and a shared renderer. No Windows oracle.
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

// A real guest WNDPROC observes entry state, nests a public ShowWindow,
// or destroys itself during WM_SHOWWINDOW.
function procedure(entries, obs, config) {
  const b=[], labels=new Map(), fix=[];
  const emit=(...v)=>b.push(...v), label=n=>labels.set(n,b.length);
  const branch=(op,n)=>{emit(...op);fix.push([b.length,n]);emit(0,0,0,0);};
  const call=n=>emit(0xb8,...u32(entries[n]),0xff,0xd0);
  emit(0x55,0x89,0xe5);
  // Bounded notification journal in allocated guest storage.
  emit(0x8b,0x0d,...u32(obs+32),0x81,0xf9,...u32(400));branch([0x0f,0x83],'logged');
  emit(0xc1,0xe1,4);
  for(const [off,arg]of [[0,8],[4,12],[8,16],[12,20]])emit(0x8b,0x45,arg,0x89,0x81,...u32(obs+64+off));
  emit(0xff,0x05,...u32(obs+32));label('logged');
  emit(0x83,0x7d,12,6);branch([0x0f,0x85],'show');
  // SDL's fullscreen shutdown minimizes again from WM_ACTIVATE(WA_INACTIVE).
  // Limit the fixture to one nested call so a regression reports a duplicate
  // deactivation instead of overflowing the guest callback stack.
  emit(0x83,0x3d,...u32(config),7);branch([0x0f,0x85],'activateOther');
  emit(0x66,0x83,0x7d,16,0);branch([0x0f,0x85],'done');
  emit(0xc7,0x05,...u32(config),...u32(0),0x6a,6,0xff,0x75,8);call('ShowWindow');
  emit(0xa3,...u32(obs+20));branch([0xe9],'done');
  label('activateOther');
  emit(0x83,0x3d,...u32(config),3);branch([0x0f,0x85],'destroyOther');
  emit(0xc7,0x05,...u32(config),...u32(0),0xff,0x35,...u32(config+4));call('SetActiveWindow');branch([0xe9],'done');
  label('destroyOther');emit(0x83,0x3d,...u32(config),5);branch([0x0f,0x84],'reuse');
  emit(0x83,0x3d,...u32(config),4);branch([0x0f,0x85],'done');
  emit(0xc7,0x05,...u32(config),...u32(0),0xff,0x35,...u32(config+4));call('DestroyWindow');branch([0xe9],'done');
  label('show');emit(0x83,0x7d,12,0x18);branch([0x0f,0x85],'done');
  emit(0x83,0x3d,...u32(config),6);branch([0x0f,0x84],'reuse');
  emit(0xff,0x05,...u32(obs));
  emit(0x8b,0x45,16,0xa3,...u32(obs+4));
  emit(0x6a,0xf0,0xff,0x75,8);call('GetWindowLongA');emit(0xa3,...u32(obs+8));
  emit(0xff,0x75,8);call('IsIconic');emit(0xa3,...u32(obs+12));
  emit(0xff,0x75,8);call('IsZoomed');emit(0xa3,...u32(obs+16));
  emit(0x83,0x3d,...u32(config),2);branch([0x0f,0x87],'done');
  emit(0x83,0x3d,...u32(config),0);branch([0x0f,0x84],'done');
  emit(0xa1,...u32(config),0xc7,0x05,...u32(config),...u32(0));
  emit(0x83,0xf8,1);branch([0x0f,0x85],'nested');
  emit(0xff,0x75,8);call('DestroyWindow');branch([0xe9],'done');
  label('nested');emit(0xff,0x35,...u32(config+8),0xff,0x35,...u32(config+4));call('ShowWindow');
  emit(0xa3,...u32(obs+20));
  branch([0xe9],'done');
  label('reuse');emit(0xc7,0x05,...u32(config),...u32(0),0xff,0x35,...u32(config+4));call('DestroyWindow');
  for(let i=11;i>=0;i--)emit(0xff,0x35,...u32(config+16+i*4));call('CreateWindowExA');emit(0xa3,...u32(obs+40));
  label('done');emit(0xb8,...u32(1),0x5d,0xc2,16,0);
  for(const [at,n]of fix)b.splice(at,4,...u32(labels.get(n)-at-4));
  return b;
}

let passed=0, failed=0;
function check(label, actual, expected, index) {
  const ok=actual===expected;
  if(ok)passed++;else {failed++;console.error('FAIL '+label+' index='+index+': '+(String(actual).length>160?hash(String(actual)):actual)+' expected '+(String(expected).length>160?hash(String(expected)):expected));}
}
async function actor(module, desktop, renderer, ordinal, owner=null) {
  const trace=[];let retireHook=null;
  const f=await bootRenderHarness({fonts:'none',prebuiltModule:module,memory:owner?.memory,beforeInstantiate(ctx,host) {
    if(renderer)ctx.renderer=renderer;
    desktop?.attach(ctx,host);
    for(const [name,fn]of Object.entries(host))if(typeof fn==='function')
      host[name]=(...args)=>{trace.push([name,...args]);const value=fn(...args);if(name==='destroy_window')retireHook?.(...args);
        return name==='get_window_info'&&Number(process.env.SHOW_PUBLICATION_NEGATIVE)===args[1]?0:value;};
  }});
  const {memory,hostCtx:ctx,host}=f;let e=f.exports;
  assert.equal(memory.buffer.byteLength,512*1024*1024);
  ctx.instance=f.instance;ctx.wasmMemory=memory;
  if(owner){const m=owner.e;e.init_thread(ordinal-1,m.get_image_base(),m.get_code_start(),m.get_code_end(),m.get_thunk_base(),m.get_thunk_end(),m.get_num_thunks(),m.get_rsrc_rva());}
  else{const pe=makeFixture();pe.writeUInt16LE(4,pe.readUInt32LE(0x3c)+0x48);new Uint8Array(memory.buffer).set(pe,e.get_staging());checkLoadPeEntry(e.load_pe(pe.length));}
  e.set_api_log(0);
  // Independent processes may have the same TID; both must be real USER IDs.
  assert(e.get_current_thread_id()>=1&&e.get_current_thread_id()<=16);
  e.set_process_id(owner?.e.get_process_id()??desktop?.processId??(36560+ordinal));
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
  const stackBase=alloc(16384),stack=stackBase+12288;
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
    if(['GetWindowLongA','GetWindowLongW','SetWindowLongA','SetWindowLongW','GetWindowPlacement','SetWindowPlacement','ShowWindow'].some(n=>entries[n]===entry))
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
    'CreateWindowExA','CreateWindowExW','DestroyWindow',
    'GetWindowLongA','GetWindowLongW','SetWindowLongA','SetWindowLongW',
    'SendMessageA','GetWindowThreadProcessId',
    'GetWindowPlacement','SetWindowPlacement','ShowWindow','GetActiveWindow','SetActiveWindow','IsWindow','GetDesktopWindow','IsIconic','IsZoomed','IsWindowVisible','GetWindowRect','GetClientRect','GetWindow','GetTopWindow','SetWindowPos','EnableWindow','GetFocus','GetForegroundWindow',
    'HeapCreate','HeapAlloc','HeapFree','HeapDestroy','VirtualFree','DefWindowProcA']) {
    entries[name]=call(rd(iat('GetProcAddress')),/^(Heap|Virtual)/.test(name)?call(rd(iat('GetModuleHandleA')),str('kernel32.dll')):user,str(name));assert(entries[name],name);
  }
  const api=(name,...args)=>call(entries[name],...args);
  const obs=alloc(8192),config=alloc(128);put(obs,Buffer.alloc(8192));put(config,Buffer.alloc(128));
  const proc=code(procedure(entries,obs,config));
  function register(wide,tag) {
    const name=str('Show3656'+ordinal+tag,wide),wc=alloc(40);
    const values={'-26':3,'-24':proc,'-20':4,'-18':16,'-16':image,
      '-14':0,'-12':0,'-10':0,'-8':0,0:0};
    put(wc,Buffer.alloc(40));
    for(const [index,off]of [[-26,0],[-24,4],[-20,8],[-18,12],[-16,16],[-14,20],[-12,24],[-10,28],[-8,32]])wr(wc+off,values[index]);
    wr(wc+12,0);wr(wc+36,name);const atom=api('RegisterClass'+(wide?'W':'A'),wc);assert(atom);
    const record={name,wide,wc,atom,values};classes.push(record);return record;
  }
  const ansi=register(false,'A'),unicode=register(true,'W');
  const title=str('Show batch'),titleW=str('Show batch',true);
  function create(cls=ansi,parent=0,visible=false,id=73,exstyle=0x80,owned=false) {
    const h=api('CreateWindowEx'+(cls.wide?'W':'A'),exstyle,cls.name,cls.wide?titleW:title,
      parent&&!owned?(visible?0x50000000:0x40000000):(visible?0x90000000:0x80000000),31,47,80,60,parent,id,image,0);
    assert(h);assert.equal(e.wnd_lookup_live(h),1);live.add(h);
    const tid=api('GetWindowThreadProcessId',h,0);assert(tid>=1&&tid<=16);
    return h;
  }
  function destroy(h){assert.equal(api('DestroyWindow',h),1);live.delete(h);}
  const state=()=>JSON.stringify({regions:['CLASS_RECORDS','CLASS_EXTRA_TABLE','WND_RECORDS','WND_CLASS_SLOT_TABLE',
    'WND_BG_BRUSH_TABLE','WND_CLASS_CURSOR_TABLE','WND_CLASS_ICON_TABLE','WINDOW_EXTRA_TABLE','OWNER_TABLE',
    'SHOW_STATE_TABLE','WND_HINSTANCE_TABLE','WND_THREAD_TABLE','CONTROL_TABLE','WINDOW_UNICODE_TABLE','WND_LOOKUP_RETIRED','WND_LOOKUP_GENERATIONS','TIMER_TABLE','THREAD_MSG_QUEUES','LOCAL_POST_QUEUES','PAINT_FLAGS','NC_FLAGS'].map(n=>hash(Buffer.from(memory.buffer,BASE[n],REGIONS[n].size))),
    windows:Object.values(ctx.renderer.windows).map(w=>[w.hwnd,w.style,w.visible,w.enabled,w.zOrder]),
    focus:e.get_focus_hwnd(),capture:e.get_capture_hwnd(),quit:e.get_quit_flag(),lastError:e.test_get_last_error(),input:ctx.renderer.inputQueue});
  function cleanup(){
    for(const [p,b]of images)assert.deepEqual(read(p,b.length),b,'allocated code canary');
    for(const p of guards)assert(read(p,16).every(v=>v===0xa5),'allocated memory boundary canary');
    if(!poisoned){for(const h of [...live].reverse())if(e.wnd_lookup_live(h))destroy(h);
      for(const cls of classes)assert(api('UnregisterClass'+(cls.wide?'W':'A'),cls.name,image));
      for(const p of allocations.reverse())e.guest_free(p);}
    ctx.windowLookupLifetime={exited:true};ctx.stopAudio?.();
  }
  return {...f,setRetireHook:fn=>{retireHook=fn;},renderer:ctx.renderer,e,api,ansi,unicode,create,destroy,cleanup,trace,state,proc,image,user,read,put,wr,rd,alloc,str,live,code,obs,config};
}

const words=values=>{const b=Buffer.alloc(values.length*4);values.forEach((v,i)=>b.writeInt32LE(v|0,i*4));return b;};
function query(a,h){const p=a.alloc(44);a.put(p,words([44,0,0,0,0,0,0,0,0,0,0]));assert.equal(a.api('GetWindowPlacement',h,p),1);return a.read(p,44);}
function expected(initial,cmd){
  let min=[2,'maxmin','hiddenmin'].includes(initial)?1:0,max=[3,'maxmin','hiddenmax'].includes(initial)?1:0;
  if([2,6,7,11].includes(cmd))min=1;
  else if(cmd===3){min=0;max=1;}
  else if([1,4,10].includes(cmd)){min=0;max=0;}
  else if(cmd===9){if(min)min=0;else max=0;}
  return [cmd===0?0:1,min,max];
}
function state(a,h,want,label){
  const [visible,min,max]=want;
  check(label+' visible',a.api('IsWindowVisible',h),visible);
  check(label+' iconic',a.api('IsIconic',h),min);
  check(label+' zoomed',a.api('IsZoomed',h),max);
  check(label+' visible style',!!(a.api('GetWindowLongA',h,-16)&0x10000000),!!visible);
  const w=a.renderer.windows[h];assert(w);
  check(label+' renderer visibility',!!w.visible,!!visible&&(!min||w.isChild));
  if(!w.isChild){check(label+' renderer iconic',!!w._minimized,!!min);check(label+' renderer zoomed',!!w._maximized,!!max);}
  check(label+' placement prefix',query(a,h).subarray(0,28).toString('hex'),words([44,min&&max?2:0,min?2:max?3:1,0,0,-1,-1]).toString('hex'));
}
async function matrix(a,b,publish,label){
  const root=a.create(a.ansi,0,true),sibling=a.create(a.ansi,0,true);
  for(const kind of ['topA','topW','child','owned','builtin','zero']){
    const cls=kind==='topW'?a.unicode:kind==='builtin'?{name:a.str('STATIC'),wide:false}:a.ansi;
    for(const initial of [0,1,2,3,'maxmin','hiddenmin','hiddenmax'])for(let cmd=0;cmd<=11;cmd++){
      const h=a.create(cls,['child','owned'].includes(kind)?root:0,false,73,0x80,kind==='owned');
      if(kind==='zero')assert.equal(a.api('SetWindowLongA',h,-4,0),a.proc);
      for(const command of ({maxmin:[3,2],hiddenmin:[2,0],hiddenmax:[3,0]}[initial]||[initial]))a.api('ShowWindow',h,command);a.api('SetActiveWindow',sibling);
      const beforeActive=a.api('GetActiveWindow'),prior=a.api('IsWindowVisible',h),beforeSibling=query(a,sibling);
      a.put(a.obs,Buffer.alloc(64));
      const tag=label+' '+kind+' '+initial+'->'+cmd;
      check(tag+' previous visibility',a.api('ShowWindow',h,cmd),prior);
      state(a,h,expected(initial,cmd),tag);
      if(cmd===4&&kind!=='child'){
        const rect=a.alloc(16);assert.equal(a.api('GetWindowRect',h,rect),1);
        check(tag+' restored rectangle',a.read(rect,16).toString('hex'),words([31,47,111,107]).toString('hex'));
      }
      if(['topA','topW','owned','builtin','zero'].includes(kind)&&[1,3,5,9,10].includes(cmd))
        check(tag+' activating command',a.api('GetActiveWindow'),h);
      if([4,7,8,11].includes(cmd))check(tag+' no activation',a.api('GetActiveWindow'),beforeActive);
      if(cmd===0&&prior&& !['builtin','zero'].includes(kind)){
        check(tag+' one callback',a.rd(a.obs),1);check(tag+' previous callback style',!!(a.rd(a.obs+8)&0x10000000),true);
        check(tag+' previous callback iconic',a.rd(a.obs+12),[2,'maxmin','hiddenmin'].includes(initial)?1:0);
        check(tag+' previous callback zoomed',a.rd(a.obs+16),[3,'maxmin','hiddenmax'].includes(initial)?1:0);
      }
      check(tag+' sibling placement',query(a,sibling).equals(beforeSibling),true);
      publish();
      if(b){check(tag+' observer placement',query(b,h).equals(query(a,h)),true);check(tag+' observer no alias',b.e.wnd_lookup_live(h),0);}
      // A repeated call must return its own new entry visibility.
      check(tag+' repeated previous',a.api('ShowWindow',h,cmd),cmd===0?0:1);
      a.destroy(h);publish();
    }
  }
  // Every command is checked against the inherited nonlocal setter policy.
  for(const h of [0,0xdead,a.api('GetDesktopWindow')])for(let cmd=0;cmd<=11;cmd++){
    a.api('ShowWindow',h,cmd);const before=a.state();
    check('NULL/unknown/desktop refusal',a.api('ShowWindow',h,cmd),0);check('invalid stable',a.state(),before);
  }
  const foreign=a.create(a.ansi,0,true);publish();
  if(b)for(let cmd=0;cmd<=11;cmd++){
    b.api('ShowWindow',foreign,cmd);const owner=a.state(),caller=b.state();
    check('foreign refusal policy',b.api('ShowWindow',foreign,cmd),0);
    check('foreign owner stable',a.state(),owner);check('foreign caller stable',b.state(),caller);check('foreign no alias',b.e.wnd_lookup_live(foreign),0);
  }
  a.destroy(foreign);publish();
  for(const visible of [false,true])for(const mode of [1,2]){
    const h=a.create(a.ansi,root,visible),inner=a.create(a.ansi,root,!visible);
    a.put(a.obs,Buffer.alloc(64));a.wr(a.config,mode);a.wr(a.config+4,inner);a.wr(a.config+8,visible?5:0);
    check('callback outer entry return',a.api('ShowWindow',h,visible?0:5),visible?1:0);
    check('callback outer one notification',a.rd(a.obs),mode===2?2:1);
    if(mode===1){check('destroy remains retired',a.api('IsWindow',h),0);a.live.delete(h);}
    else{check('nested independent return',a.rd(a.obs+20),visible?0:1);state(a,h,[visible?0:1,0,0],'outer after nested');a.destroy(h);}
    a.destroy(inner);
    // Retired handles and a new numeric lifetime never inherit callback state.
    const generation=a.e.wnd_lookup_generation(h);
    check('retired public refusal',a.api('ShowWindow',h,5),0);
    a.e.set_hwnd_base(h);const reused=a.create(a.ansi,root,true);assert.equal(reused,h);assert.notEqual(a.e.wnd_lookup_generation(h),generation);
    check('reused entry return',a.api('ShowWindow',reused,0),1);state(a,reused,[0,0,0],'reused hide');a.destroy(reused);
  }
}
// Activation audit shares the same public PE, ABI and memory-canary harness.
function activationMatrix(a) {
  const active=()=>a.api('GetActiveWindow');
  const notifications=()=>Array.from({length:Math.min(a.rd(a.obs+32),400)},(_,i)=>Array.from({length:4},(_,j)=>a.rd(a.obs+64+i*16+j*4)));
  const reset=()=>a.wr(a.obs+32,0);
  const successor=h=>{
    const all=[];let w=a.api('GetTopWindow',0);for(let n=0;w&&n<256;n++){all.push(w);w=a.api('GetWindow',w,2);}
    const ix=all.indexOf(h),order=[...all.slice(ix+1),...all.slice(0,ix)];
    return order.find(w=>a.live.has(w)&&a.api('IsWindowVisible',w)&&!(a.api('GetWindowLongA',w,-16)&0x48000000)&&!a.api('IsIconic',w))||0;
  };
  const anchor=a.create(a.ansi,0,true);a.api('ShowWindow',anchor,1);
  for(const kind of ['topA','topW','builtin','zero','owned','child'])for(const initial of [0,1,2,3])for(let cmd=0;cmd<=11;cmd++)for(const targetActive of [false,true]){
    if(kind==='child'&&targetActive)continue;
    const peer=a.create(a.ansi,0,true);
    const cls=kind==='topW'?a.unicode:kind==='builtin'?{name:a.str('STATIC'),wide:false}:a.ansi;
    const h=a.create(cls,['owned','child'].includes(kind)?anchor:0,false,73,0x80,kind==='owned');
    if(kind==='zero')a.api('SetWindowLongA',h,-4,0);
    a.api('ShowWindow',h,initial);a.api('ShowWindow',peer,1);
    a.api('SetActiveWindow',targetActive?h:peer);
    const previous=active(),focus=a.api('GetFocus'),visible=a.api('IsWindowVisible',h),next=successor(h);reset();
    const label='activation '+kind+' '+initial+'->'+cmd+' active='+targetActive;
    check(label+' visibility return',a.api('ShowWindow',h,cmd),visible);
    let want=previous;
    if(kind!=='child'&&[1,2,3,5,9,10].includes(cmd))want=h;
    if(targetActive&&[0,6].includes(cmd))want=next;
    check(label+' active contract',active(),want);
    state(a,h,expected(initial,cmd),label);
    if([4,7,8].includes(cmd))check(label+' nonactivating focus',a.api('GetFocus'),focus);
    if(cmd===2)check(label+' no minimized SETFOCUS',notifications().some(v=>v[0]===h&&v[1]===7),false);
    const events=notifications().filter(v=>v[1]===6);
    if(want!==previous){
      const oldRecorded=!(targetActive&&['builtin','zero'].includes(kind));
      if(oldRecorded){check(label+' deactivate first',events[0]?.[0],previous);
      check(label+' WA_INACTIVE',events[0]?.[2]&65535,0);
      check(label+' deactivate partner',events[0]?.[3],want);
      check(label+' deactivate minimized word',events[0]?.[2]>>>16,targetActive?expected(initial,cmd)[1]:0);}
      if(!['builtin','zero'].includes(kind)||want!==h){
        check(label+' activate second',events[oldRecorded?1:0]?.[0],want);
        check(label+' WA_ACTIVE',events[oldRecorded?1:0]?.[2]&65535,1);
        check(label+' activate partner',events[oldRecorded?1:0]?.[3],previous);
        check(label+' minimized high word',events[oldRecorded?1:0]?.[2]>>>16,want===h?expected(initial,cmd)[1]:0);
      }
          if(want!==h||!expected(initial,cmd)[1])check(label+' activated focus',a.api('GetFocus'),want);
      const notices=notifications(),kill=notices.findIndex(v=>v[1]===8),set=notices.findIndex(v=>v[1]===7);
      if(kill>=0&&set>=0)check(label+' focus loss precedes gain',kill<set,true);
    }else check(label+' no spurious activation',events.length,0);
    a.destroy(h);a.destroy(peer);
  }
  // Candidate selection uses public Z order, not creation order. Higher ranks
  // that cannot receive input must never become this queue's successor.
  for(const cmd of [0,6]){
    const chosen=a.create(a.unicode,0,true),disabled=a.create(a.ansi,0,true),hidden=a.create(a.ansi),iconic=a.create(a.ansi,0,true),h=a.create(a.ansi,0,true);
    a.api('EnableWindow',disabled,0);a.api('ShowWindow',iconic,7);
    for(const w of [chosen,iconic,hidden,disabled,h])a.api('SetWindowPos',w,0,0,0,0,0,0x13);
    a.api('SetActiveWindow',h);
    check('successor public first',a.api('GetTopWindow',0),h);
    check('successor public next disabled',a.api('GetWindow',h,2),disabled);
    check('successor entry visibility',a.api('ShowWindow',h,cmd),1);
    check('eligible successor '+cmd,active(),chosen);
    check('successor focus '+cmd,a.api('GetFocus'),chosen);
    for(const w of [h,iconic,hidden,disabled,chosen])a.destroy(w);
  }
  // Real callbacks may replace the transition or destroy its destination.
  {
    const h=a.create(a.ansi,0,true);
    a.api('SetActiveWindow',h);reset();
    a.wr(a.config,7);
    check('reentrant minimize outer visibility',a.api('ShowWindow',h,6),1);
    check('reentrant minimize nested visibility',a.rd(a.obs+20),1);
    const deactivations=notifications().filter(v=>v[0]===h&&v[1]===6&&(v[2]&65535)===0);
    check('reentrant minimize one deactivation',deactivations.length,1);
    check('reentrant minimize iconic',a.api('IsIconic',h),1);
    check('reentrant minimize successor',active(),deactivations[0]?.[3]);
    check('reentrant minimize no longer active',active()===h,false);
    a.wr(a.config,0);a.destroy(h);
  }
  for(const cmd of [0,2,6])for(const mode of [3,4]){
    const destination=a.create(a.unicode,0,true),third=a.create(a.ansi,0,true),h=a.create(a.ansi,0,true);
    // Put destination immediately below h, with third below destination.
    for(const w of [third,destination,h])a.api('SetWindowPos',w,0,0,0,0,0,0x13);
    a.api('SetActiveWindow',cmd===2?third:h);reset();
    a.wr(a.config,mode);a.wr(a.config+4,mode===3?(cmd===2?destination:third):(cmd===2?h:destination));
    const prior=a.api('IsWindowVisible',h);
    check('callback activation entry return',a.api('ShowWindow',h,cmd),prior);
    if(mode===3)check('nested activation wins '+cmd,active(),cmd===2?destination:third);
    else{const dead=cmd===2?h:destination;check('callback destination dead',a.api('IsWindow',dead),0);a.live.delete(dead);
      check('no dead activation '+cmd,active()===dead,false);
      check('no dead foreground '+cmd,a.api('GetForegroundWindow')===dead,false);}
    a.wr(a.config,0);
    for(const w of [h,third,destination])if(a.e.wnd_lookup_live(w))a.destroy(w);
  }
  // A real callback destroys and recreates the numeric target through public
  // APIs. The host retirement seam changes only the allocator's next handle.
  for(const mode of [5,6])for(const cmd of [0,2,6]){
    const peer=a.create(a.ansi,0,true),h=a.create(a.unicode,0,true);
    if(mode===6&&cmd!==0)a.api('ShowWindow',h,0);
    a.api('SetActiveWindow',cmd===2?peer:h);
    const target=mode===5&&cmd!==2?peer:h,gen=a.e.wnd_lookup_generation(target);
    a.wr(a.config+4,target);
    const args=[0x80,a.ansi.name,a.str('replacement'),0x80000000,31,47,80,60,0,73,a.image,0];
    args.forEach((v,i)=>a.wr(a.config+16+i*4,v));
    a.setRetireHook(dead=>{if(dead===target)a.e.set_hwnd_base(target);});
    a.wr(a.obs+40,0);a.wr(a.config,mode);
    check('reused callback entry result',a.api('ShowWindow',h,cmd),mode===6&&cmd!==0?0:1);
    check('callback actually recreated numeric target',a.rd(a.obs+40),target);
    check('callback new generation',a.e.wnd_lookup_generation(target)!==gen,true);
    check('replacement not activated',active()===target,false);
    check('replacement stays hidden',a.api('IsWindowVisible',target),0);
    check('replacement not minimized',a.api('IsIconic',target),0);
    a.setRetireHook(null);a.wr(a.config,0);
    for(const w of [h,peer])if(a.e.wnd_lookup_live(w))a.destroy(w);
  }
  // A retired host publication never grants a later ShowWindow new lifetime.
  const retired=a.create(a.ansi,0,true);a.host.destroy_window(retired);
  assert.equal(a.e.wnd_lookup_retired(retired),1);
  a.api('ShowWindow',retired,0);
  for(let cmd=0;cmd<=11;cmd++){
    const fullState=a.state(),style=a.api('GetWindowLongA',retired,-16),before=active();
    check('retired public refusal '+cmd,a.api('ShowWindow',retired,cmd),0);
    check('retired full state unchanged '+cmd,a.state(),fullState);
    check('retired no activation '+cmd,active(),before);
    check('retired style unchanged '+cmd,a.api('GetWindowLongA',retired,-16),style);
    check('retired no renderer resurrection '+cmd,!!a.renderer.windows[retired],false);
  }
  a.e.wnd_destroy_tree(retired);a.live.delete(retired);
  const disabled=a.create(a.ansi,0,true);a.api('EnableWindow',disabled,0);a.api('SetActiveWindow',anchor);
  for(const cmd of [2,4,7,8]){const before=active(),focus=a.api('GetFocus');a.api('ShowWindow',disabled,cmd);
    check('disabled activation admission '+cmd,active(),before);check('disabled focus admission '+cmd,a.api('GetFocus'),focus);}
  a.destroy(disabled);a.destroy(anchor);
  // With no eligible successor, release this queue's activation and focus.
  for(const w of a.live)a.api('ShowWindow',w,0);
  for(const cmd of [0,6]){const h=a.create(a.ansi,0,true);a.api('SetActiveWindow',h);
    check('no successor return',a.api('ShowWindow',h,cmd),1);
    check('no successor active',active(),0);check('no successor focus',a.api('GetFocus'),0);a.destroy(h);}
  for(const cmd of [0,6]){const h=a.create(a.ansi,0,true),above=a.create(a.unicode,0,true);
    a.api('SetActiveWindow',h);a.api('SetWindowPos',above,0,0,0,0,0,0x13);
    check('wrap precondition Z order',a.api('GetWindow',above,2),h);
    a.api('ShowWindow',h,cmd);check('successor wraps existing order '+cmd,active(),above);
    a.destroy(h);a.destroy(above);}
}
async function threadIsolation(module,a){
  const b=await actor(module,null,a.renderer,2,a);
  assert.notEqual(a.e.get_current_thread_id(),b.e.get_current_thread_id());
  assert.equal(a.memory,b.memory);assert.equal(a.e.get_process_id(),b.e.get_process_id());
  try{for(const cmd of [0,6]){
    const local=a.create(a.ansi,0,true),foreign=b.create(b.unicode,0,true),h=a.create(a.ansi,0,true);
    for(const w of [local,foreign,h])a.api('SetWindowPos',w,0,0,0,0,0,0x13);
    a.api('SetActiveWindow',h);
    check('real foreign creator',a.api('GetWindowThreadProcessId',foreign,0),b.e.get_current_thread_id());
    const foreignActive=b.api('GetActiveWindow');
    a.api('ShowWindow',h,cmd);
    check('successor stays on creator queue '+cmd,a.api('GetActiveWindow'),local);
    check('other queue unchanged '+cmd,b.api('GetActiveWindow'),foreignActive);
    a.api('ShowWindow',foreign,2);
    check('foreign cmd2 no caller activation',a.api('GetActiveWindow'),local);
    check('foreign cmd2 no owner activation',b.api('GetActiveWindow'),foreignActive);
    a.destroy(h);b.destroy(foreign);a.destroy(local);
  }}finally{b.cleanup();}
}
function foregroundIsolation(a,b,publish){
  const peer=a.create(a.ansi,0,true),h=a.create(a.unicode,0,true),foreign=b.create(b.ansi,0,true);publish();
  for(const cmd of [0,2,6]){
    a.api('ShowWindow',peer,1);a.api('ShowWindow',h,4);a.api('SetActiveWindow',cmd===2?peer:h);
    b.api('SetActiveWindow',foreign);publish();
    check('foreign foreground precondition',a.api('GetForegroundWindow'),foreign);
    const snapshot=()=>{const state=JSON.parse(b.state());state.windows=state.windows.filter(w=>b.live.has(w[0]));return JSON.stringify(state);};
    const before=snapshot(),keyboard=b.renderer._keyboardInputWasm;a.api('ShowWindow',h,cmd);publish();
    check('new show command preserves foreign foreground '+cmd,a.api('GetForegroundWindow'),foreign);
    check('foreign input/queue state unchanged '+cmd,snapshot(),before);
    check('foreign keyboard input authority '+cmd,b.renderer._keyboardInputWasm===keyboard,true);
    check('foreign target remains foreign '+cmd,a.e.wnd_lookup_live(foreign),0);
  }
  a.destroy(h);a.destroy(peer);b.destroy(foreign);publish();
}
async function main(module){
  if(process.env.SHOW_BATCH_LOCAL==='1'){const a=await actor(module,null,null,1);try{await matrix(a,null,()=>{},'local');activationMatrix(a);await threadIsolation(module,a);}finally{a.cleanup();}return;}
  for(const shared of [false,true]){let d,peer,a,b;try{
    if(!shared){d=new ProcessDesktop({endpoint:null});peer=new ProcessDesktop({endpoint:d.endpoint});assert.notEqual(d.processId,peer.processId);}
    a=await actor(module,d,null,1);b=await actor(module,peer,shared?a.renderer:null,2);
    assert.equal(a.renderer===b.renderer,shared);assert.notEqual(a.memory,b.memory);assert.notEqual(a.e.get_process_id(),b.e.get_process_id());
    await matrix(a,b,()=>{d?.publish();peer?.publish();},shared?'shared':'desktop');activationMatrix(a);foregroundIsolation(a,b,()=>{d?.publish();peer?.publish();});
  }finally{try{b?.cleanup();a?.cleanup();}finally{await peer?.close();await d?.close();}}
    if(d?.directory)assert(!fs.existsSync(d.directory));
  }
}
(async()=>{const bytes=process.env.WINE_TEST_WASM?fs.readFileSync(process.env.WINE_TEST_WASM):require('./compile-src').compileSrcWasm();
  console.log('module SHA256='+hash(bytes));await main(new WebAssembly.Module(bytes));console.log(JSON.stringify({passed,failed}));assert.equal(failed,0,'ShowWindow whole API batch');
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
