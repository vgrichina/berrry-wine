'use strict';
// Win98 emulator guest queues only. Public PE x86 calls and real callbacks;
// host retirement is an existing deterministic lifecycle seam, not a VM oracle.
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const {checkLoadPeEntry}=require('../lib/process-boot');
const {bootRenderHarness}=require('./render-helper');
const {ProcessDesktop}=require('../lib/process-desktop');
const {makeFixture,iat}=require('../tools/kernel32-native-fixture');
const {BASE,REGIONS}=require('../lib/region-map.generated');
const vm=require('node:vm');
const {createHostImports}=require('../lib/host-imports');
const {inputEventHwnd}=require('../lib/host-window');
const {ThreadManager}=require('../lib/thread-manager');
const hostScope=vm.createContext({console,performance,WebAssembly,createHostImports,inputEventHwnd,
 require:require('node:module').createRequire(require.resolve('../host.js')),setTimeout,clearTimeout,setInterval,clearInterval});
vm.runInContext(fs.readFileSync(require.resolve('../host.js'),'utf8'),hostScope);
const WineAssembly=vm.runInContext('WineAssembly',hostScope);
const u32=n=>[n,n>>>8,n>>>16,n>>>24].map(v=>v&255);
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
let passed=0,failed=0;
function check(label,actual,expected){if(JSON.stringify(actual)===JSON.stringify(expected))passed++;else{failed++;const show=v=>{const x=JSON.stringify(v)??"undefined";return x.length>500?'SHA256:'+hash(x):x;};console.error('FAIL '+label+': '+show(actual)+' expected '+show(expected));}}
// Invocation config: action, source HWND, message, target, 12 CreateWindow args.
// Real guest procedures record GetCapture/creator/current TID before reentry.
// Reentrant SetCapture is a robustness control, not a recommended Windows pattern.
function procedure(entries,obs,cfg){
 const b=[],labels=new Map(),refs=[];const emit=(...v)=>b.push(...v),label=n=>labels.set(n,b.length);
 const jump=(op,n)=>{emit(...op);refs.push([b.length,n]);emit(0,0,0,0);};
 const call=n=>emit(0xb8,...u32(entries[n]),0xff,0xd0);
 emit(0x55,0x89,0xe5);
 emit(0x8b,0x0d,...u32(obs),0x81,0xf9,...u32(300));jump([0x0f,0x83],'logged');emit(0x6b,0xc9,32);
 for(const [off,arg]of [[0,8],[4,12],[8,16],[12,20]])emit(0x8b,0x45,arg,0x89,0x81,...u32(obs+64+off));
 for(const [n,args,off]of [['GetCapture',[],16],['GetCurrentThreadId',[],20],['GetWindowThreadProcessId',[[0x6a,0],[0xff,0x75,8]],24],['IsWindow',[[0xff,0x75,8]],28]]){
  emit(0x51,...args.flat());call(n);emit(0x59,0x89,0x81,...u32(obs+64+off));}
 emit(0xff,0x05,...u32(obs));label('logged');
 emit(0x8b,0x45,8,0x3b,0x05,...u32(cfg+4));jump([0x0f,0x85],'done');
 emit(0x8b,0x45,12,0x3b,0x05,...u32(cfg+8));jump([0x0f,0x85],'done');
 emit(0xa1,...u32(cfg),0x85,0xc0);jump([0x0f,0x84],'done');emit(0xc7,0x05,...u32(cfg),...u32(0));
 emit(0x83,0xf8,1);jump([0x0f,0x85],'destroy');
 emit(0xff,0x35,...u32(cfg+12));call('SetCapture');emit(0xa3,...u32(obs+4));jump([0xe9],'done');
 label('destroy');emit(0x83,0xf8,4);jump([0x0f,0x85],'remove');
 call('ReleaseCapture');emit(0xa3,...u32(obs+4));jump([0xe9],'done');
 label('remove');emit(0x50,0xff,0x35,...u32(cfg+12));call('DestroyWindow');emit(0xa3,...u32(obs+4),0x58);
 emit(0x83,0xf8,3);jump([0x0f,0x85],'done');
 for(let i=11;i>=0;i--)emit(0xff,0x35,...u32(cfg+16+i*4));call('CreateWindowExA');emit(0xa3,...u32(obs+8));
 label('done');emit(0xb8,...u32(0x76543210),0x5d,0xc2,16,0);
 for(const [at,n]of refs)b.splice(at,4,...u32(labels.get(n)-at-4));return b;
}
async function actor(module, desktop, renderer, ordinal, owner=null) {
  const trace=[];let retireHook=null,createHook=null,showHook=null,inputHost=null,production=null;
  const f=await bootRenderHarness({fonts:'none',prebuiltModule:module,memory:owner?.memory,beforeInstantiate(ctx,host) {
    if(renderer)ctx.renderer=renderer;
    desktop?.attach(ctx,host);
    // Use the ordinary host's real renderer dequeue imports. The render-only
    // harness intentionally leaves check_input unarmed; no test FIFO adapter.
    // Dequeue only after the real instance and main service context exist.
    for(const n of ['check_input','check_input_token','check_input_hwnd','check_input_lparam','check_input_wparam'])
      host[n]=(...args)=>production[n](...args);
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
  e.set_process_id(owner?.e.get_process_id()??desktop?.processId??(37760+ordinal));
  ctx.processId=e.get_process_id()>>>0;
  inputHost=owner?.inputHost || new WineAssembly({pid:ctx.processId,exited:false,exitCode:259});
  if(!owner){
    inputHost.renderer=ctx.renderer;inputHost.memory=memory;inputHost.instance=f.instance;inputHost.logToUI=()=>{};
    const main=inputHost.getImports();main.host.memory=memory;inputHost._hostImports=main.host;
    inputHost.threadManager=new ThreadManager(module,memory,f.instance,tid=>{
      let instance;
      const imports=inputHost.getImports({detached:true,threadId:tid,
        instance:()=>instance,exports:()=>instance?.exports});
      imports.host.memory=memory;imports.__setInstance=value=>{instance=value;};return imports;
    });
    inputHost._processObject.mainThread=inputHost.threadManager._mainThreadState;
  }
  // Detached scopes keep their executing instance, while sharing the main
  // process services and durable primary record. No guest thread is launched.
  const mainCtx=inputHost.hostCtx;
  production=inputHost.getImports({detached:true,threadId:ordinal,
    instance:f.instance,exports:e}).host;
  ctx.windowLookupLifetime=inputHost._processObject;
  assert.equal(inputHost.hostCtx===mainCtx,true,'detached imports retain main service context');
  assert.equal(mainCtx.instance===inputHost.instance,true,'main context resolves primary instance');
  assert.equal(inputHost._processDirectory.get(ctx.processId)===ctx.windowLookupLifetime,true,'constructor publishes process identity');
  assert.equal(inputHost.processId,ctx.processId,'dequeue process matches guest');
  assert.equal(inputHost.memory,memory,'dequeue shares guest memory');
  assert.equal(mainCtx.kernelHandleInformation(20,0x7bad1234,0),-6,'unknown handle remains invalid');
  const primary=inputHost._hostImports.duplicate_current_thread(1);
  assert(primary>0,'real primary-thread alias');
  assert.equal(inputHost.threadManager._resolveThreadHandle(primary)===inputHost._processObject.mainThread,true,'primary handle resolves durable record');
  assert.equal(inputHost._hostImports.handle_information(21,primary,5),1,'main context delegates reference flags');
  assert.equal(inputHost._hostImports.handle_information(20,primary,0),1,'reference flag retained');
  assert.equal(inputHost.threadManager.closeSyncHandle(primary),true,'close actual primary alias');
  assert.equal(inputHost._hostImports.handle_information(20,primary,0),-6,'closed primary handle rejected');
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
    if(['GetWindowLongA','GetWindowLongW','SetWindowLongA','SetWindowLongW','GetWindowPlacement','SetWindowPlacement','ShowWindow','EnableWindow','IsWindowEnabled','SetFocus','GetFocus','SetCapture','GetCapture','ReleaseCapture'].some(n=>entries[n]===entry))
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
    'SetTimer','KillTimer','PostMessageA','PeekMessageA','DispatchMessageA','SetFocus','GetFocus','SetParent','SetCapture','GetCapture','ReleaseCapture','SetActiveWindow','GetActiveWindow']) {
    entries[name]=call(rd(iat('GetProcAddress')),user,str(name));assert(entries[name],name);
  }
  const kernel=call(rd(iat('GetModuleHandleA')),str('kernel32.dll'));
  entries.GetCurrentThreadId=call(rd(iat('GetProcAddress')),kernel,str('GetCurrentThreadId'));assert(entries.GetCurrentThreadId);
  const api=(name,...args)=>call(entries[name],...args);
  const obs=alloc(16384),config=alloc(128);put(obs,Buffer.alloc(16384));put(config,Buffer.alloc(128));
  const proc=code(procedure(entries,obs,config));
  function register(wide,tag) {
    const name=str('Capture3776'+ordinal+tag,wide),wc=alloc(40);
    const values={'-26':3,'-24':proc,'-20':4,'-18':16,'-16':image,
      '-14':0,'-12':0,'-10':0,'-8':0,0:0};
    put(wc,Buffer.alloc(40));
    for(const [index,off]of [[-26,0],[-24,4],[-20,8],[-18,12],[-16,16],[-14,20],[-12,24],[-10,28],[-8,32]])wr(wc+off,values[index]);
    wr(wc+12,0);wr(wc+36,name);const atom=api('RegisterClass'+(wide?'W':'A'),wc);assert(atom);
    const record={name,wide,wc,atom,values};classes.push(record);return record;
  }
  const ansi=register(false,'A'),unicode=register(true,'W');
  const title=str('Capture batch'),titleW=str('Capture batch',true);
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
    ctx.stopAudio?.();
    if(owner)assert.equal(ctx.windowLookupLifetime.exited,false,'auxiliary cleanup preserves process lifetime');
    else{inputHost.stop({releaseNow:true});assert.equal(ctx.windowLookupLifetime.exited,true,'real Stop retires dequeue lifetime');
      const stale={type:'mouse',hwnd:0,msg:0x200,wParam:0,lParam:0,pointerProcess:ctx.windowLookupLifetime};
      ctx.renderer.inputQueue.push(stale);
      try{assert.equal(production.check_input(),0,'retained dequeue refuses stopped process');
        assert.equal(ctx.renderer.inputQueue.includes(stale),true,'stopped scope cannot consume queued input');
      }finally{const index=ctx.renderer.inputQueue.indexOf(stale);if(index>=0)ctx.renderer.inputQueue.splice(index,1);}
      inputHost.memory=null;inputHost.instance=null;inputHost.renderer=null;}
  }
  return {...f,inputHost,nested,host,desktop,entries,setShowHook:fn=>{showHook=fn;},setRetireHook:fn=>{retireHook=fn;},setCreateHook:fn=>{createHook=fn;},renderer:ctx.renderer,e,api,ansi,unicode,create,destroy,cleanup,trace,state,proc,image,user,read,put,wr,rd,alloc,str,live,code,obs,config};
}
const words=values=>{const b=Buffer.alloc(values.length*4);values.forEach((v,i)=>b.writeInt32LE(v|0,i*4));return b;};
function reset(a){a.put(a.obs,Buffer.alloc(16384));a.put(a.config,Buffer.alloc(128));a.trace.length=0;}
const journal=a=>Array.from({length:a.rd(a.obs)},(_,i)=>Array.from({length:8},(_,j)=>a.rd(a.obs+64+i*32+j*4)));
const captureLog=a=>journal(a).filter(r=>r[1]===0x215);
function configure(a,action,source,msg,target,args=[]){a.put(a.config,words([action,source,msg,target,...args]));}
function publication(a,h,label){
 check(label+' public queue',a.api('GetCapture'),h);
 check(label+' shared routing owner',a.e.get_authoritative_capture_hwnd()>>>0,h);
 const target=h?a.renderer._resolveCaptureTarget(h,a.instance):null;
 if(h)check(label+' renderer target lifetime',!!target,true);
}
function matrix(a){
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
  a.api('SetCapture',old);const generation=String(a.e.wnd_lookup_generation(h));reset(a);
  check(tag+' previous HWND',a.api('SetCapture',h),old);publication(a,h,tag);
  check(tag+' actual old notification',captureLog(a).map(r=>r.slice(0,4)),[[old,0x215,0,h]]);
  check(tag+' callback sees committed capture',captureLog(a).map(r=>r[4]),[h]);
  check(tag+' callback creator/current TID/liveness',captureLog(a).map(r=>r.slice(5)),[[a.e.get_current_thread_id(),a.e.get_current_thread_id(),1]]);
  check(tag+' generation preserved',String(a.e.wnd_lookup_generation(h)),generation);
  reset(a);check(tag+' same HWND previous',a.api('SetCapture',h),h);check(tag+' no transition',captureLog(a),[]);
  check(tag+' ReleaseCapture',a.api('ReleaseCapture'),1);publication(a,0,tag+' release');
  check(tag+' release callback',captureLog(a).map(r=>r.slice(0,5)),kind.startsWith('builtin')?[]:[[h,0x215,0,0,0]]);
  reset(a);check(tag+' release empty',a.api('ReleaseCapture'),0);check(tag+' empty no callback',captureLog(a),[]);
  for(const x of [h,old,parent,root])if(a.e.wnd_lookup_live(x))a.destroy(x);
 }
}
function admission(a){
 const old=a.create(a.ansi,0,true);a.api('SetCapture',old);const dead=a.create();a.destroy(dead);
 for(const h of [0,0x7bad1234,a.api('GetDesktopWindow'),dead]){
  reset(a);const before=a.state();check('NULL/invalid/desktop/dead rejection',a.api('SetCapture',h),0);
  publication(a,old,'invalid preserves capture');check('invalid has no notification',captureLog(a),[]);check('invalid state retained',a.state(),before);
 }
 for(const cls of [a.ansi,a.unicode,{name:a.str('BUTTON'),wide:false},{name:a.str('BUTTON',true),wide:true}])
 for(const relation of ['top','child','owned'])for(const disabled of [false,true]){
  const h=a.create(cls,relation==='top'?0:old,true,73,0x80,relation==='owned');if(disabled)a.api('EnableWindow',h,0);
  const generation=a.e.wnd_lookup_generation(h);a.host.destroy_window(h);a.api('SetCapture',old);reset(a);
  check('retired public invalid',a.api('IsWindow',h),0);
  const state=a.state(),serial=a.e.capture_publication_word(0);
  check('retired target refuses capture',a.api('SetCapture',h),0);publication(a,old,'retired refusal');
  check('retired no actual notification',captureLog(a),[]);check('retired entire state retained',a.state(),state);
  check('retired shared serial untouched',a.e.capture_publication_word(0),serial);
  check('retired row generation retained',String(a.e.wnd_lookup_generation(h)),String(generation));
  a.e.wnd_destroy_tree(h);a.live.delete(h);a.e.set_hwnd_base(h);
  const fresh=a.create(cls,relation==='top'?0:old,true,73,0x80,relation==='owned');
  check('same numeric HWND actually reused',fresh,h);check('new lifetime',a.e.wnd_lookup_generation(fresh)!==generation,true);
  reset(a);check('fresh generation previous',a.api('SetCapture',fresh),old);publication(a,fresh,'fresh request');
  check('fresh notification',captureLog(a).map(r=>r.slice(0,4)),[[old,0x215,0,fresh]]);
  a.api('SetCapture',old);a.destroy(fresh);a.e.set_hwnd_base(h+100);
 }
 a.api('ReleaseCapture');a.destroy(old);
}

function routing(a){
 for(const button of [0,2]){
  const old=a.create(a.ansi,0,true),h=a.create(a.unicode,0,true),msg=a.alloc(28),r=a.renderer;
  a.api('ShowWindow',h,0);r._buttonHoldFloorMs=-1;
  const drain=()=>{const out=[];for(let n=0;n<64;n++){
   if(!a.api('PeekMessageA',msg,0,0x200,0x209,1))return out;
   out.push([a.rd(msg),a.rd(msg+4),a.rd(msg+8),a.rd(msg+12)]);a.api('DispatchMessageA',msg);
  }throw Error('finite mouse drain');};
  drain();r.handleMouseDown(40,56,button);drain();a.api('SetCapture',old);a.host.destroy_window(h);reset(a);
  check('routing retired rejection',a.api('SetCapture',h),0);
  r.inputQueue.length=0;const origin={x:a.e.wnd_mouse_msg_origin_x(old),y:a.e.wnd_mouse_msg_origin_y(old)};
  r.handleMouseMove(500,350);r.handleMouseUp(500,350,button);
  const lp=(((350-origin.y)&65535)<<16|((500-origin.x)&65535))>>>0;
  const expected=[[old,0x200,button===0?1:2,lp],[old,button===0?0x202:0x205,0,lp]];
  check('actual renderer routes MOVE/UP after refusal',r.inputQueue.filter(v=>v.type==='mouse'&&v.msg>=0x200&&v.msg<=0x209).map(v=>[v.hwnd,v.msg,v.wParam,v.lParam>>>0]),expected);
  check('actual public guest MOVE/UP after refusal',drain(),expected);
  check('actual guest callbacks receive MOVE/UP',journal(a).filter(v=>v[1]===0x200||v[1]===0x202||v[1]===0x205).map(v=>v.slice(0,4)),expected);
  check('balanced renderer button state',r._mouseButtonsMask,0);check('no false capture notification',captureLog(a),[]);
  a.api('ReleaseCapture');a.e.wnd_destroy_tree(h);a.live.delete(h);a.destroy(old);
 }
}

function callbacks(a){
 for(const wide of [false,true])for(const action of ['redirect','release','destroy-next','reuse-next','destroy-old','reuse-old']){
  const tag='callback/'+wide+'/'+action,old=a.create(wide?a.unicode:a.ansi,0,true),h=a.create(a.ansi,0,true),chosen=a.create(a.unicode,0,true);
  a.api('SetCapture',old);reset(a);
  const victim=action.endsWith('old')?old:h,gen=a.e.wnd_lookup_generation(victim);
  if(action.startsWith('reuse'))a.e.set_hwnd_base(victim);
  configure(a,action==='redirect'?1:action==='release'?4:action.startsWith('reuse')?3:2,old,0x215,action==='redirect'?chosen:victim,
   [0x80,a.ansi.name,a.str('replacement'),0x90000000,33,44,80,60,0,73,a.image,0]);
  check(tag+' original previous HWND',a.api('SetCapture',h),old);check(tag+' actual callback ran',a.rd(a.config),0);
  check(tag+' first notification sees published next',captureLog(a)[0]?.slice(0,5),[old,0x215,0,h,h]);
  const winner=action==='redirect'?chosen:action==='release'||action.endsWith('next')?0:h;
  publication(a,winner,tag+' final');
  if(action==='redirect'){check(tag+' nested previous',a.rd(a.obs+4),h);check(tag+' second transition',captureLog(a).map(r=>r.slice(0,4)),[[old,0x215,0,h],[h,0x215,0,chosen]]);}
  if(action==='release')check(tag+' nested release success',a.rd(a.obs+4),1);
  if(action.startsWith('destroy')||action.startsWith('reuse'))check(tag+' original lifetime gone',a.e.wnd_lookup_generation(victim)!==gen,true);
  if(action.startsWith('reuse')){
   check(tag+' actual same numeric replacement',a.rd(a.obs+8),victim);check(tag+' replacement live',a.api('IsWindow',victim),1);
   const created=journal(a).findIndex(r=>r[0]===victim&&r[1]===0x81);
   check(tag+' no stale capture notification to replacement',journal(a).slice(created+1).filter(r=>r[0]===victim&&r[1]===0x215),[]);
   check(tag+' fresh replacement capture',a.api('SetCapture',victim),winner);publication(a,victim,tag+' fresh');
  }
  a.wr(a.config,0);a.api('ReleaseCapture');for(const x of [h,chosen,old])if(a.e.wnd_lookup_live(x))a.destroy(x);else a.live.delete(x);a.e.set_hwnd_base(Math.max(old,h,chosen)+100);
 }
}

// Actual NE loader relocations to USER.18/19/236, using a modeless dialog and
// native child. Host retirement occurs only between two explicit guest checkpoints.
function captureImage(){
 const {b}=require('./helpers/ne-modal-destroy-image').modalImage();b.fill(0,0x200,0x1800);
 const c=[],labels={},refs=[],relocs=[],emit=(...v)=>c.push(...v),word=v=>emit(v&255,v>>>8&255);
 const push=v=>{emit(0x68);word(v);},load=o=>emit(0xff,0x36,o,0),save=o=>emit(0xa3,o,0),set=(o,v)=>emit(0xc7,0x06,o,0,v&255,v>>>8&255);
 const api=(ordinal,module=1)=>{emit(0x9a);relocs.push({at:c.length,ordinal,module});word(65535);word(0);};
 const ptr=n=>{emit(0x0e,0x68);refs.push({at:c.length,n});word(0);};
 const checkpoint=phase=>{set(0x7e,phase);labels['wait'+phase]=c.length;emit(0x83,0x3e,0x7c,0,phase,0x75);refs.push({at:c.length,n:'wait'+phase,relative:true});emit(0);};
 push(0);push(0);push(64);api(15,2);save(0);
 emit(0x8e,0xc0,0x33,0xff,0xb9,32,0,0x33,0xc0,0xf3,0xab);
 const template=Buffer.alloc(64);template.writeUInt32LE(0x80c80080);template[4]=1;template.writeUInt16LE(100,9);template.writeUInt16LE(60,11);
 for(const [o,v]of [[16,8],[18,8],[20,64],[22,20],[24,7]])template.writeUInt16LE(v,o);
 template.writeUInt32LE(0x50000000,26);template[30]=0x82;
 for(let o=0;o<64;o+=2)emit(0x26,0xc7,0x06,o,0,...[template[o],template[o+1]]);
 emit(0x1e,0x07);emit(0x1e);load(0);push(0);push(0);ptr('dialog');api(219);save(2);
 load(2);push(7);api(91);save(4);
 emit(0xbb,0x5a,0x5a,0xbe,0x6b,0x6b,0xbf,0x7c,0x7c,0x8b,0xc4);save(0x20);emit(0x8b,0xc5);save(0x22);
 load(2);api(18);save(6);api(236);save(8);
 load(4);api(18);save(10);api(236);save(12);
 load(2);api(18);save(14);checkpoint(1);
 load(4);api(18);save(16);api(236);save(18);checkpoint(2);
 api(19);save(24);api(236);save(26);
 emit(0x8b,0xc4);save(0x24);emit(0x8b,0xc5);save(0x26);set(0x7e,3);emit(0xeb,0xfe);
 labels.dialog=c.length;emit(0x33,0xc0,0x33,0xd2,0xca,10,0);
 for(const r of refs){assert.notEqual(labels[r.n],undefined);const v=r.relative?labels[r.n]-r.at-1:labels[r.n];if(r.relative)assert(v>=-128&&v<128);c[r.at]=v&255;if(!r.relative)c[r.at+1]=v>>>8;}
 assert(c.length<0x1000);b.set(c,0x200);b.writeUInt16LE(relocs.length,0x1200);
 relocs.forEach((r,i)=>{const p=0x1202+i*8;b[p]=3;b[p+1]=1;b.writeUInt16LE(r.at,p+2);b.writeUInt16LE(r.module,p+4);b.writeUInt16LE(r.ordinal,p+6);});return b;
}
async function neCapture(module){
 const f=await bootRenderHarness({fonts:'none',prebuiltModule:module});const {exports:e,memory,host,hostCtx:ctx,renderer}=f;
 ctx.instance=f.instance;ctx.wasmMemory=memory;
 try{
  const image=captureImage();new Uint8Array(memory.buffer).set(image,e.get_staging());assert(e.load_ne(image.length)>0);
  const selectors=()=>[e.get_sreg_cs(),e.get_sreg_ss(),e.get_sreg_ds(),e.get_sreg_es()];const initial=selectors();
  const data=e.win16_seg_base_of(3),get=o=>e.guest_read8(data+o)|(e.guest_read8(data+o+1)<<8);
  const reach=phase=>{for(let n=0;n<100&&get(0x7e)!==phase;n++)e.run(200);assert.equal(get(0x7e),phase,'finite NE checkpoint');};
  reach(1);const root=e.get_authoritative_capture_hwnd()>>>0,child=e.wnd_lookup_slot(e.wnd_next_child_slot(root,0))>>>0;
  assert(root&&child,JSON.stringify({root,child,tid:e.get_current_thread_id(),words:Array.from({length:10},(_,i)=>get(i*2)),windows:Object.keys(renderer.windows),slots:Array.from({length:8},(_,i)=>e.wnd_lookup_slot(i))}));check('NE root previous NULL',get(6),0);check('NE GetCapture root',get(8),get(2));
  check('NE child previous root',get(10),get(2));check('NE GetCapture child',get(12),get(4));check('NE root previous child',get(14),get(4));
  check('NE real creator thread',e.get_window_thread(child),1);
  host.destroy_window(child);check('NE actual child lifetime retired',e.wnd_lookup_live(child),0);
  e.guest_write8(data+0x7c,1);reach(2);check('NE retired SetCapture return',get(16),0);check('NE retained public GetCapture',get(18),get(2));
  check('NE retained shared capture',e.get_authoritative_capture_hwnd()>>>0,root);check('NE renderer route retained',!!renderer._resolveCaptureTarget(root,f.instance),true);
  e.guest_write8(data+0x7c,2);reach(3);check('NE release result',get(24),1);check('NE release clears GetCapture',get(26),0);check('NE release shared state',e.get_authoritative_capture_hwnd(),0);
  check('NE segment registers',selectors(),initial);check('NE data guard',Array.from({length:0x380},(_,i)=>e.guest_read8(data+0x80+i)),Array.from(image.subarray(0x1880,0x1c00)));
  check('NE exact Pascal stack',get(0x24),get(0x20));check('NE preserved BP',get(0x26),get(0x22));
  check('NE preserved nonvolatiles',[e.get_ebx()&65535,e.get_esi()&65535,e.get_edi()&65535],[0x5a5a,0x6b6b,0x7c7c]);
  e.wnd_destroy_tree(root);
 }finally{ctx.windowLookupLifetime={exited:true};ctx.stopAudio?.();}
}

async function main(module){
 const mode=process.env.CAPTURE_MODE||'all';
 if(mode==='all'||mode==='ne')await neCapture(module);
 if(mode==='all'||mode==='local'||mode==='threads'){
  const a=await actor(module,null,null,1);try{
   if(mode!=='threads'){matrix(a);admission(a);callbacks(a);routing(a);}
   if(mode!=='local')for(let ordinal=2;ordinal<=16;ordinal++){
    const b=await actor(module,null,a.renderer,ordinal,a);try{
     check('real executing TID',b.e.get_current_thread_id(),ordinal);
     const h=b.create(b.unicode,0,true),old=a.create(a.ansi,0,true);a.api('SetCapture',old);reset(a);reset(b);
     check('foreign creator thread refused',a.api('SetCapture',h),0);publication(a,old,'foreign target refusal');check('foreign no callbacks',captureLog(a),[]);
     check('real creator TID',a.api('GetWindowThreadProcessId',h,0),ordinal);
     check('other queue GetCapture hidden',b.api('GetCapture'),0);check('other queue release refused',b.api('ReleaseCapture'),0);
     check('own queue capture previous process owner',b.api('SetCapture',h),old);publication(b,h,'real thread capture');
     check('first queue no own capture',a.api('GetCapture'),0);check('first queue cannot release',a.api('ReleaseCapture'),0);
     check('wrong queue target refused',b.api('SetCapture',old),0);publication(b,h,'wrong target retention');
     // No assertion of cross-thread callback delivery authority: AttachThreadInput
     // and native inter-thread dispatch are outside this batch.
     b.api('ReleaseCapture');b.destroy(h);a.destroy(old);
    }finally{b.cleanup();}
   }
  }finally{a.cleanup();}
 }
 if(mode==='all'||mode==='desktop')for(const shared of [false,true]){let d,peer,a,b;try{
  if(!shared){d=new ProcessDesktop({endpoint:null});peer=new ProcessDesktop({endpoint:d.endpoint});}
  a=await actor(module,d,null,1);b=await actor(module,peer,shared?a.renderer:null,2);const publish=()=>{d?.publish();peer?.publish();};
  const old=a.create(a.ansi,0,true),h=b.create(b.unicode,0,true);a.api('SetCapture',old);publish();reset(a);reset(b);const before=b.state();
  check('known foreign public IsWindow',a.api('IsWindow',h),1);check('known foreign target refused',a.api('SetCapture',h),0);publication(a,old,'known foreign capture retained');
  check('known foreign state unchanged',b.state(),before);check('known foreign no callback',captureLog(a),[]);
  b.destroy(h);publish();check('known foreign retirement published',a.api('IsWindow',h),0);
  b.e.set_hwnd_base(h);const fresh=b.create(b.unicode,0,true);publish();check('foreign numeric HWND reused',fresh,h);
  check('known foreign reused target refused',a.api('SetCapture',fresh),0);publication(a,old,'known foreign reuse retained');
  b.destroy(fresh);a.api('ReleaseCapture');a.destroy(old);
 }finally{try{b?.cleanup();a?.cleanup();}finally{await peer?.close();await d?.close();}}if(d?.directory)assert(!fs.existsSync(d.directory));}
}
(async()=>{const bytes=process.env.WINE_TEST_WASM?fs.readFileSync(process.env.WINE_TEST_WASM):require('./compile-src').compileSrcWasm();console.log('module SHA256='+hash(bytes));await main(new WebAssembly.Module(bytes));console.log(JSON.stringify({passed,failed}));assert.equal(failed,0,'SetCapture supported whole API batch');})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
