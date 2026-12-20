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
 emit(0x83,0xf8,5);jump([0x0f,0x85],'single');
 emit(0xff,0x35,...u32(cfg+12));call('SetCapture');emit(0xa3,...u32(obs+12));call('ReleaseCapture');emit(0xa3,...u32(obs+16));
 emit(0xff,0x35,...u32(cfg+64));call('SetCapture');emit(0xa3,...u32(obs+20));jump([0xe9],'done');
 label('single');emit(0x83,0xf8,1);jump([0x0f,0x85],'destroy');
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
  const trace=[];let retireHook=null,createHook=null,showHook=null,geometryHook=null,inputHost=null,production=null;
  const f=await bootRenderHarness({fonts:'none',prebuiltModule:module,memory:owner?.memory,beforeInstantiate(ctx,host) {
    if(renderer)ctx.renderer=renderer;
    desktop?.attach(ctx,host);
    // Use the ordinary host's real renderer dequeue imports. The render-only
    // harness intentionally leaves check_input unarmed; no test FIFO adapter.
    // Dequeue only after the real instance and main service context exist.
    for(const n of ['check_input','check_input_token','check_input_hwnd','check_input_lparam','check_input_wparam'])
      host[n]=(...args)=>production[n](...args);
    for(const [name,fn]of Object.entries(host))if(typeof fn==='function')
      host[name]=(...args)=>{trace.push([name,...args]);const value=fn(...args);if(name==='destroy_window')retireHook?.(...args);if(name==='create_window')createHook?.(...args);if(name==='show_window')showHook?.(...args);if(name==='get_window_rect')geometryHook?.(...args);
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
  e.set_process_id(owner?.e.get_process_id()??desktop?.processId??(37880+ordinal));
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
    'SetWindowPos','SetTimer','KillTimer','PostMessageA','PeekMessageA','DispatchMessageA','SetFocus','GetFocus','SetParent','SetCapture','GetCapture','ReleaseCapture','SetActiveWindow','GetActiveWindow']) {
    entries[name]=call(rd(iat('GetProcAddress')),user,str(name));assert(entries[name],name);
  }
  const kernel=call(rd(iat('GetModuleHandleA')),str('kernel32.dll'));
  entries.GetCurrentThreadId=call(rd(iat('GetProcAddress')),kernel,str('GetCurrentThreadId'));assert(entries.GetCurrentThreadId);
  const api=(name,...args)=>call(entries[name],...args);
  const obs=alloc(16384),config=alloc(128);put(obs,Buffer.alloc(16384));put(config,Buffer.alloc(128));
  const proc=code(procedure(entries,obs,config));
  function register(wide,tag) {
    const name=str('Release3788'+ordinal+tag,wide),wc=alloc(40);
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
  return {...f,inputHost,nested,host,desktop,entries,setGeometryHook:fn=>{geometryHook=fn;},setShowHook:fn=>{showHook=fn;},setRetireHook:fn=>{retireHook=fn;},setCreateHook:fn=>{createHook=fn;},renderer:ctx.renderer,e,api,ansi,unicode,create,destroy,cleanup,trace,state,proc,image,user,read,put,wr,rd,alloc,str,live,code,obs,config};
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
 reset(a);let state=a.state(),serial=a.e.capture_publication_word(0);
 check('initial empty BOOL',a.api('ReleaseCapture'),0);check('initial state retained',a.state(),state);check('initial serial retained',a.e.capture_publication_word(0),serial);check('initial no notification',captureLog(a),[]);
 const owner=a.create(a.ansi,0,true),dead=a.create();a.destroy(dead);
 a.api('SetCapture',owner);
 for(const h of [0,a.api('GetDesktopWindow'),dead,0x7bad1234]){
  reset(a);check('invalid companion SetCapture preserves owner',a.api('SetCapture',h),0);
  publication(a,owner,'before release after invalid target');
  check('release valid owner after invalid target',a.api('ReleaseCapture'),1);
  check('one real NULL notification',captureLog(a).map(v=>v.slice(0,5)),[[owner,0x215,0,0,0]]);
  publication(a,0,'released after invalid target');a.api('SetCapture',owner);
 }
 a.api('ReleaseCapture');a.destroy(owner);
 for(const relation of ['top','child','owned'])for(const wide of [false,true])for(const disabled of [0,1]){
  const root=a.create(a.ansi,0,true),h=a.create(wide?a.unicode:a.ansi,relation==='top'?0:root,true,73,0x80,relation==='owned');
  if(disabled)a.api('EnableWindow',h,0);a.api('SetCapture',h);const gen=a.e.wnd_lookup_generation(h);
  a.host.destroy_window(h);reset(a);state=a.state();serial=a.e.capture_publication_word(0);
  publication(a,0,'retired owner invisible');check('retired owner release BOOL',a.api('ReleaseCapture'),0);
  check('retired owner no callback',captureLog(a),[]);check('retired state retained',a.state(),state);check('retired publication retained',a.e.capture_publication_word(0),serial);
  a.e.wnd_destroy_tree(h);a.live.delete(h);a.e.set_hwnd_base(h);const fresh=a.create(wide?a.unicode:a.ansi,relation==='top'?0:root,true,73,0x80,relation==='owned');
  check('actual same numeric reuse',fresh,h);check('fresh generation',a.e.wnd_lookup_generation(h)!==gen,true);publication(a,0,'no inherited capture');
  reset(a);check('reuse without SetCapture release BOOL',a.api('ReleaseCapture'),0);check('reuse no false notification',captureLog(a),[]);
  check('fresh capture previous NULL',a.api('SetCapture',fresh),0);reset(a);check('fresh release BOOL',a.api('ReleaseCapture'),1);
  check('fresh callback sees released state',captureLog(a).map(v=>v.slice(0,5)),[[fresh,0x215,0,0,0]]);
  a.destroy(fresh);a.destroy(root);a.e.set_hwnd_base(h+100);
 }
}
function callbacks(a){
 for(const wide of [false,true])for(const action of ['redirect','release','destroy-old','reuse-old','destroy-other','reuse-other','nested']){
  const old=a.create(wide?a.unicode:a.ansi,0,true),other=a.create(a.ansi,0,true),chosen=a.create(a.unicode,0,true),final=a.create(a.ansi,0,true),tag='release callback '+wide+'/'+action;
  a.api('SetCapture',old);reset(a);const victim=action.endsWith('old')?old:other,gen=a.e.wnd_lookup_generation(victim);
  if(action.startsWith('reuse'))a.e.set_hwnd_base(victim);
  configure(a,action==='redirect'?1:action==='release'?4:action==='nested'?5:action.startsWith('reuse')?3:2,old,0x215,action==='redirect'||action==='nested'?chosen:victim,[0x80,a.ansi.name,a.str('replacement'),0x90000000,33,44,80,60,0,73,a.image,0]);a.wr(a.config+64,final);
  check(tag+' outer BOOL',a.api('ReleaseCapture'),1);check(tag+' callback entered',a.rd(a.config),0);
  check(tag+' first callback sees cleared capture',captureLog(a)[0]?.slice(0,5),[old,0x215,0,0,0]);
  const winner=action==='redirect'?chosen:action==='nested'?final:0;publication(a,winner,tag+' winner');
  if(action==='redirect')check(tag+' nested previous NULL',a.rd(a.obs+4),0);
  if(action==='release')check(tag+' nested empty release BOOL',a.rd(a.obs+4),0);
  if(action==='nested'){
   check(tag+' intermediate capture previous NULL',a.rd(a.obs+12),0);check(tag+' intermediate release BOOL',a.rd(a.obs+16),1);check(tag+' final previous NULL',a.rd(a.obs+20),0);
   check(tag+' actual intermediate notification',captureLog(a).map(v=>v.slice(0,5)),[[old,0x215,0,0,0],[chosen,0x215,0,0,0]]);
  }
  if(action.startsWith('destroy')||action.startsWith('reuse'))check(tag+' original generation gone',a.e.wnd_lookup_generation(victim)!==gen,true);
  if(action.startsWith('reuse')){
   check(tag+' actual replacement same HWND',a.rd(a.obs+8),victim);check(tag+' replacement live',a.api('IsWindow',victim),1);
   const start=journal(a).findIndex(v=>v[0]===victim&&v[1]===0x81);check(tag+' no stale callback to replacement',journal(a).slice(start+1).filter(v=>v[0]===victim&&v[1]===0x215),[]);
  }
  a.wr(a.config,0);a.api('ReleaseCapture');for(const h of [final,chosen,other,old])if(a.e.wnd_lookup_live(h))a.destroy(h);else a.live.delete(h);a.e.set_hwnd_base(Math.max(old,other,chosen,final)+100);
 }
}
function routing(a){
 for(const button of [0,2])for(const cache of ['none','move','up','filter'])for(const overflow of [0,70])for(const winner of [false,true]){
  const root=a.create(a.ansi,0,true),old=a.create(a.ansi,root,true),target=a.create(a.unicode,root,true),chosen=a.create(a.ansi,root,true),msg=a.alloc(28),r=a.renderer;
  a.api('SetWindowPos',root,0,10,20,300,180,0x14);
  a.api('SetWindowPos',old,0,0,0,100,100,0x14);
  a.api('SetWindowPos',target,0,100,0,100,100,0x14);a.api('SetWindowPos',chosen,0,200,0,80,80,0x14);
  r._buttonHoldFloorMs=-1;r._coordinatePressHoverMs=-1;
  const one=remove=>{if(!a.api('PeekMessageA',msg,0,0x200,0x209,remove))return null;return [a.rd(msg),a.rd(msg+4),a.rd(msg+8),a.rd(msg+12)];};
  const drain=()=>{const out=[];for(let i=0;i<64;i++){const v=one(1);if(!v)return out;out.push(v);a.api('DispatchMessageA',msg);}throw Error('finite drain');};
  drain();a.api('SetCapture',old);r.handleMouseDown(a.e.wnd_mouse_msg_origin_x(old)+10,a.e.wnd_mouse_msg_origin_y(old)+10,button);drain();reset(a);
  for(let i=0;i<overflow;i++)check('ordinary post for actual overflow',a.api('PostMessageA',root,0x401,i,0x1234),1);
  const sx=a.e.wnd_mouse_msg_origin_x(target)+20,sy=a.e.wnd_mouse_msg_origin_y(target)+30;
  r.handleMouseMove(sx,sy);r.handleMouseUp(sx,sy,button);
  const queued=r.inputQueue.filter(v=>v.type==='mouse'&&v.msg>=0x200&&v.msg<=0x209);
  check('pre-release renderer capture routing',queued.map(v=>v.hwnd),[old,old]);
  if(cache==='move')check('PM_NOREMOVE before release',one(0)?.slice(0,2),[old,0x200]);
  if(cache==='up'){
   check('remove held MOVE',one(1)?.slice(0,2),[old,0x200]);a.api('DispatchMessageA',msg);
   check('PM_NOREMOVE retains actual UP',one(0)?.slice(0,2),[old,button===0?0x202:0x205]);reset(a);
  }
  if(cache==='filter')check('excluded DOWN filter retains actual MOVE/UP',a.api('PeekMessageA',msg,0,0x201,0x201,1),0);
  if(winner)configure(a,1,old,0x215,chosen);
  check('release BOOL',a.api('ReleaseCapture'),1);publication(a,winner?chosen:0,'released pending');
  check('real release callback',captureLog(a).map(v=>v.slice(0,5)),[[old,0x215,0,0,0]]);
  const dest=winner?chosen:target,lp=(((sy-a.e.wnd_mouse_msg_origin_y(dest))&65535)<<16)|((sx-a.e.wnd_mouse_msg_origin_x(dest))&65535),expected=[...(cache==='up'?[]:[[dest,0x200,button===0?1:2,lp]]),[dest,button===0?0x202:0x205,0,lp]];
  if(cache!=='none'){
   check('old HWND filter cannot retrieve retargeted hardware',a.api('PeekMessageA',msg,old,0x200,0x209,1),0);
   check('new HWND filter sees first retargeted hardware',a.api('PeekMessageA',msg,dest,0x200,0x209,0),1);
   check('new HWND filter exact first MSG',[a.rd(msg),a.rd(msg+4),a.rd(msg+8),a.rd(msg+12)],expected[0]);
   check('retargeted screen MSG.pt',[a.rd(msg+20),a.rd(msg+24)],[sx,sy]);
  }
  check('normal public pending MOVE/UP after release cache='+cache,drain(),expected);
  check('normal real callbacks after release cache='+cache,journal(a).filter(v=>v[1]===0x200||v[1]===0x202||v[1]===0x205).map(v=>v.slice(0,4)),expected);
  check('balanced renderer mask',r._mouseButtonsMask,0);
  const posts=[];while(a.api('PeekMessageA',msg,root,0x401,0x401,1)){posts.push([a.rd(msg+8),a.rd(msg+12)]);if(posts.length>overflow)throw Error('finite post drain');}
  check('ordinary posts preserve FIFO across hardware refresh',posts,Array.from({length:overflow},(_,i)=>[i,0x1234]));
  // A posted mouse-shaped message is addressed, has no hardware provenance,
  // and must retain its target and original client coordinates after release.
  const outside=(30<<16)|120;a.api('PostMessageA',old,0x200,0x1234,outside);
  check('posted mouse-shaped message remains addressed',one(1),[old,0x200,0x1234,outside]);
  a.api('ReleaseCapture');for(const h of [chosen,target,old,root])a.destroy(h);
 }
}

function lifetime(a){
 for(const retained of [0x200,0x202,0x205])for(const action of ['destroy','reuse','geometry-reuse']){
  const root=a.create(a.ansi,0,true),old=a.create(a.ansi,root,true),target=a.create(a.unicode,root,true),msg=a.alloc(28),r=a.renderer;
  a.api('SetWindowPos',root,0,10,20,300,180,0x14);a.api('SetWindowPos',old,0,0,0,100,100,0x14);a.api('SetWindowPos',target,0,100,0,100,100,0x14);
  r._buttonHoldFloorMs=-1;r._coordinatePressHoverMs=-1;a.api('SetCapture',old);
  const sx=a.e.wnd_mouse_msg_origin_x(target)+20,sy=a.e.wnd_mouse_msg_origin_y(target)+30;
  if(retained===0x200)r.handleMouseMove(sx,sy);else r.handleMouseUp(sx,sy,retained===0x205?2:0);
  check('lifetime PM_NOREMOVE retains hardware',a.api('PeekMessageA',msg,0,retained,retained,0),1);
  const gen=a.e.wnd_lookup_generation(old);reset(a);
  if(action==='geometry-reuse'){
   check('geometry test release',a.api('ReleaseCapture'),1);check('geometry unrelated successor post',a.api('PostMessageA',target,0x402,0x89abcdef,0x76543210),1);let entered=false;
   a.setGeometryHook(()=>{if(entered)return;entered=true;a.setGeometryHook(null);a.nested(()=>{a.destroy(old);a.e.set_hwnd_base(old);check('geometry actual numeric replacement',a.create(a.ansi,root,true),old);});});
   a.api('PeekMessageA',msg,0,retained,retained,1);a.setGeometryHook(null);check('unlocked geometry lifecycle hook entered',entered,true);check('successor post retained',a.api('PeekMessageA',msg,target,0x402,0x402,1),1);check('exact unrelated successor untouched',[a.rd(msg),a.rd(msg+4),a.rd(msg+8),a.rd(msg+12)],[target,0x402,0x89abcdef,0x76543210]);
  }else{
   if(action==='reuse')a.e.set_hwnd_base(old);
   configure(a,action==='reuse'?3:2,old,0x215,old,[0x80,a.ansi.name,a.str('lifetime replacement'),0x50000000,0,0,100,100,root,73,a.image,0]);
   check('destroying callback outer BOOL',a.api('ReleaseCapture'),1);
  }
  check('retired original generation',a.e.wnd_lookup_generation(old)!==gen,true);publication(a,0,'lifetime no inherited capture');
  const after=[];for(let i=0;i<8;i++){if(!a.api('PeekMessageA',msg,0,retained,retained,1))break;after.push(a.rd(msg));a.api('DispatchMessageA',msg);}
  check('no pending edge delivered to replacement lifetime '+action+'/'+retained,after,[]);
  const start=journal(a).findIndex(v=>v[0]===old&&v[1]===0x81);
  check('replacement receives no inherited MOVE/UP/capture notification',journal(a).slice(start+1).filter(v=>v[0]===old&&[0x200,0x202,0x205,0x215].includes(v[1])),action==='destroy'?[[old,0x215,0,0,0,1,1,1]]:[]);
  a.wr(a.config,0);a.setGeometryHook(null);for(const h of [target,old,root])if(a.e.wnd_lookup_live(h))a.destroy(h);else a.live.delete(h);a.e.set_hwnd_base(Math.max(root,old,target)+100);
 }
}

function geometryWinner(a){
 for(const event of ['move','left-up','right-up']){
  const root=a.create(a.ansi,0,true),old=a.create(a.ansi,root,true),target=a.create(a.unicode,root,true),chosen=a.create(a.ansi,root,true),msg=a.alloc(28),r=a.renderer;
  for(const [h,x,w]of [[root,10,300],[old,0,100],[target,100,100],[chosen,200,80]])a.api('SetWindowPos',h,0,x,h===root?20:0,w,h===root?180:100,0x14);
  r._buttonHoldFloorMs=-1;r._coordinatePressHoverMs=-1;a.api('SetCapture',old);
  const x=a.e.wnd_mouse_msg_origin_x(target)+20,y=a.e.wnd_mouse_msg_origin_y(target)+30,m=event==='move'?0x200:event==='left-up'?0x202:0x205;
  if(event==='move')r.handleMouseMove(x,y);else r.handleMouseUp(x,y,event==='right-up'?2:0);
  check('geometry winner retain',a.api('PeekMessageA',msg,0,m,m,0),1);a.api('ReleaseCapture');reset(a);let entered=false;
  a.setGeometryHook(()=>{if(entered)return;entered=true;a.setGeometryHook(null);a.nested(()=>check('geometry nested SetCapture previous NULL',a.api('SetCapture',chosen),0));});
  const messages=[];for(let i=0;i<4;i++){if(a.api('PeekMessageA',msg,0,m,m,1)){messages.push([a.rd(msg),a.rd(msg+4),a.rd(msg+12)]);a.api('DispatchMessageA',msg);}else if(entered)break;}
  a.setGeometryHook(null);check('geometry winner hook entered',entered,true);publication(a,chosen,'geometry nested winner');
  const lp=(((y-a.e.wnd_mouse_msg_origin_y(chosen))&65535)<<16)|((x-a.e.wnd_mouse_msg_origin_x(chosen))&65535);
  check('geometry serial change never commits stale normal target',messages,[[chosen,m,lp>>>0]]);
  check('geometry real input callback sees winner',journal(a).filter(v=>v[1]===m).map(v=>[v[0],v[4]]),[[chosen,chosen]]);
  a.api('ReleaseCapture');for(const h of [chosen,target,old,root])a.destroy(h);
 }
}
async function main(module){
 const mode=process.env.RELEASE_MODE||'all';
 if(mode==='all'||mode==='ne')await neCapture(module);
 if(mode==='all'||mode==='local'||mode==='threads'){
  const a=await actor(module,null,null,1);try{
   if(mode!=='threads'){matrix(a);admission(a);callbacks(a);routing(a);lifetime(a);geometryWinner(a);}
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
     reset(b);check('creator release BOOL',b.api('ReleaseCapture'),1);publication(b,0,'creator release cleared');check('creator real callback',captureLog(b).map(v=>v.slice(0,5)),[[h,0x215,0,0,0]]);check('creator callback actual TIDs',captureLog(b).map(v=>v.slice(5)),[[ordinal,ordinal,1]]);reset(b);check('creator second release BOOL',b.api('ReleaseCapture'),0);check('creator second no callback',captureLog(b),[]);b.destroy(h);a.destroy(old);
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
  b.api('SetCapture',fresh);reset(b);reset(a);check('release local does not release known foreign',a.api('ReleaseCapture'),1);publication(b,fresh,'known foreign capture preserved');check('foreign receives no release notification',captureLog(b),[]);check('empty local release no authority',a.api('ReleaseCapture'),0);publication(b,fresh,'foreign still retained');check('foreign creator can release',b.api('ReleaseCapture'),1);publication(b,0,'foreign creator cleared');b.destroy(fresh);a.destroy(old);
 }finally{try{b?.cleanup();a?.cleanup();}finally{await peer?.close();await d?.close();}}if(d?.directory)assert(!fs.existsSync(d.directory));}
}
(async()=>{const bytes=process.env.WINE_TEST_WASM?fs.readFileSync(process.env.WINE_TEST_WASM):require('./compile-src').compileSrcWasm();console.log('module SHA256='+hash(bytes));await main(new WebAssembly.Module(bytes));console.log(JSON.stringify({passed,failed}));assert.equal(failed,0,'ReleaseCapture whole API batch');})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
