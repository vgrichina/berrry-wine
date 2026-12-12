'use strict';
// Win98 emulator guest queues only. Public PE x86 calls and real callbacks;
// host retirement is an existing deterministic lifecycle seam, not a VM oracle.
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const {checkLoadPeEntry}=require('../lib/process-boot');
const {bootRenderHarness}=require('./render-helper');
const {ProcessDesktop}=require('../lib/process-desktop');
const {makeFixture,iat}=require('../tools/kernel32-native-fixture');
const {BASE,REGIONS}=require('../lib/region-map.generated');
const u32=n=>[n,n>>>8,n>>>16,n>>>24].map(v=>v&255);
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
let passed=0,failed=0;
function check(label,actual,expected){if(JSON.stringify(actual)===JSON.stringify(expected))passed++;else{failed++;console.error('FAIL '+label+': '+JSON.stringify(actual)+' expected '+JSON.stringify(expected));}}
// Invocation config: action, source HWND, message, target, 12 CreateWindow args.
// Real guest procedures record GetFocus/creator/current TID before reentry.
function procedure(entries,obs,cfg){
 const b=[],labels=new Map(),refs=[];const emit=(...v)=>b.push(...v),label=n=>labels.set(n,b.length);
 const jump=(op,n)=>{emit(...op);refs.push([b.length,n]);emit(0,0,0,0);};
 const call=n=>emit(0xb8,...u32(entries[n]),0xff,0xd0);
 emit(0x55,0x89,0xe5);
 emit(0x8b,0x0d,...u32(obs),0x81,0xf9,...u32(300));jump([0x0f,0x83],'logged');emit(0x6b,0xc9,32);
 for(const [off,arg]of [[0,8],[4,12],[8,16],[12,20]])emit(0x8b,0x45,arg,0x89,0x81,...u32(obs+64+off));
 for(const [n,args,off]of [['GetFocus',[],16],['GetCurrentThreadId',[],20],['GetWindowThreadProcessId',[[0x6a,0],[0xff,0x75,8]],24],['IsWindow',[[0xff,0x75,8]],28]]){
  emit(0x51,...args.flat());call(n);emit(0x59,0x89,0x81,...u32(obs+64+off));}
 emit(0xff,0x05,...u32(obs));label('logged');
 emit(0x8b,0x45,8,0x3b,0x05,...u32(cfg+4));jump([0x0f,0x85],'done');
 emit(0x8b,0x45,12,0x3b,0x05,...u32(cfg+8));jump([0x0f,0x85],'done');
 emit(0xa1,...u32(cfg),0x85,0xc0);jump([0x0f,0x84],'done');emit(0xc7,0x05,...u32(cfg),...u32(0));
 emit(0x83,0xf8,1);jump([0x0f,0x85],'destroy');
 emit(0xff,0x35,...u32(cfg+12));call('SetFocus');emit(0xa3,...u32(obs+4));jump([0xe9],'done');
 label('destroy');emit(0x83,0xf8,4);jump([0x0f,0x85],'remove');
 emit(0x6a,0,0xff,0x35,...u32(cfg+12));call('ShowWindow');jump([0xe9],'done');
 label('remove');emit(0x50,0xff,0x35,...u32(cfg+12));call('DestroyWindow');emit(0xa3,...u32(obs+4),0x58);
 emit(0x83,0xf8,3);jump([0x0f,0x85],'done');
 for(let i=11;i>=0;i--)emit(0xff,0x35,...u32(cfg+16+i*4));call('CreateWindowExA');emit(0xa3,...u32(obs+8));
 label('done');emit(0xb8,...u32(0x76543210),0x5d,0xc2,16,0);
 for(const [at,n]of refs)b.splice(at,4,...u32(labels.get(n)-at-4));return b;
}
async function actor(module, desktop, renderer, ordinal, owner=null) {
  const trace=[];let retireHook=null,createHook=null,showHook=null;
  const f=await bootRenderHarness({fonts:'none',prebuiltModule:module,memory:owner?.memory,beforeInstantiate(ctx,host) {
    if(renderer)ctx.renderer=renderer;
    desktop?.attach(ctx,host);
    for(const [name,fn]of Object.entries(host))if(typeof fn==='function')
      host[name]=(...args)=>{trace.push([name,...args]);const value=fn(...args);if(name==='destroy_window')retireHook?.(...args);if(name==='create_window')createHook?.(...args);if(name==='show_window')showHook?.(...args);
        return value;};
  }});
  const {memory,hostCtx:ctx,host}=f;let e=f.exports;
  assert.equal(memory.buffer.byteLength,512*1024*1024);
  ctx.instance=f.instance;ctx.wasmMemory=memory;
  if(owner){const m=owner.e;e.init_thread(ordinal-1,m.get_image_base(),m.get_code_start(),m.get_code_end(),m.get_thunk_base(),m.get_thunk_end(),m.get_num_thunks(),m.get_rsrc_rva());}
  else{const pe=makeFixture();pe.writeUInt16LE(4,pe.readUInt32LE(0x3c)+0x48);new Uint8Array(memory.buffer).set(pe,e.get_staging());checkLoadPeEntry(e.load_pe(pe.length));}
  e.set_api_log(0);
  // Independent processes may have the same TID; both must be real USER IDs.
  assert(e.get_current_thread_id()>=1&&e.get_current_thread_id()<=16);
  e.set_process_id(owner?.e.get_process_id()??desktop?.processId??(37360+ordinal));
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
    if(['GetWindowLongA','GetWindowLongW','SetWindowLongA','SetWindowLongW','GetWindowPlacement','SetWindowPlacement','ShowWindow','EnableWindow','IsWindowEnabled','SetFocus','GetFocus'].some(n=>entries[n]===entry))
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
    'GetWindowThreadProcessId','ShowWindow','IsWindow','GetDesktopWindow','IsIconic',
    'IsWindowVisible','EnableWindow','IsWindowEnabled','GetParent','GetWindow','GetDlgCtrlID',
    'SetTimer','KillTimer','PostMessageA','PeekMessageA','SetFocus','GetFocus','SetParent','SetCapture','GetCapture','SetActiveWindow','GetActiveWindow']) {
    entries[name]=call(rd(iat('GetProcAddress')),user,str(name));assert(entries[name],name);
  }
  const kernel=call(rd(iat('GetModuleHandleA')),str('kernel32.dll'));
  entries.GetCurrentThreadId=call(rd(iat('GetProcAddress')),kernel,str('GetCurrentThreadId'));assert(entries.GetCurrentThreadId);
  const api=(name,...args)=>call(entries[name],...args);
  const obs=alloc(16384),config=alloc(128);put(obs,Buffer.alloc(16384));put(config,Buffer.alloc(128));
  const proc=code(procedure(entries,obs,config));
  function register(wide,tag) {
    const name=str('Focus3736'+ordinal+tag,wide),wc=alloc(40);
    const values={'-26':3,'-24':proc,'-20':4,'-18':16,'-16':image,
      '-14':0,'-12':0,'-10':0,'-8':0,0:0};
    put(wc,Buffer.alloc(40));
    for(const [index,off]of [[-26,0],[-24,4],[-20,8],[-18,12],[-16,16],[-14,20],[-12,24],[-10,28],[-8,32]])wr(wc+off,values[index]);
    wr(wc+12,0);wr(wc+36,name);const atom=api('RegisterClass'+(wide?'W':'A'),wc);assert(atom);
    const record={name,wide,wc,atom,values};classes.push(record);return record;
  }
  const ansi=register(false,'A'),unicode=register(true,'W');
  const title=str('Focus batch'),titleW=str('Focus batch',true);
  const ownerInfo=alloc(4);
  function create(cls=ansi,parent=0,visible=false,id=73,exstyle=0x80,owned=false) {
    const h=api('CreateWindowEx'+(cls.wide?'W':'A'),exstyle,cls.name,cls.wide?titleW:title,
      parent&&!owned?(visible?0x50000000:0x40000000):(visible?0x90000000:0x80000000),31,47,80,60,parent,id,image,0);
    assert(h);assert.equal(e.wnd_lookup_live(h),1);live.add(h);
    wr(ownerInfo,0xa5a5a5a5);
    const tid=api('GetWindowThreadProcessId',h,ownerInfo);
    assert.equal(tid,e.get_current_thread_id(),'actual creator TID');
    assert.equal(rd(ownerInfo),e.get_process_id(),'actual creator PID output');
    return h;
  }
  function destroy(h){assert.equal(api('DestroyWindow',h),1);live.delete(h);}
  const state=()=>JSON.stringify({regions:['CLASS_RECORDS','CLASS_EXTRA_TABLE','WND_RECORDS','WND_CLASS_SLOT_TABLE',
    'WND_BG_BRUSH_TABLE','WND_CLASS_CURSOR_TABLE','WND_CLASS_ICON_TABLE','WINDOW_EXTRA_TABLE','OWNER_TABLE',
    'SHOW_STATE_TABLE','WND_HINSTANCE_TABLE','WND_THREAD_TABLE','CONTROL_TABLE','WINDOW_UNICODE_TABLE','WND_LOOKUP_RETIRED','WND_LOOKUP_GENERATIONS','TIMER_TABLE','THREAD_MSG_QUEUES','LOCAL_POST_QUEUES','PAINT_FLAGS','NC_FLAGS'].map(n=>hash(Buffer.from(memory.buffer,BASE[n],REGIONS[n].size))),
    windows:Object.values(ctx.renderer.windows).map(w=>[w.hwnd,w.style,w.visible,w.enabled,w.zOrder]),
    focus:e.get_focus_hwnd(),capture:e.get_capture_hwnd(),quit:e.get_quit_flag(),input:ctx.renderer.inputQueue});
  const nestedBase=alloc(16384);let nesting=false;
  function nested(fn){assert(!nesting);nesting=true;const regs={};
    for(const r of ['eax','ebx','ecx','edx','ebp','esi','edi','esp','eip'])regs[r]=e['get_'+r]();
    const savedCaller=read(caller,256),savedBase=stackBase,savedSP=stack,savedCount=rd(continued);stackBase=nestedBase;stack=stackBase+12288;
    try{return fn();}finally{put(caller,savedCaller);e.invalidate_code_range(caller,256);stackBase=savedBase;stack=savedSP;wr(continued,savedCount);
      for(const [r,v]of Object.entries(regs))e['set_'+r](v);nesting=false;}}
  function cleanup(){
    for(const [p,b]of images)assert.deepEqual(read(p,b.length),b,'allocated code canary');
    for(const p of guards)assert(read(p,16).every(v=>v===0xa5),'allocated memory boundary canary');
    if(!poisoned){for(const h of [...live].reverse())if(e.wnd_lookup_live(h))destroy(h);
      for(const cls of classes)assert(api('UnregisterClass'+(cls.wide?'W':'A'),cls.name,image));
      for(const p of allocations.reverse())e.guest_free(p);}
    ctx.windowLookupLifetime={exited:true};ctx.stopAudio?.();
  }
  return {...f,nested,host,desktop,entries,setShowHook:fn=>{showHook=fn;},setRetireHook:fn=>{retireHook=fn;},setCreateHook:fn=>{createHook=fn;},renderer:ctx.renderer,e,api,ansi,unicode,create,destroy,cleanup,trace,state,proc,image,user,read,put,wr,rd,alloc,str,live,code,obs,config};
}
const words=values=>{const b=Buffer.alloc(values.length*4);values.forEach((v,i)=>b.writeInt32LE(v|0,i*4));return b;};
function reset(a){a.put(a.obs,Buffer.alloc(16384));a.put(a.config,Buffer.alloc(128));a.trace.length=0;}
const journal=a=>Array.from({length:a.rd(a.obs)},(_,i)=>Array.from({length:8},(_,j)=>a.rd(a.obs+64+i*32+j*4)));
const focusLog=a=>journal(a).filter(r=>r[1]===7||r[1]===8);
function configure(a,action,source,msg,target,args=[]){a.put(a.config,words([action,source,msg,target,...args]));}
function matrix(a,publish=()=>{},observer=null){
 for(const kind of ['customA','customW','builtinA','builtinW','subclassA','subclassW'])
 for(const relation of ['top','child','grandchild','owned'])for(const visibility of ['hidden','visible','iconic'])for(const disabled of [0,1]){
  const tag=[kind,relation,visibility,disabled].join('/');
  const root=a.create(a.ansi,0,true),parent=a.create(a.unicode,root,true),old=a.create(a.ansi,root,true);
  const wide=kind.endsWith('W'),native=/builtin|subclass/.test(kind),cls=native?{name:a.str('BUTTON',wide),wide}:wide?a.unicode:a.ansi;
  const par=relation==='child'||relation==='owned'?root:relation==='grandchild'?parent:0;
  const h=a.create(cls,par,false,73,0x80,relation==='owned');
  if(kind.startsWith('subclass'))a.api('SetWindowLongA',h,-4,a.proc);
  if(visibility==='visible')a.api('ShowWindow',h,4);if(visibility==='iconic')a.api('ShowWindow',h,7);
  if(disabled)a.api('EnableWindow',h,0);
  a.api('SetActiveWindow',relation==='child'||relation==='grandchild'?root:h);a.api('SetFocus',old);
  // Activate the destination without changing focus (custom WM_ACTIVATE does
  // not call DefWindowProc); keep this matrix independent of activation reentry.
  a.api('SetActiveWindow',relation==='child'||relation==='grandchild'?root:h);
  const before=a.api('GetFocus'),generation=String(a.e.wnd_lookup_generation(h));reset(a);publish();
  const allowed=!disabled&&visibility!=='iconic';
  check(tag+' previous HWND return',a.api('SetFocus',h),allowed?before:0);publish();
  check(tag+' public GetFocus',a.api('GetFocus'),allowed?h:before);
  const log=focusLog(a),custom=!kind.startsWith('builtin');
  check(tag+' synchronous notifications',log.map(r=>r.slice(0,4)),allowed&&before!==h?[[before,8,h,0],...(custom?[[h,7,before,0]]:[])]:[]);
  check(tag+' callback queue/TID/liveness',log.every(r=>r[5]===a.e.get_current_thread_id()&&r[6]===a.e.get_current_thread_id()&&r[7]===1),true);
  if(allowed)check(tag+' callback published focus',log.map(r=>r[4]),log.map(()=>h));
  check(tag+' target generation retained',String(a.e.wnd_lookup_generation(h)),generation);
  const priorLog=focusLog(a);check(tag+' same target no repeat',a.api('SetFocus',allowed?h:old),allowed?h:old);check(tag+' idempotent has no extra notifications',focusLog(a),priorLog);
  if(observer)check(tag+' public live publication',observer.api('IsWindow',h),1);
  reset(a);check(tag+' NULL previous',a.api('SetFocus',0),allowed?h:old);check(tag+' NULL focus',a.api('GetFocus'),0);
  check(tag+' NULL only kill',focusLog(a).map(r=>r.slice(0,4)),kind.startsWith('builtin')&&allowed?[]:[[(allowed?h:old),8,0,0]]);
  reset(a);check(tag+' repeated NULL return',a.api('SetFocus',0),0);check(tag+' repeated NULL no messages',focusLog(a),[]);
  for(const x of [h,old,parent,root])if(a.e.wnd_lookup_live(x))a.destroy(x);
 }
 // Effective disabled/iconic child ancestry; hidden is intentionally allowed.
 for(const ancestorState of ['hidden','disabled','iconic']){
  const root=a.create(a.ansi,0,true),h=a.create(a.unicode,root,true),old=a.create(a.ansi,0,true);
  a.api('SetFocus',old);if(ancestorState==='hidden')a.api('ShowWindow',root,0);if(ancestorState==='disabled')a.api('EnableWindow',root,0);if(ancestorState==='iconic')a.api('ShowWindow',root,7);
  reset(a);const before=a.api('GetFocus');check(ancestorState+' ancestor return',a.api('SetFocus',h),ancestorState==='hidden'?before:0);
  check(ancestorState+' ancestor focus',a.api('GetFocus'),ancestorState==='hidden'?h:before);
  a.destroy(h);a.destroy(root);a.destroy(old);
 }
}
function admission(a){
 const root=a.create(a.ansi,0,true),old=a.create(a.unicode,root,true);a.api('SetFocus',old);
 const dead=a.create();a.destroy(dead);
 for(const h of [0x7bad1234,a.api('GetDesktopWindow'),dead]){reset(a);const before=a.api('GetFocus'),state=a.state();check('invalid/desktop/dead rejection',a.api('SetFocus',h),0);check('rejection retains focus',a.api('GetFocus'),before);check('rejection preserves window/input state',a.state(),state);check('rejection no focus callbacks',focusLog(a),[]);}
 for(const cls of [a.ansi,a.unicode,{name:a.str('BUTTON'),wide:false},{name:a.str('BUTTON',true),wide:true}])for(const relation of ['top','child','owned']){
  const h=a.create(cls,relation==='top'?0:root,true,73,0x80,relation==='owned'),generation=a.e.wnd_lookup_generation(h);a.host.destroy_window(h);reset(a);
  check('host retired publicly invalid',a.api('IsWindow',h),0);const state=a.state();check('host retired refuses focus',a.api('SetFocus',h),0);
  check('host retired no callback',focusLog(a),[]);check('host retired preserves window/input state',a.state(),state);check('host retired no focus publication',a.e.get_focus_hwnd(),old);
  a.api('SetFocus',old);a.e.wnd_destroy_tree(h);a.live.delete(h);
  a.e.set_hwnd_base(h);const reused=a.create(cls,root,true);check('numeric reuse',reused,h);check('generation advanced',a.e.wnd_lookup_generation(h)!==generation,true);
  reset(a);check('reused live is independently admitted',a.api('SetFocus',h),old);check('reused current public focus',a.api('GetFocus'),h);
  a.api('SetFocus',old);a.destroy(h);a.e.set_hwnd_base(h+100);
 }
 // The actual host retirement path removes immediate publications; a deeper
 // guest row can still be live while its retained parent row is retired.
 for(const cls of [a.ansi,a.unicode]){
  const r=a.create(),mid=a.create(a.ansi,r,true),leaf=a.create(cls,mid,true);
  a.api('SetFocus',old);a.api('SetActiveWindow',r);a.host.destroy_window(r);reset(a);
  check('retired ancestry target still has live row',a.api('IsWindow',leaf),1);
  check('retired ancestry parent invalid',a.api('IsWindow',mid),0);
  const state=a.state(),focus=a.e.get_focus_hwnd();check('retired ancestry refuses focus',a.api('SetFocus',leaf),0);
  check('retired ancestry no notification',focusLog(a),[]);check('retired ancestry no publication',a.e.get_focus_hwnd(),focus);
  check('retired ancestry state unchanged',a.state(),state);
  a.api('SetActiveWindow',root);a.api('SetFocus',old);
  for(const x of [leaf,mid,r]){a.e.wnd_destroy_tree(x);a.live.delete(x);}
 }
 a.destroy(old);a.destroy(root);
}
function callbacks(a){
 for(const wide of [false,true])for(const message of [8,7,6])for(const action of ['redirect','destroy','reuse']){
  const tag=['callback',wide,message,action].join('/'),root=a.create(a.ansi,0,true),other=a.create(a.unicode,0,true);
  const old=a.create(a.ansi,root,true),h=a.create(wide?a.unicode:a.ansi,(message===6?other:root),true),chosen=a.create(a.unicode,root,true);
  a.api('SetActiveWindow',root);a.api('SetFocus',old);reset(a);
  const source=message===8?old:message===6?other:h,generation=a.e.wnd_lookup_generation(h);
  if(action==='reuse')a.e.set_hwnd_base(h);
  configure(a,action==='redirect'?1:action==='destroy'?2:3,source,message,action==='redirect'?chosen:h,
    [0x80,a.ansi.name,a.str('replacement'),0x50000000,33,44,80,60,message===6?other:root,73,a.image,0]);
  const returned=a.api('SetFocus',h);if(message!==6)check(tag+' outer previous HWND retained',returned,old);check(tag+' callback reached',a.rd(a.config),0);
  if(action==='redirect'){check(tag+' nested previous HWND',a.rd(a.obs+4),message===6?old:h);check(tag+' callback selected winner',a.api('GetFocus'),chosen);if(message!==7)check(tag+' superseded no SETFOCUS',focusLog(a).filter(r=>r[0]===h&&r[1]===7).length,0);}
  else{check(tag+' old target generation gone',a.e.wnd_lookup_generation(h)!==generation,true);
    if(action==='reuse'){check(tag+' actual replacement',a.rd(a.obs+8),h);check(tag+' replacement is live',a.api('IsWindow',h),1);
      // Creation messages legitimately target the replacement; stale focus
      // messages from the abandoned invocation must not reach it.
      const created=journal(a).findIndex(r=>r[0]===h&&r[1]===0x81);
      check(tag+' no focus after replacement creation',journal(a).slice(created+1).filter(r=>r[0]===h&&r[1]===7).length,0);
      check(tag+' no stale replacement focus publication',a.api('GetFocus')===h,false);
      const previous=a.api('GetFocus');a.wr(a.config,0);check(tag+' fresh request admits replacement',a.api('SetFocus',h),previous);check(tag+' fresh replacement focus',a.api('GetFocus'),h);
    }else check(tag+' dead target not focused',a.api('GetFocus')===h,false);
  }
  a.wr(a.config,0);for(const x of [h,chosen,old,other,root])if(a.e.wnd_lookup_live(x))a.destroy(x);else a.live.delete(x);a.e.set_hwnd_base(h+100);
 }

 for(const wide of [false,true])for(const message of [8,7]){
  const root=a.create(),old=a.create(a.ansi,root,true),h=a.create(wide?a.unicode:a.ansi,root,true);a.api('SetFocus',old);reset(a);
  let retired=0;a.setShowHook(target=>{if(target===h){retired++;a.host.destroy_window(h);}});
  configure(a,4,message===8?old:h,message,h);check('retirement during kill previous HWND',a.api('SetFocus',h),old);a.setShowHook(null);
  check('retirement during kill actual host seam',retired,1);check('retirement during kill public invalid',a.api('IsWindow',h),0);
  check('retirement notification SETFOCUS count',focusLog(a).filter(r=>r[0]===h&&r[1]===7).length,message===8?0:1);
  check('retirement during kill public focus cleared',a.api('GetFocus'),0);check('retirement during kill publication cleared',a.e.get_focus_hwnd(),0);
  a.e.wnd_destroy_tree(h);a.live.delete(h);a.destroy(old);a.destroy(root);
 }

}
async function main(module){
 const mode=process.env.FOCUS_MODE||'all';
 if(mode==='all'||mode==='local'||mode==='threads'){
  const a=await actor(module,null,null,1);try{
   if(mode!=='threads'){matrix(a);admission(a);callbacks(a);}
   if(mode!=='local')for(let ordinal=2;ordinal<=16;ordinal++){
    const b=await actor(module,null,a.renderer,ordinal,a);try{
     check('real executing TID',b.e.get_current_thread_id(),ordinal);
     const root=b.create(b.unicode,0,true),h=b.create(b.ansi,root,true),old=a.create();a.api('SetFocus',old);reset(a);reset(b);
     check('real foreign queue refused',a.api('SetFocus',h),0);check('foreign rejection retains caller focus',a.api('GetFocus'),old);check('foreign rejection no callbacks',focusLog(a),[]);
     check('real creator TID',a.api('GetWindowThreadProcessId',h,0),ordinal);
     const previous=b.api('GetFocus');check('own queue admitted',b.api('SetFocus',h),previous);check('own queue focus',b.api('GetFocus'),h);check('independent first queue focus',a.api('GetFocus'),old);
     check('real callback TID',focusLog(b).filter(r=>r[0]===h&&r[1]===7).map(r=>r[5]),[ordinal]);
     check('foreign focus HWND refused by second',b.api('SetFocus',old),0);check('second focus unchanged',b.api('GetFocus'),h);
     b.destroy(h);b.destroy(root);a.destroy(old);
    }finally{b.cleanup();}
   }
  }finally{a.cleanup();}
 }
 if(mode==='all'||mode==='desktop')for(const shared of [false,true]){let d,peer,a,b;try{
  if(!shared){d=new ProcessDesktop({endpoint:null});peer=new ProcessDesktop({endpoint:d.endpoint});}
  a=await actor(module,d,null,1);b=await actor(module,peer,shared?a.renderer:null,2);const publish=()=>{d?.publish();peer?.publish();};
  matrix(a,publish,b);admission(a);callbacks(a);
  const old=a.create(),h=b.create();a.api('SetFocus',old);publish();reset(a);const before=b.state();
  check('known foreign public IsWindow',a.api('IsWindow',h),1);check('known foreign queue refused',a.api('SetFocus',h),0);check('known foreign owner unchanged',b.state(),before);check('foreign refusal local focus',a.api('GetFocus'),old);check('foreign refusal no callbacks',focusLog(a),[]);
  b.destroy(h);a.destroy(old);publish();check('foreign retirement published',a.api('IsWindow',h),0);
 }finally{try{b?.cleanup();a?.cleanup();}finally{await peer?.close();await d?.close();}}if(d?.directory)assert(!fs.existsSync(d.directory));}
}
(async()=>{const bytes=process.env.WINE_TEST_WASM?fs.readFileSync(process.env.WINE_TEST_WASM):require('./compile-src').compileSrcWasm();console.log('module SHA256='+hash(bytes));await main(new WebAssembly.Module(bytes));console.log(JSON.stringify({passed,failed}));assert.equal(failed,0,'SetFocus supported whole API batch');})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
